import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  IStoredObject,
  MediaDeliveryType,
  MediaResourceType,
  StoredObjectCategory,
} from '../models/storedObject.model.js';
import { AppError } from './errors.js';

export const ALLOWED_UPLOAD_MIME_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
  'audio/m4a': 'm4a',
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_UPLOAD_MIME_TYPES;

export function getResourceTypeForMime(mime: AllowedMimeType): MediaResourceType {
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  return 'RAW';
}

export function getDeliveryTypeForCategory(category: StoredObjectCategory): MediaDeliveryType {
  if (category === 'DOCUMENT_SCAN' || category === 'DATA_EXPORT') {
    return 'PRIVATE';
  }
  return 'AUTHENTICATED';
}

export interface SignedStorageTokenPayload {
  objectId: string;
  userId: string;
  op: 'upload' | 'download';
  exp: number;
}

export interface SignedUploadInitResult {
  mode: 'local_put' | 'cloudinary_direct';
  uploadUrl: string;
  expiresInSeconds: number;
  fields?: Record<string, string | number>;
}

export interface ImageTransformOptions {
  width?: number;
  height?: number;
  crop?: 'fill' | 'limit';
}

export interface StorageUsageReport {
  backend: 'LOCAL_FS' | 'CLOUDINARY';
  creditsUsed: number;
  creditLimit: number;
  usagePct: number;
  warningTriggered: boolean;
}

/**
 * Inspects file magic bytes to prevent MIME spoofing (ADR-009).
 */
export function detectMimeFromBytes(buf: Buffer): AllowedMimeType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  if (
    buf.length >= 12 &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand.startsWith('M4A')) return 'audio/m4a';
    return 'video/mp4';
  }
  return null;
}

export interface StorageProvider {
  readonly backendName: 'LOCAL_FS' | 'CLOUDINARY';
  generateServerKey(userId: string, category: StoredObjectCategory, mime: AllowedMimeType): string;
  initSignedUpload(params: {
    objectId: string;
    objectKey: string;
    userId: string;
    category: StoredObjectCategory;
    mimeType: AllowedMimeType;
    sizeBytes: number;
  }): Promise<SignedUploadInitResult>;
  verifyConfirmSignature?(params: {
    publicId: string;
    version: number;
    signature: string;
  }): boolean;
  getSignedDownloadUrl(
    obj: Pick<
      IStoredObject,
      '_id' | 'userId' | 'objectKey' | 'cloudinaryPublicId' | 'resourceType' | 'deliveryType' | 'format'
    >,
    transform?: ImageTransformOptions,
  ): Promise<{ downloadUrl: string; expiresInSeconds: number }>;
  writeObject?(objectKey: string, data: Buffer): Promise<{ sha256: string; sizeBytes: number }>;
  readObject?(objectKey: string): Promise<Buffer>;
  deleteObject(obj: {
    objectKey: string;
    cloudinaryPublicId?: string | null;
    resourceType?: MediaResourceType;
    deliveryType?: MediaDeliveryType;
  }): Promise<void>;
  deleteUserPrefix(userId: string): Promise<number>;
  countUserPrefix(userId: string): Promise<number>;
  getUsageReport?(): Promise<StorageUsageReport>;
}

/**
 * Zero-cost local filesystem StorageProvider for offline dev and testing (ADR-009).
 */
export class LocalFsStorageProvider implements StorageProvider {
  public readonly backendName = 'LOCAL_FS' as const;
  private readonly rootDir: string;
  private readonly signingSecret: string;

  constructor(rootDir: string, signingSecret = 'local-dev-storage-signing-secret') {
    this.rootDir = path.resolve(rootDir);
    this.signingSecret = signingSecret;
  }

  public generateServerKey(
    userId: string,
    category: StoredObjectCategory,
    mime: AllowedMimeType,
  ): string {
    if (!/^[a-fA-F0-9]{24}$/.test(userId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid userId for object key');
    }
    const ext = ALLOWED_UPLOAD_MIME_TYPES[mime];
    return `users/${userId}/${category}/${crypto.randomUUID()}.${ext}`;
  }

  public async initSignedUpload(params: {
    objectId: string;
    userId: string;
  }): Promise<SignedUploadInitResult> {
    const token = signStorageToken(
      { objectId: params.objectId, userId: params.userId, op: 'upload' },
      this.signingSecret,
      300,
    );
    return {
      mode: 'local_put',
      uploadUrl: `/api/v1/storage/upload?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 300,
    };
  }

  public async getSignedDownloadUrl(
    obj: Pick<IStoredObject, '_id' | 'userId'>,
  ): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    const token = signStorageToken(
      { objectId: obj._id.toString(), userId: obj.userId.toString(), op: 'download' },
      this.signingSecret,
      300,
    );
    return {
      downloadUrl: `/api/v1/storage/download?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 300,
    };
  }

  private resolveSafePath(objectKey: string): string {
    if (objectKey.includes('..') || path.isAbsolute(objectKey)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid object key path');
    }
    const normalized = objectKey.replace(/\\/g, '/');
    const resolved = path.resolve(this.rootDir, normalized);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Object key escapes storage root');
    }
    return resolved;
  }

  public async writeObject(
    objectKey: string,
    data: Buffer,
  ): Promise<{ sha256: string; sizeBytes: number }> {
    const filePath = this.resolveSafePath(objectKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data, { flag: 'w' });
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');
    return { sha256, sizeBytes: data.length };
  }

  public async readObject(objectKey: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(objectKey);
    try {
      return await fs.readFile(filePath);
    } catch {
      throw new AppError(404, 'NOT_FOUND', 'Stored file not found');
    }
  }

  public async deleteObject(obj: { objectKey: string }): Promise<void> {
    const filePath = this.resolveSafePath(obj.objectKey);
    await fs.rm(filePath, { force: true });
  }

  public async deleteUserPrefix(userId: string): Promise<number> {
    const count = await this.countUserPrefix(userId);
    const userDir = this.resolveSafePath(`users/${userId}`);
    await fs.rm(userDir, { recursive: true, force: true });
    return count;
  }

  public async countUserPrefix(userId: string): Promise<number> {
    const userDir = this.resolveSafePath(`users/${userId}`);
    async function countFiles(dir: string): Promise<number> {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        let total = 0;
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            total += await countFiles(full);
          } else {
            total += 1;
          }
        }
        return total;
      } catch {
        return 0;
      }
    }
    return countFiles(userDir);
  }
}

export function signStorageToken(
  payload: Omit<SignedStorageTokenPayload, 'exp'>,
  secret: string,
  ttlSeconds = 300,
): string {
  const full: SignedStorageTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyStorageToken(token: string, secret: string): SignedStorageTokenPayload {
  const [body, sig] = token.split('.');
  if (!body || !sig) {
    throw new AppError(401, 'UNAUTHORIZED', 'Malformed storage token');
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid storage token signature');
  }
  const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedStorageTokenPayload;
  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Storage token expired');
  }
  return parsed;
}

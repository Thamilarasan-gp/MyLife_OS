import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type {
  IStoredObject,
  MediaDeliveryType,
  MediaResourceType,
  StoredObjectCategory,
} from '../models/storedObject.model.js';
import { AppError } from './errors.js';
import type { RedisLike } from './redis.js';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  getDeliveryTypeForCategory,
  getResourceTypeForMime,
  type AllowedMimeType,
  type ImageTransformOptions,
  type SignedUploadInitResult,
  type StorageProvider,
  type StorageUsageReport,
} from './storage.js';

export interface CloudinaryAdminClient {
  usage(): Promise<{ credits?: { usage?: number } }>;
  deleteResourcesByPrefix(
    prefix: string,
    opts: { resource_type: 'image' | 'video' | 'raw'; type: 'authenticated' | 'private' },
  ): Promise<{ deleted?: Record<string, string> }>;
  countResourcesByPrefix(
    prefix: string,
    opts: { resource_type: 'image' | 'video' | 'raw'; type: 'authenticated' | 'private' },
  ): Promise<number>;
  destroyResource(
    publicId: string,
    opts: { resource_type: 'image' | 'video' | 'raw'; type: 'authenticated' | 'private' },
  ): Promise<void>;
}

const USAGE_CACHE_KEY = 'mylife:cloudinary:usage:v1';
const USAGE_CACHE_TTL_SECONDS = 15 * 60; // 15 min cache respects Free Plan Admin API rate limits

export interface CloudinaryProviderConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  monthlyCreditLimit: number;
  warnThresholdPct: number;
  redis?: RedisLike;
  adminClient?: CloudinaryAdminClient;
  onQuotaWarning?: (report: StorageUsageReport) => void;
}

/**
 * Cloudinary Free Plan StorageProvider adapter (ADR-009).
 * - Zero secrets exposed to Expo.
 * - Deterministic server-controlled public_ids (mylife_os/users/{userId}/...).
 * - Private/authenticated delivery only for sensitive documents & user media.
 * - Redis-cached usage monitor prevents exceeding 25 monthly credits or Admin API limits.
 */
export class CloudinaryStorageProvider implements StorageProvider {
  public readonly backendName = 'CLOUDINARY' as const;
  private readonly cfg: CloudinaryProviderConfig;
  private readonly admin: CloudinaryAdminClient;

  constructor(cfg: CloudinaryProviderConfig) {
    this.cfg = cfg;
    cloudinary.config({
      cloud_name: cfg.cloudName,
      api_key: cfg.apiKey,
      api_secret: cfg.apiSecret,
      secure: true,
    });

    this.admin = cfg.adminClient ?? {
      usage: async () => cloudinary.api.usage() as Promise<{ credits?: { usage?: number } }>,
      deleteResourcesByPrefix: async (prefix, opts) =>
        cloudinary.api.delete_resources_by_prefix(prefix, opts) as Promise<{
          deleted?: Record<string, string>;
        }>,
      countResourcesByPrefix: async (prefix, opts) => {
        const res = (await cloudinary.api.resources({
          type: opts.type,
          resource_type: opts.resource_type,
          prefix,
          max_results: 1,
        })) as { resources?: unknown[] };
        return res.resources?.length ?? 0;
      },
      destroyResource: async (publicId, opts) => {
        await cloudinary.uploader.destroy(publicId, opts);
      },
    };
  }

  public generateServerKey(
    userId: string,
    category: StoredObjectCategory,
    _mime: AllowedMimeType,
  ): string {
    if (!/^[a-fA-F0-9]{24}$/.test(userId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid userId for Cloudinary publicId');
    }
    return `mylife_os/users/${userId}/${category}/${crypto.randomUUID()}`;
  }

  public async getUsageReport(): Promise<StorageUsageReport> {
    let creditsUsed: number | null = null;

    if (this.cfg.redis) {
      const cached = await this.cfg.redis.get(USAGE_CACHE_KEY).catch(() => null);
      if (cached !== null && !Number.isNaN(Number(cached))) {
        creditsUsed = Number(cached);
      }
    }

    if (creditsUsed === null) {
      const res = await this.admin.usage();
      creditsUsed = Number(res.credits?.usage ?? 0);
      if (this.cfg.redis) {
        await this.cfg.redis
          .set(USAGE_CACHE_KEY, String(creditsUsed), 'EX', USAGE_CACHE_TTL_SECONDS)
          .catch(() => undefined);
      }
    }

    const usagePct = (creditsUsed / this.cfg.monthlyCreditLimit) * 100;
    const warningTriggered = usagePct >= this.cfg.warnThresholdPct;
    const report: StorageUsageReport = {
      backend: 'CLOUDINARY',
      creditsUsed,
      creditLimit: this.cfg.monthlyCreditLimit,
      usagePct: Math.round(usagePct * 100) / 100,
      warningTriggered,
    };
    if (warningTriggered && this.cfg.onQuotaWarning) {
      this.cfg.onQuotaWarning(report);
    }
    return report;
  }

  public async initSignedUpload(params: {
    objectId: string;
    objectKey: string;
    userId: string;
    category: StoredObjectCategory;
    mimeType: AllowedMimeType;
    sizeBytes: number;
  }): Promise<SignedUploadInitResult> {
    const usage = await this.getUsageReport();
    if (usage.usagePct >= 95) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Monthly free-tier media quota reached; uploads paused without enabling paid billing.',
      );
    }

    const resourceType = getResourceTypeForMime(params.mimeType).toLowerCase() as
      | 'image'
      | 'video'
      | 'raw';
    const deliveryType = getDeliveryTypeForCategory(params.category).toLowerCase() as
      | 'authenticated'
      | 'private';
    const allowedFormat = ALLOWED_UPLOAD_MIME_TYPES[params.mimeType];
    const timestamp = Math.floor(Date.now() / 1000);

    const signParams: Record<string, string | number> = {
      public_id: params.objectKey,
      timestamp,
      type: deliveryType,
      allowed_formats: allowedFormat,
    };

    const signature = cloudinary.utils.api_sign_request(signParams, this.cfg.apiSecret);

    return {
      mode: 'cloudinary_direct',
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/${resourceType}/upload`,
      expiresInSeconds: 300,
      fields: {
        api_key: this.cfg.apiKey,
        timestamp,
        signature,
        public_id: params.objectKey,
        type: deliveryType,
        allowed_formats: allowedFormat,
      },
    };
  }

  public verifyConfirmSignature(params: {
    publicId: string;
    version: number;
    signature: string;
  }): boolean {
    const expected = cloudinary.utils.api_sign_request(
      { public_id: params.publicId, version: params.version },
      this.cfg.apiSecret,
    );
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(params.signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public async getSignedDownloadUrl(
    obj: Pick<
      IStoredObject,
      '_id' | 'userId' | 'objectKey' | 'cloudinaryPublicId' | 'resourceType' | 'deliveryType' | 'format'
    >,
    transform?: ImageTransformOptions,
  ): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    const publicId = obj.cloudinaryPublicId ?? obj.objectKey;
    const resourceType = obj.resourceType.toLowerCase() as 'image' | 'video' | 'raw';
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    if (obj.deliveryType === 'PRIVATE' || resourceType === 'raw') {
      const downloadUrl = cloudinary.utils.private_download_url(
        publicId,
        obj.format ?? '',
        {
          resource_type: resourceType,
          type: obj.deliveryType === 'PRIVATE' ? 'private' : 'authenticated',
          expires_at: expiresAt,
          attachment: resourceType === 'raw',
        },
      );
      return { downloadUrl, expiresInSeconds: 300 };
    }

    const downloadUrl = cloudinary.url(publicId, {
      resource_type: resourceType,
      type: 'authenticated',
      sign_url: true,
      secure: true,
      ...(transform && resourceType === 'image'
        ? {
            width: transform.width,
            height: transform.height,
            crop: transform.crop ?? 'fill',
          }
        : {}),
    });

    return { downloadUrl, expiresInSeconds: 300 };
  }

  public async deleteObject(obj: {
    objectKey: string;
    cloudinaryPublicId?: string | null;
    resourceType?: MediaResourceType;
    deliveryType?: MediaDeliveryType;
  }): Promise<void> {
    const publicId = obj.cloudinaryPublicId ?? obj.objectKey;
    const resourceType = (obj.resourceType ?? 'IMAGE').toLowerCase() as 'image' | 'video' | 'raw';
    const deliveryType =
      obj.deliveryType === 'PRIVATE' ? ('private' as const) : ('authenticated' as const);
    await this.admin.destroyResource(publicId, {
      resource_type: resourceType,
      type: deliveryType,
    });
  }

  public async deleteUserPrefix(userId: string): Promise<number> {
    if (!/^[a-fA-F0-9]{24}$/.test(userId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid userId');
    }
    const prefix = `mylife_os/users/${userId}/`;
    const resourceTypes = ['image', 'video', 'raw'] as const;
    const deliveryTypes = ['authenticated', 'private'] as const;
    let deletedCount = 0;

    for (const resource_type of resourceTypes) {
      for (const type of deliveryTypes) {
        const res = await this.admin.deleteResourcesByPrefix(prefix, { resource_type, type });
        if (res.deleted) {
          deletedCount += Object.values(res.deleted).filter((v) => v === 'deleted').length;
        }
      }
    }
    return deletedCount;
  }

  public async countUserPrefix(userId: string): Promise<number> {
    if (!/^[a-fA-F0-9]{24}$/.test(userId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid userId');
    }
    const prefix = `mylife_os/users/${userId}/`;
    const resourceTypes = ['image', 'video', 'raw'] as const;
    const deliveryTypes = ['authenticated', 'private'] as const;
    let total = 0;

    for (const resource_type of resourceTypes) {
      for (const type of deliveryTypes) {
        total += await this.admin.countResourcesByPrefix(prefix, { resource_type, type });
      }
    }
    return total;
  }
}

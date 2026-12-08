import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { objectIdSchema } from '@mylife/shared';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../core/errors.js';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  detectMimeFromBytes,
  getDeliveryTypeForCategory,
  getResourceTypeForMime,
  verifyStorageToken,
  type AllowedMimeType,
  type StorageProvider,
} from '../core/storage.js';
import { StoredObjectModel } from '../models/storedObject.model.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUserId?: string;
  }
}

const uploadInitBodySchema = z.object({
  category: z.enum(['AVATAR', 'DOCUMENT_SCAN', 'VIDEO_CLIP', 'VOICE_CLIP', 'DATA_EXPORT']),
  mimeType: z.enum([
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'application/pdf',
    'audio/m4a',
  ]),
  sizeBytes: z.number().int().positive(),
});

const confirmCloudinaryBodySchema = z.object({
  objectId: objectIdSchema,
  publicId: z.string().min(1),
  assetId: z.string().min(1).optional(),
  version: z.number().int().positive(),
  signature: z.string().min(10),
  format: z.string().min(1).max(20),
  bytes: z.number().int().positive(),
});

export function registerStorageRoutes(
  app: FastifyInstance,
  deps: {
    env: AppEnv;
    storage: StorageProvider;
    requireAuth: (req: FastifyRequest) => Promise<string>;
  },
): void {
  app.addContentTypeParser(
    [
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'application/pdf',
      'audio/m4a',
      'application/octet-stream',
    ],
    { parseAs: 'buffer', bodyLimit: deps.env.MAX_VIDEO_UPLOAD_BYTES + 1024 },
    (_req, body, done) => {
      done(null, body);
    },
  );

  app.post('/api/v1/storage/upload-init', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = uploadInitBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid upload initialization request', {
        issues: parsed.error.issues,
      });
    }

    const { category, mimeType, sizeBytes } = parsed.data;
    const resourceType = getResourceTypeForMime(mimeType);
    const maxBytes =
      resourceType === 'VIDEO' ? deps.env.MAX_VIDEO_UPLOAD_BYTES : deps.env.MAX_UPLOAD_BYTES;

    if (sizeBytes > maxBytes) {
      throw new AppError(400, 'VALIDATION_ERROR', `File size exceeds limit of ${maxBytes} bytes`);
    }

    const objectKey = deps.storage.generateServerKey(userId, category, mimeType);
    const deliveryType =
      deps.storage.backendName === 'LOCAL_FS' ? 'LOCAL' : getDeliveryTypeForCategory(category);

    const obj = await StoredObjectModel.create({
      userId,
      storageBackend: deps.storage.backendName,
      objectKey,
      resourceType,
      deliveryType,
      category,
      declaredMimeType: mimeType,
      sizeBytes: BigInt(sizeBytes),
      scanStatus: 'PENDING_UPLOAD',
    });

    const signedInit = await deps.storage.initSignedUpload({
      objectId: obj._id.toString(),
      objectKey,
      userId,
      category,
      mimeType,
      sizeBytes,
    });

    return reply.status(201).send({
      objectId: obj._id.toString(),
      ...signedInit,
    });
  });

  app.put('/api/v1/storage/upload', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    if (deps.storage.backendName !== 'LOCAL_FS' || !deps.storage.writeObject) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Direct binary upload is only enabled for LOCAL_FS');
    }

    const { token } = req.query as { token?: string };
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing upload token');
    }
    const claims = verifyStorageToken(token, deps.env.JWT_ACCESS_SECRET);
    if (claims.op !== 'upload' || claims.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Upload token does not match authenticated user');
    }

    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Binary upload body is required');
    }

    const obj = await StoredObjectModel.findOne({ _id: claims.objectId, userId });
    if (!obj) {
      throw new AppError(404, 'NOT_FOUND', 'StoredObject record not found');
    }

    const maxBytes =
      obj.resourceType === 'VIDEO' ? deps.env.MAX_VIDEO_UPLOAD_BYTES : deps.env.MAX_UPLOAD_BYTES;
    if (buf.length > maxBytes) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Uploaded payload exceeds maximum size');
    }

    const detectedMime = detectMimeFromBytes(buf);
    if (!detectedMime || detectedMime !== (obj.declaredMimeType as AllowedMimeType)) {
      await StoredObjectModel.updateOne(
        { _id: obj._id, userId },
        { $set: { scanStatus: 'FAILED', scannedAt: new Date() } },
      );
      await deps.storage.deleteObject({ objectKey: obj.objectKey });
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Uploaded file content does not match declared MIME type',
      );
    }

    const { sha256, sizeBytes } = await deps.storage.writeObject(obj.objectKey, buf);
    await StoredObjectModel.updateOne(
      { _id: obj._id, userId },
      {
        $set: {
          verifiedMimeType: detectedMime,
          format: ALLOWED_UPLOAD_MIME_TYPES[detectedMime],
          sizeBytes: BigInt(sizeBytes),
          sha256,
          scanStatus: 'CLEAN',
          scannedAt: new Date(),
        },
      },
    );

    return reply.status(200).send({
      objectId: obj._id.toString(),
      scanStatus: 'CLEAN',
      verifiedMimeType: detectedMime,
      sizeBytes,
    });
  });

  app.post('/api/v1/storage/confirm', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    if (deps.storage.backendName !== 'CLOUDINARY' || !deps.storage.verifyConfirmSignature) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Cloudinary confirm is only active when STORAGE_BACKEND=cloudinary');
    }

    const parsed = confirmCloudinaryBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Cloudinary confirmation payload', {
        issues: parsed.error.issues,
      });
    }

    const { objectId, publicId, assetId, version, signature, format, bytes } = parsed.data;
    const obj = await StoredObjectModel.findOne({ _id: objectId, userId, deletedAt: null });
    if (!obj) {
      throw new AppError(404, 'NOT_FOUND', 'StoredObject record not found');
    }
    if (publicId !== obj.objectKey) {
      throw new AppError(403, 'FORBIDDEN', 'Returned publicId does not match server-assigned key');
    }

    const maxBytes =
      obj.resourceType === 'VIDEO' ? deps.env.MAX_VIDEO_UPLOAD_BYTES : deps.env.MAX_UPLOAD_BYTES;
    if (bytes > maxBytes) {
      await deps.storage.deleteObject({
        objectKey: obj.objectKey,
        cloudinaryPublicId: publicId,
        resourceType: obj.resourceType,
        deliveryType: obj.deliveryType,
      });
      await StoredObjectModel.updateOne(
        { _id: obj._id, userId },
        { $set: { scanStatus: 'FAILED', scannedAt: new Date() } },
      );
      throw new AppError(400, 'VALIDATION_ERROR', 'Uploaded asset exceeds maximum allowed size');
    }

    const expectedFormat = ALLOWED_UPLOAD_MIME_TYPES[obj.declaredMimeType as AllowedMimeType];
    if (format.toLowerCase() !== expectedFormat) {
      await deps.storage.deleteObject({
        objectKey: obj.objectKey,
        cloudinaryPublicId: publicId,
        resourceType: obj.resourceType,
        deliveryType: obj.deliveryType,
      });
      await StoredObjectModel.updateOne(
        { _id: obj._id, userId },
        { $set: { scanStatus: 'FAILED', scannedAt: new Date() } },
      );
      throw new AppError(400, 'VALIDATION_ERROR', 'Uploaded asset format does not match declared MIME');
    }

    const sigValid = deps.storage.verifyConfirmSignature({ publicId, version, signature });
    if (!sigValid) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid Cloudinary upload signature');
    }

    await StoredObjectModel.updateOne(
      { _id: obj._id, userId },
      {
        $set: {
          cloudinaryPublicId: publicId,
          cloudinaryAssetId: assetId ?? null,
          format: format.toLowerCase(),
          version,
          verifiedMimeType: obj.declaredMimeType,
          sizeBytes: BigInt(bytes),
          scanStatus: 'CLEAN',
          scannedAt: new Date(),
        },
      },
    );

    return reply.status(200).send({
      objectId: obj._id.toString(),
      cloudinaryPublicId: publicId,
      scanStatus: 'CLEAN',
    });
  });

  app.get('/api/v1/storage/objects/:objectId/download-url', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const { objectId } = req.params as { objectId: string };
    const idCheck = objectIdSchema.safeParse(objectId);
    if (!idCheck.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid objectId');
    }

    const obj = await StoredObjectModel.findOne({ _id: objectId, userId, deletedAt: null });
    if (!obj) {
      throw new AppError(404, 'NOT_FOUND', 'Object not found');
    }
    if (obj.scanStatus !== 'CLEAN') {
      throw new AppError(403, 'FORBIDDEN', 'Object is not available for download');
    }

    const result = await deps.storage.getSignedDownloadUrl(obj);
    return reply.send(result);
  });

  app.get('/api/v1/storage/download', async (req, reply: FastifyReply) => {
    const userId = await deps.requireAuth(req);
    if (deps.storage.backendName !== 'LOCAL_FS' || !deps.storage.readObject) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Local file download route is only active for LOCAL_FS');
    }

    const { token } = req.query as { token?: string };
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing download token');
    }
    const claims = verifyStorageToken(token, deps.env.JWT_ACCESS_SECRET);
    if (claims.op !== 'download' || claims.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Download token does not match authenticated user');
    }

    const obj = await StoredObjectModel.findOne({ _id: claims.objectId, userId, deletedAt: null });
    if (!obj || obj.scanStatus !== 'CLEAN') {
      throw new AppError(403, 'FORBIDDEN', 'Object is not clean or accessible');
    }

    const data = await deps.storage.readObject(obj.objectKey);
    reply.header('Content-Type', obj.verifiedMimeType ?? 'application/octet-stream');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(data);
  });

  app.delete('/api/v1/storage/objects/:objectId', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const { objectId } = req.params as { objectId: string };
    if (!objectIdSchema.safeParse(objectId).success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid objectId');
    }

    const obj = await StoredObjectModel.findOne({ _id: objectId, userId, deletedAt: null });
    if (!obj) {
      throw new AppError(404, 'NOT_FOUND', 'Object not found');
    }

    await deps.storage.deleteObject({
      objectKey: obj.objectKey,
      cloudinaryPublicId: obj.cloudinaryPublicId,
      resourceType: obj.resourceType,
      deliveryType: obj.deliveryType,
    });

    await StoredObjectModel.updateOne(
      { _id: obj._id, userId },
      { $set: { deletedAt: new Date() } },
    );

    return reply.send({ deleted: true });
  });
}

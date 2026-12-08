import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { objectIdSchema } from '@mylife/shared';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../core/errors.js';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  detectMimeFromBytes,
  signStorageToken,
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
  category: z.enum(['AVATAR', 'DOCUMENT_SCAN', 'VOICE_CLIP', 'DATA_EXPORT']),
  mimeType: z.enum(['image/jpeg', 'image/png', 'application/pdf', 'audio/m4a']),
  sizeBytes: z.number().int().positive(),
});

export function registerStorageRoutes(
  app: FastifyInstance,
  deps: {
    env: AppEnv;
    storage: StorageProvider;
    requireAuth: (req: FastifyRequest) => Promise<string>;
  },
): void {
  // Support raw binary uploads for signed upload endpoint
  app.addContentTypeParser(
    ['image/jpeg', 'image/png', 'application/pdf', 'audio/m4a', 'application/octet-stream'],
    { parseAs: 'buffer', bodyLimit: deps.env.MAX_UPLOAD_BYTES + 1024 },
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
    if (sizeBytes > deps.env.MAX_UPLOAD_BYTES) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `File size exceeds limit of ${deps.env.MAX_UPLOAD_BYTES} bytes`,
      );
    }

    const objectKey = deps.storage.generateServerKey(userId, category, mimeType);
    const obj = await StoredObjectModel.create({
      userId,
      storageBackend: deps.storage.backendName,
      objectKey,
      category,
      declaredMimeType: mimeType,
      sizeBytes: BigInt(sizeBytes),
      scanStatus: 'PENDING_UPLOAD',
    });

    const uploadToken = signStorageToken(
      { objectId: obj._id.toString(), userId, op: 'upload' },
      deps.env.JWT_ACCESS_SECRET,
      300,
    );

    return reply.status(201).send({
      objectId: obj._id.toString(),
      uploadUrl: `/api/v1/storage/upload?token=${encodeURIComponent(uploadToken)}`,
      expiresInSeconds: 300,
    });
  });

  app.put('/api/v1/storage/upload', async (req, reply) => {
    const userId = await deps.requireAuth(req);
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
    if (buf.length > deps.env.MAX_UPLOAD_BYTES) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Uploaded payload exceeds maximum size');
    }

    const obj = await StoredObjectModel.findOne({ _id: claims.objectId, userId });
    if (!obj) {
      throw new AppError(404, 'NOT_FOUND', 'StoredObject record not found');
    }

    const detectedMime = detectMimeFromBytes(buf);
    if (!detectedMime || detectedMime !== (obj.declaredMimeType as AllowedMimeType)) {
      await StoredObjectModel.updateOne(
        { _id: obj._id, userId },
        { $set: { scanStatus: 'FAILED', scannedAt: new Date() } },
      );
      await deps.storage.deleteObject(obj.objectKey);
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Uploaded file content does not match declared MIME type',
      );
    }

    if (!(detectedMime in ALLOWED_UPLOAD_MIME_TYPES)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Unsupported MIME type');
    }

    const { sha256, sizeBytes } = await deps.storage.writeObject(obj.objectKey, buf);
    await StoredObjectModel.updateOne(
      { _id: obj._id, userId },
      {
        $set: {
          verifiedMimeType: detectedMime,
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

    const downloadToken = signStorageToken(
      { objectId: obj._id.toString(), userId, op: 'download' },
      deps.env.JWT_ACCESS_SECRET,
      300,
    );

    return reply.send({
      downloadUrl: `/api/v1/storage/download?token=${encodeURIComponent(downloadToken)}`,
      expiresInSeconds: 300,
    });
  });

  app.get('/api/v1/storage/download', async (req, reply: FastifyReply) => {
    const userId = await deps.requireAuth(req);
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
}

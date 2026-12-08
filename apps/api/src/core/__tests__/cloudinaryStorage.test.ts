import { v2 as cloudinary } from 'cloudinary';
import type { FastifyInstance } from 'fastify';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import { loadEnv, type AppEnv } from '../../config/env.js';
import { connectMongo, disconnectMongo } from '../../db/connect.js';
import { syncAllIndexes } from '../../models/registry.js';
import { StoredObjectModel } from '../../models/storedObject.model.js';
import { UserModel } from '../../models/user.model.js';
import { CloudinaryStorageProvider, type CloudinaryAdminClient } from '../cloudinaryStorage.js';
import type { RedisLike } from '../redis.js';
import { cleanupOrphanedStoredObjects } from '../storageCleanup.js';

const CLOUD_NAME = 'demo_cloud';
const API_KEY = '123456789012345';
const API_SECRET = 'super_secret_cloudinary_key_do_not_expose';

function makeCloudinaryEnv(overrides: Record<string, string> = {}): AppEnv {
  return loadEnv({
    NODE_ENV: 'test',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    MONGODB_URI: 'mongodb://localhost:27017/mylife_test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    OTP_HMAC_SECRET: 'b'.repeat(64),
    AUDIT_HMAC_SALT: 'c'.repeat(64),
    STORAGE_BACKEND: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: CLOUD_NAME,
    CLOUDINARY_API_KEY: API_KEY,
    CLOUDINARY_API_SECRET: API_SECRET,
    CLOUDINARY_MONTHLY_CREDIT_LIMIT: '25',
    CLOUDINARY_WARN_THRESHOLD_PCT: '80',
    MAX_UPLOAD_BYTES: '1048576',
    MAX_VIDEO_UPLOAD_BYTES: '10485760',
    ...overrides,
  });
}

describe('CloudinaryStorageProvider (ADR-009 Free Plan adapter)', () => {
  let replSet: MongoMemoryReplSet;
  let app: FastifyInstance;
  let userAId: string;
  let userBId: string;
  let mockedCreditsUsage = 2;

  const redisStore = new Map<string, string>();
  const mockRedis: RedisLike = {
    async ping() {
      return 'PONG';
    },
    async get(key) {
      return redisStore.get(key) ?? null;
    },
    async set(key, value) {
      redisStore.set(key, value);
      return 'OK';
    },
    async incr() {
      return 1;
    },
    async expire() {
      return 1;
    },
    async quit() {
      return 'OK';
    },
  };

  const mockAdmin: CloudinaryAdminClient = {
    usage: vi.fn(async () => ({ credits: { usage: mockedCreditsUsage } })),
    deleteResourcesByPrefix: vi.fn(async () => ({ deleted: { sample_id: 'deleted' } })),
    countResourcesByPrefix: vi.fn(async () => 1),
    destroyResource: vi.fn(async () => undefined),
  };

  const warnings: Array<{ creditsUsed: number; usagePct: number }> = [];

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await connectMongo(replSet.getUri('mylife_os'), false);
    await syncAllIndexes();

    const env = makeCloudinaryEnv();
    const provider = new CloudinaryStorageProvider({
      cloudName: CLOUD_NAME,
      apiKey: API_KEY,
      apiSecret: API_SECRET,
      monthlyCreditLimit: 25,
      warnThresholdPct: 80,
      redis: mockRedis,
      adminClient: mockAdmin,
      onQuotaWarning: (report) => warnings.push({ creditsUsed: report.creditsUsed, usagePct: report.usagePct }),
    });

    app = await buildApp({
      env,
      redis: mockRedis,
      storage: provider,
      verifyAccessToken: async (token) => ({ userId: token === 'tokenA' ? userAId : userBId }),
    });

    const userA = await UserModel.create({ email: 'cloud_a@test.local', fullName: 'Cloud User A' });
    const userB = await UserModel.create({ email: 'cloud_b@test.local', fullName: 'Cloud User B' });
    userAId = userA._id.toString();
    userBId = userB._id.toString();
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await disconnectMongo();
    if (replSet) await replSet.stop();
  });

  beforeEach(() => {
    redisStore.clear();
    warnings.length = 0;
    mockedCreditsUsage = 2;
    vi.clearAllMocks();
  });

  it('requires Cloudinary credentials when STORAGE_BACKEND=cloudinary', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'test',
        MONGODB_URI: 'mongodb://localhost:27017/mylife_test',
        REDIS_URL: 'redis://localhost:6379',
        JWT_ACCESS_SECRET: 'a'.repeat(64),
        OTP_HMAC_SECRET: 'b'.repeat(64),
        AUDIT_HMAC_SALT: 'c'.repeat(64),
        STORAGE_BACKEND: 'cloudinary',
      }),
    ).toThrow(/CLOUDINARY_CLOUD_NAME/);
  });

  it('signs authenticated/private upload params without leaking apiSecret', async () => {
    const avatarInit = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/webp', sizeBytes: 120_000 },
    });

    expect(avatarInit.statusCode).toBe(201);
    const avatarJson = avatarInit.json();
    expect(avatarJson.mode).toBe('cloudinary_direct');
    expect(avatarJson.uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);
    expect(avatarJson.fields.type).toBe('authenticated');
    expect(avatarJson.fields.allowed_formats).toBe('webp');
    expect(avatarJson.fields.public_id).toMatch(new RegExp(`^mylife_os/users/${userAId}/AVATAR/`));
    expect(JSON.stringify(avatarJson)).not.toContain(API_SECRET);

    const docInit = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'DOCUMENT_SCAN', mimeType: 'application/pdf', sizeBytes: 250_000 },
    });

    expect(docInit.statusCode).toBe(201);
    const docJson = docInit.json();
    expect(docJson.uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`);
    expect(docJson.fields.type).toBe('private');
    expect(docJson.fields.allowed_formats).toBe('pdf');
  });

  it('enforces image and video byte limits cleanly', async () => {
    const oversizedImg = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 2_000_000 },
    });
    expect(oversizedImg.statusCode).toBe(400);

    const validVideo = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'VIDEO_CLIP', mimeType: 'video/mp4', sizeBytes: 5_000_000 },
    });
    expect(validVideo.statusCode).toBe(201);
    expect(validVideo.json().uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`);
  });

  it('caches usage in Redis, warns at 80%, and blocks uploads at >=95% without billing upgrade', async () => {
    mockedCreditsUsage = 20; // 80% of 25
    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/png', sizeBytes: 1024 },
    });
    expect(first.statusCode).toBe(201);
    expect(warnings.length).toBe(1);
    expect(warnings[0]?.usagePct).toBe(80);
    expect(mockAdmin.usage).toHaveBeenCalledTimes(1);

    // Second call uses cached value in Redis (no second Admin API call)
    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/png', sizeBytes: 1024 },
    });
    expect(second.statusCode).toBe(201);
    expect(mockAdmin.usage).toHaveBeenCalledTimes(1);

    // Simulate quota hitting 96% (24/25)
    redisStore.clear();
    mockedCreditsUsage = 24;
    const throttled = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/png', sizeBytes: 1024 },
    });
    expect(throttled.statusCode).toBe(429);
    expect(throttled.json().error.code).toBe('RATE_LIMITED');
  });

  it('verifies confirm signatures, rejects spoofing/tampering, serves signed URLs, and deletes assets', async () => {
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'DOCUMENT_SCAN', mimeType: 'application/pdf', sizeBytes: 40_000 },
    });
    expect(initRes.statusCode).toBe(201);
    const { objectId, fields } = initRes.json() as {
      objectId: string;
      fields: { public_id: string };
    };

    // Pending object cannot be downloaded before confirm
    const pendingDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${objectId}/download-url`,
      headers: { authorization: 'Bearer tokenA' },
    });
    expect(pendingDownload.statusCode).toBe(403);

    // Forged signature must fail
    const badSig = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/confirm',
      headers: { authorization: 'Bearer tokenA' },
      payload: {
        objectId,
        publicId: fields.public_id,
        version: 1700000001,
        signature: 'deadbeef'.repeat(5),
        format: 'pdf',
        bytes: 40_000,
      },
    });
    expect(badSig.statusCode).toBe(401);

    // Path/publicId spoofing must fail
    const spoofedPath = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/confirm',
      headers: { authorization: 'Bearer tokenA' },
      payload: {
        objectId,
        publicId: `mylife_os/users/${userBId}/DOCUMENT_SCAN/evil`,
        version: 1700000001,
        signature: 'deadbeef'.repeat(5),
        format: 'pdf',
        bytes: 40_000,
      },
    });
    expect(spoofedPath.statusCode).toBe(403);

    // Valid Cloudinary response signature passes
    const version = 1700000002;
    const validSig = cloudinary.utils.api_sign_request(
      { public_id: fields.public_id, version },
      API_SECRET,
    );
    const confirmOk = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/confirm',
      headers: { authorization: 'Bearer tokenA' },
      payload: {
        objectId,
        publicId: fields.public_id,
        assetId: 'asset_abc123',
        version,
        signature: validSig,
        format: 'pdf',
        bytes: 40_000,
      },
    });
    expect(confirmOk.statusCode).toBe(200);
    expect(confirmOk.json().scanStatus).toBe('CLEAN');

    // Other user B is blocked (IDOR check -> 404)
    const userBDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${objectId}/download-url`,
      headers: { authorization: 'Bearer tokenB' },
    });
    expect(userBDownload.statusCode).toBe(404);

    // Owner A receives signed private download URL
    const ownerDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${objectId}/download-url`,
      headers: { authorization: 'Bearer tokenA' },
    });
    expect(ownerDownload.statusCode).toBe(200);
    const dlUrl = ownerDownload.json().downloadUrl as string;
    expect(dlUrl).toContain('https://');
    expect(dlUrl).toContain('signature=');

    // Owner A can delete asset cleanly
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/storage/objects/${objectId}`,
      headers: { authorization: 'Bearer tokenA' },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().deleted).toBe(true);
    expect(mockAdmin.destroyResource).toHaveBeenCalledWith(fields.public_id, {
      resource_type: 'raw',
      type: 'private',
    });

    // Deleted object returns 404 on download-url
    const afterDelDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${objectId}/download-url`,
      headers: { authorization: 'Bearer tokenA' },
    });
    expect(afterDelDownload.statusCode).toBe(404);
  });

  it('rejects oversized/mismatched confirm payloads and cleans them up on Cloudinary', async () => {
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer tokenA' },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 50_000 },
    });
    expect(initRes.statusCode).toBe(201);
    const { objectId, fields } = initRes.json() as {
      objectId: string;
      fields: { public_id: string };
    };

    const version = 1700000010;
    const validSig = cloudinary.utils.api_sign_request(
      { public_id: fields.public_id, version },
      API_SECRET,
    );

    const mismatchedFormat = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/confirm',
      headers: { authorization: 'Bearer tokenA' },
      payload: {
        objectId,
        publicId: fields.public_id,
        version,
        signature: validSig,
        format: 'png',
        bytes: 50_000,
      },
    });
    expect(mismatchedFormat.statusCode).toBe(400);
    expect(mockAdmin.destroyResource).toHaveBeenCalledWith(fields.public_id, {
      resource_type: 'image',
      type: 'authenticated',
    });

    const record = await StoredObjectModel.findOne({ _id: objectId, userId: userAId });
    expect(record?.scanStatus).toBe('FAILED');
  });

  it('cleans up abandoned PENDING_UPLOAD orphans and purges user prefix across resource types', async () => {
    const provider = new CloudinaryStorageProvider({
      cloudName: CLOUD_NAME,
      apiKey: API_KEY,
      apiSecret: API_SECRET,
      monthlyCreditLimit: 25,
      warnThresholdPct: 80,
      redis: mockRedis,
      adminClient: mockAdmin,
    });

    const staleKey = provider.generateServerKey(userAId, 'AVATAR', 'image/jpeg');
    const freshKey = provider.generateServerKey(userAId, 'AVATAR', 'image/jpeg');

    const staleObj = await StoredObjectModel.create({
      userId: userAId,
      storageBackend: 'CLOUDINARY',
      objectKey: staleKey,
      cloudinaryPublicId: staleKey,
      resourceType: 'IMAGE',
      deliveryType: 'AUTHENTICATED',
      category: 'AVATAR',
      declaredMimeType: 'image/jpeg',
      sizeBytes: 1234n,
      scanStatus: 'PENDING_UPLOAD',
    });
    // Backdate createdAt directly in collection so Mongoose timestamps doesn't overwrite it
    await StoredObjectModel.collection.updateOne(
      { _id: staleObj._id },
      { $set: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
    );

    const freshObj = await StoredObjectModel.create({
      userId: userAId,
      storageBackend: 'CLOUDINARY',
      objectKey: freshKey,
      cloudinaryPublicId: freshKey,
      resourceType: 'IMAGE',
      deliveryType: 'AUTHENTICATED',
      category: 'AVATAR',
      declaredMimeType: 'image/jpeg',
      sizeBytes: 1234n,
      scanStatus: 'PENDING_UPLOAD',
    });

    const cleanupRes = await cleanupOrphanedStoredObjects(provider, { maxAgeMs: 60 * 60 * 1000 });
    expect(cleanupRes.inspected).toBe(1);
    expect(cleanupRes.cleaned).toBe(1);
    expect(cleanupRes.failed).toBe(0);

    const staleAfter = await StoredObjectModel.findOne({ _id: staleObj._id, userId: userAId });
    expect(staleAfter?.scanStatus).toBe('FAILED');
    expect(staleAfter?.deletedAt).not.toBeNull();

    const freshAfter = await StoredObjectModel.findOne({ _id: freshObj._id, userId: userAId });
    expect(freshAfter?.scanStatus).toBe('PENDING_UPLOAD');
    expect(freshAfter?.deletedAt).toBeNull();

    const deletedCount = await provider.deleteUserPrefix(userAId);
    expect(deletedCount).toBe(6); // 3 resource_types x 2 delivery_types
    expect(mockAdmin.deleteResourcesByPrefix).toHaveBeenCalledTimes(6);

    const remainingCount = await provider.countUserPrefix(userAId);
    expect(remainingCount).toBe(6);
    expect(mockAdmin.countResourcesByPrefix).toHaveBeenCalledTimes(6);
  });
});

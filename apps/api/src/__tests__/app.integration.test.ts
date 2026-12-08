import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { loadEnv, type AppEnv } from '../config/env.js';
import type { RedisLike } from '../core/redis.js';
import { LocalFsStorageProvider } from '../core/storage.js';
import { connectMongo, disconnectMongo } from '../db/connect.js';
import { syncAllIndexes } from '../models/registry.js';
import { StoredObjectModel } from '../models/storedObject.model.js';
import { UserModel } from '../models/user.model.js';

function makeTestEnv(storageDir: string): AppEnv {
  return loadEnv({
    NODE_ENV: 'test',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    MONGODB_URI: 'mongodb://localhost:27017/mylife_test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    OTP_HMAC_SECRET: 'b'.repeat(64),
    AUDIT_HMAC_SALT: 'c'.repeat(64),
    STORAGE_BACKEND: 'local',
    LOCAL_STORAGE_DIR: storageDir,
    MAX_UPLOAD_BYTES: '1048576',
  });
}

describe('Fastify API foundation & LocalFsStorageProvider (F0.4)', () => {
  let replSet: MongoMemoryReplSet;
  let tmpStorage: string;
  let redisHealthy = true;
  let app: FastifyInstance;
  let userAId: string;
  let userBId: string;

  const mockRedis: RedisLike = {
    async ping() {
      if (!redisHealthy) throw new Error('Redis unavailable');
      return 'PONG';
    },
    async get() {
      return null;
    },
    async set() {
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

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await connectMongo(replSet.getUri('mylife_os'), false);
    await syncAllIndexes();

    tmpStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'mylife-storage-'));
    const env = makeTestEnv(tmpStorage);
    const storage = new LocalFsStorageProvider(tmpStorage, env.JWT_ACCESS_SECRET);

    const userA = await UserModel.create({ email: 'a@test.local', fullName: 'User A' });
    const userB = await UserModel.create({ email: 'b@test.local', fullName: 'User B' });
    userAId = userA._id.toString();
    userBId = userB._id.toString();

    app = await buildApp({
      env,
      redis: mockRedis,
      storage,
      verifyAccessToken: async (token) => {
        if (token === 'token-a') return { userId: userAId };
        if (token === 'token-b') return { userId: userBId };
        throw new Error('bad token');
      },
    });
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await disconnectMongo();
    if (replSet) await replSet.stop();
    if (tmpStorage) await fs.rm(tmpStorage, { recursive: true, force: true });
  });

  it('fails fast on missing or weak environment secrets', () => {
    expect(() => loadEnv({ MONGODB_URI: 'mongodb://x', JWT_ACCESS_SECRET: 'short' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('serves /health/live and /health/ready accurately', async () => {
    const live = await app.inject({ method: 'GET', url: '/health/live' });
    expect(live.statusCode).toBe(200);
    expect(live.json()).toEqual({ status: 'ok' });

    redisHealthy = true;
    const ready = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(ready.statusCode).toBe(200);
    expect(ready.json().status).toBe('ready');

    redisHealthy = false;
    const degraded = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(degraded.statusCode).toBe(503);
    expect(degraded.json().status).toBe('degraded');
    redisHealthy = true;
  });

  it('returns standardized error envelope on unknown routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist' });
    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toMatch(/^req_/);
  });

  it('rejects oversized uploads and spoofed magic bytes, and gates downloads cleanly', async () => {
    // 1. Oversized init rejected
    const tooBig = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer token-a' },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 5_000_000 },
    });
    expect(tooBig.statusCode).toBe(400);

    // 2. Spoofed PNG uploaded as JPEG fails magic-byte verification
    const spoofInit = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer token-a' },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 16 },
    });
    expect(spoofInit.statusCode).toBe(201);
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const spoofUpload = await app.inject({
      method: 'PUT',
      url: spoofInit.json().uploadUrl,
      headers: { authorization: 'Bearer token-a', 'content-type': 'image/jpeg' },
      payload: pngBytes,
    });
    expect(spoofUpload.statusCode).toBe(400);

    // Download blocked when scanStatus !== CLEAN
    const blockedDownload = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${spoofInit.json().objectId}/download-url`,
      headers: { authorization: 'Bearer token-a' },
    });
    expect(blockedDownload.statusCode).toBe(403);

    // 3. Valid JPEG upload succeeds and becomes CLEAN
    const validInit = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: 'Bearer token-a' },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 10 },
    });
    expect(validInit.statusCode).toBe(201);
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const validUpload = await app.inject({
      method: 'PUT',
      url: validInit.json().uploadUrl,
      headers: { authorization: 'Bearer token-a', 'content-type': 'image/jpeg' },
      payload: jpegBytes,
    });
    expect(validUpload.statusCode).toBe(200);
    expect(validUpload.json().scanStatus).toBe('CLEAN');

    // Cross-user access blocked for User B
    const crossUserUrl = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${validInit.json().objectId}/download-url`,
      headers: { authorization: 'Bearer token-b' },
    });
    expect(crossUserUrl.statusCode).toBe(404);

    // User A gets authorized download URL and bytes
    const dlUrlRes = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/objects/${validInit.json().objectId}/download-url`,
      headers: { authorization: 'Bearer token-a' },
    });
    expect(dlUrlRes.statusCode).toBe(200);

    const dlBytesRes = await app.inject({
      method: 'GET',
      url: dlUrlRes.json().downloadUrl,
      headers: { authorization: 'Bearer token-a' },
    });
    expect(dlBytesRes.statusCode).toBe(200);
    expect(dlBytesRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(dlBytesRes.rawPayload, jpegBytes)).toBe(0);

    // Verify StoredObject key is strictly under users/<userAId>/
    const stored = await StoredObjectModel.findOne({ _id: validInit.json().objectId, userId: userAId });
    expect(stored?.objectKey.startsWith(`users/${userAId}/AVATAR/`)).toBe(true);
  });
});

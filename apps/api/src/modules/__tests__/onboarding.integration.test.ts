import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../app.js';
import { loadEnv, type AppEnv } from '../../config/env.js';
import type { RedisLike } from '../../core/redis.js';
import { LocalFsStorageProvider } from '../../core/storage.js';
import { computeNextScheduledUtc } from '../../core/timezone.js';
import { connectMongo, disconnectMongo } from '../../db/connect.js';
import { syncAllIndexes } from '../../models/registry.js';

describe('Onboarding & UserPreferences API (F0.6)', () => {
  let replSet: MongoMemoryReplSet;
  let tmpStorage: string;
  let app: FastifyInstance;

  const mockRedis: RedisLike = {
    async ping() {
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

    tmpStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'mylife-onboard-'));
    const env: AppEnv = loadEnv({
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://localhost:27017/mylife_test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'k'.repeat(64),
      OTP_HMAC_SECRET: 'l'.repeat(64),
      AUDIT_HMAC_SALT: 'm'.repeat(64),
      LOCAL_STORAGE_DIR: tmpStorage,
    });

    app = await buildApp({
      env,
      redis: mockRedis,
      storage: new LocalFsStorageProvider(tmpStorage, env.JWT_ACCESS_SECRET),
    });
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await disconnectMongo();
    if (replSet) await replSet.stop();
    if (tmpStorage) await fs.rm(tmpStorage, { recursive: true, force: true });
  });

  it('computes timezone-accurate future UTC schedules for Asia/Kolkata', () => {
    // 00:30Z == 06:00 IST -> 07:00 IST today is 01:30Z
    const before7amIst = new Date('2026-12-08T00:30:00.000Z');
    const next1 = computeNextScheduledUtc('07:00', 'Asia/Kolkata', before7amIst);
    expect(next1.toISOString()).toBe('2026-12-08T01:30:00.000Z');

    // 02:00Z == 07:30 IST -> 07:00 IST next is tomorrow 01:30Z
    const after7amIst = new Date('2026-12-08T02:00:00.000Z');
    const next2 = computeNextScheduledUtc('07:00', 'Asia/Kolkata', after7amIst);
    expect(next2.toISOString()).toBe('2026-12-09T01:30:00.000Z');
  });

  it('completes full onboarding flow, formats BigInt savings, and blocks cross-tenant avatar spoofing', async () => {
    const signupA = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: { email: 'usera@example.com', password: 'Password123', fullName: 'User A' },
    });
    const tokenA = signupA.json().accessToken as string;

    const signupB = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: { email: 'userb@example.com', password: 'Password123', fullName: 'User B' },
    });
    const tokenB = signupB.json().accessToken as string;

    // Profile
    const profRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/onboarding/profile',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { fullName: 'Arjun Kumar', ianaTimezone: 'Asia/Kolkata', currency: 'INR' },
    });
    expect(profRes.statusCode).toBe(200);

    // Upload avatar for User A
    const initA = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 10 },
    });
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    await app.inject({
      method: 'PUT',
      url: initA.json().uploadUrl,
      headers: { authorization: `Bearer ${tokenA}`, 'content-type': 'image/jpeg' },
      payload: jpegBytes,
    });
    const avatarObjectId = initA.json().objectId as string;

    // User B tries to attach User A's avatar -> blocked (404)
    const spoofAvatar = await app.inject({
      method: 'PUT',
      url: '/api/v1/onboarding/avatar',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { objectId: avatarObjectId },
    });
    expect(spoofAvatar.statusCode).toBe(404);

    // User A attaches own avatar
    const okAvatar = await app.inject({
      method: 'PUT',
      url: '/api/v1/onboarding/avatar',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { objectId: avatarObjectId },
    });
    expect(okAvatar.statusCode).toBe(200);

    // Routine, priorities, goals, privacy, complete
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/v1/onboarding/routine',
          headers: { authorization: `Bearer ${tokenA}` },
          payload: {
            wakeTimeLocal: '06:30',
            sleepTimeLocal: '22:30',
            morningBriefTimeLocal: '07:00',
            nightReviewTimeLocal: '22:00',
            sleepTargetMinutes: 420,
            stepsTarget: 9000,
          },
        })
      ).statusCode,
    ).toBe(200);

    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/v1/onboarding/priorities',
          headers: { authorization: `Bearer ${tokenA}` },
          payload: { priorities: ['RELATIONSHIPS', 'CAREER', 'FINANCE'] },
        })
      ).statusCode,
    ).toBe(200);

    const goalsRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/onboarding/goals',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        monthlySavingsTargetDecimal: '10000.00',
        starterHabits: [{ title: 'Daily DSA', skillCategory: 'DSA', targetMinutes: 60 }],
      },
    });
    expect(goalsRes.statusCode).toBe(200);
    expect(goalsRes.json().monthlySavingsTarget).toEqual({
      amountMinor: '1000000',
      amountDecimal: '10000.00',
      currency: 'INR',
    });

    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/v1/onboarding/privacy',
          headers: { authorization: `Bearer ${tokenA}` },
          payload: {
            aiAllowEmail: true,
            aiAllowFinance: false,
            aiAllowHealth: false,
            aiTone: 'COACHING',
          },
        })
      ).statusCode,
    ).toBe(200);

    const completeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/onboarding/complete',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(completeRes.statusCode).toBe(200);

    // Fetch /me
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(meRes.statusCode).toBe(200);
    const me = meRes.json();
    expect(me.user.onboardingCompleted).toBe(true);
    expect(me.user.avatarDownloadUrl).toContain('/api/v1/storage/download?token=');
    expect(me.preferences.monthlySavingsTarget.amountDecimal).toBe('10000.00');
    expect(me.preferences.aiAllowFinance).toBe(false);
  });
});

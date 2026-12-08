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
import { connectMongo, disconnectMongo } from '../../db/connect.js';
import { AuditLogModel } from '../../models/auditLog.model.js';
import { syncAllIndexes } from '../../models/registry.js';

describe('Authentication & secure sessions (F0.5)', () => {
  let replSet: MongoMemoryReplSet;
  let tmpStorage: string;
  let app: FastifyInstance;
  const capturedOtps: Array<{ email: string; purpose: string; code: string }> = [];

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

    tmpStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'mylife-auth-'));
    const env: AppEnv = loadEnv({
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://localhost:27017/mylife_test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'x'.repeat(64),
      OTP_HMAC_SECRET: 'y'.repeat(64),
      AUDIT_HMAC_SALT: 'z'.repeat(64),
      LOCAL_STORAGE_DIR: tmpStorage,
      GOOGLE_CLIENT_ID: 'test-client-id',
    });

    app = await buildApp({
      env,
      redis: mockRedis,
      storage: new LocalFsStorageProvider(tmpStorage),
      deliverOtp: async (payload) => {
        capturedOtps.push(payload);
      },
      verifyGoogleToken: async (idToken) => {
        if (idToken === 'valid-google-token') {
          return {
            sub: 'google-sub-123',
            email: 'guser@example.com',
            fullName: 'Google User',
            emailVerified: true,
          };
        }
        throw new Error('Invalid Google token');
      },
    });
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await disconnectMongo();
    if (replSet) await replSet.stop();
    if (tmpStorage) await fs.rm(tmpStorage, { recursive: true, force: true });
  });

  it('runs signup -> OTP verify -> login -> refresh rotation -> reuse detection -> logout', async () => {
    const signup = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: {
        email: 'arjun@example.com',
        password: 'Password123',
        fullName: 'Arjun Dev',
        ianaTimezone: 'Asia/Kolkata',
        currency: 'INR',
      },
    });
    expect(signup.statusCode).toBe(201);
    const signupBody = signup.json();
    expect(signupBody.user.emailVerified).toBe(false);
    expect(signupBody.accessToken).toBeTruthy();

    // Real signed JWT unlocks protected routes
    const storageInit = await app.inject({
      method: 'POST',
      url: '/api/v1/storage/upload-init',
      headers: { authorization: `Bearer ${signupBody.accessToken}` },
      payload: { category: 'AVATAR', mimeType: 'image/jpeg', sizeBytes: 512 },
    });
    expect(storageInit.statusCode).toBe(201);

    const otp = capturedOtps.find((o) => o.email === 'arjun@example.com' && o.purpose === 'VERIFY_EMAIL');
    expect(otp?.code).toMatch(/^\d{6}$/);

    const verify = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { email: 'arjun@example.com', purpose: 'VERIFY_EMAIL', code: otp!.code },
    });
    expect(verify.statusCode).toBe(200);

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'arjun@example.com', password: 'Password123', deviceName: 'Pixel 8' },
    });
    expect(login.statusCode).toBe(200);
    const t1 = login.json().refreshToken as string;
    const userId = login.json().user.id as string;
    expect(login.json().user.emailVerified).toBe(true);

    // Rotate T1 -> T2
    const refresh1 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t1 },
    });
    expect(refresh1.statusCode).toBe(200);
    const t2 = refresh1.json().refreshToken as string;
    expect(t2).not.toBe(t1);

    // Replaying T1 triggers family revocation!
    const replayT1 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t1 },
    });
    expect(replayT1.statusCode).toBe(401);

    // T2 is now also revoked because family was invalidated
    const useT2AfterReuse = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t2 },
    });
    expect(useT2AfterReuse.statusCode).toBe(401);

    const reuseAudit = await AuditLogModel.findOne({
      userId,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
    });
    expect(reuseAudit).not.toBeNull();
  });

  it('locks OTP after 5 failed attempts and revokes sessions on password reset', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: {
        email: 'otp@example.com',
        password: 'Password123',
        fullName: 'OTP User',
      },
    });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'otp@example.com', password: 'Password123' },
    });
    const activeRefresh = login.json().refreshToken as string;

    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'otp@example.com' },
    });
    const resetOtp = capturedOtps.find((o) => o.email === 'otp@example.com' && o.purpose === 'RESET_PASSWORD');
    expect(resetOtp).toBeDefined();

    // 5 wrong attempts
    for (let i = 0; i < 5; i += 1) {
      const bad = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/verify-otp',
        payload: {
          email: 'otp@example.com',
          purpose: 'RESET_PASSWORD',
          code: '000000' === resetOtp!.code ? '999999' : '000000',
          newPassword: 'NewPassword123',
        },
      });
      expect(bad.statusCode).toBe(400);
    }

    // 6th attempt even with correct OTP is rejected (429)
    const locked = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        email: 'otp@example.com',
        purpose: 'RESET_PASSWORD',
        code: resetOtp!.code,
        newPassword: 'NewPassword123',
      },
    });
    expect(locked.statusCode).toBe(429);

    // Request fresh OTP, reset password, and verify old refresh token is revoked
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'otp@example.com' },
    });
    const freshOtp = capturedOtps[capturedOtps.length - 1]!;
    const resetOk = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        email: 'otp@example.com',
        purpose: 'RESET_PASSWORD',
        code: freshOtp.code,
        newPassword: 'NewPassword123',
      },
    });
    expect(resetOk.statusCode).toBe(200);

    const oldSessionAfterReset = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: activeRefresh },
    });
    expect(oldSessionAfterReset.statusCode).toBe(401);
  });

  it('supports Google PKCE idToken sign-in and Expo push device registration', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/google',
      payload: { idToken: 'valid-google-token', ianaTimezone: 'Asia/Kolkata' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.emailVerified).toBe(true);

    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/devices/register',
      headers: { authorization: `Bearer ${res.json().accessToken}` },
      payload: {
        expoPushToken: 'ExponentPushToken[test1234567890]',
        platform: 'ANDROID',
        appVersion: '0.1.0',
        ianaTimezone: 'Asia/Kolkata',
      },
    });
    expect(reg.statusCode).toBe(200);
    expect(reg.json()).toEqual({ registered: true });
  });
});

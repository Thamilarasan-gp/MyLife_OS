import crypto from 'node:crypto';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { loadEnv, type AppEnv } from './config/env.js';
import {
  createGoogleIdTokenVerifier,
  verifyAccessJwt,
  type GoogleIdTokenVerifier,
} from './core/authCrypto.js';
import { AppError } from './core/errors.js';
import { CloudinaryStorageProvider } from './core/cloudinaryStorage.js';
import { createRedisClient, pingRedis, type RedisLike } from './core/redis.js';
import { LocalFsStorageProvider, type StorageProvider } from './core/storage.js';
import { pingMongo } from './db/connect.js';
import { registerAuthRoutes, type OtpDeliveryFn } from './modules/auth.routes.js';
import { registerOnboardingRoutes } from './modules/onboarding.routes.js';
import { registerStorageRoutes } from './modules/storage.routes.js';

export interface BuildAppOptions {
  env?: AppEnv;
  redis?: RedisLike;
  storage?: StorageProvider;
  verifyAccessToken?: (token: string) => Promise<{ userId: string }>;
  verifyGoogleToken?: GoogleIdTokenVerifier;
  deliverOtp?: OtpDeliveryFn;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const redis = options.redis ?? createRedisClient(env.REDIS_URL);
  const ownsRedis = !options.redis;
  const storage =
    options.storage ??
    (env.STORAGE_BACKEND === 'cloudinary'
      ? new CloudinaryStorageProvider({
          cloudName: env.CLOUDINARY_CLOUD_NAME!,
          apiKey: env.CLOUDINARY_API_KEY!,
          apiSecret: env.CLOUDINARY_API_SECRET!,
          monthlyCreditLimit: env.CLOUDINARY_MONTHLY_CREDIT_LIMIT,
          warnThresholdPct: env.CLOUDINARY_WARN_THRESHOLD_PCT,
          redis,
        })
      : new LocalFsStorageProvider(env.LOCAL_STORAGE_DIR, env.JWT_ACCESS_SECRET));

  const app = Fastify({
    genReqId: () => `req_${crypto.randomUUID().replace(/-/g, '')}`,
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.NODE_ENV === 'production' ? 'info' : 'debug',
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                '*.password',
                '*.otp',
                '*.code',
                '*.accessToken',
                '*.refreshToken',
                '*.idToken',
                '*.amountMinor',
              ],
              censor: '[REDACTED]',
            },
          },
  });

  await app.register(helmet, { global: true });
  await app.register(cors, { origin: env.NODE_ENV === 'production' ? false : true });
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
    errorResponseBuilder: (req, context) => ({
      error: {
        code: 'RATE_LIMITED',
        message: `Rate limit exceeded. Retry in ${Math.ceil(context.ttl / 1000)}s`,
        requestId: req.id,
      },
    }),
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          requestId: req.id,
        },
      });
    }

    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: { issues: err.issues },
          requestId: req.id,
        },
      });
    }

    const mongoErr = err as { code?: number; name?: string; statusCode?: number };
    if (mongoErr.code === 11000) {
      return reply.status(409).send({
        error: {
          code: 'CONFLICT',
          message: 'Resource already exists',
          requestId: req.id,
        },
      });
    }

    if (mongoErr.statusCode && mongoErr.statusCode >= 400 && mongoErr.statusCode < 500) {
      return reply.status(mongoErr.statusCode).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: err instanceof Error ? err.message : 'Invalid request',
          requestId: req.id,
        },
      });
    }

    req.log.error({ err }, 'Unhandled API error');
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        requestId: req.id,
      },
    });
  });

  app.setNotFoundHandler((req, reply) => {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.url} not found`,
        requestId: req.id,
      },
    });
  });

  app.get('/health/live', async () => ({ status: 'ok' }));

  app.get('/health/ready', async (_req, reply) => {
    const [mongoOk, redisOk] = await Promise.all([pingMongo(), pingRedis(redis)]);
    if (!mongoOk || !redisOk) {
      return reply.status(503).send({
        status: 'degraded',
        checks: { mongodb: mongoOk, redis: redisOk },
      });
    }
    return reply.status(200).send({
      status: 'ready',
      checks: { mongodb: true, redis: true },
    });
  });

  const verifyAccessToken =
    options.verifyAccessToken ?? ((token: string) => verifyAccessJwt(token, env.JWT_ACCESS_SECRET));
  const verifyGoogleToken = options.verifyGoogleToken ?? createGoogleIdTokenVerifier(env);
  const deliverOtp: OtpDeliveryFn =
    options.deliverOtp ??
    (async ({ email, purpose }) => {
      // Never log raw OTP codes; in dev/test integrate local mailer or test spy
      app.log.info({ email, purpose }, 'OTP challenge dispatched');
    });

  const requireAuth = async (req: FastifyRequest): Promise<string> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing Bearer token');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const { userId } = await verifyAccessToken(token);
    req.authUserId = userId;
    return userId;
  };

  registerAuthRoutes(app, { env, requireAuth, verifyGoogleToken, deliverOtp });
  registerOnboardingRoutes(app, { env, storage, requireAuth });
  registerStorageRoutes(app, { env, storage, requireAuth });

  if (ownsRedis) {
    app.addHook('onClose', async () => {
      await redis.quit().catch(() => undefined);
    });
  }

  return app;
}

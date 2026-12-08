import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_HOST: z.string().min(1).default('0.0.0.0'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    OTP_HMAC_SECRET: z.string().min(32, 'OTP_HMAC_SECRET must be at least 32 characters'),
    AUDIT_HMAC_SALT: z.string().min(32, 'AUDIT_HMAC_SALT must be at least 32 characters'),
    KEK_KEY_V1: z.string().min(16).optional(),
    STORAGE_BACKEND: z.enum(['local', 'cloudinary']).default('local'),
    LOCAL_STORAGE_DIR: z.string().min(1).default('../../storage'),
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(25 * 1024 * 1024)
      .default(10 * 1024 * 1024),
    MAX_VIDEO_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(100 * 1024 * 1024)
      .default(100 * 1024 * 1024),
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
    CLOUDINARY_MONTHLY_CREDIT_LIMIT: z.coerce.number().positive().default(25),
    CLOUDINARY_WARN_THRESHOLD_PCT: z.coerce.number().min(10).max(99).default(80),
    GOOGLE_CLIENT_ID: z.string().optional(),
    AI_PROVIDER: z.enum(['gemini']).default('gemini'),
    AI_API_KEY: z.string().optional(),
    AI_DAILY_QUOTA_LIMIT: z.coerce.number().int().positive().default(100),
  })
  .superRefine((data, ctx) => {
    if (data.STORAGE_BACKEND === 'cloudinary') {
      if (!data.CLOUDINARY_CLOUD_NAME) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_CLOUD_NAME'],
          message: 'Required when STORAGE_BACKEND=cloudinary',
        });
      }
      if (!data.CLOUDINARY_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_API_KEY'],
          message: 'Required when STORAGE_BACKEND=cloudinary',
        });
      }
      if (!data.CLOUDINARY_API_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_API_SECRET'],
          message: 'Required when STORAGE_BACKEND=cloudinary',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}

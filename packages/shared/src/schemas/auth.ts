import { z } from 'zod';
import { supportedCurrencySchema } from '../money/currency.js';
import { ianaTimezoneSchema } from './common.js';

export const OTP_PURPOSES = [
  'VERIFY_EMAIL',
  'RESET_PASSWORD',
  'STEP_UP_DELETE',
  'STEP_UP_EXPORT',
] as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export const signUpSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  fullName: z.string().trim().min(2).max(100),
  ianaTimezone: ianaTimezoneSchema.default('UTC'),
  currency: supportedCurrencySchema.default('INR'),
});

export const logInSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
  deviceName: z.string().trim().min(1).max(100).default('Android Device'),
});

export const googleSignInSchema = z.object({
  idToken: z.string().min(10),
  deviceName: z.string().trim().min(1).max(100).default('Android Device'),
  ianaTimezone: ianaTimezoneSchema.optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  purpose: z.enum(OTP_PURPOSES),
  code: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  newPassword: signUpSchema.shape.password.optional(),
});

export const refreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(20),
});

export const registerDeviceSchema = z.object({
  expoPushToken: z.string().min(10).max(512),
  platform: z.enum(['IOS', 'ANDROID']),
  appVersion: z.string().trim().min(1).max(40),
  ianaTimezone: ianaTimezoneSchema,
});

export const authTokensResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    fullName: z.string(),
    ianaTimezone: z.string(),
    currency: supportedCurrencySchema,
    emailVerified: z.boolean(),
    onboardingCompleted: z.boolean(),
  }),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LogInInput = z.infer<typeof logInSchema>;
export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
export type AuthTokensResponse = z.infer<typeof authTokensResponseSchema>;

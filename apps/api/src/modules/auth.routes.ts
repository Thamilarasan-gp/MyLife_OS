import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import mongoose from 'mongoose';
import {
  forgotPasswordSchema,
  googleSignInSchema,
  logInSchema,
  refreshTokenRequestSchema,
  registerDeviceSchema,
  signUpSchema,
  verifyOtpSchema,
  type AuthTokensResponse,
  type SupportedCurrency,
} from '@mylife/shared';
import type { AppEnv } from '../config/env.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_DAYS,
  generateOpaqueRefreshToken,
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  sha256Hex,
  signAccessJwt,
  verifyPassword,
  type GoogleIdTokenVerifier,
} from '../core/authCrypto.js';
import { AppError } from '../core/errors.js';
import { AuditLogModel } from '../models/auditLog.model.js';
import { OtpVerificationModel, type OtpPurpose } from '../models/otpVerification.model.js';
import { RefreshTokenModel } from '../models/refreshToken.model.js';
import { UserModel, type IUser } from '../models/user.model.js';
import { UserDeviceModel } from '../models/userDevice.model.js';
import { UserPreferencesModel } from '../models/userPreferences.model.js';

export type OtpDeliveryFn = (payload: {
  email: string;
  purpose: OtpPurpose;
  code: string;
}) => Promise<void>;

function buildUserDto(user: IUser): AuthTokensResponse['user'] {
  return {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    ianaTimezone: user.ianaTimezone,
    currency: user.currency as SupportedCurrency,
    emailVerified: Boolean(user.emailVerifiedAt),
    onboardingCompleted: Boolean(user.onboardingCompletedAt),
  };
}

async function issueSessionTokens(
  user: IUser,
  deviceName: string,
  env: AppEnv,
  familyId = crypto.randomUUID(),
): Promise<AuthTokensResponse> {
  const accessToken = await signAccessJwt(user._id.toString(), env.JWT_ACCESS_SECRET);
  const refreshToken = generateOpaqueRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshTokenModel.create({
    userId: user._id,
    familyId,
    tokenHash: sha256Hex(refreshToken),
    deviceName,
    expiresAt,
  });

  return {
    accessToken,
    refreshToken,
    expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    user: buildUserDto(user),
  };
}

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    env: AppEnv;
    requireAuth: (req: FastifyRequest) => Promise<string>;
    verifyGoogleToken: GoogleIdTokenVerifier;
    deliverOtp: OtpDeliveryFn;
  },
): void {
  const sendOtpChallenge = async (
    email: string,
    purpose: OtpPurpose,
    userId: mongoose.Types.ObjectId | null,
  ) => {
    const code = generateOtpCode();
    const codeHash = hashOtpCode(email, purpose, code, deps.env.OTP_HMAC_SECRET);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await OtpVerificationModel.create({
      userId,
      email,
      purpose,
      codeHash,
      expiresAt,
      attempts: 0,
      maxAttempts: 5,
    });
    await deps.deliverOtp({ email, purpose, code });
  };

  app.post(
    '/api/v1/auth/signup',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = signUpSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid signup payload', {
          issues: parsed.error.issues,
        });
      }
      const { email, password, fullName, ianaTimezone, currency } = parsed.data;
      const existing = await UserModel.findOne({ email });
      if (existing) {
        throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
      }

      const passwordHash = await hashPassword(password);
      let createdUser!: IUser;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const [u] = await UserModel.create(
            [
              {
                email,
                passwordHash,
                fullName,
                ianaTimezone,
                currency,
              },
            ],
            { session },
          );
          if (!u) throw new Error('Failed to create user');
          createdUser = u;
          await UserPreferencesModel.create([{ userId: u._id }], { session });
          await AuditLogModel.create(
            [
              {
                userId: u._id,
                actor: 'USER',
                action: 'AUTH_SIGNUP',
                entityType: 'User',
                entityId: u._id.toString(),
              },
            ],
            { session },
          );
        });
      } finally {
        await session.endSession();
      }

      await sendOtpChallenge(email, 'VERIFY_EMAIL', createdUser._id);
      const tokens = await issueSessionTokens(createdUser, 'Primary Device', deps.env);
      return reply.status(201).send(tokens);
    },
  );

  app.post(
    '/api/v1/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = logInSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid login payload', {
          issues: parsed.error.issues,
        });
      }
      const { email, password, deviceName } = parsed.data;
      const user = await UserModel.findOne({ email });
      if (!user || !user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
      }

      const tokens = await issueSessionTokens(user, deviceName, deps.env);
      return reply.status(200).send(tokens);
    },
  );

  app.post(
    '/api/v1/auth/google',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = googleSignInSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid Google Sign-In payload', {
          issues: parsed.error.issues,
        });
      }

      const identity = await deps.verifyGoogleToken(parsed.data.idToken);
      let user = await UserModel.findOne({
        $or: [{ googleSubject: identity.sub }, { email: identity.email }],
      });

      if (!user) {
        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            const [created] = await UserModel.create(
              [
                {
                  email: identity.email,
                  googleSubject: identity.sub,
                  fullName: identity.fullName,
                  ianaTimezone: parsed.data.ianaTimezone ?? 'UTC',
                  emailVerifiedAt: new Date(),
                },
              ],
              { session },
            );
            if (!created) throw new Error('Failed to create Google user');
            user = created;
            await UserPreferencesModel.create([{ userId: created._id }], { session });
          });
        } finally {
          await session.endSession();
        }
      } else if (!user.googleSubject || !user.emailVerifiedAt) {
        user.googleSubject = user.googleSubject ?? identity.sub;
        user.emailVerifiedAt = user.emailVerifiedAt ?? new Date();
        await user.save();
      }

      if (!user) {
        throw new AppError(500, 'INTERNAL_ERROR', 'Unable to resolve user');
      }
      const tokens = await issueSessionTokens(user, parsed.data.deviceName, deps.env);
      return reply.status(200).send(tokens);
    },
  );

  app.post(
    '/api/v1/auth/refresh',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = refreshTokenRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid refresh payload');
      }

      const tokenHash = sha256Hex(parsed.data.refreshToken);
      const existing = await RefreshTokenModel.findOne(
        { tokenHash },
        null,
        { bypassTenantCheck: true },
      );

      if (!existing) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid refresh token');
      }

      // Reuse detection: if an already-revoked token is replayed, revoke the entire token family
      if (existing.revokedAt) {
        await RefreshTokenModel.updateMany(
          { userId: existing.userId, familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
        await AuditLogModel.create({
          userId: existing.userId,
          actor: 'SYSTEM',
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          entityType: 'RefreshToken',
          entityId: existing._id.toString(),
        });
        throw new AppError(401, 'UNAUTHORIZED', 'Session invalidated due to token reuse');
      }

      if (existing.expiresAt <= new Date()) {
        throw new AppError(401, 'UNAUTHORIZED', 'Refresh token expired');
      }

      const user = await UserModel.findById(existing.userId);
      if (!user) {
        throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
      }

      const newRefreshToken = generateOpaqueRefreshToken();
      const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const [created] = await RefreshTokenModel.create(
            [
              {
                userId: existing.userId,
                familyId: existing.familyId,
                tokenHash: sha256Hex(newRefreshToken),
                deviceName: existing.deviceName,
                expiresAt: newExpiresAt,
              },
            ],
            { session },
          );
          const updated = await RefreshTokenModel.findOneAndUpdate(
            { _id: existing._id, userId: existing.userId, revokedAt: null },
            { $set: { revokedAt: new Date(), replacedById: created?._id ?? null } },
            { session, new: true },
          );
          if (!updated) {
            throw new AppError(401, 'UNAUTHORIZED', 'Refresh token already rotated');
          }
        });
      } finally {
        await session.endSession();
      }

      const accessToken = await signAccessJwt(user._id.toString(), deps.env.JWT_ACCESS_SECRET);
      return reply.status(200).send({
        accessToken,
        refreshToken: newRefreshToken,
        expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
        user: buildUserDto(user),
      });
    },
  );

  app.post('/api/v1/auth/logout', async (req, reply) => {
    const parsed = refreshTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid logout payload');
    }
    const tokenHash = sha256Hex(parsed.data.refreshToken);
    await RefreshTokenModel.updateOne(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    ).setOptions({ bypassTenantCheck: true });
    return reply.status(200).send({ success: true });
  });

  app.post(
    '/api/v1/auth/forgot-password',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid email address');
      }
      const user = await UserModel.findOne({ email: parsed.data.email });
      if (user) {
        await sendOtpChallenge(user.email, 'RESET_PASSWORD', user._id);
      }
      // Uniform response prevents email enumeration
      return reply.status(200).send({
        message: 'If an account exists for that email, a verification code has been sent.',
      });
    },
  );

  app.post(
    '/api/v1/auth/verify-otp',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const parsed = verifyOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid OTP payload', {
          issues: parsed.error.issues,
        });
      }
      const { email, purpose, code, newPassword } = parsed.data;
      if (purpose === 'RESET_PASSWORD' && !newPassword) {
        throw new AppError(400, 'VALIDATION_ERROR', 'newPassword is required for password reset');
      }

      const challenge = await OtpVerificationModel.findOne({
        email,
        purpose,
        consumedAt: null,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 });

      if (!challenge) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid or expired verification code');
      }
      if (challenge.attempts >= challenge.maxAttempts) {
        throw new AppError(429, 'RATE_LIMITED', 'Maximum OTP verification attempts exceeded');
      }

      const candidateHash = hashOtpCode(email, purpose, code, deps.env.OTP_HMAC_SECRET);
      const a = Buffer.from(candidateHash, 'hex');
      const b = Buffer.from(challenge.codeHash, 'hex');
      const match = a.length === b.length && crypto.timingSafeEqual(a, b);

      if (!match) {
        await OtpVerificationModel.updateOne(
          { _id: challenge._id },
          { $inc: { attempts: 1 } },
        );
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid or expired verification code');
      }

      await OtpVerificationModel.updateOne(
        { _id: challenge._id },
        { $set: { consumedAt: new Date() } },
      );

      if (purpose === 'VERIFY_EMAIL') {
        await UserModel.updateOne(
          { email },
          { $set: { emailVerifiedAt: new Date() } },
        );
      } else if (purpose === 'RESET_PASSWORD' && newPassword) {
        const user = await UserModel.findOne({ email });
        if (user) {
          const passwordHash = await hashPassword(newPassword);
          await UserModel.updateOne({ _id: user._id }, { $set: { passwordHash } });
          await RefreshTokenModel.updateMany(
            { userId: user._id, revokedAt: null },
            { $set: { revokedAt: new Date() } },
          );
          await AuditLogModel.create({
            userId: user._id,
            actor: 'USER',
            action: 'AUTH_PASSWORD_RESET',
            entityType: 'User',
            entityId: user._id.toString(),
          });
        }
      }

      return reply.status(200).send({ verified: true });
    },
  );

  app.post('/api/v1/devices/register', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = registerDeviceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid device registration payload', {
        issues: parsed.error.issues,
      });
    }

    await UserDeviceModel.findOneAndUpdate(
      { userId, expoPushToken: parsed.data.expoPushToken },
      {
        $set: {
          platform: parsed.data.platform,
          appVersion: parsed.data.appVersion,
          ianaTimezone: parsed.data.ianaTimezone,
          isActive: true,
          lastSeenAt: new Date(),
        },
      },
      { upsert: true, new: true },
    );

    return reply.status(200).send({ registered: true });
  });
}

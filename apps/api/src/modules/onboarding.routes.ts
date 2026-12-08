import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  objectIdSchema,
  parseDecimalToMinorUnits,
  serializeMoney,
  updateGoalsSeedSchema,
  updatePrioritiesSchema,
  updatePrivacyConsentSchema,
  updateProfileSchema,
  updateRoutineSchema,
  type SupportedCurrency,
} from '@mylife/shared';
import type { AppEnv } from '../config/env.js';
import { AppError } from '../core/errors.js';
import { signStorageToken } from '../core/storage.js';
import { computeNextScheduledUtc } from '../core/timezone.js';
import { assertParentOwned, ParentOwnershipError } from '../db/ownership.js';
import { AuditLogModel } from '../models/auditLog.model.js';
import { StoredObjectModel } from '../models/storedObject.model.js';
import { UserModel } from '../models/user.model.js';
import { UserPreferencesModel } from '../models/userPreferences.model.js';

const avatarBodySchema = z.object({
  objectId: objectIdSchema,
});

export function registerOnboardingRoutes(
  app: FastifyInstance,
  deps: {
    env: AppEnv;
    requireAuth: (req: FastifyRequest) => Promise<string>;
  },
): void {
  app.get('/api/v1/me', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    let prefs = await UserPreferencesModel.findOne({ userId });
    if (!prefs) {
      prefs = await UserPreferencesModel.create({ userId });
    }

    let avatarDownloadUrl: string | null = null;
    if (user.avatarObjectId) {
      const avatarObj = await StoredObjectModel.findOne({
        _id: user.avatarObjectId,
        userId,
        scanStatus: 'CLEAN',
        deletedAt: null,
      });
      if (avatarObj) {
        const token = signStorageToken(
          { objectId: avatarObj._id.toString(), userId, op: 'download' },
          deps.env.JWT_ACCESS_SECRET,
          300,
        );
        avatarDownloadUrl = `/api/v1/storage/download?token=${encodeURIComponent(token)}`;
      }
    }

    const currency = user.currency as SupportedCurrency;
    return reply.send({
      user: {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        ianaTimezone: user.ianaTimezone,
        currency,
        emailVerified: Boolean(user.emailVerifiedAt),
        onboardingCompleted: Boolean(user.onboardingCompletedAt),
        biometricLockEnabled: user.biometricLockEnabled,
        hideBalances: user.hideBalances,
        avatarDownloadUrl,
      },
      preferences: {
        wakeTimeLocal: prefs.wakeTimeLocal,
        sleepTimeLocal: prefs.sleepTimeLocal,
        morningBriefTimeLocal: prefs.morningBriefTimeLocal,
        nightReviewTimeLocal: prefs.nightReviewTimeLocal,
        sleepTargetMinutes: prefs.sleepTargetMinutes,
        stepsTarget: prefs.stepsTarget,
        monthlySavingsTarget: serializeMoney(prefs.monthlySavingsTargetMinor, currency),
        priorities: prefs.priorities,
        aiTone: prefs.aiTone,
        aiAllowEmail: prefs.aiAllowEmail,
        aiAllowFinance: prefs.aiAllowFinance,
        aiAllowHealth: prefs.aiAllowHealth,
      },
    });
  });

  app.put('/api/v1/onboarding/profile', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid profile payload', {
        issues: parsed.error.issues,
      });
    }

    const { fullName, ianaTimezone, currency } = parsed.data;
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { fullName, ianaTimezone, currency } },
      { new: true },
    );
    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    const prefs = await UserPreferencesModel.findOne({ userId });
    if (prefs) {
      await UserPreferencesModel.updateOne(
        { userId },
        {
          $set: {
            nextMorningBriefAt: computeNextScheduledUtc(prefs.morningBriefTimeLocal, ianaTimezone),
            nextNightReviewAt: computeNextScheduledUtc(prefs.nightReviewTimeLocal, ianaTimezone),
            nextRelationshipCheckAt: computeNextScheduledUtc('13:00', ianaTimezone),
          },
        },
      );
    }

    return reply.send({ updated: true, ianaTimezone, currency });
  });

  app.put('/api/v1/onboarding/avatar', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = avatarBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid avatar objectId');
    }

    try {
      await assertParentOwned(StoredObjectModel, parsed.data.objectId, userId);
    } catch (err) {
      if (err instanceof ParentOwnershipError) {
        throw new AppError(404, 'NOT_FOUND', 'Avatar object not found');
      }
      throw err;
    }

    const obj = await StoredObjectModel.findOne({
      _id: parsed.data.objectId,
      userId,
      category: 'AVATAR',
      scanStatus: 'CLEAN',
      deletedAt: null,
    });
    if (!obj) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Avatar object must be CLEAN and category AVATAR');
    }

    await UserModel.updateOne({ _id: userId }, { $set: { avatarObjectId: obj._id } });
    return reply.send({ updated: true, avatarObjectId: obj._id.toString() });
  });

  app.put('/api/v1/onboarding/routine', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = updateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid routine payload', {
        issues: parsed.error.issues,
      });
    }

    const user = await UserModel.findById(userId);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const tz = user.ianaTimezone;
    const nextMorningBriefAt = computeNextScheduledUtc(parsed.data.morningBriefTimeLocal, tz);
    const nextNightReviewAt = computeNextScheduledUtc(parsed.data.nightReviewTimeLocal, tz);
    const nextRelationshipCheckAt = computeNextScheduledUtc('13:00', tz);

    await UserPreferencesModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          ...parsed.data,
          nextMorningBriefAt,
          nextNightReviewAt,
          nextRelationshipCheckAt,
        },
      },
      { upsert: true },
    );

    return reply.send({
      updated: true,
      nextMorningBriefAt: nextMorningBriefAt.toISOString(),
      nextNightReviewAt: nextNightReviewAt.toISOString(),
    });
  });

  app.put('/api/v1/onboarding/priorities', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = updatePrioritiesSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid priorities payload', {
        issues: parsed.error.issues,
      });
    }

    await UserPreferencesModel.findOneAndUpdate(
      { userId },
      { $set: { priorities: parsed.data.priorities } },
      { upsert: true },
    );

    return reply.send({ updated: true, priorities: parsed.data.priorities });
  });

  app.put('/api/v1/onboarding/goals', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = updateGoalsSeedSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid goals payload', {
        issues: parsed.error.issues,
      });
    }

    const user = await UserModel.findById(userId);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const currency = user.currency as SupportedCurrency;
    let targetMinor: bigint;
    try {
      targetMinor = parseDecimalToMinorUnits(parsed.data.monthlySavingsTargetDecimal, currency);
    } catch (err) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        err instanceof Error ? err.message : 'Invalid savings target',
      );
    }

    await UserPreferencesModel.findOneAndUpdate(
      { userId },
      { $set: { monthlySavingsTargetMinor: targetMinor } },
      { upsert: true },
    );

    return reply.send({
      updated: true,
      monthlySavingsTarget: serializeMoney(targetMinor, currency),
      starterHabitsCount: parsed.data.starterHabits.length,
    });
  });

  app.put('/api/v1/onboarding/privacy', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const parsed = updatePrivacyConsentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid privacy consent payload', {
        issues: parsed.error.issues,
      });
    }

    await UserPreferencesModel.findOneAndUpdate(
      { userId },
      { $set: parsed.data },
      { upsert: true },
    );

    await AuditLogModel.create({
      userId,
      actor: 'USER',
      action: 'PRIVACY_CONSENT_UPDATED',
      entityType: 'UserPreferences',
      metadata: parsed.data,
    });

    return reply.send({ updated: true, ...parsed.data });
  });

  app.post('/api/v1/onboarding/complete', async (req, reply) => {
    const userId = await deps.requireAuth(req);
    const completedAt = new Date();
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { onboardingCompletedAt: completedAt } },
      { new: true },
    );
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    await AuditLogModel.create({
      userId,
      actor: 'USER',
      action: 'ONBOARDING_COMPLETED',
      entityType: 'User',
      entityId: userId,
    });

    return reply.send({ onboardingCompleted: true, completedAt: completedAt.toISOString() });
  });
}

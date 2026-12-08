import { z } from 'zod';
import { supportedCurrencySchema } from '../money/currency.js';
import { ianaTimezoneSchema, localTimeSchema } from './common.js';

export const LIFE_PRIORITY_OPTIONS = [
  'RELATIONSHIPS',
  'CAREER',
  'HEALTH',
  'FINANCE',
  'PERSONAL_GROWTH',
  'DAILY_OPERATIONS',
] as const;

export const AI_TONE_OPTIONS = ['CONCISE', 'COACHING', 'EXECUTIVE'] as const;

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  ianaTimezone: ianaTimezoneSchema,
  currency: supportedCurrencySchema,
});

export const updateRoutineSchema = z.object({
  wakeTimeLocal: localTimeSchema,
  sleepTimeLocal: localTimeSchema,
  morningBriefTimeLocal: localTimeSchema,
  nightReviewTimeLocal: localTimeSchema,
  sleepTargetMinutes: z.number().int().min(180).max(840).default(420),
  stepsTarget: z.number().int().min(500).max(100000).default(8000),
});

export const updatePrioritiesSchema = z.object({
  priorities: z.array(z.enum(LIFE_PRIORITY_OPTIONS)).min(1).max(6),
});

export const updateGoalsSeedSchema = z.object({
  monthlySavingsTargetDecimal: z.string().regex(/^\d+(\.\d{1,3})?$/),
  starterHabits: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(80),
        skillCategory: z.enum(['DSA', 'AI', 'ENGLISH', 'PROJECT', 'OTHER']),
        targetMinutes: z.number().int().min(5).max(480),
      }),
    )
    .max(5)
    .default([]),
});

export const updatePrivacyConsentSchema = z.object({
  aiAllowEmail: z.boolean().default(true),
  aiAllowFinance: z.boolean().default(false),
  aiAllowHealth: z.boolean().default(false),
  aiTone: z.enum(AI_TONE_OPTIONS).default('COACHING'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateRoutineInput = z.infer<typeof updateRoutineSchema>;
export type UpdatePrioritiesInput = z.infer<typeof updatePrioritiesSchema>;
export type UpdateGoalsSeedInput = z.infer<typeof updateGoalsSeedSchema>;
export type UpdatePrivacyConsentInput = z.infer<typeof updatePrivacyConsentSchema>;

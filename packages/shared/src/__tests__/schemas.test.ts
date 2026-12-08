import { describe, expect, it } from 'vitest';
import {
  MYLIFE_MODULES,
  PRIMARY_TABS,
  TOTAL_BLUEPRINT_SCREENS,
  ianaTimezoneSchema,
  idempotencyKeySchema,
  localDateSchema,
  objectIdSchema,
  signUpSchema,
  updatePrivacyConsentSchema,
  verifyOtpSchema,
} from '../index.js';

describe('shared schemas and architecture constants', () => {
  it('preserves 11 modules, 5 tabs, and 102-screen scope', () => {
    expect(PRIMARY_TABS).toHaveLength(5);
    expect(MYLIFE_MODULES).toHaveLength(11);
    expect(TOTAL_BLUEPRINT_SCREENS).toBe(102);
  });

  it('validates ObjectId, UUID idempotency keys, localDate, and IANA timezones', () => {
    expect(objectIdSchema.safeParse('507f1f77bcf86cd799439011').success).toBe(true);
    expect(objectIdSchema.safeParse('not-an-id').success).toBe(false);

    expect(idempotencyKeySchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(
      true,
    );
    expect(idempotencyKeySchema.safeParse('').success).toBe(false);

    expect(localDateSchema.safeParse('2026-12-08').success).toBe(true);
    expect(localDateSchema.safeParse('2026-02-30').success).toBe(false);

    expect(ianaTimezoneSchema.safeParse('Asia/Kolkata').success).toBe(true);
    expect(ianaTimezoneSchema.safeParse('Mars/Olympus').success).toBe(false);
  });

  it('validates signup password rules, OTP format, and opt-in AI privacy defaults', () => {
    const validSignup = signUpSchema.safeParse({
      email: 'USER@Example.com',
      password: 'Password1',
      fullName: 'Arjun Kumar',
      ianaTimezone: 'Asia/Kolkata',
    });
    expect(validSignup.success).toBe(true);
    if (validSignup.success) {
      expect(validSignup.data.email).toBe('user@example.com');
    }

    expect(verifyOtpSchema.safeParse({ email: 'a@b.com', purpose: 'VERIFY_EMAIL', code: '123456' }).success).toBe(true);
    expect(verifyOtpSchema.safeParse({ email: 'a@b.com', purpose: 'VERIFY_EMAIL', code: '12ab' }).success).toBe(false);

    const defaults = updatePrivacyConsentSchema.parse({});
    expect(defaults.aiAllowFinance).toBe(false);
    expect(defaults.aiAllowHealth).toBe(false);
    expect(defaults.aiAllowEmail).toBe(true);
  });
});

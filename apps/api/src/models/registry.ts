import mongoose, { type Model } from 'mongoose';
import { AccountPurgeJobModel, PurgeRecoveryOutboxModel } from './accountPurgeJob.model.js';
import { AuditLogModel } from './auditLog.model.js';
import { ComplianceAuditEventModel } from './complianceAuditEvent.model.js';
import { OtpVerificationModel } from './otpVerification.model.js';
import { RefreshTokenModel } from './refreshToken.model.js';
import { StoredObjectModel } from './storedObject.model.js';
import { UserModel } from './user.model.js';
import { UserDeviceModel } from './userDevice.model.js';
import { UserPreferencesModel } from './userPreferences.model.js';

/**
 * Central registry of every tenant-scoped Mongoose model (ADR-010).
 * Verified in CI against mongoose.modelNames() so account deletion
 * never leaves orphaned user collections behind.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TENANT_MODELS: readonly Model<any>[] = [
  UserPreferencesModel,
  RefreshTokenModel,
  UserDeviceModel,
  StoredObjectModel,
  AuditLogModel,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GLOBAL_NON_TENANT_MODELS: readonly Model<any>[] = [
  UserModel,
  OtpVerificationModel,
  AccountPurgeJobModel,
  PurgeRecoveryOutboxModel,
  ComplianceAuditEventModel,
];

export const ALL_MODELS = [...GLOBAL_NON_TENANT_MODELS, ...TENANT_MODELS] as const;

export function assertModelRegistryComplete(): void {
  const registered = new Set(mongoose.modelNames());
  const tracked = new Set(ALL_MODELS.map((m) => m.modelName));
  for (const name of registered) {
    if (!tracked.has(name)) {
      throw new Error(
        `Model "${name}" is registered in Mongoose but missing from TENANT_MODELS / GLOBAL_NON_TENANT_MODELS`,
      );
    }
  }
}

export async function syncAllIndexes(): Promise<void> {
  assertModelRegistryComplete();
  for (const model of ALL_MODELS) {
    await model.syncIndexes();
  }
}

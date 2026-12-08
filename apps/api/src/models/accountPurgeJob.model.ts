import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type PurgeJobStatus =
  | 'INITIATED'
  | 'SESSIONS_REVOKED'
  | 'OAUTH_REVOKED'
  | 'DB_PURGED'
  | 'STORAGE_PURGED'
  | 'VERIFIED_COMPLETE'
  | 'FAILED';

export interface IAccountPurgeJob extends Document {
  _id: Types.ObjectId;
  targetUserId: Types.ObjectId;
  userStoragePrefix: string;
  status: PurgeJobStatus;
  oauthRevokeDone: boolean;
  dbPurgeDone: boolean;
  storagePurgeDone: boolean;
  storageObjectsDeleted: number;
  attemptCount: number;
  lastError?: string | null;
  initiatedAt: Date;
  completedAt?: Date | null;
}

/**
 * Independent collection with NO cascade from User so purge recovery state
 * survives User deletion (ADR-010).
 */
const accountPurgeJobSchema = new Schema<IAccountPurgeJob>(
  {
    targetUserId: { type: Schema.Types.ObjectId, required: true },
    userStoragePrefix: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: [
        'INITIATED',
        'SESSIONS_REVOKED',
        'OAUTH_REVOKED',
        'DB_PURGED',
        'STORAGE_PURGED',
        'VERIFIED_COMPLETE',
        'FAILED',
      ],
      default: 'INITIATED',
    },
    oauthRevokeDone: { type: Boolean, default: false },
    dbPurgeDone: { type: Boolean, default: false },
    storagePurgeDone: { type: Boolean, default: false },
    storageObjectsDeleted: { type: Number, default: 0, min: 0 },
    attemptCount: { type: Number, default: 0, min: 0 },
    lastError: { type: String, default: null },
    initiatedAt: { type: Date, default: () => new Date() },
    completedAt: { type: Date, default: null },
  },
  { collection: 'account_purge_jobs' },
);

accountPurgeJobSchema.index({ targetUserId: 1 }, { unique: true });
accountPurgeJobSchema.index({ status: 1, initiatedAt: 1 });

export const AccountPurgeJobModel: Model<IAccountPurgeJob> =
  (mongoose.models.AccountPurgeJob as Model<IAccountPurgeJob> | undefined) ??
  mongoose.model<IAccountPurgeJob>('AccountPurgeJob', accountPurgeJobSchema);

export interface IPurgeRecoveryOutbox extends Document {
  _id: Types.ObjectId;
  purgeJobId: Types.ObjectId;
  stepType: 'REVOKE_OAUTH' | 'DELETE_STORAGE_PREFIX';
  encryptedRevokePayload?: string | null;
  storagePrefix?: string | null;
  status: 'PENDING' | 'DONE' | 'FAILED';
  attemptCount: number;
  lastError?: string | null;
  updatedAt: Date;
}

const purgeRecoveryOutboxSchema = new Schema<IPurgeRecoveryOutbox>(
  {
    purgeJobId: { type: Schema.Types.ObjectId, ref: 'AccountPurgeJob', required: true },
    stepType: { type: String, required: true, enum: ['REVOKE_OAUTH', 'DELETE_STORAGE_PREFIX'] },
    encryptedRevokePayload: { type: String, default: null },
    storagePrefix: { type: String, default: null },
    status: { type: String, required: true, enum: ['PENDING', 'DONE', 'FAILED'], default: 'PENDING' },
    attemptCount: { type: Number, default: 0, min: 0 },
    lastError: { type: String, default: null },
  },
  { timestamps: true, collection: 'purge_recovery_outbox' },
);

purgeRecoveryOutboxSchema.index({ purgeJobId: 1, status: 1 });

export const PurgeRecoveryOutboxModel: Model<IPurgeRecoveryOutbox> =
  (mongoose.models.PurgeRecoveryOutbox as Model<IPurgeRecoveryOutbox> | undefined) ??
  mongoose.model<IPurgeRecoveryOutbox>('PurgeRecoveryOutbox', purgeRecoveryOutboxSchema);

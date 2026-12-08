import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { tenantIsolationPlugin } from '../db/tenantPlugin.js';

export interface IUserPreferences extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  wakeTimeLocal: string;
  sleepTimeLocal: string;
  morningBriefTimeLocal: string;
  nightReviewTimeLocal: string;
  nextMorningBriefAt?: Date | null;
  nextNightReviewAt?: Date | null;
  nextRelationshipCheckAt?: Date | null;
  sleepTargetMinutes: number;
  stepsTarget: number;
  monthlySavingsTargetMinor: bigint;
  priorities: string[];
  aiTone: 'CONCISE' | 'COACHING' | 'EXECUTIVE';
  aiAllowEmail: boolean;
  aiAllowFinance: boolean;
  aiAllowHealth: boolean;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const userPreferencesSchema = new Schema<IUserPreferences>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    wakeTimeLocal: { type: String, required: true, default: '07:00', match: timeRegex },
    sleepTimeLocal: { type: String, required: true, default: '23:00', match: timeRegex },
    morningBriefTimeLocal: { type: String, required: true, default: '07:00', match: timeRegex },
    nightReviewTimeLocal: { type: String, required: true, default: '22:00', match: timeRegex },
    nextMorningBriefAt: { type: Date, default: null },
    nextNightReviewAt: { type: Date, default: null },
    nextRelationshipCheckAt: { type: Date, default: null },
    sleepTargetMinutes: { type: Number, required: true, default: 420, min: 180, max: 840 },
    stepsTarget: { type: Number, required: true, default: 8000, min: 500, max: 100000 },
    monthlySavingsTargetMinor: {
      type: Schema.Types.BigInt,
      required: true,
      default: 0n,
      validate: {
        validator: (val: bigint) => val >= 0n,
        message: 'monthlySavingsTargetMinor must be non-negative',
      },
    },
    priorities: { type: [String], default: [] },
    aiTone: {
      type: String,
      enum: ['CONCISE', 'COACHING', 'EXECUTIVE'],
      default: 'COACHING',
    },
    aiAllowEmail: { type: Boolean, default: true },
    aiAllowFinance: { type: Boolean, default: false },
    aiAllowHealth: { type: Boolean, default: false },
    quietHoursStart: { type: String, default: null },
    quietHoursEnd: { type: String, default: null },
  },
  { timestamps: true, collection: 'user_preferences' },
);

userPreferencesSchema.plugin(tenantIsolationPlugin);
userPreferencesSchema.index({ userId: 1 }, { unique: true });
userPreferencesSchema.index({ nextMorningBriefAt: 1 });
userPreferencesSchema.index({ nextNightReviewAt: 1 });
userPreferencesSchema.index({ nextRelationshipCheckAt: 1 });

export const UserPreferencesModel: Model<IUserPreferences> =
  (mongoose.models.UserPreferences as Model<IUserPreferences> | undefined) ??
  mongoose.model<IUserPreferences>('UserPreferences', userPreferencesSchema);

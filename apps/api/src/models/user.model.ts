import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IUser extends Document {
  _id: Types.ObjectId;
  email: string;
  passwordHash?: string | null;
  googleSubject?: string | null;
  fullName: string;
  avatarObjectId?: Types.ObjectId | null;
  ianaTimezone: string;
  currency: string;
  emailVerifiedAt?: Date | null;
  onboardingCompletedAt?: Date | null;
  biometricLockEnabled: boolean;
  hideBalances: boolean;
  deletionRequestedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: { type: String, default: null },
    googleSubject: { type: String, default: null },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    avatarObjectId: { type: Schema.Types.ObjectId, ref: 'StoredObject', default: null },
    ianaTimezone: { type: String, required: true, default: 'UTC' },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      match: [/^[A-Z]{3}$/, 'Currency must be an ISO-4217 3-letter code'],
    },
    emailVerifiedAt: { type: Date, default: null },
    onboardingCompletedAt: { type: Date, default: null },
    biometricLockEnabled: { type: Boolean, default: false },
    hideBalances: { type: Boolean, default: false },
    deletionRequestedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleSubject: 1 },
  { unique: true, partialFilterExpression: { googleSubject: { $type: 'string' } } },
);

export const UserModel: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ??
  mongoose.model<IUser>('User', userSchema);

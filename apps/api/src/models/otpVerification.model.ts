import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export type OtpPurpose = 'VERIFY_EMAIL' | 'RESET_PASSWORD' | 'STEP_UP_DELETE' | 'STEP_UP_EXPORT';

export interface IOtpVerification extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId | null;
  email: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt?: Date | null;
  createdAt: Date;
}

const otpVerificationSchema = new Schema<IOtpVerification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    purpose: {
      type: String,
      required: true,
      enum: ['VERIFY_EMAIL', 'RESET_PASSWORD', 'STEP_UP_DELETE', 'STEP_UP_EXPORT'],
    },
    codeHash: { type: String, required: true },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    maxAttempts: { type: Number, required: true, default: 5, min: 1 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'otp_verifications' },
);

otpVerificationSchema.index({ email: 1, purpose: 1, expiresAt: 1 });
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpVerificationModel: Model<IOtpVerification> =
  (mongoose.models.OtpVerification as Model<IOtpVerification> | undefined) ??
  mongoose.model<IOtpVerification>('OtpVerification', otpVerificationSchema);

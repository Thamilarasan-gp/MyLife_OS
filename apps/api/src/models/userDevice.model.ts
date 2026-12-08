import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { tenantIsolationPlugin } from '../db/tenantPlugin.js';

export interface IUserDevice extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  expoPushToken: string;
  platform: 'IOS' | 'ANDROID';
  appVersion: string;
  ianaTimezone: string;
  isActive: boolean;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userDeviceSchema = new Schema<IUserDevice>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expoPushToken: { type: String, required: true, trim: true, maxlength: 512 },
    platform: { type: String, required: true, enum: ['IOS', 'ANDROID'] },
    appVersion: { type: String, required: true, maxlength: 40 },
    ianaTimezone: { type: String, required: true, default: 'UTC' },
    isActive: { type: Boolean, default: true },
    lastSeenAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'user_devices' },
);

userDeviceSchema.plugin(tenantIsolationPlugin);
userDeviceSchema.index({ userId: 1, expoPushToken: 1 }, { unique: true });
userDeviceSchema.index({ userId: 1, isActive: 1 });

export const UserDeviceModel: Model<IUserDevice> =
  (mongoose.models.UserDevice as Model<IUserDevice> | undefined) ??
  mongoose.model<IUserDevice>('UserDevice', userDeviceSchema);

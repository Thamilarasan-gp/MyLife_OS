import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { tenantIsolationPlugin } from '../db/tenantPlugin.js';

export type StoredObjectCategory =
  | 'AVATAR'
  | 'DOCUMENT_SCAN'
  | 'VIDEO_CLIP'
  | 'VOICE_CLIP'
  | 'DATA_EXPORT';

export type ScanStatus = 'PENDING_UPLOAD' | 'SCANNING' | 'CLEAN' | 'INFECTED' | 'FAILED';
export type MediaResourceType = 'IMAGE' | 'VIDEO' | 'RAW';
export type MediaDeliveryType = 'AUTHENTICATED' | 'PRIVATE' | 'LOCAL';

export interface IStoredObject extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  storageBackend: 'LOCAL_FS' | 'CLOUDINARY' | 'R2' | 'S3';
  objectKey: string;
  cloudinaryPublicId?: string | null;
  cloudinaryAssetId?: string | null;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  format?: string | null;
  version?: number | null;
  category: StoredObjectCategory;
  declaredMimeType: string;
  verifiedMimeType?: string | null;
  sizeBytes: bigint;
  sha256?: string | null;
  scanStatus: ScanStatus;
  scannedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const storedObjectSchema = new Schema<IStoredObject>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    storageBackend: {
      type: String,
      required: true,
      enum: ['LOCAL_FS', 'CLOUDINARY', 'R2', 'S3'],
      default: 'LOCAL_FS',
    },
    objectKey: { type: String, required: true, trim: true },
    cloudinaryPublicId: { type: String, default: null },
    cloudinaryAssetId: { type: String, default: null },
    resourceType: {
      type: String,
      required: true,
      enum: ['IMAGE', 'VIDEO', 'RAW'],
      default: 'IMAGE',
    },
    deliveryType: {
      type: String,
      required: true,
      enum: ['AUTHENTICATED', 'PRIVATE', 'LOCAL'],
      default: 'LOCAL',
    },
    format: { type: String, default: null },
    version: { type: Number, default: null },
    category: {
      type: String,
      required: true,
      enum: ['AVATAR', 'DOCUMENT_SCAN', 'VIDEO_CLIP', 'VOICE_CLIP', 'DATA_EXPORT'],
    },
    declaredMimeType: { type: String, required: true },
    verifiedMimeType: { type: String, default: null },
    sizeBytes: {
      type: Schema.Types.BigInt,
      required: true,
      default: 0n,
      validate: {
        validator: (val: bigint) => val >= 0n,
        message: 'sizeBytes must be non-negative',
      },
    },
    sha256: { type: String, default: null },
    scanStatus: {
      type: String,
      required: true,
      enum: ['PENDING_UPLOAD', 'SCANNING', 'CLEAN', 'INFECTED', 'FAILED'],
      default: 'PENDING_UPLOAD',
    },
    scannedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'stored_objects' },
);

storedObjectSchema.plugin(tenantIsolationPlugin);
storedObjectSchema.index({ objectKey: 1 }, { unique: true });
storedObjectSchema.index(
  { cloudinaryPublicId: 1 },
  { unique: true, partialFilterExpression: { cloudinaryPublicId: { $type: 'string' } } },
);
storedObjectSchema.index({ userId: 1, category: 1, scanStatus: 1 });

export const StoredObjectModel: Model<IStoredObject> =
  (mongoose.models.StoredObject as Model<IStoredObject> | undefined) ??
  mongoose.model<IStoredObject>('StoredObject', storedObjectSchema);

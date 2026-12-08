import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import { tenantIsolationPlugin } from '../db/tenantPlugin.js';

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  actor: 'USER' | 'SYSTEM' | 'AI_ENGINE';
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actor: { type: String, required: true, enum: ['USER', 'SYSTEM', 'AI_ENGINE'] },
    action: { type: String, required: true, maxlength: 100 },
    entityType: { type: String, required: true, maxlength: 80 },
    entityId: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'audit_logs' },
);

auditLogSchema.plugin(tenantIsolationPlugin);
auditLogSchema.index({ userId: 1, createdAt: -1 });

export const AuditLogModel: Model<IAuditLog> =
  (mongoose.models.AuditLog as Model<IAuditLog> | undefined) ??
  mongoose.model<IAuditLog>('AuditLog', auditLogSchema);

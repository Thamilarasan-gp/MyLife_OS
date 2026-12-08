import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IComplianceAuditEvent extends Document {
  _id: Types.ObjectId;
  subjectHash: string;
  eventType: 'ACCOUNT_PURGE_COMPLETED' | 'DATA_EXPORT_COMPLETED' | 'ABUSE_TERMINATION';
  purgeReceiptId: string;
  occurredAt: Date;
}

const complianceAuditEventSchema = new Schema<IComplianceAuditEvent>(
  {
    subjectHash: { type: String, required: true },
    eventType: {
      type: String,
      required: true,
      enum: ['ACCOUNT_PURGE_COMPLETED', 'DATA_EXPORT_COMPLETED', 'ABUSE_TERMINATION'],
    },
    purgeReceiptId: { type: String, required: true },
    occurredAt: { type: Date, default: () => new Date() },
  },
  { collection: 'compliance_audit_events' },
);

complianceAuditEventSchema.index({ subjectHash: 1, occurredAt: 1 });

export const ComplianceAuditEventModel: Model<IComplianceAuditEvent> =
  (mongoose.models.ComplianceAuditEvent as Model<IComplianceAuditEvent> | undefined) ??
  mongoose.model<IComplianceAuditEvent>('ComplianceAuditEvent', complianceAuditEventSchema);

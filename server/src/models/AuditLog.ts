import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  workspace: mongoose.Types.ObjectId;
  actor: mongoose.Types.ObjectId;
  action: string;
  targetType?: string;
  targetId?: mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    actor:     { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action:    { type: String, required: true },
    targetType: { type: String },
    targetId:  { type: Schema.Types.ObjectId },
    metadata:  { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);

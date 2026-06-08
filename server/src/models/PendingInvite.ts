import mongoose, { Document, Schema } from 'mongoose';

export interface IPendingInvite extends Document {
  workspace: mongoose.Types.ObjectId;
  email: string;
  role: 'developer' | 'viewer';
  token: string;
  expiresAt: Date;
  invitedBy: mongoose.Types.ObjectId;
}

const PendingInviteSchema = new Schema<IPendingInvite>(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    email:     { type: String, required: true, lowercase: true, trim: true },
    role:      { type: String, enum: ['developer', 'viewer'], default: 'developer' },
    token:     { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.model<IPendingInvite>('PendingInvite', PendingInviteSchema);

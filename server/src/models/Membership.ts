import mongoose, { Document, Schema } from 'mongoose';

export type Role = 'owner' | 'developer' | 'viewer';

export interface IMembership extends Document {
  user: mongoose.Types.ObjectId;
  workspace: mongoose.Types.ObjectId;
  role: Role;
}

const MembershipSchema = new Schema<IMembership>(
  {
    user:      { type: mongoose.Schema.Types.ObjectId, ref: 'User',      required: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    role:      { type: String, enum: ['owner', 'developer', 'viewer'],   default: 'developer' },
  },
  { timestamps: true }
);

// One record per user per workspace
MembershipSchema.index({ user: 1, workspace: 1 }, { unique: true });

export default mongoose.model<IMembership>('Membership', MembershipSchema);

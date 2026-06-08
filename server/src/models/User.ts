import mongoose, { Document, Schema, CallbackError } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  avatar?: string;
  role: 'admin' | 'member';
  isVerified: boolean;
  verificationToken?: string;
  verificationTokenExpires?: Date;
  createdAt: Date;
  matchPassword(entered: string): Promise<boolean>;
}

const UserSchema = new Schema<IUser>(
  {
    name:     { type: String, required: true, trim: true },
    email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: false, minlength: 6 },
    googleId: { type: String, unique: true, sparse: true },
    avatar:   { type: String },
    role:     { type: String, enum: ['admin', 'member'], default: 'member' },
    isVerified:               { type: Boolean, default: false },
    verificationToken:        { type: String, select: false },
    verificationTokenExpires: { type: Date,   select: false },
  },
  { timestamps: true }
);

// Hash password before save — Mongoose 8: async hook, no next() needed
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password as string, salt);
});

// Compare password
UserSchema.methods.matchPassword = async function (entered: string): Promise<boolean> {
  return bcrypt.compare(entered, this.password);
};

export default mongoose.model<IUser>('User', UserSchema);

import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import type { AuthRequest } from '../middleware/authMiddleware';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User';
import Workspace from '../models/Workspace';
import Membership from '../models/Membership';
import Task from '../models/Task';
import PendingInvite from '../models/PendingInvite';
import Integration from '../models/Integration';
import AuditLog from '../models/AuditLog';
import { sendVerificationEmail } from '../services/emailService';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const JWT_SECRET         = process.env.JWT_SECRET         || 'dev_secret_change_me';
const JWT_EXPIRES        = process.env.JWT_EXPIRES        || '15m';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || JWT_SECRET;
const JWT_REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES || '30d';

function generateAccessToken(id: string): string {
  return jwt.sign({ id }, JWT_SECRET, { expiresIn: JWT_EXPIRES } as jwt.SignOptions);
}

function generateRefreshToken(id: string): string {
  return jwt.sign({ id }, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES } as jwt.SignOptions);
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

// @desc   Google Login
// @route  POST /api/auth/google
export const googleLogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      res.status(400).json({ success: false, message: 'No Google token provided.' });
      return;
    }

    const ticket = await client.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.email) {
      res.status(400).json({ success: false, message: 'Invalid Google token.' });
      return;
    }

    const { email, name, sub: googleId, picture: avatar } = payload;

    let user = await User.findOne({ googleId });
    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        user.googleId = googleId;
        if (!user.avatar) user.avatar = avatar;
        user.isVerified = true;
        await user.save();
      } else {
        user = await User.create({ name, email, googleId, avatar, isVerified: true });
      }
    }

    const userId = String(user._id);
    setRefreshCookie(res, generateRefreshToken(userId));
    res.status(200).json({
      success: true,
      token: generateAccessToken(userId),
      user: { _id: user._id, name: user.name, email: user.email, role: user.role, avatar: user.avatar, hasPassword: !!user.password },
    });
  } catch (err) {
    console.error('[Auth] google login error:', err);
    res.status(500).json({ success: false, message: 'Google authentication failed.' });
  }
};

// @desc   Register
// @route  POST /api/auth/register
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      res.status(400).json({ success: false, message: 'Please provide name, email and password.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      return;
    }

    const exists = await User.findOne({ email: email.toLowerCase() })
      .select('+verificationToken +verificationTokenExpires');

    if (exists) {
      if (exists.isVerified === false) {
        // Account exists but unverified — resend and inform
        const newToken = crypto.randomBytes(32).toString('hex');
        exists.verificationToken = newToken;
        exists.verificationTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await exists.save();
        sendVerificationEmail(exists.email, exists.name, newToken)
          .catch(err => console.error('[Auth] resend failed:', err));
        res.status(200).json({ success: true, message: 'Registration successful! Please check your email to verify your account.' });
      } else {
        res.status(400).json({ success: false, message: 'User with this email already exists.' });
      }
      return;
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase(),
      password,
      isVerified: false,
      verificationToken,
      verificationTokenExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    // Fire-and-forget — don't block the response on SMTP
    sendVerificationEmail(user.email, user.name, verificationToken)
      .catch(err => console.error('[Auth] Failed to send verification email:', err));

    res.status(201).json({
      success: true,
      message: 'Registration successful! Please check your email to verify your account.',
    });
  } catch (err) {
    console.error('[Auth] register error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Login
// @route  POST /api/auth/login
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Please provide email and password.' });
      return;
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401).json({ success: false, message: 'Invalid credentials.' });
      return;
    }

    if (user.isVerified === false) {
      res.status(403).json({ success: false, message: 'Please verify your email before logging in.', code: 'EMAIL_NOT_VERIFIED' });
      return;
    }

    const userId = String(user._id);
    setRefreshCookie(res, generateRefreshToken(userId));
    res.status(200).json({
      success: true,
      token: generateAccessToken(userId),
      user: { _id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error('[Auth] login error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Get current user
// @route  GET /api/auth/me
export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    res.status(200).json({
      success: true,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role, avatar: user.avatar, hasPassword: !!user.password },
    });
  } catch (err) {
    console.error('[Auth] getMe error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Refresh access token using httpOnly cookie
// @route  POST /api/auth/refresh
export const refreshToken = async (req: Request, res: Response): Promise<void> => {
  const token = req.cookies?.refreshToken;
  if (!token) {
    res.status(401).json({ success: false, message: 'No refresh token.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as { id: string };
    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401).json({ success: false, message: 'User not found.' });
      return;
    }
    const userId = String(user._id);
    // Rotate refresh token
    setRefreshCookie(res, generateRefreshToken(userId));
    res.status(200).json({ success: true, token: generateAccessToken(userId) });
  } catch {
    res.clearCookie('refreshToken', { path: '/api/auth' });
    res.status(401).json({ success: false, message: 'Invalid or expired refresh token.' });
  }
};

// @desc   Logout — clear refresh token cookie
// @route  POST /api/auth/logout
export const logout = async (req: Request, res: Response): Promise<void> => {
  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.status(200).json({ success: true, message: 'Logged out.' });
};

// @desc   Get workspace members (for assignee list) — kept for compatibility
// @route  GET /api/auth/users
export const getUsers = async (req: Request, res: Response): Promise<void> => {
  try {
    const users = await User.find().select('_id name email role');
    res.status(200).json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Verify email via token
// @route  GET /api/auth/verify/:token
export const verifyEmail = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const user = await User.findOne({
      verificationToken: token,
      verificationTokenExpires: { $gt: new Date() },
    }).select('+verificationToken +verificationTokenExpires');

    if (!user) {
      res.status(400).json({ success: false, message: 'Verification link is invalid or has expired.' });
      return;
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    user.verificationTokenExpires = undefined;
    await user.save();

    res.status(200).json({ success: true, message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    console.error('[Auth] verifyEmail error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Resend verification email
// @route  POST /api/auth/resend-verification
export const resendVerification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ success: false, message: 'Email is required.' });
      return;
    }

    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+verificationToken +verificationTokenExpires');

    // Don't reveal whether email exists
    if (!user || user.isVerified) {
      res.status(200).json({ success: true, message: 'If the email exists and is unverified, a new link has been sent.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    user.verificationToken = token;
    user.verificationTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    await sendVerificationEmail(user.email, user.name, token);
    res.status(200).json({ success: true, message: 'Verification email resent. Please check your inbox.' });
  } catch (err) {
    console.error('[Auth] resendVerification error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Update profile (name)
// @route  PUT /api/auth/profile
export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Name is required.' });
      return;
    }
    const user = await User.findByIdAndUpdate(
      req.userId,
      { name: name.trim() },
      { new: true }
    );
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    res.status(200).json({
      success: true,
      user: { _id: user._id, name: user.name, email: user.email, role: user.role, avatar: user.avatar, hasPassword: !!user.password },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Change password
// @route  PUT /api/auth/password
export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, message: 'Both passwords are required.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
      return;
    }
    const user = await User.findById(req.userId).select('+password');
    if (!user || !user.password) {
      res.status(400).json({ success: false, message: 'Password change is not available for Google accounts.' });
      return;
    }
    if (!(await user.matchPassword(currentPassword))) {
      res.status(401).json({ success: false, message: 'Current password is incorrect.' });
      return;
    }
    user.password = newPassword;
    await user.save();
    res.status(200).json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// @desc   Delete account (safe — blocks if user owns workspaces)
// @route  DELETE /api/auth/account
export const deleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { password, confirmation } = req.body;
    if (confirmation !== 'DELETE') {
      res.status(400).json({ success: false, message: 'Type DELETE to confirm.' });
      return;
    }

    const user = await User.findById(req.userId).select('+password');
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    if (user.password) {
      if (!password) {
        res.status(400).json({ success: false, message: 'Password is required to delete your account.' });
        return;
      }
      if (!(await user.matchPassword(password))) {
        res.status(401).json({ success: false, message: 'Incorrect password.' });
        return;
      }
    }

    // Cascade-delete all workspaces the user owns
    const ownedWorkspaces = await Workspace.find({ owner: req.userId }).select('_id');
    if (ownedWorkspaces.length > 0) {
      const ownedIds = ownedWorkspaces.map(w => w._id);
      await Task.deleteMany({ workspace: { $in: ownedIds } });
      await Membership.deleteMany({ workspace: { $in: ownedIds } });
      await PendingInvite.deleteMany({ workspace: { $in: ownedIds } });
      await Integration.deleteMany({ workspace: { $in: ownedIds } });
      await AuditLog.deleteMany({ workspace: { $in: ownedIds } });
      await Workspace.deleteMany({ _id: { $in: ownedIds } });
    }

    // Clean up user's presence in other workspaces
    await Membership.deleteMany({ user: req.userId });
    await Task.updateMany({ assignedTo: req.userId }, { $unset: { assignedTo: 1 } });
    await User.deleteOne({ _id: req.userId });

    res.clearCookie('refreshToken', { path: '/api/auth' });
    res.status(200).json({ success: true, message: 'Account deleted.' });
  } catch (err) {
    console.error('[Auth] deleteAccount error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

import jwt from 'jsonwebtoken';
import { makeRes } from '../testUtils';

jest.mock('../../models/User');
jest.mock('../../models/Workspace');
jest.mock('../../models/Membership');
jest.mock('../../models/Task');
jest.mock('../../models/PendingInvite');
jest.mock('../../models/Integration');
jest.mock('../../models/AuditLog');
jest.mock('../../services/emailService');
jest.mock('google-auth-library');

import User from '../../models/User';
import { sendVerificationEmail } from '../../services/emailService';
import { register, login, logout, refreshToken } from '../../controllers/authController';

const SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || SECRET;


// ─── register ────────────────────────────────────────────────────────────────

describe('register', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 400 when name, email or password are missing', async () => {
    const req = { body: { name: '', email: '', password: '' } } as any;
    const res = makeRes();
    await register(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 400 when password is shorter than 8 characters', async () => {
    const req = { body: { name: 'Test', email: 'test@test.com', password: 'short' } } as any;
    const res = makeRes();
    await register(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 400 when verified user already exists', async () => {
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue({ isVerified: true }),
    });
    const req = { body: { name: 'Test', email: 'test@test.com', password: 'password123' } } as any;
    const res = makeRes();
    await register(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 201 on successful registration', async () => {
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });
    (User.create as jest.Mock).mockResolvedValue({
      _id: 'uid1',
      name: 'Test',
      email: 'test@test.com',
    });
    (sendVerificationEmail as jest.Mock).mockResolvedValue(undefined);

    const req = { body: { name: 'Test', email: 'test@test.com', password: 'password123' } } as any;
    const res = makeRes();
    await register(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
});

// ─── login ───────────────────────────────────────────────────────────────────

describe('login', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 400 when email or password are missing', async () => {
    const req = { body: { email: '', password: '' } } as any;
    const res = makeRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 401 when user is not found', async () => {
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });
    const req = { body: { email: 'x@x.com', password: 'password123' } } as any;
    const res = makeRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 401 when password does not match', async () => {
    const mockUser = { matchPassword: jest.fn().mockResolvedValue(false), isVerified: true };
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue(mockUser),
    });
    const req = { body: { email: 'x@x.com', password: 'wrongpass' } } as any;
    const res = makeRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 403 when email is not verified', async () => {
    const mockUser = { matchPassword: jest.fn().mockResolvedValue(true), isVerified: false };
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue(mockUser),
    });
    const req = { body: { email: 'x@x.com', password: 'password123' } } as any;
    const res = makeRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('returns 200 with access token on successful login', async () => {
    const mockUser = {
      _id: 'uid1',
      name: 'Test',
      email: 'test@test.com',
      role: 'member',
      matchPassword: jest.fn().mockResolvedValue(true),
      isVerified: true,
    };
    (User.findOne as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue(mockUser),
    });
    const req = { body: { email: 'test@test.com', password: 'password123' } } as any;
    const res = makeRes();
    await login(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, token: expect.any(String) }),
    );
  });
});

// ─── logout ──────────────────────────────────────────────────────────────────

describe('logout', () => {
  it('clears the refresh token cookie and returns 200', async () => {
    const req = {} as any;
    const res = makeRes();
    await logout(req, res);
    expect(res.clearCookie).toHaveBeenCalledWith('refreshToken', { path: '/api/auth' });
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

// ─── refreshToken ─────────────────────────────────────────────────────────────

describe('refreshToken', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when no refresh token cookie is present', async () => {
    const req = { cookies: {} } as any;
    const res = makeRes();
    await refreshToken(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 401 for an invalid refresh token', async () => {
    const req = { cookies: { refreshToken: 'bad.token.value' } } as any;
    const res = makeRes();
    await refreshToken(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 200 with a new access token for a valid refresh token', async () => {
    const token = jwt.sign({ id: 'uid1' }, REFRESH_SECRET, { expiresIn: '30d' });
    (User.findById as jest.Mock).mockResolvedValue({ _id: 'uid1', name: 'Test' });
    const req = { cookies: { refreshToken: token } } as any;
    const res = makeRes();
    await refreshToken(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, token: expect.any(String) }),
    );
  });
});

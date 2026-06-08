import jwt from 'jsonwebtoken';
import { protect } from '../../middleware/authMiddleware';
import { makeRes } from '../testUtils';

const SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

const next = jest.fn();

describe('protect middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when Authorization header is absent', () => {
    const req = { headers: {} } as any;
    protect(req, makeRes(), next);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when header does not start with Bearer', () => {
    const req = { headers: { authorization: 'Basic abc123' } } as any;
    const res = makeRes();
    protect(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 for an invalid token', () => {
    const req = { headers: { authorization: 'Bearer not.a.valid.token' } } as any;
    const res = makeRes();
    protect(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 for an expired token', () => {
    const expired = jwt.sign({ id: 'user1' }, SECRET, { expiresIn: -1 });
    const req = { headers: { authorization: `Bearer ${expired}` } } as any;
    const res = makeRes();
    protect(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next and attaches userId for a valid token', () => {
    const token = jwt.sign({ id: 'user123' }, SECRET, { expiresIn: '1h' });
    const req = { headers: { authorization: `Bearer ${token}` } } as any;
    const res = makeRes();
    protect(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.userId).toBe('user123');
  });
});

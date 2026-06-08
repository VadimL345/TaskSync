import { requireMembership, requireRole } from '../../middleware/workspaceMiddleware';
import { makeRes } from '../testUtils';

jest.mock('../../models/Workspace');
jest.mock('../../models/Membership');

import Workspace from '../../models/Workspace';
import Membership from '../../models/Membership';

const next = jest.fn();

describe('requireMembership', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 404 when workspace does not exist', async () => {
    (Workspace.findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { slug: 'ghost' }, userId: 'u1' } as any;
    const res = makeRes();
    await requireMembership(req, res, next);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 403 when user is not a member of the workspace', async () => {
    (Workspace.findOne as jest.Mock).mockResolvedValue({ _id: 'ws1' });
    (Membership.findOne as jest.Mock).mockResolvedValue(null);
    const req = { params: { slug: 'my-ws' }, userId: 'u1' } as any;
    const res = makeRes();
    await requireMembership(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next and sets workspace and userRole when membership found', async () => {
    const mockWorkspace = { _id: 'ws1', name: 'Test' };
    (Workspace.findOne as jest.Mock).mockResolvedValue(mockWorkspace);
    (Membership.findOne as jest.Mock).mockResolvedValue({ role: 'developer' });
    const req = { params: { slug: 'my-ws' }, userId: 'u1' } as any;
    const res = makeRes();
    await requireMembership(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.workspace).toBe(mockWorkspace);
    expect(req.userRole).toBe('developer');
  });

  it('returns 500 on unexpected database error', async () => {
    (Workspace.findOne as jest.Mock).mockRejectedValue(new Error('DB down'));
    const req = { params: { slug: 'my-ws' }, userId: 'u1' } as any;
    const res = makeRes();
    await requireMembership(req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requireRole', () => {
  beforeEach(() => next.mockClear());

  it('returns 403 when userRole is not set', () => {
    const req = {} as any;
    const res = makeRes();
    requireRole('owner')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 403 when user role is not in the allowed list', () => {
    const req = { userRole: 'viewer' } as any;
    const res = makeRes();
    requireRole('owner', 'developer')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next when user has an allowed role', () => {
    const req = { userRole: 'developer' } as any;
    const res = makeRes();
    requireRole('owner', 'developer')(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('calls next when user is owner', () => {
    const req = { userRole: 'owner' } as any;
    const res = makeRes();
    requireRole('owner')(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

import express from 'express';
import { protect } from '../middleware/authMiddleware';
import { requireMembership, requireRole } from '../middleware/workspaceMiddleware';
import {
  createWorkspace, getMyWorkspaces, getWorkspace,
  getMembers, inviteMember, getPendingInvites, revokePendingInvite, acceptInvite,
  updateMemberRole, removeMember,
  generateInviteLink, joinByLink, deleteWorkspace,
  getTasks, getTaskStats, createTask, updateTask, deleteTask, bulkUpdateTasks,
  getAnalytics, getAuditLog,
} from '../controllers/workspaceController';

const router = express.Router();

router.use(protect as express.RequestHandler);

// ── Workspace ─────────────────────────────────────────────────────────────────
router.post('/',                    createWorkspace   as express.RequestHandler);
router.get('/mine',                 getMyWorkspaces   as express.RequestHandler);
router.post('/join/:token',         joinByLink        as express.RequestHandler);
router.post('/accept-invite/:token', acceptInvite     as express.RequestHandler);

router.get('/:slug',
  requireMembership as express.RequestHandler,
  getWorkspace      as express.RequestHandler
);
router.delete('/:slug',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  deleteWorkspace                           as express.RequestHandler
);

// ── Members ───────────────────────────────────────────────────────────────────
router.get('/:slug/members',
  requireMembership as express.RequestHandler,
  getMembers        as express.RequestHandler
);
router.post('/:slug/invite',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  inviteMember                              as express.RequestHandler
);
router.get('/:slug/pending-invites',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  getPendingInvites                         as express.RequestHandler
);
router.delete('/:slug/pending-invites/:inviteId',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  revokePendingInvite                       as express.RequestHandler
);
router.post('/:slug/invite-link',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  generateInviteLink                        as express.RequestHandler
);
router.put('/:slug/members/:userId',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  updateMemberRole                          as express.RequestHandler
);
router.delete('/:slug/members/:userId',
  requireMembership                         as express.RequestHandler,
  requireRole('owner')                      as express.RequestHandler,
  removeMember                              as express.RequestHandler
);

// ── Analytics ─────────────────────────────────────────────────────────────────
router.get('/:slug/analytics',
  requireMembership as express.RequestHandler,
  getAnalytics      as express.RequestHandler
);

// ── Audit Log ─────────────────────────────────────────────────────────────────
router.get('/:slug/audit',
  requireMembership as express.RequestHandler,
  getAuditLog       as express.RequestHandler
);

// ── Tasks ─────────────────────────────────────────────────────────────────────
router.get('/:slug/tasks/stats',
  requireMembership as express.RequestHandler,
  getTaskStats      as express.RequestHandler
);
router.patch('/:slug/tasks/bulk',
  requireMembership                         as express.RequestHandler,
  requireRole('owner', 'developer')         as express.RequestHandler,
  bulkUpdateTasks                           as express.RequestHandler
);
router.get('/:slug/tasks',
  requireMembership as express.RequestHandler,
  getTasks          as express.RequestHandler
);
router.post('/:slug/tasks',
  requireMembership                         as express.RequestHandler,
  requireRole('owner', 'developer')         as express.RequestHandler,
  createTask                                as express.RequestHandler
);
router.put('/:slug/tasks/:taskId',
  requireMembership                         as express.RequestHandler,
  requireRole('owner', 'developer')         as express.RequestHandler,
  updateTask                                as express.RequestHandler
);
router.delete('/:slug/tasks/:taskId',
  requireMembership                         as express.RequestHandler,
  requireRole('owner', 'developer')         as express.RequestHandler,
  deleteTask                                as express.RequestHandler
);

export default router;

import { Response } from 'express';
import type { WorkspaceRequest } from '../middleware/workspaceMiddleware';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import mongoose from 'mongoose';
import axios from 'axios';
import Workspace from '../models/Workspace';
import Membership from '../models/Membership';
import Task from '../models/Task';
import Integration from '../models/Integration';
import User from '../models/User';
import PendingInvite from '../models/PendingInvite';
import { getIO } from '../socket';
import { decrypt } from '../utils/crypto';
import AuditLog from '../models/AuditLog';
import { sendInviteEmail } from '../services/emailService';

async function audit(
  workspaceId: mongoose.Types.ObjectId | string,
  actorId: string | undefined | null,
  action: string,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    const doc: Record<string, unknown> = { workspace: workspaceId, action, metadata: meta };
    if (actorId) doc.actor = actorId;
    await AuditLog.create(doc);
  } catch { /* non-critical */ }
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

function toSlug(name: string): string {
  return name.toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// ─── Workspace CRUD ────────────────────────────────────────────────────────────

// POST /api/workspaces
export const createWorkspace = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { name, taskIdPrefix } = req.body;
    const userId = req.userId;

    if (!name?.trim()) {
      res.status(400).json({ success: false, message: 'Workspace name is required.' });
      return;
    }

    let slug = toSlug(name);
    const exists = await Workspace.findOne({ slug });
    if (exists) slug = `${slug}-${Date.now().toString(36)}`;

    const workspace = await Workspace.create({
      name: name.trim(),
      slug,
      owner: userId,
      ...(taskIdPrefix ? { taskIdPrefix: String(taskIdPrefix).toUpperCase().replace(/[^A-Z0-9]/g, '') } : {}),
    });

    await Membership.create({ user: userId, workspace: workspace._id, role: 'owner' });

    const memberCount = await Membership.countDocuments({ user: userId });
    if (memberCount === 1) {
      await Task.updateMany({ workspace: { $exists: false } }, { $set: { workspace: workspace._id } });
    }

    res.status(201).json({ success: true, data: workspace });
  } catch (err) {
    console.error('[Workspace] create error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/workspaces/mine
export const getMyWorkspaces = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const memberships = await Membership.find({ user: userId }).populate('workspace');
    const data = memberships.map(m => ({
      ...(m.workspace as any).toObject(),
      role: m.role,
    }));
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/workspaces/:slug
export const getWorkspace = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    res.status(200).json({ success: true, data: { ...workspace.toObject(), role: req.userRole } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// DELETE /api/workspaces/:slug
export const deleteWorkspace = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const id = workspace._id;

    await Task.deleteMany({ workspace: id });
    await Membership.deleteMany({ workspace: id });
    await PendingInvite.deleteMany({ workspace: id });
    await Integration.deleteMany({ workspace: id });
    await AuditLog.deleteMany({ workspace: id });
    await Workspace.deleteOne({ _id: id });

    try { getIO().to(`workspace:${workspace.slug}`).emit('workspace:deleted', { slug: workspace.slug }); } catch { /* not critical */ }

    res.status(200).json({ success: true, message: 'Workspace deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── Members ──────────────────────────────────────────────────────────────────

export const getMembers = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const members = await Membership.find({ workspace: workspace._id }).populate('user', 'name email');
    res.status(200).json({ success: true, data: members });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const inviteMember = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { email, role = 'developer' } = req.body;

    if (!email) {
      res.status(400).json({ success: false, message: 'Email is required.' });
      return;
    }
    if (!['developer', 'viewer'].includes(role)) {
      res.status(400).json({ success: false, message: 'Role must be developer or viewer.' });
      return;
    }

    // Check if user is already a member
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      const alreadyMember = await Membership.findOne({ user: existingUser._id, workspace: workspace._id });
      if (alreadyMember) {
        res.status(400).json({ success: false, message: 'User is already a member of this workspace.' });
        return;
      }
    }

    // Check for existing pending invite — resend if found
    const existingInvite = await PendingInvite.findOne({ email: email.toLowerCase(), workspace: workspace._id });
    if (existingInvite) {
      existingInvite.role = role;
      existingInvite.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await existingInvite.save();
      const inviter = await User.findById(req.userId).select('name');
      sendInviteEmail(email, inviter?.name ?? 'A team member', workspace.name, role, existingInvite.token)
        .catch(err => console.error('[invite] resend failed:', err));
      res.status(200).json({ success: true, message: 'Invitation resent.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    await PendingInvite.create({
      workspace: workspace._id,
      email: email.toLowerCase(),
      role,
      token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      invitedBy: req.userId,
    });

    const inviter = await User.findById(req.userId).select('name');
    sendInviteEmail(email, inviter?.name ?? 'A team member', workspace.name, role, token)
      .catch(err => console.error('[invite] email failed:', err));

    await audit(workspace._id, req.userId, 'member.invited', { email, role });
    res.status(201).json({ success: true, message: 'Invitation sent successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const getPendingInvites = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const invites = await PendingInvite.find({ workspace: workspace._id, expiresAt: { $gt: new Date() } })
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: invites });
  } catch {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const revokePendingInvite = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { inviteId } = req.params;
    await PendingInvite.deleteOne({ _id: inviteId, workspace: workspace._id });
    res.status(200).json({ success: true, message: 'Invite revoked.' });
  } catch {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const acceptInvite = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const invite = await PendingInvite.findOne({ token, expiresAt: { $gt: new Date() } });
    if (!invite) {
      res.status(400).json({ success: false, message: 'Invite link is invalid or has expired.' });
      return;
    }

    const user = await User.findById(req.userId);
    if (!user) {
      res.status(401).json({ success: false, message: 'User not found.' });
      return;
    }

    if (user.email !== invite.email) {
      res.status(403).json({
        success: false,
        message: `This invite was sent to ${invite.email}. Please log in with that account.`,
      });
      return;
    }

    const alreadyMember = await Membership.findOne({ user: user._id, workspace: invite.workspace });
    if (alreadyMember) {
      await PendingInvite.deleteOne({ _id: invite._id });
      const ws = await Workspace.findById(invite.workspace);
      res.status(200).json({ success: true, message: 'You are already a member.', data: ws });
      return;
    }

    const membership = await Membership.create({ user: user._id, workspace: invite.workspace, role: invite.role });
    await PendingInvite.deleteOne({ _id: invite._id });

    const ws = await Workspace.findById(invite.workspace);
    const populated = await Membership.findById(membership._id).populate('user', 'name email');
    try { getIO().to(`workspace:${ws!.slug}`).emit('member:added', { member: populated }); } catch { /* not critical */ }
    res.status(200).json({ success: true, message: `You've joined "${ws?.name}"!`, data: ws });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const updateMemberRole = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { userId: targetId } = req.params;
    const { role } = req.body;

    if (!['developer', 'viewer'].includes(role)) {
      res.status(400).json({ success: false, message: 'Role must be developer or viewer.' });
      return;
    }
    if (String(workspace.owner) === String(targetId)) {
      res.status(400).json({ success: false, message: 'Cannot change owner role.' });
      return;
    }

    const m = await Membership.findOneAndUpdate(
      { user: targetId, workspace: workspace._id },
      { role },
      { new: true }
    ).populate('user', 'name email');

    if (!m) {
      res.status(404).json({ success: false, message: 'Member not found.' });
      return;
    }

    try { getIO().to(`workspace:${workspace.slug}`).emit('member:role-updated', { userId: targetId, role }); } catch { /* not critical */ }
    await audit(workspace._id, req.userId, 'member.role_updated', { targetId, role });

    res.status(200).json({ success: true, data: m });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const removeMember = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { userId: targetId } = req.params;

    if (String(workspace.owner) === String(targetId)) {
      res.status(400).json({ success: false, message: 'Cannot remove the workspace owner.' });
      return;
    }

    await Membership.deleteOne({ user: targetId, workspace: workspace._id });

    try { getIO().to(`workspace:${workspace.slug}`).emit('member:removed', { userId: targetId }); } catch { /* not critical */ }
    await audit(workspace._id, req.userId, 'member.removed', { targetId });

    res.status(200).json({ success: true, message: 'Member removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── Invite Link ──────────────────────────────────────────────────────────────

export const generateInviteLink = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const role = req.body?.role === 'viewer' ? 'viewer' : 'developer';
    const token = jwt.sign(
      { workspaceId: String(workspace._id), slug: workspace.slug, role },
      JWT_SECRET,
      { expiresIn: '7d' } as jwt.SignOptions
    );
    res.status(200).json({ success: true, token });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

export const joinByLink = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { token } = req.params;
    const userId = req.userId;

    let payload: { workspaceId: string; slug: string; role?: string };
    try {
      payload = jwt.verify(String(token), JWT_SECRET) as { workspaceId: string; slug: string; role?: string };
    } catch {
      res.status(400).json({ success: false, message: 'Invalid or expired invite link.' });
      return;
    }

    const workspace = await Workspace.findById(payload.workspaceId);
    if (!workspace) {
      res.status(404).json({ success: false, message: 'Workspace not found.' });
      return;
    }

    const existing = await Membership.findOne({ user: userId, workspace: workspace._id });
    if (existing) {
      res.status(200).json({ success: true, data: workspace, message: 'Already a member.' });
      return;
    }

    const role = payload.role === 'viewer' ? 'viewer' : 'developer';
    const membership = await Membership.create({ user: userId, workspace: workspace._id, role });
    const populated = await Membership.findById(membership._id).populate('user', 'name email');
    try { getIO().to(`workspace:${workspace.slug}`).emit('member:added', { member: populated }); } catch { /* not critical */ }
    res.status(201).json({ success: true, data: workspace });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ─── Bidirectional sync: Kanban → Git ────────────────────────────────────────

const statusLabels: Record<string, string> = {
  'todo':        'moved back to 📋 **To Do**',
  'in-progress': 'moved to 🔄 **In Progress**',
  'done':        'marked as ✅ **Done**',
};

async function notifyLinkedPRs(
  workspaceId: string,
  taskId: string,
  linkedPRs: Array<{ prId: string; url?: string; provider: 'github' | 'gitlab' }>,
  newStatus: string
): Promise<void> {
  const body = `**[Task Manager]** Task \`${taskId}\` has been ${statusLabels[newStatus] ?? `updated to **${newStatus}**`}.`;

  for (const pr of linkedPRs) {
    if (!pr.url) continue;
    try {
      const integration = await Integration.findOne({ workspace: workspaceId, provider: pr.provider });
      if (!integration) continue;
      const token = decrypt(integration.accessToken);

      if (pr.provider === 'github') {
        const repoFullName = pr.url.replace('https://github.com/', '').split('/pull/')[0];
        await axios.post(
          `https://api.github.com/repos/${repoFullName}/issues/${pr.prId}/comments`,
          { body },
          { headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github+json' } }
        );
      } else if (pr.provider === 'gitlab') {
        const projectPath = pr.url.replace('https://gitlab.com/', '').split('/-/merge_requests/')[0];
        await axios.post(
          `https://gitlab.com/api/v4/projects/${encodeURIComponent(projectPath)}/merge_requests/${pr.prId}/notes`,
          { body },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
      console.log(`[sync] Posted status comment to ${pr.provider} PR #${pr.prId}`);
    } catch (err: any) {
      console.warn(`[sync] Could not comment on ${pr.provider} PR #${pr.prId}:`, err?.response?.data || err?.message);
    }
  }
}

// ─── Tasks (workspace-scoped) ─────────────────────────────────────────────────

// GET /api/workspaces/:slug/tasks
export const getTasks = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { status, priority, assignee, search, page = '1', limit = '50' } = req.query;

    const filter: Record<string, unknown> = { workspace: workspace._id };
    const VALID_STATUSES   = ['todo', 'in-progress', 'done'];
    const VALID_PRIORITIES = ['low', 'medium', 'high'];
    if (status   && VALID_STATUSES.includes(String(status)))                             filter.status     = String(status);
    if (priority && VALID_PRIORITIES.includes(String(priority)))                         filter.priority   = String(priority);
    if (assignee && mongoose.Types.ObjectId.isValid(String(assignee)))                   filter.assignedTo = String(assignee);
    if (search) {
      filter.$or = [
        { title:  { $regex: String(search), $options: 'i' } },
        { taskId: { $regex: String(search), $options: 'i' } },
      ];
    }

    const pageNum  = Math.max(1, Number.parseInt(page as string, 10));
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit as string, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate('assignedTo', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Task.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: tasks,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/workspaces/:slug/tasks/stats
export const getTaskStats = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const stats = await Task.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(workspace._id)) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const result: Record<string, number> = { todo: 0, 'in-progress': 0, done: 0, total: 0 };
    for (const s of stats) {
      result[s._id] = s.count;
      result.total += s.count;
    }
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/workspaces/:slug/tasks
export const createTask = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { title, description, priority, status, assignedTo, dueDate, labels, estimatedHours } = req.body;

    if (!title?.trim()) {
      res.status(400).json({ success: false, message: 'Title is required.' });
      return;
    }

    const prefix = (workspace.taskIdPrefix as string) || 'TASK';
    const lastTask = await Task.findOne({ workspace: workspace._id })
      .sort({ createdAt: -1 })
      .select('taskId')
      .lean();
    const lastNum = lastTask?.taskId ? Number.parseInt(lastTask.taskId.split('-').pop() ?? '0', 10) : 0;
    const taskId = `${prefix}-${Number.isNaN(lastNum) ? 1 : lastNum + 1}`;

    const task = await Task.create({
      taskId,
      title: title.trim(),
      description,
      priority: priority || 'medium',
      status: status || 'todo',
      workspace: workspace._id,
      assignedTo: assignedTo || null,
      dueDate: dueDate || null,
      labels: labels || [],
      estimatedHours: estimatedHours || null,
    });

    await task.populate('assignedTo', 'name email');

    try { getIO().to(`workspace:${workspace.slug}`).emit('task:created', task); } catch { /* socket not critical */ }
    await audit(workspace._id, req.userId, 'task.created', { taskId, title: title.trim() });

    res.status(201).json({ success: true, data: task });
  } catch (err) {
    console.error('[Task] create error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PATCH /api/workspaces/:slug/tasks/bulk
export const bulkUpdateTasks = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { taskIds, update } = req.body;

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ success: false, message: 'taskIds array is required.' });
      return;
    }
    const validTaskIds = taskIds.filter((id: unknown) => mongoose.Types.ObjectId.isValid(String(id)));
    if (validTaskIds.length === 0) {
      res.status(400).json({ success: false, message: 'No valid task IDs provided.' });
      return;
    }

    const allowed = ['status', 'priority', 'assignedTo'];
    const sanitized: Record<string, unknown> = {};
    for (const key of allowed) {
      if (update?.[key] !== undefined) sanitized[key] = update[key];
    }

    if (Object.keys(sanitized).length === 0) {
      res.status(400).json({ success: false, message: 'No valid fields to update.' });
      return;
    }

    const result = await Task.updateMany(
      { _id: { $in: validTaskIds }, workspace: workspace._id },
      { $set: sanitized }
    );

    try { getIO().to(`workspace:${workspace.slug}`).emit('tasks:bulk-updated', { taskIds, update: sanitized }); } catch { /* not critical */ }

    res.status(200).json({ success: true, data: { modifiedCount: result.modifiedCount } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/workspaces/:slug/tasks/:taskId
export const updateTask = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { taskId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(taskId))) {
      res.status(400).json({ success: false, message: 'Invalid task ID.' });
      return;
    }
    const { title, description, priority, status, assignedTo, dueDate, labels, estimatedHours } = req.body;

    const oldTask = await Task.findOne({ _id: taskId, workspace: workspace._id }).select('status taskId linkedPRs');

    const update: Record<string, unknown> = {};
    if (title          !== undefined) update.title          = title;
    if (description    !== undefined) update.description    = description;
    if (priority       !== undefined) update.priority       = priority;
    if (status         !== undefined) update.status         = status;
    if (assignedTo     !== undefined) update.assignedTo     = assignedTo || null;
    if (dueDate        !== undefined) update.dueDate        = dueDate;
    if (labels         !== undefined) update.labels         = labels;
    if (estimatedHours !== undefined) update.estimatedHours = estimatedHours;

    const task = await Task.findOneAndUpdate(
      { _id: taskId, workspace: workspace._id },
      update,
      { new: true, runValidators: true }
    ).populate('assignedTo', 'name email');

    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found in this workspace.' });
      return;
    }

    try { getIO().to(`workspace:${workspace.slug}`).emit('task:updated', task); } catch { /* not critical */ }
    await audit(workspace._id, req.userId, 'task.updated', { taskId: task.taskId, changes: Object.keys(update) });

    if (oldTask && status && oldTask.status !== status && oldTask.linkedPRs && oldTask.linkedPRs.length > 0) {
      notifyLinkedPRs(String(workspace._id), oldTask.taskId, oldTask.linkedPRs ?? [], status).catch(() => {});
    }

    res.status(200).json({ success: true, data: task });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/workspaces/:slug/analytics
export const getAnalytics = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;

    const tasks = await Task.find({ workspace: workspace._id })
      .select('taskId title status createdAt updatedAt commits linkedPRs')
      .lean();

    // Task stats
    const taskStats = { todo: 0, 'in-progress': 0, done: 0, total: tasks.length };
    for (const t of tasks) {
      if (t.status === 'todo') taskStats.todo++;
      else if (t.status === 'in-progress') taskStats['in-progress']++;
      else if (t.status === 'done') taskStats.done++;
    }

    // Flatten all commits
    type CommitEntry = { taskId: string; taskTitle: string; author: string; timestamp: string; message: string; url: string };
    const allCommits: CommitEntry[] = [];
    for (const task of tasks) {
      for (const c of task.commits ?? []) {
        allCommits.push({ taskId: task.taskId, taskTitle: task.title, author: c.author ?? 'Unknown', timestamp: c.timestamp ?? '', message: c.message, url: c.url ?? '' });
      }
    }

    // Commit activity: last 14 days
    const now = new Date();
    const activityMap: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      activityMap[d.toISOString().split('T')[0]] = 0;
    }
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 13);
    cutoff.setHours(0, 0, 0, 0);
    for (const c of allCommits) {
      if (!c.timestamp) continue;
      const d = new Date(c.timestamp);
      if (d >= cutoff) {
        const key = d.toISOString().split('T')[0];
        if (key in activityMap) activityMap[key]++;
      }
    }
    const commitActivity = Object.entries(activityMap).map(([date, count]) => ({ date, count }));

    // Top contributors
    const contribMap: Record<string, { commitCount: number; tasks: Set<string> }> = {};
    for (const c of allCommits) {
      if (!contribMap[c.author]) contribMap[c.author] = { commitCount: 0, tasks: new Set() };
      contribMap[c.author].commitCount++;
      contribMap[c.author].tasks.add(c.taskId);
    }
    const topContributors = Object.entries(contribMap)
      .map(([author, d]) => ({ author, commitCount: d.commitCount, taskCount: d.tasks.size }))
      .sort((a, b) => b.commitCount - a.commitCount)
      .slice(0, 6);

    // Overtime alerts: commits 22:00–06:00 or weekends (Sat/Sun)
    const overtimeMap: Record<string, { taskId: string; title: string; commits: CommitEntry[] }> = {};
    for (const c of allCommits) {
      if (!c.timestamp) continue;
      const d = new Date(c.timestamp);
      const h = d.getUTCHours();
      const day = d.getUTCDay();
      if (h >= 22 || h < 6 || day === 0 || day === 6) {
        if (!overtimeMap[c.taskId]) overtimeMap[c.taskId] = { taskId: c.taskId, title: c.taskTitle, commits: [] };
        overtimeMap[c.taskId].commits.push(c);
      }
    }
    const overtimeAlerts = Object.values(overtimeMap).sort((a, b) => b.commits.length - a.commits.length);

    // PR stats
    const prStats = { open: 0, merged: 0, closed: 0, total: 0 };
    for (const task of tasks) {
      for (const pr of task.linkedPRs ?? []) {
        prStats.total++;
        if (pr.state === 'open') prStats.open++;
        else if (pr.state === 'merged') prStats.merged++;
        else if (pr.state === 'closed') prStats.closed++;
      }
    }

    // Lead time: done tasks with commits (updatedAt - createdAt)
    const doneTasks = tasks.filter(t => t.status === 'done' && (t.commits ?? []).length > 0);
    let avgLeadDays: number | null = null;
    if (doneTasks.length > 0) {
      const totalMs = doneTasks.reduce((s, t) => s + (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()), 0);
      avgLeadDays = Math.round(totalMs / doneTasks.length / 86400000 * 10) / 10;
    }

    // Recent activity: last 10 commits across all tasks
    const recentActivity = [...allCommits]
      .filter(c => c.timestamp)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10);

    res.status(200).json({
      success: true,
      data: { taskStats, commitActivity, topContributors, overtimeAlerts, prStats, leadTime: { avgDays: avgLeadDays, count: doneTasks.length }, recentActivity },
    });
  } catch (err) {
    console.error('[Analytics] error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/workspaces/:slug/audit
export const getAuditLog = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const limit = Math.min(100, Number.parseInt(req.query.limit as string || '50', 10));

    const logs = await AuditLog.find({ workspace: workspace._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('actor', 'name email')
      .lean();

    res.status(200).json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// DELETE /api/workspaces/:slug/tasks/:taskId
export const deleteTask = async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = req.workspace!;
    const { taskId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(taskId))) {
      res.status(400).json({ success: false, message: 'Invalid task ID.' });
      return;
    }

    const task = await Task.findOneAndDelete({ _id: taskId, workspace: workspace._id });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found in this workspace.' });
      return;
    }

    try { getIO().to(`workspace:${workspace.slug}`).emit('task:deleted', taskId); } catch { /* not critical */ }
    await audit(workspace._id, req.userId, 'task.deleted', { taskId: task.taskId, title: task.title });

    res.status(200).json({ success: true, message: 'Task deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

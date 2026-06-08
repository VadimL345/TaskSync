import express, { Request, Response, Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Task from '../models/Task';
import Workspace from '../models/Workspace';
import Integration from '../models/Integration';
import AuditLog from '../models/AuditLog';
import { extractTaskIds } from '../services/syncService';
import { getIO } from '../socket';

async function auditSystem(
  workspaceId: mongoose.Types.ObjectId | string | undefined,
  action: string,
  meta?: Record<string, unknown>
): Promise<void> {
  if (!workspaceId) return;
  try {
    await AuditLog.create({ workspace: workspaceId, action, metadata: meta });
  } catch { /* non-critical */ }
}

const router: Router = express.Router();

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function getWorkspaceInfo(workspaceId?: string): Promise<{ prefix?: string; slug?: string }> {
  if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) return {};
  const ws = await Workspace.findById(workspaceId).select('taskIdPrefix slug').lean();
  return { prefix: ws?.taskIdPrefix, slug: ws?.slug };
}

async function logDelivery(
  workspaceId: string | undefined,
  provider: 'github' | 'gitlab',
  event: string,
  status: 'success' | 'failure',
  errorMessage?: string
): Promise<void> {
  if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) return;
  const wsObjectId = new mongoose.Types.ObjectId(workspaceId);
  try {
    const deliveryId = crypto.randomBytes(8).toString('hex');
    await Integration.findOneAndUpdate(
      { workspace: wsObjectId, provider },
      {
        $push: {
          webhookDeliveries: {
            $each: [{ deliveryId, event, status, receivedAt: new Date(), errorMessage }],
            $slice: -50,
          },
        },
      }
    );
  } catch {
    // non-critical — don't let logging failure affect response
  }
}

async function processCommits(
  commits: Array<{ id: string; url: string; message: string; author: string; timestamp: string }>,
  branchName: string,
  repoFullName: string,
  source: 'github' | 'gitlab',
  workspaceId?: string,
  prefix?: string,
  workspaceSlug?: string
): Promise<void> {
  for (const commit of commits) {
    const taskIds = extractTaskIds(commit.message, prefix);
    for (const taskId of taskIds) {
      try {
        const filter: Record<string, unknown> = { taskId };
        if (workspaceId) filter.workspace = workspaceId;

        const task = await Task.findOne(filter);
        if (!task) continue;

        if (task.status !== 'done') task.status = 'in-progress';

        const alreadyLinked = task.commits?.some(c => c.id === commit.id);
        if (!alreadyLinked) {
          task.commits = task.commits ?? [];
          task.commits.push({ id: commit.id, url: commit.url, message: commit.message, author: commit.author, timestamp: commit.timestamp });

          const branchExists = task.linkedBranches?.some(b => b.name === branchName && b.repoFullName === repoFullName);
          if (!branchExists && branchName) {
            task.linkedBranches = task.linkedBranches ?? [];
            task.linkedBranches.push({ name: branchName, repoFullName, provider: source });
          }

          task.branchName = branchName;
          task.repositorySource = source;
          await task.save();
          if (workspaceSlug) {
            try { getIO().to(`workspace:${workspaceSlug}`).emit('task:updated', task); } catch { /* not critical */ }
          }
          await auditSystem(task.workspace, 'task.auto_updated', {
            taskId: task.taskId, trigger: 'commit', source,
            author: commit.author, commitId: commit.id.slice(0, 7),
          });
          console.log(`[${source}] Task ${taskId} updated with commit ${commit.id}`);
        }
      } catch (err) {
        console.error(`[${source}] Error updating task ${taskId}:`, err);
      }
    }
  }
}

// ─── GitHub ───────────────────────────────────────────────────────────────────

const verifyGitHubSignature = (req: Request): boolean => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    console.error('[GitHub] GITHUB_WEBHOOK_SECRET is not set — rejecting request.');
    return false;
  }
  const signature = req.headers['x-hub-signature-256'] as string;
  if (!signature) return false;
  const digest = 'sha256=' + crypto.createHmac('sha256', secret).update(req.rawBody ?? '').digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
  } catch {
    return false;
  }
};

router.post('/github', async (req: Request, res: Response): Promise<void> => {
  if (!verifyGitHubSignature(req)) {
    res.status(401).json({ success: false, message: 'Invalid signature.' });
    return;
  }

  const workspaceId = req.query.workspaceId as string | undefined;
  const event = req.headers['x-github-event'] as string;
  const safeEvent = String(event ?? '').replace(/[^\w\s-]/g, '');
  console.log(`[GitHub] Event: ${safeEvent}`);

  try {
    const { prefix, slug } = await getWorkspaceInfo(workspaceId);

    if (event === 'push') {
      type RawCommit = { id: string; url?: string; message: string; author?: { name?: string }; timestamp?: string };
      const branchName = (req.body.ref as string)?.replace('refs/heads/', '') ?? '';
      const repoFullName: string = req.body.repository?.full_name ?? '';
      const commits = ((req.body.commits ?? []) as RawCommit[]).map(c => ({
        id: c.id, url: c.url ?? '', message: c.message,
        author: c.author?.name ?? 'Unknown', timestamp: c.timestamp ?? '',
      }));
      await processCommits(commits, branchName, repoFullName, 'github', workspaceId, prefix, slug);
    }

    if (event === 'pull_request') {
      const pr = req.body.pull_request ?? {};
      const action: string = req.body.action ?? '';
      const prId   = String(pr.number ?? '');
      const prTitle: string = pr.title ?? '';
      const prUrl: string   = pr.html_url ?? '';
      const prState = action === 'closed' && pr.merged ? 'merged' : action === 'closed' ? 'closed' : 'open';
      const sourceBranch: string = pr.head?.ref ?? '';

      const taskIds = [...new Set([
        ...extractTaskIds(prTitle, prefix),
        ...extractTaskIds(pr.body ?? '', prefix),
        ...extractTaskIds(sourceBranch, prefix),
      ])];

      for (const taskId of taskIds) {
        const filter: Record<string, unknown> = { taskId };
        if (workspaceId) filter.workspace = workspaceId;
        const task = await Task.findOne(filter);
        if (!task) continue;

        if (prState === 'merged' && task.status !== 'done') {
          task.status = 'done';
          console.log(`[GitHub PR] ${taskId} → done`);
        } else if (prState === 'open' && task.status === 'todo') {
          task.status = 'in-progress';
          console.log(`[GitHub PR] ${taskId} → in-progress`);
        }

        const existing = task.linkedPRs?.find(p => p.prId === prId);
        if (existing) {
          existing.state = prState;
        } else {
          task.linkedPRs = task.linkedPRs ?? [];
          task.linkedPRs.push({ prId, title: prTitle, url: prUrl, state: prState, provider: 'github' });
        }

        task.repositorySource = 'github';
        await task.save();
        if (slug) {
          try { getIO().to(`workspace:${slug}`).emit('task:updated', task); } catch { /* not critical */ }
        }
        await auditSystem(task.workspace, 'task.auto_updated', {
          taskId: task.taskId, trigger: 'pull_request', source: 'github', prId, prState,
        });
      }
    }

    await logDelivery(workspaceId, 'github', event, 'success');
    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error('[GitHub] Webhook processing error:', err);
    await logDelivery(workspaceId, 'github', event, 'failure', err?.message);
    res.status(500).json({ success: false });
  }
});

// ─── GitLab ───────────────────────────────────────────────────────────────────

const verifyGitLabToken = (req: Request): boolean => {
  const secret = process.env.GITLAB_WEBHOOK_SECRET;
  if (!secret) {
    console.error('[GitLab] GITLAB_WEBHOOK_SECRET is not set — rejecting request.');
    return false;
  }
  return req.headers['x-gitlab-token'] === secret;
};

router.post('/gitlab', async (req: Request, res: Response): Promise<void> => {
  if (!verifyGitLabToken(req)) {
    res.status(401).json({ success: false, message: 'Invalid GitLab token.' });
    return;
  }

  const workspaceId = req.query.workspaceId as string | undefined;
  const event = req.headers['x-gitlab-event'] as string;
  const safeEvent = String(event ?? '').replace(/[^\w\s-]/g, '');
  console.log(`[GitLab] Event: ${safeEvent}`);

  try {
    const { prefix, slug } = await getWorkspaceInfo(workspaceId);

    if (event === 'Push Hook' || event === 'Tag Push Hook') {
      type RawCommit = { id: string; url?: string; message: string; author?: { name?: string }; timestamp?: string };
      const branchName = (req.body.ref as string)?.replace('refs/heads/', '') ?? '';
      const repoFullName: string = req.body.project?.path_with_namespace ?? req.body.repository?.name ?? '';
      const commits = ((req.body.commits ?? []) as RawCommit[]).map(c => ({
        id: c.id, url: c.url ?? '', message: c.message,
        author: c.author?.name ?? 'Unknown', timestamp: c.timestamp ?? '',
      }));
      await processCommits(commits, branchName, repoFullName, 'gitlab', workspaceId, prefix, slug);
    }

    if (event === 'Merge Request Hook') {
      const attrs = req.body.object_attributes ?? {};
      const mrState: string = attrs.state ?? '';
      const action: string  = attrs.action ?? '';
      const prId   = String(attrs.iid ?? '');
      const prTitle: string = attrs.title ?? '';
      const prUrl: string   = attrs.url   ?? '';
      const sourceBranch: string = attrs.source_branch ?? '';
      const prState = mrState === 'merged' ? 'merged' : action === 'close' ? 'closed' : 'open';

      const taskIds = [...new Set([
        ...extractTaskIds(prTitle, prefix),
        ...extractTaskIds(attrs.description ?? '', prefix),
        ...extractTaskIds(sourceBranch, prefix),
      ])];

      for (const taskId of taskIds) {
        const filter: Record<string, unknown> = { taskId };
        if (workspaceId) filter.workspace = workspaceId;
        const task = await Task.findOne(filter);
        if (!task) continue;

        if (prState === 'merged' && task.status !== 'done') {
          task.status = 'done';
          console.log(`[GitLab MR] ${taskId} → done`);
        } else if (prState === 'open' && task.status === 'todo') {
          task.status = 'in-progress';
          console.log(`[GitLab MR] ${taskId} → in-progress`);
        }

        const existing = task.linkedPRs?.find(p => p.prId === prId && p.provider === 'gitlab');
        if (existing) {
          existing.state = prState;
        } else {
          task.linkedPRs = task.linkedPRs ?? [];
          task.linkedPRs.push({ prId, title: prTitle, url: prUrl, state: prState, provider: 'gitlab' });
        }

        task.branchName = task.branchName || sourceBranch;
        task.repositorySource = 'gitlab';
        await task.save();
        if (slug) {
          try { getIO().to(`workspace:${slug}`).emit('task:updated', task); } catch { /* not critical */ }
        }
        await auditSystem(task.workspace, 'task.auto_updated', {
          taskId: task.taskId, trigger: 'merge_request', source: 'gitlab', prId, prState,
        });
      }
    }

    await logDelivery(workspaceId, 'gitlab', event, 'success');
    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error('[GitLab] Webhook processing error:', err);
    await logDelivery(workspaceId, 'gitlab', event, 'failure', err?.message);
    res.status(500).json({ success: false });
  }
});

export default router;

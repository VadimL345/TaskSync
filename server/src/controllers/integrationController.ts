import { Request, Response } from 'express';
import axios from 'axios';
import Membership from '../models/Membership';
import Integration from '../models/Integration';
import { encrypt, decrypt } from '../utils/crypto';
import mongoose from 'mongoose';

function sanitizeProvider(p: unknown): 'github' | 'gitlab' | null {
  if (p === 'github') return 'github';
  if (p === 'gitlab') return 'gitlab';
  return null;
}
function isValidProvider(p: unknown): p is 'github' | 'gitlab' {
  return sanitizeProvider(p) !== null;
}
function isValidObjectId(id: unknown): boolean {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}
function isValidRepoName(name: unknown): boolean {
  return typeof name === 'string' && /^[\w.\-]+\/[\w.\-]+$/.test(name);
}
function isValidRepoId(id: unknown): boolean {
  return typeof id === 'string' && /^\d+$/.test(id);
}

async function validateOAuthCallback(
  req: Request, res: Response
): Promise<{ workspaceId: string; userId: string } | null> {
  const { code, workspaceId } = req.body;
  if (!code || !workspaceId) {
    res.status(400).json({ success: false, message: 'Code and workspaceId are required.' });
    return null;
  }
  if (!isValidObjectId(workspaceId)) {
    res.status(400).json({ success: false, message: 'Invalid workspaceId.' });
    return null;
  }
  const userId = (req as any).userId;
  const membership = await Membership.findOne({
    user: userId,
    workspace: new mongoose.Types.ObjectId(workspaceId),
    role: { $in: ['owner', 'developer'] },
  });
  if (!membership) {
    res.status(403).json({ success: false, message: 'Access denied to this workspace.' });
    return null;
  }
  return { workspaceId, userId };
}

async function getIntegration(
  workspace: any,
  providerRaw: unknown,
  res: Response
): Promise<{ safeProvider: 'github' | 'gitlab'; integration: InstanceType<typeof Integration> } | null> {
  const safeProvider = sanitizeProvider(providerRaw);
  if (!safeProvider) {
    res.status(400).json({ success: false, message: 'Invalid provider.' });
    return null;
  }
  const integration = await Integration.findOne({ workspace: workspace._id, provider: safeProvider });
  if (!integration) {
    res.status(404).json({ success: false, message: `${safeProvider} not connected.` });
    return null;
  }
  return { safeProvider, integration };
}

const GITHUB_CLIENT_ID     = process.env.GITHUB_CLIENT_ID;
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET;
const GITLAB_CLIENT_ID     = process.env.GITLAB_CLIENT_ID;
const GITLAB_CLIENT_SECRET = process.env.GITLAB_CLIENT_SECRET;

// ─── OAuth Callbacks ───────────────────────────────────────────────────────────

// POST /api/integrations/github/callback { code, workspaceId }
export const githubCallback = async (req: Request, res: Response): Promise<void> => {
  try {
    const ctx = await validateOAuthCallback(req, res);
    if (!ctx) return;
    const { workspaceId } = ctx;
    const { code } = req.body;

    const tokenRes = await axios.post('https://github.com/login/oauth/access_token', {
      client_id: GITHUB_CLIENT_ID,
      client_secret: GITHUB_CLIENT_SECRET,
      code,
    }, { headers: { Accept: 'application/json' } });

    const { access_token } = tokenRes.data;
    if (!access_token) {
      res.status(400).json({ success: false, message: 'Failed to obtain access token from GitHub.' });
      return;
    }

    await Integration.findOneAndUpdate(
      { workspace: new mongoose.Types.ObjectId(workspaceId), provider: 'github' },
      { accessToken: encrypt(access_token), connectedRepos: [] },
      { upsert: true, new: true }
    );

    res.status(200).json({ success: true, message: 'GitHub connected successfully.' });
  } catch (err: any) {
    console.error('[GitHub OAuth] error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, message: 'Server error during GitHub connection.' });
  }
};

// POST /api/integrations/gitlab/callback { code, workspaceId, redirectUri }
export const gitlabCallback = async (req: Request, res: Response): Promise<void> => {
  try {
    const ctx = await validateOAuthCallback(req, res);
    if (!ctx) return;
    const { workspaceId } = ctx;
    const { code, redirectUri } = req.body;

    const tokenRes = await axios.post('https://gitlab.com/oauth/token', {
      client_id: GITLAB_CLIENT_ID,
      client_secret: GITLAB_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    });

    const { access_token, refresh_token } = tokenRes.data;
    if (!access_token) {
      console.error('[GitLab OAuth] No access_token in response from provider.');
      res.status(400).json({ success: false, message: 'Failed to obtain access token from GitLab.' });
      return;
    }

    await Integration.findOneAndUpdate(
      { workspace: new mongoose.Types.ObjectId(workspaceId), provider: 'gitlab' },
      {
        accessToken:  encrypt(access_token),
        refreshToken: refresh_token ? encrypt(refresh_token) : undefined,
        connectedRepos: [],
      },
      { upsert: true, new: true }
    );

    res.status(200).json({ success: true, message: 'GitLab connected successfully.' });
  } catch (err: any) {
    console.error('[GitLab OAuth] error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, message: 'Server error during GitLab connection.' });
  }
};

// ─── Repo Management ───────────────────────────────────────────────────────────

// GET /api/integrations/:slug/repos?provider=github
export const getAvailableRepos = async (req: Request, res: Response): Promise<void> => {
  try {
    const workspace = (req as any).workspace;
    const result = await getIntegration(workspace, req.query.provider, res);
    if (!result) return;
    const { safeProvider, integration } = result;
    const token = decrypt(integration.accessToken);
    let repos: { id: string; name: string; url: string }[] = [];

    if (safeProvider === 'github') {
      const resp = await axios.get('https://api.github.com/user/repos?per_page=100&sort=updated', {
        headers: { Authorization: `token ${token}` },
      });
      repos = resp.data.map((r: any) => ({ id: String(r.id), name: r.full_name, url: r.html_url }));
    } else if (safeProvider === 'gitlab') {
      const resp = await axios.get('https://gitlab.com/api/v4/projects?membership=true&per_page=100', {
        headers: { Authorization: `Bearer ${token}` },
      });
      repos = resp.data.map((r: any) => ({ id: String(r.id), name: r.path_with_namespace, url: r.web_url }));
    }

    const connectedIds = integration.connectedRepos.map(r => r.repoId);
    const data = repos.map(r => ({ ...r, isConnected: connectedIds.includes(r.id) }));

    res.status(200).json({ success: true, data });
  } catch (err: any) {
    console.error('[getAvailableRepos] error:', err?.response?.data || err?.message || err);
    res.status(500).json({ success: false, message: 'Failed to fetch repositories.' });
  }
};

// GET /api/integrations/:slug/deliveries?provider=github
export const getWebhookDeliveries = async (req: Request, res: Response): Promise<void> => {
  try {
    const workspace = (req as any).workspace;
    const result = await getIntegration(workspace, req.query.provider, res);
    if (!result) return;
    const { integration } = result;

    const deliveries = [...integration.webhookDeliveries].reverse().slice(0, 10);
    res.status(200).json({ success: true, data: deliveries });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch deliveries.' });
  }
};

// POST /api/integrations/:slug/repos/toggle
export const toggleRepo = async (req: Request, res: Response): Promise<void> => {
  try {
    const workspace = (req as any).workspace;
    const { repoId, repoName, shouldConnect } = req.body;
    const result = await getIntegration(workspace, req.body.provider, res);
    if (!result) return;
    const { safeProvider, integration } = result;

    if (shouldConnect && safeProvider === 'github' && !isValidRepoName(repoName)) {
      res.status(400).json({ success: false, message: 'Invalid repository name format.' });
      return;
    }
    if (shouldConnect && safeProvider === 'gitlab' && !isValidRepoId(String(repoId))) {
      res.status(400).json({ success: false, message: 'Invalid repository ID.' });
      return;
    }

    const token = decrypt(integration.accessToken);
    const webhookUrl = `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/webhooks/${safeProvider}?workspaceId=${workspace._id}`;

    if (shouldConnect) {
      let webhookId = '';

      if (safeProvider === 'github') {
        const safeRepoName = String(repoName);
        const [owner, repo] = safeRepoName.split('/').map(encodeURIComponent);
        const hookRes = await axios.post(`https://api.github.com/repos/${owner}/${repo}/hooks`, {
          name: 'web',
          active: true,
          events: ['push', 'pull_request'],
          config: {
            url: webhookUrl,
            content_type: 'json',
            insecure_ssl: '0',
            secret: process.env.GITHUB_WEBHOOK_SECRET,
          },
        }, { headers: { Authorization: `token ${token}` } });
        webhookId = String(hookRes.data.id);
      } else if (safeProvider === 'gitlab') {
        const safeRepoId = String(repoId).replace(/\D/g, '');
        const hookRes = await axios.post(`https://gitlab.com/api/v4/projects/${safeRepoId}/hooks`, {
          url: webhookUrl,
          push_events: true,
          merge_requests_events: true,
          token: process.env.GITLAB_WEBHOOK_SECRET,
        }, { headers: { Authorization: `Bearer ${token}` } });
        webhookId = String(hookRes.data.id);
      }

      integration.connectedRepos.push({ repoId, fullName: repoName, webhookId });
    } else {
      const repo = integration.connectedRepos.find(r => r.repoId === repoId);
      if (repo?.webhookId) {
        try {
          if (safeProvider === 'github') {
            const [dOwner, dRepo] = String(repoName).split('/').map(encodeURIComponent);
            await axios.delete(`https://api.github.com/repos/${dOwner}/${dRepo}/hooks/${repo.webhookId}`, {
              headers: { Authorization: `token ${token}` },
            });
          } else if (safeProvider === 'gitlab') {
            await axios.delete(`https://gitlab.com/api/v4/projects/${String(repoId).replace(/\D/g, '')}/hooks/${repo.webhookId}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        } catch {
          console.warn('[Repo Toggle] Could not delete remote webhook — may already be gone.');
        }
      }
      integration.connectedRepos = integration.connectedRepos.filter(r => r.repoId !== repoId);
    }

    await integration.save();
    res.status(200).json({ success: true, data: integration.connectedRepos });
  } catch (err: any) {
    console.error('[Repo Toggle] error:', err?.response?.data || err);
    res.status(500).json({ success: false, message: 'Failed to toggle repository connection.' });
  }
};

// DELETE /api/integrations/:slug/:provider
export const disconnectIntegration = async (req: Request, res: Response): Promise<void> => {
  try {
    const workspace = (req as any).workspace;
    const result = await getIntegration(workspace, req.params.provider, res);
    if (!result) return;
    const { safeProvider, integration } = result;
    const token = decrypt(integration.accessToken);

    // Remove webhooks from all connected repos
    for (const repo of integration.connectedRepos) {
      if (!repo.webhookId) continue;
      try {
        if (safeProvider === 'github') {
          await axios.delete(`https://api.github.com/repos/${repo.fullName}/hooks/${repo.webhookId}`, {
            headers: { Authorization: `token ${token}` },
          });
        } else if (safeProvider === 'gitlab') {
          await axios.delete(`https://gitlab.com/api/v4/projects/${repo.repoId}/hooks/${repo.webhookId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      } catch {
        console.warn(`[Disconnect] Could not delete webhook for ${repo.fullName} — may already be gone.`);
      }
    }

    // Revoke the OAuth grant on the provider side so next connect requires fresh auth
    if (safeProvider === 'github') {
      if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
        console.error('[Disconnect] GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET not set — grant revocation skipped. GitHub will auto-approve next OAuth.');
      } else {
        try {
          // DELETE /grant removes the entire app authorization, not just the token
          await axios.delete(`https://api.github.com/applications/${GITHUB_CLIENT_ID}/token`, {
            auth: { username: GITHUB_CLIENT_ID, password: GITHUB_CLIENT_SECRET },
            data: { access_token: token },
            headers: { Accept: 'application/vnd.github+json' },
          });
          console.log('[Disconnect] GitHub grant revoked successfully.');
        } catch (err: any) {
          console.warn('[Disconnect] GitHub grant revocation failed — token may already be invalid.', err?.response?.data || err?.message);
        }
      }
    } else if (safeProvider === 'gitlab') {
      if (!GITLAB_CLIENT_ID || !GITLAB_CLIENT_SECRET) {
        console.error('[Disconnect] GITLAB_CLIENT_ID or GITLAB_CLIENT_SECRET not set — token revocation skipped.');
      } else {
        try {
          const params = new URLSearchParams({
            token,
            client_id: GITLAB_CLIENT_ID,
            client_secret: GITLAB_CLIENT_SECRET,
            token_type_hint: 'access_token',
          });
          await axios.post('https://gitlab.com/oauth/revoke', params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          });
          console.log('[Disconnect] GitLab token revoked successfully.');
        } catch (err: any) {
          console.warn('[Disconnect] GitLab token revocation failed — token may already be invalid.', err?.response?.data || err?.message);
        }
      }
    }

    await Integration.deleteOne({ _id: integration._id });
    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error('[Disconnect] error:', err?.response?.data || err);
    res.status(500).json({ success: false, message: 'Failed to disconnect integration.' });
  }
};

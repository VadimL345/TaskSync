import express from 'express';
import {
  githubCallback,
  gitlabCallback,
  getAvailableRepos,
  toggleRepo,
  getWebhookDeliveries,
  disconnectIntegration,
} from '../controllers/integrationController';
import { protect } from '../middleware/authMiddleware';
import { requireMembership } from '../middleware/workspaceMiddleware';

const router = express.Router();

// OAuth Callbacks — require authenticated user
router.post('/github/callback', protect, githubCallback);
router.post('/gitlab/callback', protect, gitlabCallback);

// Workspace-specific management
router.get('/:slug/repos',       protect, requireMembership, getAvailableRepos);
router.post('/:slug/repos/toggle', protect, requireMembership, toggleRepo);
router.get('/:slug/deliveries',     protect, requireMembership, getWebhookDeliveries);
router.delete('/:slug/:provider',   protect, requireMembership, disconnectIntegration);

export default router;

import { Request, Response, NextFunction } from 'express';
import Workspace from '../models/Workspace';
import Membership from '../models/Membership';
import type { Role } from '../models/Membership';

export interface WorkspaceRequest extends Request {
  userId?: string;
  workspace?: InstanceType<typeof Workspace>;
  userRole?: Role;
}

// Verify user is member of workspace (slug from params)
export const requireMembership = async (
  req: WorkspaceRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { slug } = req.params;
  try {
    const workspace = await Workspace.findOne({ slug });
    if (!workspace) {
      res.status(404).json({ success: false, message: 'Workspace not found.' });
      return;
    }

    const membership = await Membership.findOne({
      user: req.userId,
      workspace: workspace._id,
    });

    if (!membership) {
      res.status(403).json({ success: false, message: 'Access denied. You are not a member.' });
      return;
    }

    req.workspace = workspace as InstanceType<typeof Workspace>;
    req.userRole  = membership.role;
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// Restrict to specific roles
export const requireRole = (...roles: Role[]) =>
  (req: WorkspaceRequest, res: Response, next: NextFunction): void => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      res.status(403).json({
        success: false,
        message: `Requires one of roles: ${roles.join(', ')}`,
      });
      return;
    }
    next();
  };

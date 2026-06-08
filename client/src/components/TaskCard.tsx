import React from 'react';
import { GitBranch, Trash2, Pencil, Calendar, CheckCircle2, GitMerge, GitPullRequest, AlertTriangle } from 'lucide-react';
import { SiGithub, SiGitlab } from 'react-icons/si';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface TaskCardProps {
  _id: string;
  taskId: string;
  title: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  assignedTo?: { _id: string; name: string; email: string } | null;
  dueDate?: string;
  branchName?: string;
  commits?: { id: string; url: string; message: string; author: string; timestamp: string }[];
  linkedPRs?: { prId: string; state: 'open' | 'merged' | 'closed'; provider: 'github' | 'gitlab' }[];
  onDelete: (id: string) => void;
  onDragStart: (id: string) => void;
  onClick: () => void;
  onEdit?: () => void;
  canEdit?: boolean;
  repositorySource?: 'github' | 'gitlab';
}

const priorityAccent: Record<string, string> = {
  high:   'border-l-red-400',
  medium: 'border-l-amber-400',
  low:    'border-l-emerald-400',
};

const priorityBadge: Record<string, string> = {
  high:   'bg-red-50 text-red-600',
  medium: 'bg-amber-50 text-amber-600',
  low:    'bg-emerald-50 text-emerald-600',
};

function getDueDateInfo(iso?: string) {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  const days = diff / (1000 * 60 * 60 * 24);
  const label = new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (diff < 0)  return { label: 'Overdue', cls: 'bg-red-50 text-red-500' };
  if (days <= 3) return { label,            cls: 'bg-amber-50 text-amber-500' };
  return          { label,                  cls: 'bg-gray-50 text-gray-400' };
}

const TaskCard: React.FC<TaskCardProps> = ({
  _id, taskId, title, status, priority, assignedTo, dueDate,
  branchName, commits, repositorySource, linkedPRs,
  onDelete, onDragStart, onClick, onEdit, canEdit = true,
}) => {
  const isDone = status === 'done';
  const hasGitLink = Boolean(branchName || (commits && commits.length > 0));
  const latestCommitUrl = commits && commits.length > 0 ? commits[commits.length - 1]?.url : undefined;
  const dueInfo = getDueDateInfo(dueDate);

  const prBadge = (() => {
    if (!linkedPRs || linkedPRs.length === 0) return null;
    if (linkedPRs.some(p => p.state === 'merged')) return { label: 'merged', cls: 'bg-purple-50 text-purple-600', Icon: GitMerge };
    if (linkedPRs.some(p => p.state === 'open'))   return { label: 'PR open', cls: 'bg-blue-50 text-blue-500', Icon: GitPullRequest };
    return null;
  })();

  const hasOvertime = commits?.some(c => {
    if (!c.timestamp) return false;
    const d = new Date(c.timestamp);
    const h = d.getUTCHours();
    const day = d.getUTCDay();
    return h >= 22 || h < 6 || day === 0 || day === 6;
  }) ?? false;

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={canEdit}
      onDragStart={e => { if (canEdit) { e.stopPropagation(); onDragStart(_id); } }}
      onClick={onClick}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onClick?.(); }}
      className={cn(
        'bg-white rounded-xl mb-3 border border-gray-100 border-l-4 select-none group',
        'shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-150',
        canEdit ? 'cursor-pointer' : 'cursor-default',
        priorityAccent[priority] ?? 'border-l-gray-300',
        isDone && 'opacity-60',
      )}
    >
      <div className="p-4">
        {/* Top row */}
        <div className="flex items-start justify-between mb-2.5 gap-2">
          <span className="text-[11px] font-bold text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded font-mono tracking-wide flex-shrink-0">
            {taskId}
          </span>

          <div className="flex items-center gap-1 flex-shrink-0">
            {hasOvertime && (
              <span title="Commits outside working hours detected" className="text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
              </span>
            )}

            {hasGitLink && (
              <a
                href={latestCommitUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => e.stopPropagation()}
                title={latestCommitUrl ? 'View latest commit' : 'Git connected'}
                className="flex items-center gap-0.5 text-gray-300 hover:text-indigo-400 transition-colors"
              >
                {repositorySource === 'gitlab'
                  ? <SiGitlab className="w-3.5 h-3.5 text-orange-400" />
                  : <SiGithub className="w-3.5 h-3.5 text-gray-700" />}
                {commits && commits.length > 0 && (
                  <span className="text-[11px] font-semibold">{commits.length}</span>
                )}
              </a>
            )}

            {canEdit && onEdit && (
              <button
                onClick={e => { e.stopPropagation(); onEdit(); }}
                className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-indigo-500 rounded transition-all"
                title="Edit task"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}

            {canEdit && (
              <button
                onClick={e => { e.stopPropagation(); onDelete(_id); }}
                className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-400 rounded transition-all"
                title="Delete task"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Title */}
        <p className={cn(
          'text-sm font-semibold leading-snug mb-3',
          isDone ? 'line-through text-gray-400' : 'text-gray-800',
        )}>
          {isDone && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-emerald-400 flex-shrink-0" />}
          {title}
        </p>

        {/* Bottom row */}
        <div className="flex items-center gap-2">
          <span className={cn(
            'text-[11px] px-2 py-0.5 rounded font-semibold capitalize',
            priorityBadge[priority] ?? priorityBadge.medium,
          )}>
            {priority}
          </span>

          <div className="flex items-center gap-1.5 ml-auto">
            {prBadge && (
              <div className={cn('flex items-center gap-1 text-[11px] px-2 py-0.5 rounded font-medium', prBadge.cls)}>
                <prBadge.Icon className="w-3 h-3 flex-shrink-0" />
                {prBadge.label}
              </div>
            )}

            {dueInfo && (
              <div className={cn('flex items-center gap-1 text-[11px] px-2 py-0.5 rounded font-medium', dueInfo.cls)}>
                <Calendar className="w-3 h-3 flex-shrink-0" />
                {dueInfo.label}
              </div>
            )}

            {branchName && !dueInfo && (
              <div className="flex items-center gap-1 text-[11px] text-blue-400 bg-blue-50 px-2 py-0.5 rounded font-medium max-w-[90px]">
                <GitBranch className="w-3 h-3 flex-shrink-0" />
                <span className="truncate">{branchName}</span>
              </div>
            )}

            {assignedTo && (
              <div
                className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center flex-shrink-0 ring-2 ring-white"
                title={assignedTo.name}
              >
                <span className="text-[10px] font-bold text-white leading-none">
                  {assignedTo.name[0].toUpperCase()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaskCard;

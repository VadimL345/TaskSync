import React from 'react';
import {
  X, GitBranch, GitCommit, GitPullRequest, ExternalLink,
  Clock, Tag, AlertCircle, CheckCircle2, CircleDashed,
  Loader2, Calendar, User,
} from 'lucide-react';

interface Commit {
  id: string;
  message: string;
  author: string;
  timestamp: string;
  url?: string;
}

interface LinkedPR {
  prId: string;
  title: string;
  url: string;
  state: 'open' | 'merged' | 'closed';
  provider: 'github' | 'gitlab';
}

interface LinkedBranch {
  name: string;
  repoFullName: string;
  provider: 'github' | 'gitlab';
}

interface Task {
  _id: string;
  taskId: string;
  title: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  assignedTo?: { _id: string; name: string; email: string } | null;
  branchName?: string;
  repositorySource?: 'github' | 'gitlab';
  commits?: Commit[];
  linkedPRs?: LinkedPR[];
  linkedBranches?: LinkedBranch[];
  dueDate?: string;
  labels?: string[];
  estimatedHours?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface TaskDetailPanelProps {
  task: Task;
  onClose: () => void;
  onEdit?: () => void;
}

const statusConfig = {
  'todo':        { label: 'To Do',       icon: CircleDashed,  color: 'text-slate-500 bg-slate-100' },
  'in-progress': { label: 'In Progress', icon: Loader2,       color: 'text-blue-600 bg-blue-50' },
  'done':        { label: 'Done',        icon: CheckCircle2,  color: 'text-emerald-600 bg-emerald-50' },
};

const priorityConfig = {
  low:    { color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  medium: { color: 'text-amber-700 bg-amber-50 border-amber-200' },
  high:   { color: 'text-red-700 bg-red-50 border-red-200' },
};

const prStateStyle: Record<LinkedPR['state'], string> = {
  open:   'bg-blue-50 text-blue-700 border-blue-200',
  merged: 'bg-purple-50 text-purple-700 border-purple-200',
  closed: 'bg-gray-100 text-gray-500 border-gray-200',
};

const sourceLabel: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab' };

function formatDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatDay(iso?: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function shortSha(id: string) {
  return id.startsWith('mr-') ? id : id.slice(0, 7);
}

const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({ task, onClose, onEdit }) => {
  const status   = statusConfig[task.status];
  const StatusIcon = status.icon;
  const priority = priorityConfig[task.priority] ?? priorityConfig.medium;
  const dueDay   = formatDay(task.dueDate);

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-30 bg-black/20 backdrop-blur-[2px]" onClick={onClose} onKeyDown={e => e.key === 'Escape' && onClose()} role="presentation" />

      {/* Panel */}
      <aside className="fixed right-0 top-0 h-full w-full max-w-md z-40 bg-white shadow-2xl flex flex-col border-l border-gray-100 animate-[slideIn_0.2s_ease-out]">

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-gray-100 gap-3">
          <div className="flex-1 min-w-0">
            <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded font-mono">
              {task.taskId}
            </span>
            <h2 className="text-base font-semibold text-gray-900 mt-1 leading-snug">{task.title}</h2>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {onEdit && (
              <button onClick={onEdit}
                className="text-xs text-indigo-600 border border-indigo-200 hover:bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors font-medium">
                Edit
              </button>
            )}
            <button onClick={onClose}
              className="text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full p-1.5 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

          {/* Status + Priority */}
          <div className="flex flex-wrap gap-2">
            <div className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full ${status.color}`}>
              <StatusIcon className="w-3.5 h-3.5" />
              {status.label}
            </div>
            <div className={`text-xs font-medium px-3 py-1.5 rounded-full border capitalize ${priority.color}`}>
              <AlertCircle className="w-3 h-3 inline mr-1" />
              {task.priority}
            </div>
            {dueDay && (
              <div className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                <Calendar className="w-3 h-3" />
                {dueDay}
              </div>
            )}
          </div>

          {/* Assignee */}
          {task.assignedTo && (
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                <User className="w-3 h-3 text-indigo-600" />
              </div>
              <div>
                <p className="text-xs text-gray-400">Assigned to</p>
                <p className="text-sm font-medium text-gray-800">{task.assignedTo.name}</p>
              </div>
            </div>
          )}

          {/* Labels */}
          {task.labels && task.labels.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {task.labels.map(label => (
                <span key={label} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-medium">
                  {label}
                </span>
              ))}
            </div>
          )}

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Description</h3>
            {task.description ? (
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{task.description}</p>
            ) : (
              <p className="text-sm text-gray-400 italic">No description provided.</p>
            )}
          </div>

          {/* Git Info */}
          {(task.branchName || task.repositorySource) && (
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Git Info</h3>
              <div className="bg-gray-50 rounded-xl p-3 space-y-2">
                {task.repositorySource && (
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Tag className="w-3.5 h-3.5 text-gray-400" />
                    <span className="font-medium">Source:</span>
                    <span>{sourceLabel[task.repositorySource] ?? task.repositorySource}</span>
                  </div>
                )}
                {task.branchName && (
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <GitBranch className="w-3.5 h-3.5 text-gray-400" />
                    <span className="font-medium">Branch:</span>
                    <code className="text-xs bg-white border border-gray-200 px-2 py-0.5 rounded font-mono text-blue-600">
                      {task.branchName}
                    </code>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Linked Pull Requests */}
          {task.linkedPRs && task.linkedPRs.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                Pull Requests{' '}
                <span className="ml-1 text-indigo-500">({task.linkedPRs.length})</span>
              </h3>
              <ul className="space-y-2">
                {task.linkedPRs.map(pr => (
                  <li key={pr.prId} className="flex items-center justify-between gap-3 bg-gray-50 rounded-xl px-3 py-2.5 border border-gray-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <GitPullRequest className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                      <span className="text-sm text-gray-700 truncate">{pr.title}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full border capitalize ${prStateStyle[pr.state]}`}>
                        {pr.state}
                      </span>
                      {pr.url && (
                        <a href={pr.url} target="_blank" rel="noopener noreferrer"
                          className="text-gray-400 hover:text-indigo-500 transition-colors">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Linked Branches */}
          {task.linkedBranches && task.linkedBranches.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                Branches{' '}
                <span className="ml-1 text-indigo-500">({task.linkedBranches.length})</span>
              </h3>
              <ul className="space-y-2">
                {task.linkedBranches.map((branch, i) => (
                  <li key={i} className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2.5 border border-gray-100">
                    <GitBranch className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    <div className="min-w-0">
                      <code className="text-xs font-mono text-blue-600 bg-white border border-gray-200 px-1.5 py-0.5 rounded">
                        {branch.name}
                      </code>
                      <span className="text-xs text-gray-400 ml-2">{branch.repoFullName}</span>
                    </div>
                    <span className="ml-auto text-xs text-gray-400 capitalize">{sourceLabel[branch.provider] ?? branch.provider}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Commits */}
          <div>
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
              Commits
              {task.commits && task.commits.length > 0 && (
                <span className="ml-1 text-indigo-500">({task.commits.length})</span>
              )}
            </h3>
            {task.commits && task.commits.length > 0 ? (
              <ul className="space-y-2">
                {task.commits.map((commit) => (
                  <li key={commit.id} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <GitCommit className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                        <code className="text-xs font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {shortSha(commit.id)}
                        </code>
                      </div>
                      {commit.url && (
                        <a href={commit.url} target="_blank" rel="noopener noreferrer"
                          className="text-gray-400 hover:text-indigo-500 transition-colors flex-shrink-0"
                          title="Open commit">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    <p className="text-sm text-gray-700 mt-1.5 leading-snug line-clamp-2">{commit.message}</p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-400">
                      <span>{commit.author}</span>
                      <span>·</span>
                      <span>{formatDate(commit.timestamp)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400 italic">No commits linked yet.</p>
            )}
          </div>

          {/* Timestamps */}
          <div className="border-t border-gray-100 pt-4 space-y-1">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Clock className="w-3 h-3" />
              <span>Created: {formatDate(task.createdAt)}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Clock className="w-3 h-3" />
              <span>Updated: {formatDate(task.updatedAt)}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default TaskDetailPanel;

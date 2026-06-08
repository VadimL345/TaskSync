import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Shield, UserPlus, UserMinus, UserCog,
  CheckSquare, Edit3, Trash2, Loader2, GitBranch, Zap,
} from 'lucide-react';
import api from '../api/axios';
import { useWorkspace } from '../context/WorkspaceContext';

interface AuditEntry {
  _id: string;
  action: string;
  actor: { _id: string; name: string; email: string } | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const ACTION_CONFIG: Record<string, {
  label: (meta?: Record<string, unknown>) => string;
  icon: React.FC<{ className?: string }>;
  color: string;
  bg: string;
}> = {
  'task.created': {
    label: m => `Created task ${m?.taskId ?? ''}`,
    icon: CheckSquare,
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
  },
  'task.updated': {
    label: m => `Updated task ${m?.taskId ?? ''} (${(m?.changes as string[] ?? []).join(', ')})`,
    icon: Edit3,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
  },
  'task.deleted': {
    label: m => `Deleted task ${m?.taskId ?? ''} "${m?.title ?? ''}"`,
    icon: Trash2,
    color: 'text-red-500',
    bg: 'bg-red-50',
  },
  'member.invited': {
    label: m => `Invited ${m?.email ?? ''} as ${m?.role ?? ''}`,
    icon: UserPlus,
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
  },
  'member.role_updated': {
    label: m => `Changed member role to ${m?.role ?? ''}`,
    icon: UserCog,
    color: 'text-amber-600',
    bg: 'bg-amber-50',
  },
  'member.removed': {
    label: _ => 'Removed a member',
    icon: UserMinus,
    color: 'text-red-500',
    bg: 'bg-red-50',
  },
  'task.auto_updated': {
    label: m => {
      const trigger = m?.trigger as string;
      const src = m?.source as string;
      const state = m?.prState as string;
      if (trigger === 'commit') return `Auto-updated ${m?.taskId ?? ''} via ${src ?? 'git'} commit by ${m?.author ?? 'unknown'} (${m?.commitId ?? ''})`;
      return `Auto-moved ${m?.taskId ?? ''} to ${state === 'merged' ? 'done' : 'in-progress'} via ${src ?? 'git'} ${trigger === 'merge_request' ? 'merge request' : 'PR'}`;
    },
    icon: Zap,
    color: 'text-violet-600',
    bg: 'bg-violet-50',
  },
};

const AVATAR_COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-purple-100 text-purple-700',
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7)  return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const AuditLog: React.FC = () => {
  const { slug }  = useParams<{ slug: string }>();
  const navigate  = useNavigate();
  const { activeWorkspace } = useWorkspace();

  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    if (!slug) return;
    api.get(`/workspaces/${slug}/audit`)
      .then(res => { if (res.data.success) setEntries(res.data.data); })
      .catch(() => setError('Failed to load audit log.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const workspaceName = activeWorkspace?.name ?? slug ?? '';

  // Build a stable actor→color map for this render
  const actorColors = new Map<string, string>();
  let ci = 0;
  for (const e of entries) {
    const id = e.actor?._id ?? '';
    if (id && !actorColors.has(id)) {
      actorColors.set(id, AVATAR_COLORS[ci % AVATAR_COLORS.length]);
      ci++;
    }
  }

  // Group by calendar date
  const grouped: { date: string; items: AuditEntry[] }[] = [];
  for (const entry of entries) {
    const date = new Date(entry.createdAt).toLocaleDateString('en-GB', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
    });
    const last = grouped[grouped.length - 1];
    if (last && last.date === date) last.items.push(entry);
    else grouped.push({ date, items: [entry] });
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-200 via-slate-100 to-indigo-100">

      {/* Header */}
      <header className="px-8 py-4 flex items-center justify-between border-b border-white/60 bg-white/70 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Board
          </button>
          <div className="h-6 w-px bg-gray-200" />
          <div>
            <h1 className="text-xl font-bold text-gray-900 leading-none">Audit Log</h1>
            <p className="text-xs text-gray-400 mt-0.5">{workspaceName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Shield className="w-3.5 h-3.5" />
          <span>All workspace actions</span>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-6 py-8">

        {loading && (
          <div className="flex items-center justify-center py-20 text-gray-400">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            <span className="text-sm">Loading…</span>
          </div>
        )}

        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</div>
        )}

        {!loading && !error && entries.length === 0 && (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4 border border-gray-100">
              <Shield className="w-8 h-8 text-gray-300" />
            </div>
            <p className="text-sm font-medium text-gray-500">No activity yet</p>
            <p className="text-xs text-gray-400 mt-1">Actions like creating tasks or inviting members will appear here</p>
          </div>
        )}

        {!loading && grouped.map(group => (
          <div key={group.date} className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide whitespace-nowrap">
                {group.date}
              </span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <div className="space-y-2">
              {group.items.map(entry => {
                const cfg  = ACTION_CONFIG[entry.action] ?? null;
                const Icon = cfg?.icon ?? GitBranch;
                const label = cfg ? cfg.label(entry.metadata) : entry.action;
                const color = cfg?.color ?? 'text-gray-500';
                const bg    = cfg?.bg    ?? 'bg-gray-100';
                const actorId  = entry.actor?._id ?? '';
                const avatarCls = actorColors.get(actorId) ?? AVATAR_COLORS[0];

                return (
                  <div key={entry._id}
                    className="flex items-start gap-3 bg-white rounded-xl px-4 py-3 border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${bg}`}>
                      <Icon className={`w-4 h-4 ${color}`} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800 font-medium">{label}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {entry.actor ? (
                          <>
                            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${avatarCls}`}>
                              {entry.actor.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-xs text-gray-500">{entry.actor.name}</span>
                          </>
                        ) : (
                          <>
                            <div className="w-5 h-5 rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0">
                              <Zap className="w-3 h-3 text-violet-500" />
                            </div>
                            <span className="text-xs text-violet-500 font-medium">Webhook</span>
                          </>
                        )}
                        <span className="text-gray-300 text-xs">·</span>
                        <span className="text-xs text-gray-400" title={fmtDateTime(entry.createdAt)}>
                          {timeAgo(entry.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      </div>
    </div>
  );
};

export default AuditLog;

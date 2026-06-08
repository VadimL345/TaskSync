import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, GitCommit, GitMerge, Users, Clock,
  AlertTriangle, Activity, TrendingUp, CheckCircle2,
  Circle, Loader2,
} from 'lucide-react';
import api from '../api/axios';
import { useWorkspace } from '../context/WorkspaceContext';

interface CommitEntry {
  taskId: string;
  taskTitle: string;
  author: string;
  timestamp: string;
  message: string;
  url: string;
}

interface AnalyticsData {
  taskStats: { todo: number; 'in-progress': number; done: number; total: number };
  commitActivity: { date: string; count: number }[];
  topContributors: { author: string; commitCount: number; taskCount: number }[];
  overtimeAlerts: { taskId: string; title: string; commits: CommitEntry[] }[];
  prStats: { open: number; merged: number; closed: number; total: number };
  leadTime: { avgDays: number | null; count: number };
  recentActivity: CommitEntry[];
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
}

const AVATAR_COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-purple-100 text-purple-700',
  'bg-cyan-100 text-cyan-700',
];

const Analytics: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { activeWorkspace } = useWorkspace();

  const [data, setData]       = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    api.get(`/workspaces/${slug}/analytics`)
      .then(res => { if (res.data.success) setData(res.data.data); })
      .catch(() => setError('Failed to load analytics.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const workspaceName = activeWorkspace?.name ?? slug ?? '';

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-200 via-slate-100 to-indigo-100 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-sm">Loading analytics…</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-200 via-slate-100 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error || 'No data available.'}</p>
          <button onClick={() => navigate('/')} className="text-indigo-600 hover:underline text-sm">← Back to Board</button>
        </div>
      </div>
    );
  }

  const { taskStats, commitActivity, topContributors, overtimeAlerts, prStats, leadTime, recentActivity } = data;
  const donePercent = taskStats.total > 0 ? Math.round((taskStats.done / taskStats.total) * 100) : 0;
  const maxActivity = Math.max(...commitActivity.map(d => d.count), 1);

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
            <h1 className="text-xl font-bold text-gray-900 leading-none">Analytics</h1>
            <p className="text-xs text-gray-400 mt-0.5">{workspaceName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Activity className="w-3.5 h-3.5" />
          <span>Based on webhook data</span>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Total Tasks</span>
              <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center">
                <Circle className="w-4 h-4 text-indigo-500" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900">{taskStats.total}</div>
            <div className="mt-2 flex gap-2 text-xs text-gray-400">
              <span>{taskStats.todo} todo</span>
              <span>·</span>
              <span>{taskStats['in-progress']} active</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Done</span>
              <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900">{donePercent}%</div>
            <div className="mt-2">
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${donePercent}%` }} />
              </div>
              <span className="text-xs text-gray-400 mt-1 block">{taskStats.done} of {taskStats.total} tasks</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">PRs Merged</span>
              <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center">
                <GitMerge className="w-4 h-4 text-purple-500" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900">{prStats.merged}</div>
            <div className="mt-2 flex gap-2 text-xs text-gray-400">
              <span>{prStats.open} open</span>
              <span>·</span>
              <span>{prStats.total} total</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Avg Lead Time</span>
              <div className="w-8 h-8 bg-amber-50 rounded-lg flex items-center justify-center">
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900">
              {leadTime.avgDays !== null ? `${leadTime.avgDays}d` : '—'}
            </div>
            <div className="mt-2 text-xs text-gray-400">
              {leadTime.count > 0 ? `across ${leadTime.count} done task${leadTime.count !== 1 ? 's' : ''}` : 'no completed tasks yet'}
            </div>
          </div>
        </div>

        {/* Commit activity chart */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-6">
            <GitCommit className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-gray-700">Commit Activity — last 14 days</h2>
          </div>
          <div className="flex items-end gap-1.5 h-32">
            {commitActivity.map(({ date, count }) => {
              const pct = count === 0 ? 0 : Math.max(8, Math.round((count / maxActivity) * 100));
              return (
                <div key={date} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="relative w-full flex items-end justify-center" style={{ height: '96px' }}>
                    <div
                      className="w-full rounded-t-md bg-indigo-500 group-hover:bg-indigo-600 transition-all duration-200"
                      style={{ height: `${pct}%`, minHeight: count > 0 ? '6px' : '2px', opacity: count === 0 ? 0.2 : 1 }}
                      title={`${count} commit${count !== 1 ? 's' : ''}`}
                    />
                    {count > 0 && (
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {count}
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] text-gray-400 rotate-45 origin-left translate-x-1 whitespace-nowrap">
                    {fmtDate(date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Contributors + Overtime */}
        <div className="grid md:grid-cols-2 gap-4">

          {/* Top Contributors */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-5">
              <Users className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-gray-700">Top Contributors</h2>
            </div>
            {topContributors.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No commits yet</p>
            ) : (
              <div className="space-y-3">
                {topContributors.map((c, i) => {
                  const maxCommits = topContributors[0].commitCount;
                  return (
                    <div key={c.author} className="flex items-center gap-3">
                      <span className="text-xs text-gray-300 w-4 text-right font-mono">{i + 1}</span>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}>
                        {c.author.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium text-gray-800 truncate">{c.author}</span>
                          <span className="text-xs text-gray-400 ml-2 flex-shrink-0">{c.commitCount} commit{c.commitCount !== 1 ? 's' : ''}</span>
                        </div>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${AVATAR_COLORS[i % AVATAR_COLORS.length].includes('indigo') ? 'bg-indigo-400' : AVATAR_COLORS[i % AVATAR_COLORS.length].includes('emerald') ? 'bg-emerald-400' : AVATAR_COLORS[i % AVATAR_COLORS.length].includes('amber') ? 'bg-amber-400' : AVATAR_COLORS[i % AVATAR_COLORS.length].includes('rose') ? 'bg-rose-400' : AVATAR_COLORS[i % AVATAR_COLORS.length].includes('purple') ? 'bg-purple-400' : 'bg-cyan-400'}`}
                            style={{ width: `${Math.round((c.commitCount / maxCommits) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-gray-400">{c.taskCount} task{c.taskCount !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Overtime Alerts */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-gray-700">Overtime Alerts</h2>
              <span className="text-xs text-gray-400 ml-auto">commits after 22:00 or on weekends</span>
            </div>
            {overtimeAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                </div>
                <p className="text-sm font-medium text-gray-700">All clear</p>
                <p className="text-xs text-gray-400 mt-1">No overtime commits detected</p>
              </div>
            ) : (
              <div className="space-y-3">
                {overtimeAlerts.slice(0, 5).map(alert => (
                  <div key={alert.taskId} className="flex items-start gap-3 p-3 bg-amber-50 rounded-xl border border-amber-100">
                    <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-amber-700 font-semibold">{alert.taskId}</span>
                        <span className="text-xs text-gray-500 truncate">{alert.title}</span>
                      </div>
                      <p className="text-xs text-amber-600 mt-0.5">
                        {alert.commits.length} late commit{alert.commits.length !== 1 ? 's' : ''} — by {[...new Set(alert.commits.map(c => c.author))].join(', ')}
                      </p>
                    </div>
                  </div>
                ))}
                {overtimeAlerts.length > 5 && (
                  <p className="text-xs text-gray-400 text-center">+{overtimeAlerts.length - 5} more</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-gray-700">Recent Activity</h2>
            <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full ml-auto">last 10 commits</span>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No commits yet — connect a repository and push code</p>
          ) : (
            <div className="space-y-1">
              {recentActivity.map((c, i) => (
                <div key={`${c.taskId}-${i}`} className="flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-colors group">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 ${AVATAR_COLORS[topContributors.findIndex(t => t.author === c.author) % AVATAR_COLORS.length] || AVATAR_COLORS[0]}`}>
                    {c.author.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-gray-700">{c.author}</span>
                      <span className="text-xs font-mono bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">{c.taskId}</span>
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noreferrer" className="text-[10px] text-gray-300 hover:text-indigo-500 transition-colors opacity-0 group-hover:opacity-100">
                          view ↗
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">{c.message}</p>
                  </div>
                  <span className="text-[10px] text-gray-300 flex-shrink-0 mt-1">{c.timestamp ? timeAgo(c.timestamp) : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PR breakdown */}
        {prStats.total > 0 && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-5">
              <GitMerge className="w-4 h-4 text-purple-500" />
              <h2 className="text-sm font-semibold text-gray-700">Pull Request Breakdown</h2>
            </div>
            <div className="flex gap-4">
              {[
                { label: 'Open', value: prStats.open, color: 'bg-blue-100 text-blue-700' },
                { label: 'Merged', value: prStats.merged, color: 'bg-purple-100 text-purple-700' },
                { label: 'Closed', value: prStats.closed, color: 'bg-gray-100 text-gray-500' },
              ].map(({ label, value, color }) => (
                <div key={label} className={`flex-1 rounded-xl px-4 py-3 ${color}`}>
                  <div className="text-2xl font-bold">{value}</div>
                  <div className="text-xs font-medium opacity-70 mt-0.5">{label}</div>
                </div>
              ))}
            </div>
            {prStats.total > 0 && (
              <div className="mt-4 h-2 bg-gray-100 rounded-full overflow-hidden flex gap-0.5">
                {prStats.open   > 0 && <div className="bg-blue-400 rounded-full"   style={{ width: `${(prStats.open   / prStats.total) * 100}%` }} />}
                {prStats.merged > 0 && <div className="bg-purple-500 rounded-full" style={{ width: `${(prStats.merged / prStats.total) * 100}%` }} />}
                {prStats.closed > 0 && <div className="bg-gray-300 rounded-full"   style={{ width: `${(prStats.closed / prStats.total) * 100}%` }} />}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default Analytics;

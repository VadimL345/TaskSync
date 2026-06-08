import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import api from '../api/axios';
import TaskCard from './TaskCard';
import CreateTaskModal from './CreateTaskModal';
import EditTaskModal from './EditTaskModal';
import TaskDetailPanel from './TaskDetailPanel';
import FilterBar from './FilterBar';
import type { Filters, FilterMember } from './FilterBar';
import { Plus, LogOut, BarChart2, Shield, UserCircle, Loader2, ClipboardList, GitBranch } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import { useSocket } from '../hooks/useSocket';
import AccountModal from './AccountModal';

interface TaskCommit {
  id: string;
  url: string;
  message: string;
  author: string;
  timestamp: string;
}

interface TaskLinkedPR {
  prId: string;
  title: string;
  url: string;
  state: 'open' | 'merged' | 'closed';
  provider: 'github' | 'gitlab';
}

interface TaskLinkedBranch {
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
  commits?: TaskCommit[];
  linkedPRs?: TaskLinkedPR[];
  linkedBranches?: TaskLinkedBranch[];
  dueDate?: string;
  labels?: string[];
  createdAt?: string;
  updatedAt?: string;
}

const COLUMNS: { key: Task['status']; label: string; bg: string; bar: string; ring: string }[] = [
  { key: 'todo',        label: 'To Do',       bg: 'bg-slate-50/80',   bar: 'bg-slate-400',    ring: 'ring-slate-300' },
  { key: 'in-progress', label: 'In Progress', bg: 'bg-blue-50/80',    bar: 'bg-blue-400',     ring: 'ring-blue-300' },
  { key: 'done',        label: 'Done',        bg: 'bg-emerald-50/80', bar: 'bg-emerald-400',  ring: 'ring-emerald-300' },
];

function applyFilters(tasks: Task[], filters: Filters): Task[] {
  return tasks.filter(task => {
    if (filters.priority && task.priority !== filters.priority) return false;
    if (filters.source) {
      if (filters.source === 'none') { if (task.repositorySource) return false; }
      else { if (task.repositorySource !== filters.source) return false; }
    }
    if (filters.assignee) {
      if (filters.assignee === '__unassigned__') { if (task.assignedTo) return false; }
      else { if (task.assignedTo?._id !== filters.assignee) return false; }
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      if (!task.title.toLowerCase().includes(q) && !task.taskId.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

const KanbanBoard: React.FC = () => {
  const { user, logout } = useAuth();
  const { activeWorkspace, loading: workspaceLoading, workspaces, fetchWorkspaces } = useWorkspace();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tasks, setTasks]               = useState<Task[]>([]);
  const [totalTasks, setTotalTasks]     = useState(0);
  const [members, setMembers]           = useState<FilterMember[]>([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [createStatus, setCreateStatus] = useState<Task['status'] | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editTask, setEditTask]         = useState<Task | null>(null);
  const [dragOver, setDragOver]         = useState<Task['status'] | null>(null);
  const [showAccount, setShowAccount]   = useState(false);
  const [filters, setFilters] = useState<Filters>({
    search:   searchParams.get('search')   ?? '',
    priority: (searchParams.get('priority') ?? '') as Filters['priority'],
    source:   (searchParams.get('source')   ?? '') as Filters['source'],
    assignee: searchParams.get('assignee') ?? '',
  });

  const dragId         = useRef<string | null>(null);
  const pendingDeletes = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const canEdit = activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'developer';

  /* ── Fetch ── */
  const fetchTasks = async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/workspaces/${activeWorkspace.slug}/tasks`);
      if (res.data.success) {
        setTasks(res.data.data);
        setTotalTasks(res.data.pagination?.total ?? res.data.data.length);
      }
    } catch {
      setError('Cannot reach server or access denied.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMembers = async () => {
    if (!activeWorkspace) return;
    try {
      const res = await api.get(`/workspaces/${activeWorkspace.slug}/members`);
      if (res.data.success) {
        setMembers(res.data.data.map((m: { user: { _id: string; name: string } }) => m.user));
      }
    } catch { /* non-critical */ }
  };

  useEffect(() => {
    if (!workspaceLoading) {
      if (workspaces.length === 0) navigate('/create-workspace');
      else if (activeWorkspace) { fetchTasks(); fetchMembers(); }
    }
  }, [activeWorkspace, workspaceLoading, workspaces.length]);

  /* ── Real-time via WebSocket ── */
  useSocket<Task>(activeWorkspace?.slug, {
    onTaskCreated: (task) => {
      setTasks(prev => prev.some(t => t._id === task._id) ? prev : [task, ...prev]);
    },
    onTaskUpdated: (task) => {
      setTasks(prev => prev.map(t => t._id === task._id ? task : t));
      setSelectedTask(prev => prev?._id === task._id ? task : prev);
    },
    onTaskDeleted: (id) => {
      if (!pendingDeletes.current.has(id)) {
        setTasks(prev => prev.filter(t => t._id !== id));
        setSelectedTask(prev => prev?._id === id ? null : prev);
      }
    },
    onMemberAdded: ({ member }) => {
      setMembers(prev =>
        prev.some(m => m._id === member.user._id) ? prev : [...prev, member.user]
      );
    },
    onMemberRoleUpdated: ({ userId }) => {
      if (userId === user?._id) fetchWorkspaces();
    },
    onMemberRemoved: ({ userId }) => {
      if (userId === user?._id) fetchWorkspaces();
      else setMembers(prev => prev.filter(m => m._id !== userId));
    },
    onWorkspaceDeleted: () => {
      fetchWorkspaces();
    },
  });

  /* ── Keyboard shortcut: N → open create modal ── */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!canEdit || createStatus !== null || editTask) return;
      const el = e.target as HTMLElement;
      const isEditable = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
        || el.tagName === 'SELECT' || el.isContentEditable;
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable) {
        setCreateStatus('todo');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [canEdit, createStatus, editTask]);

  /* ── Filters + URL persistence ── */
  const handleFilterChange = (f: Filters) => {
    setFilters(f);
    const params: Record<string, string> = {};
    if (f.search)   params.search   = f.search;
    if (f.priority) params.priority = f.priority;
    if (f.source)   params.source   = f.source;
    if (f.assignee) params.assignee = f.assignee;
    setSearchParams(params, { replace: true });
  };

  /* ── Drag & Drop ── */
  const handleDragStart = (id: string) => { dragId.current = id; };

  const handleDrop = async (targetStatus: Task['status']) => {
    setDragOver(null);
    const id = dragId.current;
    if (!id) return;
    const task = tasks.find(t => t._id === id);
    if (!task || task.status === targetStatus) return;

    setTasks(prev => prev.map(t => t._id === id ? { ...t, status: targetStatus } : t));
    if (selectedTask?._id === id) setSelectedTask(prev => prev ? { ...prev, status: targetStatus } : null);

    if (task.linkedPRs && task.linkedPRs.length > 0) {
      const provider = task.linkedPRs[0].provider === 'gitlab' ? 'GitLab' : 'GitHub';
      toast.info(`Posting status update to ${provider}…`, { duration: 3000 });
    }

    try {
      await api.put(`/workspaces/${activeWorkspace?.slug}/tasks/${id}`, { status: targetStatus });
    } catch { fetchTasks(); }
    dragId.current = null;
  };

  /* ── Delete with 5-second undo ── */
  const handleDelete = (id: string) => {
    if (!canEdit) return;
    const task = tasks.find(t => t._id === id);
    if (!task) return;

    setTasks(prev => prev.filter(t => t._id !== id));
    if (selectedTask?._id === id) setSelectedTask(null);

    const toastId = toast(`"${task.title}" deleted`, {
      duration: 5000,
      action: {
        label: 'Undo',
        onClick: () => {
          const timer = pendingDeletes.current.get(id);
          if (timer) { clearTimeout(timer); pendingDeletes.current.delete(id); }
          setTasks(prev => prev.some(p => p._id === id) ? prev : [task, ...prev]);
          toast.dismiss(toastId);
        },
      },
    });

    const timer = setTimeout(async () => {
      pendingDeletes.current.delete(id);
      try {
        await api.delete(`/workspaces/${activeWorkspace?.slug}/tasks/${id}`);
      } catch { fetchTasks(); }
    }, 5000);

    pendingDeletes.current.set(id, timer);
  };

  /* ── Create / Update ── */
  const handleCreated = (task: Task) => setTasks(prev => prev.some(t => t._id === task._id) ? prev : [task, ...prev]);

  const handleUpdated = (updated: Task) => {
    setTasks(prev => prev.map(t => t._id === updated._id ? updated : t));
    if (selectedTask?._id === updated._id) setSelectedTask(updated);
    setEditTask(null);
  };

  const filtered = applyFilters(tasks, filters);

  /* ── Loading states ── */
  if (workspaceLoading || loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-sm">Loading workspace…</span>
        </div>
      </div>
    );
  }

  if (!activeWorkspace) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-200 via-slate-100 to-indigo-100 flex flex-col">

      {/* ── Top Bar ── */}
      <header className="px-8 py-4 flex items-center justify-between border-b border-white/60 bg-white/70 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <WorkspaceSwitcher />
          <div className="h-6 w-px bg-gray-200" />
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-xl flex items-center justify-center shadow-sm flex-shrink-0">
              <GitBranch className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 leading-none">TaskSync</h1>
              <p className="text-xs text-gray-400 mt-0.5">{totalTasks} task{totalTasks !== 1 ? 's' : ''}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {user && (
            <div className="flex items-center gap-2 mr-2">
              <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center">
                <span className="text-xs font-bold text-indigo-700">{user.name[0].toUpperCase()}</span>
              </div>
              <span className="text-sm text-gray-600 font-medium hidden sm:block">{user.name}</span>
            </div>
          )}
          <button
            onClick={() => navigate(`/w/${activeWorkspace.slug}/analytics`)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
            title="Analytics"
          >
            <BarChart2 className="w-4 h-4" />
            <span className="hidden sm:inline">Analytics</span>
          </button>
          <button
            onClick={() => navigate(`/w/${activeWorkspace.slug}/audit`)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
            title="Audit Log"
          >
            <Shield className="w-4 h-4" />
            <span className="hidden sm:inline">Audit</span>
          </button>
          {canEdit && (
            <button
              onClick={() => setCreateStatus('todo')}
              className="flex items-center gap-2 bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
              title="New task (N)"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          )}
          <button
            onClick={() => setShowAccount(true)}
            className="flex items-center gap-2 p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
            title="Account settings"
          >
            <UserCircle className="w-4 h-4" />
          </button>
          <button onClick={logout} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ── Filter Bar ── */}
      <FilterBar
        filters={filters}
        onChange={handleFilterChange}
        members={members}
        totalCount={tasks.length}
        shownCount={filtered.length}
      />

      {/* ── Error ── */}
      {error && (
        <div className="mx-8 mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>
      )}

      {/* ── Empty state ── */}
      {tasks.length === 0 && !error ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center py-16 px-8">
            <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <ClipboardList className="w-8 h-8 text-indigo-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-700 mb-1">No tasks yet</h3>
            <p className="text-sm text-gray-400 mb-6">Create your first task to get started</p>
            {canEdit && (
              <button
                onClick={() => setCreateStatus('todo')}
                className="inline-flex items-center gap-2 bg-indigo-600 text-white text-sm font-medium px-5 py-2.5 rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Create first task
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ── Columns ── */
        <div className="flex-1 flex gap-4 px-6 py-5 overflow-x-auto">
          {COLUMNS.map(col => {
            const colTasks   = filtered.filter(t => t.status === col.key);
            const isOver     = dragOver === col.key && canEdit;
            const hasFilters = !!(filters.search || filters.priority || filters.source);

            return (
              <div
                key={col.key}
                role="region"
                aria-label={`${col.label} column`}
                onDragOver={e => { if (canEdit) { e.preventDefault(); setDragOver(col.key); } }}
                onDragLeave={() => { if (canEdit) setDragOver(null); }}
                onDrop={() => { if (canEdit) handleDrop(col.key); }}
                className={`flex flex-col flex-1 min-w-[260px] max-w-[420px] rounded-2xl transition-all duration-150 ${
                  isOver
                    ? `ring-2 ${col.ring} bg-white/60 scale-[1.01]`
                    : col.bg
                }`}
              >
                {/* Column header */}
                <div className="flex items-center justify-between px-4 pt-5 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-1 h-5 rounded-full ${col.bar}`} />
                    <h3 className="font-bold text-gray-800 text-sm tracking-wide">{col.label}</h3>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      colTasks.length > 0 ? 'bg-white text-gray-600 shadow-sm' : 'bg-transparent text-gray-400'
                    }`}>
                      {colTasks.length}
                    </span>
                  </div>
                  {canEdit && (
                    <button
                      onClick={() => setCreateStatus(col.key)}
                      className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-indigo-600 hover:bg-white rounded-lg transition-all hover:shadow-sm"
                      title={`Add task to ${col.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Tasks list */}
                <div className="flex-1 overflow-y-auto px-3 pb-4 min-h-[200px]">
                  {colTasks.map(task => (
                    <TaskCard
                      key={task._id}
                      {...task}
                      onDelete={handleDelete}
                      onDragStart={canEdit ? handleDragStart : () => {}}
                      onClick={() => setSelectedTask(task)}
                      onEdit={canEdit ? () => { setEditTask(task); setSelectedTask(null); } : undefined}
                      canEdit={canEdit}
                    />
                  ))}

                  {/* Column empty state */}
                  {colTasks.length === 0 && !isOver && (
                    <div className="flex flex-col items-center justify-center py-10 gap-3 select-none">
                      {hasFilters ? (
                        <p className="text-xs text-gray-400">No matches</p>
                      ) : (
                        <>
                          <div className="w-10 h-10 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center">
                            <Plus className="w-4 h-4 text-gray-300" />
                          </div>
                          <p className="text-xs text-gray-400">No tasks here</p>
                          {canEdit && (
                            <button
                              onClick={() => setCreateStatus(col.key)}
                              className="text-xs text-indigo-400 hover:text-indigo-600 font-medium transition-colors"
                            >
                              + Add task
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modals & Panels ── */}
      {createStatus !== null && canEdit && (
        <CreateTaskModal
          workspaceSlug={activeWorkspace.slug}
          initialStatus={createStatus}
          onClose={() => setCreateStatus(null)}
          onCreated={handleCreated}
        />
      )}
      {editTask && canEdit && (
        <EditTaskModal
          workspaceSlug={activeWorkspace.slug}
          task={editTask}
          onClose={() => setEditTask(null)}
          onUpdated={handleUpdated}
        />
      )}
      {selectedTask && !editTask && (
        <TaskDetailPanel
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onEdit={canEdit ? () => { setEditTask(selectedTask); setSelectedTask(null); } : undefined}
        />
      )}
      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
    </div>
  );
};

export default KanbanBoard;

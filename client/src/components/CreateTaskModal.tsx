import React, { useState, useEffect } from 'react';
import { X, Plus } from 'lucide-react';
import api from '../api/axios';

interface Member {
  _id: string;
  user: { _id: string; name: string; email: string };
}

interface CreatedTask {
  _id: string;
  taskId: string;
  title: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  assignedTo?: { _id: string; name: string; email: string } | null;
  dueDate?: string;
  description?: string;
}

interface CreateTaskModalProps {
  workspaceSlug: string;
  onClose: () => void;
  onCreated: (task: CreatedTask) => void;
  initialStatus?: 'todo' | 'in-progress' | 'done';
}

const CreateTaskModal: React.FC<CreateTaskModalProps> = ({ workspaceSlug, onClose, onCreated, initialStatus = 'todo' }) => {
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    status: initialStatus,
    assignedTo: '',
    dueDate: '',
  });
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  useEffect(() => {
    api.get(`/workspaces/${workspaceSlug}/members`)
      .then(res => { if (res.data.success) setMembers(res.data.data); })
      .catch(() => {});
  }, [workspaceSlug]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Title is required.'); return; }
    setLoading(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        title:       form.title,
        description: form.description,
        priority:    form.priority,
        status:      form.status,
      };
      if (form.assignedTo) payload.assignedTo = form.assignedTo;
      if (form.dueDate)    payload.dueDate    = form.dueDate;

      const res = await api.post(`/workspaces/${workspaceSlug}/tasks`, payload);
      if (res.data.success) {
        onCreated(res.data.data);
        onClose();
      } else {
        setError(res.data.message || 'Failed to create task.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Network error. Is the server running?');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-semibold text-gray-900">New Task</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full p-1 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
          )}

          <div>
            <label htmlFor="ct-title" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Title *</label>
            <input
              id="ct-title" name="title" value={form.title} onChange={handleChange}
              placeholder="Short task description..."
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div>
            <label htmlFor="ct-desc" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Description</label>
            <textarea
              id="ct-desc" name="description" value={form.description} onChange={handleChange}
              placeholder="Optional details..." rows={3}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="ct-priority" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Priority</label>
              <select id="ct-priority" name="priority" value={form.priority} onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="ct-status" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Status</label>
              <select id="ct-status" name="status" value={form.status} onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="ct-assignee" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Assignee</label>
              <select id="ct-assignee" name="assignedTo" value={form.assignedTo} onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option value="">Unassigned</option>
                {members.map(m => (
                  <option key={m.user._id} value={m.user._id}>{m.user.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="ct-duedate" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Due Date</label>
              <input
                id="ct-duedate" name="dueDate" type="date" value={form.dueDate} onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateTaskModal;

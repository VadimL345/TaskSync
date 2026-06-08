import React, { useState, useEffect } from 'react';
import { X, Pencil } from 'lucide-react';
import api from '../api/axios';

interface Task {
  _id: string;
  taskId: string;
  title: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  assignedTo?: { _id: string; name: string; email: string } | null;
  dueDate?: string;
}

interface EditTaskModalProps {
  workspaceSlug: string;
  task: Task;
  onClose: () => void;
  onUpdated: (task: Task) => void;
}

const EditTaskModal: React.FC<EditTaskModalProps> = ({ workspaceSlug, task, onClose, onUpdated }) => {
  const [form, setForm] = useState({
    title: task.title,
    description: task.description || '',
    priority: task.priority,
    status: task.status,
    assignedTo: task.assignedTo?._id || '',
    dueDate: task.dueDate ? task.dueDate.split('T')[0] : '',
  });
  const [users, setUsers] = useState<{ _id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await api.get(`/workspaces/${workspaceSlug}/members`);
        if (res.data.success) {
          setUsers(res.data.data.map((m: { user: { _id: string; name: string; email: string } }) => m.user));
        }
      } catch (err) {
        console.error('Failed to fetch users', err);
      }
    };
    fetchUsers();
  }, [workspaceSlug]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }
    setLoading(true);
    setError('');
    
    const payload = {
      ...form,
      assignedTo: form.assignedTo === '' ? null : form.assignedTo,
      dueDate: form.dueDate || null,
    };
    
    try {
      const res = await api.put(`/workspaces/${workspaceSlug}/tasks/${task._id}`, payload);
      if (res.data.success) {
        onUpdated(res.data.data);
        onClose();
      } else {
        setError(res.data.message || 'Failed to update task.');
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
            <Pencil className="w-4 h-4 text-indigo-600" />
            <h2 className="text-lg font-semibold text-gray-900">Edit Task</h2>
            <span className="text-xs text-gray-400 font-mono bg-gray-100 px-2 py-0.5 rounded">
              {task.taskId}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full p-1 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="et-title" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
              Title *
            </label>
            <input
              id="et-title" name="title"
              value={form.title}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div>
            <label htmlFor="et-desc" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
              Description
            </label>
            <textarea
              id="et-desc" name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="et-priority" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
                Priority
              </label>
              <select
                id="et-priority" name="priority"
                value={form.priority}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="et-status" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
                Status
              </label>
              <select
                id="et-status" name="status"
                value={form.status}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="et-assignee" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
                Assignee
              </label>
              <select
                id="et-assignee" name="assignedTo"
                value={form.assignedTo}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="et-duedate" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
                Due Date
              </label>
              <input
                id="et-duedate" name="dueDate"
                type="date"
                value={form.dueDate}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditTaskModal;

import React from 'react';
import { Search, X } from 'lucide-react';

export interface Filters {
  search: string;
  priority: '' | 'low' | 'medium' | 'high';
  source: '' | 'github' | 'gitlab' | 'none';
  assignee: string;
}

export interface FilterMember {
  _id: string;
  name: string;
}

interface FilterBarProps {
  filters: Filters;
  onChange: (f: Filters) => void;
  members?: FilterMember[];
  totalCount?: number;
  shownCount?: number;
}

const PRIORITIES = [
  { value: '',       label: 'All Priorities' },
  { value: 'high',   label: '🔴 High' },
  { value: 'medium', label: '🟡 Medium' },
  { value: 'low',    label: '🟢 Low' },
] as const;

const SOURCES = [
  { value: '',       label: 'All Sources' },
  { value: 'github', label: 'GitHub' },
  { value: 'gitlab', label: 'GitLab' },
  { value: 'none',   label: 'No Git' },
] as const;

const FilterBar: React.FC<FilterBarProps> = ({ filters, onChange, members = [], totalCount, shownCount }) => {
  const hasActiveFilters = filters.search || filters.priority || filters.source || filters.assignee;
  const isFiltered = hasActiveFilters && totalCount !== undefined && shownCount !== undefined && shownCount !== totalCount;

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    onChange({ ...filters, [key]: value });

  const reset = () => onChange({ search: '', priority: '', source: '', assignee: '' });

  return (
    <div className="flex flex-wrap items-center gap-2 px-8 py-3 bg-white/60 backdrop-blur-sm border-b border-gray-100">
      {/* Search */}
      <div className="relative flex-1 min-w-[200px] max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
        <input
          type="text"
          value={filters.search}
          onChange={e => set('search', e.target.value)}
          placeholder="Search by title or ID…"
          className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
        />
        {filters.search && (
          <button
            onClick={() => set('search', '')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Priority filter */}
      <select
        value={filters.priority}
        onChange={e => set('priority', e.target.value as Filters['priority'])}
        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-700"
      >
        {PRIORITIES.map(p => (
          <option key={p.value} value={p.value}>{p.label}</option>
        ))}
      </select>

      {/* Source filter */}
      <select
        value={filters.source}
        onChange={e => set('source', e.target.value as Filters['source'])}
        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-700"
      >
        {SOURCES.map(s => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      {/* Assignee filter */}
      {members.length > 0 && (
        <select
          value={filters.assignee}
          onChange={e => set('assignee', e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-700"
        >
          <option value="">All Members</option>
          <option value="__unassigned__">Unassigned</option>
          {members.map(m => (
            <option key={m._id} value={m._id}>{m.name}</option>
          ))}
        </select>
      )}

      {/* Result counter */}
      {isFiltered && (
        <span className="text-xs text-gray-500 px-2">
          Showing <span className="font-semibold text-indigo-600">{shownCount}</span> of {totalCount}
        </span>
      )}

      {/* Clear */}
      {hasActiveFilters && (
        <button
          onClick={reset}
          className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 border border-red-200 hover:border-red-400 bg-red-50 px-3 py-1.5 rounded-lg transition-colors"
        >
          <X className="w-3 h-3" />
          Clear
        </button>
      )}
    </div>
  );
};

export default FilterBar;

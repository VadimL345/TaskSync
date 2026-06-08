import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FilterBar from '../components/FilterBar';
import type { Filters } from '../components/FilterBar';

const emptyFilters: Filters = { search: '', priority: '', source: '', assignee: '' };

describe('FilterBar', () => {
  it('renders the search input', () => {
    render(<FilterBar filters={emptyFilters} onChange={vi.fn()} />);
    expect(screen.getByPlaceholderText(/search by title or id/i)).toBeInTheDocument();
  });

  it('renders priority and source selects', () => {
    render(<FilterBar filters={emptyFilters} onChange={vi.fn()} />);
    expect(screen.getByDisplayValue('All Priorities')).toBeInTheDocument();
    expect(screen.getByDisplayValue('All Sources')).toBeInTheDocument();
  });

  it('does not show the clear button when no filters are active', () => {
    render(<FilterBar filters={emptyFilters} onChange={vi.fn()} />);
    expect(screen.queryByText('Clear')).not.toBeInTheDocument();
  });

  it('shows the clear button when a filter is active', () => {
    render(<FilterBar filters={{ ...emptyFilters, priority: 'high' }} onChange={vi.fn()} />);
    expect(screen.getByText('Clear')).toBeInTheDocument();
  });

  it('calls onChange with updated search when user types', () => {
    const onChange = vi.fn();
    render(<FilterBar filters={emptyFilters} onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText(/search by title or id/i), {
      target: { value: 'TASK-5' },
    });
    expect(onChange).toHaveBeenCalledWith({ ...emptyFilters, search: 'TASK-5' });
  });

  it('calls onChange with updated priority when select changes', () => {
    const onChange = vi.fn();
    render(<FilterBar filters={emptyFilters} onChange={onChange} />);
    fireEvent.change(screen.getByDisplayValue('All Priorities'), {
      target: { value: 'high' },
    });
    expect(onChange).toHaveBeenCalledWith({ ...emptyFilters, priority: 'high' });
  });

  it('calls onChange with reset filters when clear is clicked', () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        filters={{ search: 'foo', priority: 'high', source: 'github', assignee: '' }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByText('Clear'));
    expect(onChange).toHaveBeenCalledWith(emptyFilters);
  });
});

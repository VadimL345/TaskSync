import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TaskCard from '../components/TaskCard';

const baseProps = {
  _id: 'task-1',
  taskId: 'TASK-1',
  title: 'Fix login bug',
  status: 'todo' as const,
  priority: 'high' as const,
  onDelete: vi.fn(),
  onDragStart: vi.fn(),
  onClick: vi.fn(),
};

describe('TaskCard', () => {
  it('renders the task ID and title', () => {
    render(<TaskCard {...baseProps} />);
    expect(screen.getByText('TASK-1')).toBeInTheDocument();
    expect(screen.getByText('Fix login bug')).toBeInTheDocument();
  });

  it('renders the priority badge', () => {
    render(<TaskCard {...baseProps} />);
    expect(screen.getByText('high')).toBeInTheDocument();
  });

  it('calls onClick when the card body is clicked', () => {
    const onClick = vi.fn();
    render(<TaskCard {...baseProps} onClick={onClick} />);
    fireEvent.click(screen.getByText('Fix login bug'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('calls onDelete when the delete button is clicked', () => {
    const onDelete = vi.fn();
    render(<TaskCard {...baseProps} canEdit={true} onDelete={onDelete} />);
    const deleteBtn = screen.getByTitle('Delete task');
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledWith('task-1');
  });

  it('does not render delete or edit buttons when canEdit is false', () => {
    render(<TaskCard {...baseProps} canEdit={false} />);
    expect(screen.queryByTitle('Delete task')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Edit task')).not.toBeInTheDocument();
  });

  it('renders the branch name when provided', () => {
    render(<TaskCard {...baseProps} branchName="feature/login-fix" />);
    expect(screen.getByText('feature/login-fix')).toBeInTheDocument();
  });

  it('shows commit count when commits are provided', () => {
    render(<TaskCard {...baseProps} commits={[{ id: 'abc', url: '', message: '', author: '', timestamp: '' }, { id: 'def', url: '', message: '', author: '', timestamp: '' }]} />);
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});

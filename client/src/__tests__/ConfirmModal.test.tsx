import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConfirmModal from '../components/ConfirmModal';

const baseProps = {
  title: 'Delete Member',
  message: 'This action cannot be undone.',
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

describe('ConfirmModal', () => {
  it('renders the title and message', () => {
    render(<ConfirmModal {...baseProps} />);
    expect(screen.getByText('Delete Member')).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument();
  });

  it('renders the default confirmLabel when none is given', () => {
    render(<ConfirmModal {...baseProps} />);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
  });

  it('renders a custom confirmLabel', () => {
    render(<ConfirmModal {...baseProps} confirmLabel="Remove" />);
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('calls onConfirm when the confirm button is clicked', () => {
    const onConfirm = vi.fn();
    render(<ConfirmModal {...baseProps} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when the Cancel button is clicked', () => {
    const onCancel = vi.fn();
    render(<ConfirmModal {...baseProps} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when the X icon button is clicked', () => {
    const onCancel = vi.fn();
    render(<ConfirmModal {...baseProps} onCancel={onCancel} />);
    // The X button has an SVG icon; find it via its sibling text in the header area
    const buttons = screen.getAllByRole('button');
    const closeBtn = buttons.find(b => !b.textContent || b.textContent.trim() === '');
    fireEvent.click(closeBtn!);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('applies danger styling to the confirm button by default', () => {
    render(<ConfirmModal {...baseProps} variant="danger" />);
    const confirmBtn = screen.getByRole('button', { name: 'Confirm' });
    expect(confirmBtn.className).toMatch(/bg-red/);
  });

  it('applies primary styling to the confirm button when variant is primary', () => {
    render(<ConfirmModal {...baseProps} variant="primary" confirmLabel="Yes" />);
    const confirmBtn = screen.getByRole('button', { name: 'Yes' });
    expect(confirmBtn.className).toMatch(/bg-indigo/);
  });
});

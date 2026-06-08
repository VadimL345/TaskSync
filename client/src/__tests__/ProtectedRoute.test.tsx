import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProtectedRoute from '../components/ProtectedRoute';

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  Navigate: vi.fn(() => null),
  useLocation: vi.fn(() => ({ pathname: '/dashboard', search: '' })),
}));

import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';

const mockUseAuth = useAuth as ReturnType<typeof vi.fn>;
const MockNavigate = Navigate as ReturnType<typeof vi.fn>;

describe('ProtectedRoute', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders a spinner while auth state is loading', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: true });
    render(<ProtectedRoute><div>Protected</div></ProtectedRoute>);
    expect(screen.queryByText('Protected')).not.toBeInTheDocument();
    expect(document.querySelector('svg')).toBeInTheDocument();
  });

  it('calls Navigate to /login when user is not authenticated', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    render(<ProtectedRoute><div>Protected</div></ProtectedRoute>);
    expect(screen.queryByText('Protected')).not.toBeInTheDocument();
    expect(MockNavigate).toHaveBeenCalled();
  });

  it('renders children when user is authenticated', () => {
    mockUseAuth.mockReturnValue({
      user: { _id: '1', name: 'Vadym', email: 'v@v.com', role: 'member' },
      loading: false,
    });
    render(<ProtectedRoute><div>Protected</div></ProtectedRoute>);
    expect(screen.getByText('Protected')).toBeInTheDocument();
  });
});

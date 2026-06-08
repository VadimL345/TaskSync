import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import WorkspaceSwitcher from '../components/WorkspaceSwitcher';

vi.mock('../context/WorkspaceContext', () => ({
  useWorkspace: vi.fn(),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

import { useWorkspace } from '../context/WorkspaceContext';

const mockUseWorkspace = useWorkspace as ReturnType<typeof vi.fn>;

const ws1 = { _id: 'ws1', name: 'My Project', slug: 'my-project', owner: 'u1', role: 'owner' as const };
const ws2 = { _id: 'ws2', name: 'Other WS',  slug: 'other-ws',  owner: 'u1', role: 'developer' as const };

describe('WorkspaceSwitcher', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    vi.clearAllMocks();
  });

  it('renders nothing when there is no active workspace', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [], activeWorkspace: null, setActiveWorkspace: vi.fn() });
    const { container } = render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the active workspace name', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1], activeWorkspace: ws1, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    expect(screen.getByText('My Project')).toBeInTheDocument();
  });

  it('does not show workspace list before dropdown is opened', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1, ws2], activeWorkspace: ws1, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    expect(screen.queryByText('Other WS')).not.toBeInTheDocument();
  });

  it('opens the dropdown and lists all workspaces on button click', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1, ws2], activeWorkspace: ws1, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    fireEvent.click(screen.getByText('My Project'));
    expect(screen.getByText('Other WS')).toBeInTheDocument();
  });

  it('calls setActiveWorkspace with the selected workspace slug', () => {
    const setActiveWorkspace = vi.fn();
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1, ws2], activeWorkspace: ws1, setActiveWorkspace });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    fireEvent.click(screen.getByText('My Project'));
    fireEvent.click(screen.getByText('Other WS'));
    expect(setActiveWorkspace).toHaveBeenCalledWith('other-ws');
  });

  it('shows Workspace Settings button for owner', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1], activeWorkspace: ws1, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    fireEvent.click(screen.getByText('My Project'));
    expect(screen.getByText('Workspace Settings')).toBeInTheDocument();
  });

  it('hides Workspace Settings button for non-owner', () => {
    const devWs = { ...ws1, role: 'developer' as const };
    mockUseWorkspace.mockReturnValue({ workspaces: [devWs], activeWorkspace: devWs, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    fireEvent.click(screen.getByText('My Project'));
    expect(screen.queryByText('Workspace Settings')).not.toBeInTheDocument();
  });

  it('navigates to /create-workspace when Create Workspace is clicked', () => {
    mockUseWorkspace.mockReturnValue({ workspaces: [ws1], activeWorkspace: ws1, setActiveWorkspace: vi.fn() });
    render(<MemoryRouter><WorkspaceSwitcher /></MemoryRouter>);
    fireEvent.click(screen.getByText('My Project'));
    fireEvent.click(screen.getByText('Create Workspace'));
    expect(mockNavigate).toHaveBeenCalledWith('/create-workspace');
  });
});

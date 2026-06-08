import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import api from '../api/axios';
import { useAuth } from './AuthContext';

export interface Workspace {
  _id: string;
  name: string;
  slug: string;
  owner: string;
  role: 'owner' | 'developer' | 'viewer';
}

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  loading: boolean;
  setActiveWorkspace: (slug: string) => void;
  fetchWorkspaces: () => Promise<void>;
  createWorkspace: (name: string) => Promise<Workspace>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider = ({ children }: { children: ReactNode }) => {
  const { user, token, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspaceState] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchWorkspaces = async () => {
    if (!token) return;
    try {
      const res = await api.get('/workspaces/mine');
      if (res.data.success) {
        const fetched: Workspace[] = res.data.data;
        setWorkspaces(fetched);

        const savedSlug = localStorage.getItem('activeWorkspaceSlug');
        if (fetched.length > 0) {
          let active = fetched.find(w => w.slug === savedSlug) ?? fetched[0];
          setActiveWorkspaceState(active);
          localStorage.setItem('activeWorkspaceSlug', active.slug);
        } else {
          setActiveWorkspaceState(null);
          localStorage.removeItem('activeWorkspaceSlug');
        }
      }
    } catch (error) {
      console.error('Failed to fetch workspaces', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (user && token) {
      setLoading(true);
      fetchWorkspaces();
    } else {
      setWorkspaces([]);
      setActiveWorkspaceState(null);
      setLoading(false);
    }
  }, [user, token, authLoading]);

  const setActiveWorkspace = (slug: string) => {
    const workspace = workspaces.find(w => w.slug === slug);
    if (workspace) {
      setActiveWorkspaceState(workspace);
      localStorage.setItem('activeWorkspaceSlug', slug);
    }
  };

  const createWorkspace = async (name: string): Promise<Workspace> => {
    const res = await api.post('/workspaces', { name });
    if (res.data.success) {
      const slug = res.data.data?.slug;
      if (slug) localStorage.setItem('activeWorkspaceSlug', slug);
      await fetchWorkspaces();
      return res.data.data;
    }
    throw new Error('Failed to create workspace');
  };

  return (
    <WorkspaceContext.Provider value={{ workspaces, activeWorkspace, loading, setActiveWorkspace, fetchWorkspaces, createWorkspace }}>
      {children}
    </WorkspaceContext.Provider>
  );
};

export const useWorkspace = () => {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used within a WorkspaceProvider');
  return context;
};

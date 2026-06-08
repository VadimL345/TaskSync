import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { GoogleOAuthProvider } from '@react-oauth/google';
import ProtectedRoute from './components/ProtectedRoute';
import KanbanBoard from './components/KanbanBoard';
import Login from './pages/Login';
import Register from './pages/Register';
import CreateWorkspace from './pages/CreateWorkspace';
import WorkspaceSettings from './pages/WorkspaceSettings';
import JoinWorkspace from './pages/JoinWorkspace';
import OAuthCallback from './pages/OAuthCallback';
import Analytics from './pages/Analytics';
import AuditLog from './pages/AuditLog';
import VerifyEmail from './pages/VerifyEmail';
import AcceptInvite from './pages/AcceptInvite';

function App() {
  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <WorkspaceProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login"        element={<Login />} />
              <Route path="/register"    element={<Register />} />
              <Route path="/verify-email"  element={<VerifyEmail />} />
              <Route path="/accept-invite" element={<AcceptInvite />} />
              <Route path="/" element={<ProtectedRoute><KanbanBoard /></ProtectedRoute>} />
              <Route path="/create-workspace" element={<ProtectedRoute><CreateWorkspace /></ProtectedRoute>} />
              <Route path="/w/:slug/settings"   element={<ProtectedRoute><WorkspaceSettings /></ProtectedRoute>} />
              <Route path="/w/:slug/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
              <Route path="/w/:slug/audit"     element={<ProtectedRoute><AuditLog /></ProtectedRoute>} />
              <Route path="/join/:token" element={<ProtectedRoute><JoinWorkspace /></ProtectedRoute>} />
              <Route path="/oauth/callback" element={<OAuthCallback />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </WorkspaceProvider>
      </AuthProvider>
      <Toaster position="bottom-right" richColors closeButton />
    </GoogleOAuthProvider>
  );
}

export default App;

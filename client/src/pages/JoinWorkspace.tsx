import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useWorkspace } from '../context/WorkspaceContext';
import { RefreshCw, CheckCircle2, XCircle } from 'lucide-react';

const JoinWorkspace: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { fetchWorkspaces } = useWorkspace();
  
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying invitation link...');
  const [workspaceName, setWorkspaceName] = useState('');
  const called = useRef(false);

  useEffect(() => {
    if (!token || called.current) return;
    called.current = true;

    const join = async () => {
      try {
        const res = await api.post(`/workspaces/join/${token}`);
        if (res.data.success) {
          setWorkspaceName(res.data.data.name);
          setStatus('success');
          setMessage(res.data.message || 'Successfully joined the workspace!');
          await fetchWorkspaces();
          setTimeout(() => navigate('/'), 2000);
        }
      } catch (err: any) {
        setStatus('error');
        setMessage(err?.response?.data?.message || 'Invalid or expired invitation link.');
      }
    };

    join();
  }, [token]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-indigo-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 border border-gray-100 text-center">
        {status === 'loading' && (
          <div className="flex flex-col items-center">
            <RefreshCw className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Joining Workspace...</h2>
            <p className="text-gray-500">{message}</p>
          </div>
        )}
        
        {status === 'success' && (
          <div className="flex flex-col items-center">
            <CheckCircle2 className="w-16 h-16 text-emerald-500 mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Welcome!</h2>
            <p className="text-gray-600 mb-6">
              You are now a member of <b>{workspaceName}</b>.
            </p>
            <div className="w-full bg-gray-100 rounded-full h-1.5 mb-2 overflow-hidden">
              <div className="bg-indigo-500 h-1.5 rounded-full animate-[progress_2s_ease-in-out_forwards]"></div>
            </div>
            <p className="text-xs text-gray-400">Redirecting to board...</p>
          </div>
        )}
        
        {status === 'error' && (
          <div className="flex flex-col items-center">
            <XCircle className="w-16 h-16 text-red-500 mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Oops!</h2>
            <p className="text-gray-600 mb-8">{message}</p>
            <button
              onClick={() => navigate('/')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 px-6 rounded-lg transition-colors"
            >
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// Add this to global css or here for the progress bar animation
// @keyframes progress { from { width: 0% } to { width: 100% } }

export default JoinWorkspace;

import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, GitBranch, LogIn } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const AcceptInvite: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'unauthenticated'>('loading');
  const [message, setMessage] = useState('');
  const called = useRef(false);

  useEffect(() => {
    if (authLoading) return;

    if (!token) {
      setStatus('error');
      setMessage('Invalid invite link.');
      return;
    }

    if (!user) {
      setStatus('unauthenticated');
      return;
    }

    if (called.current) return;
    called.current = true;

    api.post(`/workspaces/accept-invite/${token}`)
      .then(res => {
        if (res.data.success) {
          setStatus('success');
          setMessage(res.data.message);
        } else {
          setStatus('error');
          setMessage(res.data.message || 'Failed to accept invite.');
        }
      })
      .catch(err => {
        setStatus('error');
        setMessage(err?.response?.data?.message || 'Invite link is invalid or has expired.');
      });
  }, [token, user, authLoading]);

  const loginUrl = `/login?redirect=/accept-invite?token=${encodeURIComponent(token ?? '')}`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg mb-4">
            <GitBranch className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-bold text-white">TaskSync</h1>
        </div>

        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-8 shadow-2xl">
          {(status === 'loading') && (
            <>
              <Loader2 className="w-12 h-12 text-indigo-400 animate-spin mx-auto mb-4" />
              <p className="text-slate-300">Accepting invitation…</p>
            </>
          )}

          {status === 'unauthenticated' && (
            <>
              <LogIn className="w-12 h-12 text-indigo-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">Sign in to accept</h2>
              <p className="text-slate-400 text-sm mb-6">
                You need to be logged in to accept this workspace invitation.
                If you don't have an account yet, register first.
              </p>
              <div className="space-y-3">
                <Link
                  to={loginUrl}
                  className="block w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition-colors text-sm"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="block w-full border border-white/20 hover:bg-white/5 text-slate-300 font-semibold py-2.5 rounded-lg transition-colors text-sm"
                >
                  Create Account
                </Link>
              </div>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">You're in!</h2>
              <p className="text-slate-400 text-sm mb-6">{message}</p>
              <button
                onClick={() => navigate('/')}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition-colors text-sm"
              >
                Go to Workspace
              </button>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">Invite failed</h2>
              <p className="text-slate-400 text-sm mb-6">{message}</p>
              <Link to="/" className="text-indigo-400 hover:text-indigo-300 text-sm font-medium">
                Go to Dashboard
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AcceptInvite;

import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api/axios';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';

const OAuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState('');
  const handled = React.useRef(false);

  useEffect(() => {
    const handleCallback = async () => {
      if (handled.current) return;
      handled.current = true;

      const params = new URLSearchParams(location.search);
      const code = params.get('code');
      const workspaceSlug = localStorage.getItem('oauth_workspace');
      const provider = localStorage.getItem('oauth_provider');

      const VALID_PROVIDERS = ['github', 'gitlab'];
      const safeProvider = VALID_PROVIDERS.includes(provider ?? '') ? provider : null;
      const safeSlug = /^[a-z0-9-]+$/.test(workspaceSlug ?? '') ? workspaceSlug : null;

      if (!code || !safeSlug || !safeProvider) {
        setStatus('error');
        setError('Missing callback parameters or session expired.');
        return;
      }

      try {
        const wsRes = await api.get(`/workspaces/${safeSlug}`);
        const workspaceId = wsRes.data.data._id;

        const res = await api.post(`/integrations/${safeProvider}/callback`, {
          code,
          workspaceId,
          redirectUri: `${window.location.origin}/oauth/callback`,
        });

        if (res.data.success) {
          setStatus('success');
          localStorage.removeItem('oauth_workspace');
          localStorage.removeItem('oauth_provider');
          setTimeout(() => navigate(`/w/${safeSlug}/settings?tab=integrations&provider=${safeProvider}`), 2000);
        }
      } catch (err: any) {
        setStatus('error');
        setError(err.response?.data?.message || 'Authentication failed.');
      }
    };

    handleCallback();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl shadow-xl p-10 max-w-sm w-full text-center border border-gray-100">
        {status === 'loading' && (
          <>
            <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Authenticating...</h2>
            <p className="text-sm text-gray-500">Connecting your account with the board.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Success!</h2>
            <p className="text-sm text-gray-500">Redirecting you back to settings.</p>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Oops!</h2>
            <p className="text-sm text-red-500 mb-6">{error}</p>
            <button
              onClick={() => navigate('/')}
              className="w-full bg-gray-900 text-white py-2.5 rounded-xl font-medium"
            >
              Back to Dashboard
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default OAuthCallback;

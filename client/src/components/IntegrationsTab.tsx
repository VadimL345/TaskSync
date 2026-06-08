import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { Loader2, Link as LinkIcon, CheckCircle2, XCircle, Clock, LogOut } from 'lucide-react';
import { SiGithub, SiGitlab } from 'react-icons/si';

interface Repo {
  id: string;
  name: string;
  url: string;
  isConnected: boolean;
}

interface WebhookDelivery {
  deliveryId: string;
  event: string;
  status: 'success' | 'failure';
  receivedAt: string;
  errorMessage?: string;
}

interface IntegrationsTabProps {
  workspaceSlug: string;
  initialProvider?: 'github' | 'gitlab';
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const IntegrationsTab: React.FC<IntegrationsTabProps> = ({ workspaceSlug, initialProvider = 'github' }) => {
  const [provider, setProvider]       = useState<'github' | 'gitlab'>(initialProvider);
  const [repos, setRepos]             = useState<Repo[]>([]);
  const [deliveries, setDeliveries]   = useState<WebhookDelivery[]>([]);
  const [loading, setLoading]             = useState(false);
  const [togglingId, setTogglingId]       = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError]                 = useState('');
  const [isConnected, setIsConnected]     = useState(false);

  useEffect(() => {
    fetchRepos();
  }, [workspaceSlug, provider]);

  const fetchRepos = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/integrations/${workspaceSlug}/repos?provider=${provider}`);
      if (res.data.success) {
        setRepos(res.data.data);
        setIsConnected(true);
        fetchDeliveries();
      }
    } catch (err: any) {
      setIsConnected(false);
      setDeliveries([]);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else if (err.response?.status !== 404) {
        setError('Failed to fetch repositories. Make sure the provider is connected.');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchDeliveries = async () => {
    try {
      const res = await api.get(`/integrations/${workspaceSlug}/deliveries?provider=${provider}`);
      if (res.data.success) setDeliveries(res.data.data);
    } catch {
      setDeliveries([]);
    }
  };

  const handleConnect = (p: 'github' | 'gitlab') => {
    localStorage.setItem('oauth_workspace', workspaceSlug);
    localStorage.setItem('oauth_provider', p);
    if (p === 'github') {
      window.location.href = `https://github.com/login/oauth/authorize?client_id=${import.meta.env.VITE_GITHUB_CLIENT_ID}&scope=repo&redirect_uri=${window.location.origin}/oauth/callback`;
    } else {
      window.location.href = `https://gitlab.com/oauth/authorize?client_id=${import.meta.env.VITE_GITLAB_CLIENT_ID}&response_type=code&scope=api&redirect_uri=${window.location.origin}/oauth/callback&prompt=login`;
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setError('');
    try {
      await api.delete(`/integrations/${workspaceSlug}/${provider}`);
      setIsConnected(false);
      setRepos([]);
      setDeliveries([]);
    } catch {
      setError('Failed to disconnect. Try again.');
    } finally {
      setDisconnecting(false);
    }
  };

  const toggleRepoConnection = async (repo: Repo) => {
    setTogglingId(repo.id);
    setError('');
    try {
      const res = await api.post(`/integrations/${workspaceSlug}/repos/toggle`, {
        provider,
        repoId: repo.id,
        repoName: repo.name,
        shouldConnect: !repo.isConnected,
      });
      if (res.data.success) {
        setRepos(prev => prev.map(r => r.id === repo.id ? { ...r, isConnected: !r.isConnected } : r));
      }
    } catch {
      setError('Failed to toggle repository connection.');
    } finally {
      setTogglingId(null);
    }
  };

  const lastDelivery = deliveries[0];

  return (
    <div className="space-y-6">
      {/* Provider tabs */}
      <div className="flex border-b border-gray-100">
        <button
          onClick={() => setProvider('github')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${provider === 'github' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          <SiGithub className="w-4 h-4" />
          GitHub
        </button>
        <button
          onClick={() => setProvider('gitlab')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${provider === 'gitlab' ? 'border-orange-600 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
        >
          <SiGitlab className="w-4 h-4" />
          GitLab
        </button>
      </div>

      {!isConnected ? (
        <div className="bg-gray-50 rounded-2xl p-10 text-center border-2 border-dashed border-gray-200">
          <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4 border border-gray-100">
            {provider === 'github'
              ? <SiGithub className="w-8 h-8 text-gray-900" />
              : <SiGitlab className="w-8 h-8 text-orange-600" />}
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Connect {provider === 'github' ? 'GitHub' : 'GitLab'}</h3>
          <p className="text-sm text-gray-500 max-w-sm mx-auto mb-6">
            Connect your {provider} account to sync repositories and automatically track task progress via commits and PRs.
          </p>
          <button onClick={() => handleConnect(provider)}
            className="inline-flex items-center gap-2 bg-gray-900 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-black transition-colors">
            Connect Account
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Last webhook delivery status */}
          {lastDelivery && (
            <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm ${
              lastDelivery.status === 'success'
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-red-50 border-red-200'
            }`}>
              {lastDelivery.status === 'success'
                ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                : <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />}
              <div className="flex-1 min-w-0">
                <span className={`font-medium ${lastDelivery.status === 'success' ? 'text-emerald-700' : 'text-red-700'}`}>
                  Last webhook:
                </span>
                <span className="ml-1 text-gray-600">{lastDelivery.event}</span>
                {lastDelivery.errorMessage && (
                  <p className="text-xs text-red-500 mt-0.5 truncate">{lastDelivery.errorMessage}</p>
                )}
              </div>
              <div className="flex items-center gap-1 text-xs text-gray-400 flex-shrink-0">
                <Clock className="w-3 h-3" />
                {timeAgo(lastDelivery.receivedAt)}
              </div>
            </div>
          )}

          {/* Repos header */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Your Repositories</h3>
              <p className="text-xs text-gray-500">Select repositories to sync with this board</p>
            </div>
            <button
              onClick={handleDisconnect}
              disabled={disconnecting}
              className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-700 font-medium disabled:opacity-50 transition-colors"
            >
              {disconnecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <LogOut className="w-3 h-3" />}
              Disconnect Account
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
            </div>
          ) : (
            <div className="grid gap-3">
              {repos.map(repo => (
                <div key={repo.id}
                  className={`flex items-center justify-between p-4 rounded-xl border transition-all ${repo.isConnected ? 'border-indigo-200 bg-indigo-50/30' : 'border-gray-100 hover:border-gray-200 bg-white'}`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${repo.isConnected ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-100 text-gray-400'}`}>
                      <LinkIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-gray-900">{repo.name}</div>
                      <a href={repo.url} target="_blank" rel="noreferrer" className="text-xs text-gray-400 hover:underline">
                        View on {provider}
                      </a>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleRepoConnection(repo)}
                    disabled={togglingId === repo.id}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${repo.isConnected ? 'bg-white text-red-600 border border-red-100 hover:bg-red-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}
                  >
                    {togglingId === repo.id
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : (repo.isConnected ? 'Disconnect' : 'Connect')
                    }
                  </button>
                </div>
              ))}
              {repos.length === 0 && (
                <div className="text-center py-8 text-sm text-gray-500 bg-white rounded-xl border border-dashed border-gray-200">
                  No repositories found.
                </div>
              )}
            </div>
          )}

          {/* Delivery history */}
          {deliveries.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-xs font-semibold text-gray-400 uppercase tracking-wide hover:text-gray-600 transition-colors list-none flex items-center gap-1">
                <span className="group-open:rotate-90 transition-transform inline-block">›</span>
                Webhook Activity ({deliveries.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {deliveries.map(d => (
                  <li key={d.deliveryId}
                    className="flex items-center gap-3 text-xs px-3 py-2 rounded-lg bg-gray-50 border border-gray-100">
                    {d.status === 'success'
                      ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                      : <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
                    <span className="flex-1 text-gray-700 font-medium">{d.event}</span>
                    <span className="text-gray-400">{timeAgo(d.receivedAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
          )}
        </div>
      )}
    </div>
  );
};

export default IntegrationsTab;

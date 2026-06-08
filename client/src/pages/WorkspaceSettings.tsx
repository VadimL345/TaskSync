import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useWorkspace } from '../context/WorkspaceContext';
import { ArrowLeft, Users, Link as LinkIcon, Copy, Check, Zap, Trash2, Clock, X, AlertTriangle } from 'lucide-react';
import IntegrationsTab from '../components/IntegrationsTab';
import ConfirmModal from '../components/ConfirmModal';
import { useSocket } from '../hooks/useSocket';

interface Member {
  _id: string;
  user: {
    _id: string;
    name: string;
    email: string;
  };
  role: 'owner' | 'developer' | 'viewer';
}

interface PendingInvite {
  _id: string;
  email: string;
  role: 'developer' | 'viewer';
  expiresAt: string;
}

const WorkspaceSettings: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeWorkspace, fetchWorkspaces } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'members' | 'integrations'>(
    searchParams.get('tab') === 'integrations' ? 'integrations' : 'members'
  );
  const [members, setMembers]             = useState<Member[]>([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState('');
  const [success, setSuccess]             = useState('');

  const [inviteEmail, setInviteEmail]     = useState('');
  const [inviteRole, setInviteRole]       = useState<'developer' | 'viewer'>('developer');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);

  const [inviteLink, setInviteLink]       = useState('');
  const [linkRole, setLinkRole]           = useState<'developer' | 'viewer'>('developer');
  const [copied, setCopied]               = useState(false);
  const [linkLoading, setLinkLoading]     = useState(false);

  const [confirmRemove, setConfirmRemove] = useState<{ memberId: string; memberName: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (activeWorkspace && activeWorkspace.slug === slug) {
      if (activeWorkspace.role !== 'owner') { navigate('/'); return; }
      fetchMembers();
      fetchPendingInvites();
    }
  }, [slug, activeWorkspace]);

  useSocket(slug, {
    onMemberAdded: ({ member }) => {
      setMembers(prev =>
        prev.some(m => m._id === member._id) ? prev : [...prev, member as Member]
      );
      setPendingInvites(prev => prev.filter(i => i.email !== member.user.email));
    },
    onMemberRemoved: ({ userId }) => {
      setMembers(prev => prev.filter(m => m.user._id !== userId));
    },
    onMemberRoleUpdated: ({ userId, role }) => {
      setMembers(prev => prev.map(m =>
        m.user._id === userId ? { ...m, role: role as Member['role'] } : m
      ));
    },
  });

  const fetchMembers = async () => {
    try {
      const res = await api.get(`/workspaces/${slug}/members`);
      if (res.data.success) setMembers(res.data.data);
    } catch {
      setError('Failed to fetch members.');
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingInvites = async () => {
    try {
      const res = await api.get(`/workspaces/${slug}/pending-invites`);
      if (res.data.success) setPendingInvites(res.data.data);
    } catch { /* non-critical */ }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setInviteLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post(`/workspaces/${slug}/invite`, { email: inviteEmail, role: inviteRole });
      setInviteEmail('');
      setSuccess(res.data.message || 'Invitation sent!');
      fetchPendingInvites();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to send invite.');
    } finally {
      setInviteLoading(false);
    }
  };

  const revokeInvite = async (inviteId: string) => {
    try {
      await api.delete(`/workspaces/${slug}/pending-invites/${inviteId}`);
      setPendingInvites(prev => prev.filter(i => i._id !== inviteId));
    } catch {
      setError('Failed to revoke invite.');
    }
  };

  const generateLink = async () => {
    setLinkLoading(true);
    setInviteLink('');
    try {
      const res = await api.post(`/workspaces/${slug}/invite-link`, { role: linkRole });
      if (res.data.success) setInviteLink(`${window.location.origin}/join/${res.data.token}`);
    } catch {
      setError('Failed to generate link.');
    } finally {
      setLinkLoading(false);
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const changeRole = async (userId: string, newRole: string) => {
    try {
      await api.put(`/workspaces/${slug}/members/${userId}`, { role: newRole });
      fetchMembers();
    } catch {
      setError('Failed to change role.');
    }
  };

  const doRemoveMember = async () => {
    if (!confirmRemove) return;
    try {
      await api.delete(`/workspaces/${slug}/members/${confirmRemove.memberId}`);
      fetchMembers();
    } catch {
      setError('Failed to remove member.');
    } finally {
      setConfirmRemove(null);
    }
  };

  const doDeleteWorkspace = async () => {
    setDeleteLoading(true);
    try {
      await api.delete(`/workspaces/${slug}`);
      await fetchWorkspaces();
      navigate('/');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to delete workspace.');
    } finally {
      setDeleteLoading(false);
      setConfirmDelete(false);
    }
  };

  if (!activeWorkspace) return null;

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-8">
      <div className="max-w-4xl mx-auto">
        <button onClick={() => navigate('/')}
          className="flex items-center gap-2 text-gray-500 hover:text-indigo-600 mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Back to Board
        </button>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-8 py-6 border-b border-gray-100 bg-gray-50/50">
            <h1 className="text-2xl font-bold text-gray-900">Workspace Settings</h1>
            <p className="text-sm text-gray-500 mt-1">
              Manage team members and workspace preferences for <b>{activeWorkspace.name}</b>
            </p>
          </div>

          <div className="p-8">
            {error && (
              <div className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</div>
            )}
            {success && (
              <div className="mb-4 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">{success}</div>
            )}

            {/* Tab Navigation */}
            <div className="flex gap-4 mb-8 border-b border-gray-100">
              <button onClick={() => setActiveTab('members')}
                className={`pb-3 text-sm font-medium border-b-2 transition-all flex items-center gap-2 ${activeTab === 'members' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                <Users className="w-4 h-4" />
                Team Members
              </button>
              <button onClick={() => setActiveTab('integrations')}
                className={`pb-3 text-sm font-medium border-b-2 transition-all flex items-center gap-2 ${activeTab === 'integrations' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                <Zap className="w-4 h-4" />
                Integrations
              </button>
            </div>

            {activeTab === 'members' ? (
              <>
                {/* Invite Section */}
                <div className="mb-10">
                  <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Users className="w-5 h-5 text-indigo-500" />
                    Invite Members
                  </h2>

                  <div className="grid md:grid-cols-2 gap-6">
                    {/* Email Invite */}
                    <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                      <h3 className="text-sm font-medium text-gray-700 mb-3">Invite by Email</h3>
                      <form onSubmit={handleInvite} className="space-y-2">
                        <input
                          type="email" value={inviteEmail}
                          onChange={e => setInviteEmail(e.target.value)}
                          placeholder="user@example.com"
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex gap-2">
                          <select
                            value={inviteRole}
                            onChange={e => setInviteRole(e.target.value as 'developer' | 'viewer')}
                            className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="developer">Developer</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button type="submit" disabled={inviteLoading || !inviteEmail}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50">
                            {inviteLoading ? 'Sending…' : 'Send Invite'}
                          </button>
                        </div>
                      </form>
                      <p className="text-xs text-gray-400 mt-2">An invitation email will be sent.</p>
                    </div>

                    {/* Link Invite */}
                    <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                      <h3 className="text-sm font-medium text-gray-700 mb-3">Invite via Link</h3>
                      <div className="flex gap-2 mb-2">
                        <select
                          value={linkRole}
                          onChange={e => { setLinkRole(e.target.value as 'developer' | 'viewer'); setInviteLink(''); }}
                          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="developer">Developer</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        {!inviteLink && (
                          <button onClick={generateLink} disabled={linkLoading}
                            className="flex items-center gap-2 bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-indigo-600 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                            <LinkIcon className="w-4 h-4" />
                            {linkLoading ? '…' : 'Generate'}
                          </button>
                        )}
                      </div>
                      {inviteLink && (
                        <div className="flex gap-2">
                          <input type="text" readOnly value={inviteLink}
                            className="flex-1 border border-gray-200 bg-white rounded-lg px-3 py-2 text-sm text-gray-500 focus:outline-none" />
                          <button onClick={copyLink}
                            className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-2 rounded-lg transition-colors flex items-center justify-center w-10"
                            title="Copy to clipboard">
                            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-gray-400 mt-2">Link expires in 7 days.</p>
                    </div>
                  </div>

                  {/* Pending Invites */}
                  {pendingInvites.length > 0 && (
                    <div className="mt-6">
                      <h3 className="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-500" />
                        Pending Invitations ({pendingInvites.length})
                      </h3>
                      <div className="space-y-2">
                        {pendingInvites.map(invite => (
                          <div key={invite._id} className="flex items-center justify-between px-4 py-3 bg-amber-50 border border-amber-100 rounded-xl">
                            <div>
                              <span className="text-sm font-medium text-gray-900">{invite.email}</span>
                              <span className="ml-2 text-xs text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full capitalize">{invite.role}</span>
                            </div>
                            <button
                              onClick={() => revokeInvite(invite._id)}
                              className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded hover:bg-red-50"
                              title="Revoke invite"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Members List */}
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 mb-4">Team Members</h2>
                  {loading ? (
                    <div className="text-sm text-gray-500 text-center py-8">Loading members...</div>
                  ) : (
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
                          <tr>
                            <th className="px-4 py-3 font-medium">User</th>
                            <th className="px-4 py-3 font-medium">Role</th>
                            <th className="px-4 py-3 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {members.map(member => (
                            <tr key={member._id} className="hover:bg-gray-50/50">
                              <td className="px-4 py-3">
                                <div className="font-medium text-gray-900">{member.user.name}</div>
                                <div className="text-gray-500 text-xs">{member.user.email}</div>
                              </td>
                              <td className="px-4 py-3">
                                {member.role === 'owner' ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                                    Owner
                                  </span>
                                ) : (
                                  <select
                                    value={member.role}
                                    onChange={e => changeRole(member.user._id, e.target.value)}
                                    className="border border-gray-200 bg-white rounded-md text-xs py-1 px-2 focus:ring-indigo-500 focus:border-indigo-500"
                                  >
                                    <option value="developer">Developer</option>
                                    <option value="viewer">Viewer</option>
                                  </select>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {member.role !== 'owner' && (
                                  <button
                                    onClick={() => setConfirmRemove({ memberId: member.user._id, memberName: member.user.name })}
                                    className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded hover:bg-red-50"
                                    title="Remove member"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Danger Zone */}
                <div className="mt-10 border border-red-200 rounded-xl p-6 bg-red-50/40">
                  <h2 className="text-base font-semibold text-red-700 mb-1 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> Delete Workspace
                  </h2>
                  <p className="text-sm text-red-600 mb-4">
                    Permanently deletes this workspace, all tasks, memberships, and integrations. This cannot be undone.
                  </p>
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
                  >
                    Delete Workspace
                  </button>
                </div>
              </>
            ) : (
              <IntegrationsTab workspaceSlug={slug!} initialProvider={searchParams.get('provider') === 'gitlab' ? 'gitlab' : 'github'} />
            )}
          </div>
        </div>
      </div>

      {confirmRemove && (
        <ConfirmModal
          title="Remove Member"
          message={`Remove ${confirmRemove.memberName} from this workspace? They will lose access immediately.`}
          confirmLabel="Remove"
          variant="danger"
          onConfirm={doRemoveMember}
          onCancel={() => setConfirmRemove(null)}
        />
      )}
      {confirmDelete && (
        <ConfirmModal
          title="Delete Workspace"
          message={`Delete "${activeWorkspace.name}"? All tasks, members, and integrations will be permanently removed.`}
          confirmLabel={deleteLoading ? 'Deleting…' : 'Delete'}
          variant="danger"
          onConfirm={doDeleteWorkspace}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
};

export default WorkspaceSettings;

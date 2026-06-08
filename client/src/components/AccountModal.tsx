import React, { useState } from 'react';
import { X, User, Lock, Trash2, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

interface AccountModalProps {
  onClose: () => void;
}

type Tab = 'profile' | 'password' | 'danger';

function getStrength(pw: string): { score: number; barColor: string } {
  if (!pw) return { score: 0, barColor: '' };
  let score = 0;
  if (pw.length >= 8)            score++;
  if (/[A-Z]/.test(pw))         score++;
  if (/[0-9]/.test(pw))         score++;
  if (/[^A-Za-z0-9]/.test(pw))  score++;
  const colors = ['', 'bg-red-500', 'bg-amber-500', 'bg-blue-500', 'bg-emerald-500'];
  return { score, barColor: colors[score] };
}

const AccountModal: React.FC<AccountModalProps> = ({ onClose }) => {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('profile');

  // Profile
  const [name, setName]           = useState(user?.name ?? '');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMsg, setProfileMsg]         = useState<{ ok: boolean; text: string } | null>(null);

  // Password
  const [pwForm, setPwForm]       = useState({ current: '', next: '', confirm: '' });
  const [showPw, setShowPw]       = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg]         = useState<{ ok: boolean; text: string } | null>(null);
  const strength = getStrength(pwForm.next);

  // Danger
  const [delPassword, setDelPassword]   = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [delLoading, setDelLoading]     = useState(false);
  const [delError, setDelError]         = useState('');
  const isPasswordless = user?.hasPassword === false;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setProfileLoading(true);
    setProfileMsg(null);
    try {
      const res = await api.put('/auth/profile', { name });
      if (res.data.success) {
        updateUser({ name: res.data.user.name });
        setProfileMsg({ ok: true, text: 'Name updated.' });
      }
    } catch (err: any) {
      setProfileMsg({ ok: false, text: err?.response?.data?.message || 'Failed to update.' });
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.next !== pwForm.confirm) {
      setPwMsg({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    if (pwForm.next.length < 8) {
      setPwMsg({ ok: false, text: 'New password must be at least 8 characters.' });
      return;
    }
    setPwLoading(true);
    setPwMsg(null);
    try {
      const res = await api.put('/auth/password', { currentPassword: pwForm.current, newPassword: pwForm.next });
      if (res.data.success) {
        setPwForm({ current: '', next: '', confirm: '' });
        setPwMsg({ ok: true, text: 'Password updated.' });
      }
    } catch (err: any) {
      setPwMsg({ ok: false, text: err?.response?.data?.message || 'Failed to update password.' });
    } finally {
      setPwLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelError('');
    setDelLoading(true);
    try {
      await api.delete('/auth/account', { data: { password: delPassword, confirmation } });
      await logout();
      navigate('/login');
    } catch (err: any) {
      setDelError(err?.response?.data?.message || 'Failed to delete account.');
    } finally {
      setDelLoading(false);
    }
  };

  const tabClass = (t: Tab) =>
    `flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
      tab === t
        ? t === 'danger'
          ? 'border-red-500 text-red-600'
          : 'border-indigo-600 text-indigo-600'
        : 'border-transparent text-gray-500 hover:text-gray-700'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">Account Settings</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full p-1 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 px-2">
          <button className={tabClass('profile')} onClick={() => setTab('profile')}>
            <User className="w-4 h-4" /> Profile
          </button>
          <button className={tabClass('password')} onClick={() => setTab('password')}>
            <Lock className="w-4 h-4" /> Password
          </button>
          <button className={tabClass('danger')} onClick={() => setTab('danger')}>
            <Trash2 className="w-4 h-4" /> Delete Account
          </button>
        </div>

        <div className="px-6 py-5">
          {/* ── Profile ── */}
          {tab === 'profile' && (
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div>
                <label htmlFor="am-email" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Email</label>
                <input
                  id="am-email" value={user?.email ?? ''}
                  disabled
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-400"
                />
              </div>
              <div>
                <label htmlFor="am-name" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Display Name</label>
                <input
                  id="am-name" value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              {profileMsg && (
                <p className={`text-sm ${profileMsg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{profileMsg.text}</p>
              )}
              <button type="submit" disabled={profileLoading || !name.trim() || name === user?.name}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 rounded-lg text-sm transition-colors disabled:opacity-50">
                {profileLoading ? 'Saving…' : 'Save Changes'}
              </button>
            </form>
          )}

          {/* ── Password ── */}
          {tab === 'password' && isPasswordless && (
            <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
              <Lock className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
              <p>Your account is linked to Google. Password management is handled by Google — you can't set a separate password here.</p>
            </div>
          )}
          {tab === 'password' && !isPasswordless && (
            <form onSubmit={handlePasswordSave} className="space-y-4">
              <div className="relative">
                <label htmlFor="am-cur-pw" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Current Password</label>
                <input
                  id="am-cur-pw" type={showPw ? 'text' : 'password'}
                  value={pwForm.current}
                  onChange={e => setPwForm(p => ({ ...p, current: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button type="button" onClick={() => setShowPw(p => !p)}
                  className="absolute right-3 top-7 text-gray-400 hover:text-gray-600">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div>
                <label htmlFor="am-new-pw" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">New Password</label>
                <input
                  id="am-new-pw" type={showPw ? 'text' : 'password'}
                  value={pwForm.next}
                  onChange={e => setPwForm(p => ({ ...p, next: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {pwForm.next && (
                  <div className="flex gap-1 mt-1.5">
                    {[1,2,3,4].map(i => (
                      <div key={i} className={`h-1 flex-1 rounded-full ${i <= strength.score ? strength.barColor : 'bg-gray-200'}`} />
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="am-conf-pw" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Confirm New Password</label>
                <input
                  id="am-conf-pw" type={showPw ? 'text' : 'password'}
                  value={pwForm.confirm}
                  onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))}
                  className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    pwForm.confirm && pwForm.confirm !== pwForm.next ? 'border-red-400' : 'border-gray-200'
                  }`}
                />
              </div>
              {pwMsg && (
                <p className={`text-sm ${pwMsg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{pwMsg.text}</p>
              )}
              <button type="submit" disabled={pwLoading || !pwForm.current || !pwForm.next || !pwForm.confirm}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 rounded-lg text-sm transition-colors disabled:opacity-50">
                {pwLoading ? 'Updating…' : 'Change Password'}
              </button>
            </form>
          )}

          {/* ── Danger Zone ── */}
          {tab === 'danger' && (
            <form onSubmit={handleDeleteAccount} className="space-y-4">
              <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
                <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-red-700">
                  <p className="font-semibold mb-1">This action is permanent.</p>
                  <p className="text-xs text-red-600 leading-relaxed">
                    Your account, memberships, and task assignments will be deleted. You cannot delete your account if you own any workspaces — delete or transfer them first.
                  </p>
                </div>
              </div>

              {!isPasswordless && (
                <div>
                  <label htmlFor="am-del-pw" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">Password</label>
                  <input
                    id="am-del-pw" type="password"
                    value={delPassword}
                    onChange={e => setDelPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                  />
                </div>
              )}

              <div>
                <label htmlFor="am-confirm" className="block text-xs font-semibold text-gray-500 mb-1 uppercase tracking-wide">
                  Type <span className="text-red-600 font-bold">DELETE</span> to confirm
                </label>
                <input
                  id="am-confirm" value={confirmation}
                  onChange={e => setConfirmation(e.target.value)}
                  placeholder="DELETE"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 font-mono"
                />
              </div>

              {delError && <p className="text-sm text-red-600">{delError}</p>}

              <button
                type="submit"
                disabled={delLoading || confirmation !== 'DELETE' || (!isPasswordless && !delPassword)}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 rounded-lg text-sm transition-colors disabled:opacity-40"
              >
                {delLoading ? 'Deleting…' : 'Delete My Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default AccountModal;

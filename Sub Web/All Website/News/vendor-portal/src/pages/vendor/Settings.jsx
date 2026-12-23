import { useState } from 'react';
import { Moon, Sun, KeyRound } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api, setToken } from '../../services/api.js';

export default function Settings() {
  const { dark, toggle } = useTheme(); const { vendor } = useAuth(); const { toast } = useToast();
  const [p, setP] = useState({ current_password: '', new_password: '', confirm: '' }); const [busy, setBusy] = useState(false);
  const change = async (e) => {
    e.preventDefault();
    if (p.new_password !== p.confirm) return toast('New passwords do not match', 'error');
    setBusy(true);
    try { const r = await api.put('/vendor/me/password', { current_password: p.current_password, new_password: p.new_password }); if (r.token) setToken(r.token); setP({ current_password: '', new_password: '', confirm: '' }); toast('Password changed. Other sessions were signed out.'); }
    catch (er) { toast(er.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-2xl font-black text-gray-900 dark:text-white">Settings</h1>
      <div className="card p-5 flex items-center justify-between"><div><p className="font-semibold">Appearance</p><p className="text-sm text-gray-500">{dark ? 'Dark' : 'Light'} theme</p></div><button onClick={toggle} className="btn-secondary">{dark ? <Sun size={14} /> : <Moon size={14} />}Switch to {dark ? 'light' : 'dark'}</button></div>
      <form onSubmit={change} className="card p-5 sm:p-6 space-y-4"><h3 className="font-bold flex items-center gap-2"><KeyRound size={16} />Change password</h3>
        <div><label className="label">Current password</label><input type="password" value={p.current_password} onChange={(e) => setP({ ...p, current_password: e.target.value })} className="input" autoComplete="current-password" required /></div>
        <div><label className="label">New password</label><input type="password" value={p.new_password} onChange={(e) => setP({ ...p, new_password: e.target.value })} className="input" autoComplete="new-password" required /><p className="text-[11px] text-gray-400 mt-1">At least 8 characters with a letter and a number</p></div>
        <div><label className="label">Confirm new password</label><input type="password" value={p.confirm} onChange={(e) => setP({ ...p, confirm: e.target.value })} className="input" autoComplete="new-password" required /></div>
        <button disabled={busy} className="btn-primary disabled:opacity-60">{busy ? 'Saving…' : 'Update password'}</button></form>
      <div className="card p-5 text-sm text-gray-600 dark:text-gray-400"><p className="font-semibold text-gray-900 dark:text-white mb-1">Account</p><p>Email: {vendor.email}</p><p>Email verification: {vendor.email_verified ? 'Verified' : 'Not verified (handled by the Sholok News team)'}</p></div>
    </div>
  );
}

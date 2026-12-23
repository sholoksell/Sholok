import { useEffect, useRef, useState } from 'react';
import { Camera, ShieldCheck, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../services/api.js';
import { fmtDate, bytes } from '../../utils.js';

export default function Profile() {
  const { vendor, setVendor } = useAuth(); const { toast } = useToast(); const fileRef = useRef();
  const [f, setF] = useState(null); const [errors, setErrors] = useState({}); const [saving, setSaving] = useState(false); const [meta, setMeta] = useState({ divisions: [] });
  useEffect(() => { api.public.get('/vendor/meta').then(setMeta).catch(() => {}); }, []);
  useEffect(() => { if (vendor) setF({ name: vendor.name, contact_person: vendor.contact_person || '', mobile: vendor.mobile || '', organization: vendor.organization || '', country: vendor.country || '', division: vendor.division || '', district: vendor.district || '', upazila: vendor.upazila || '', address: vendor.address || '', website: vendor.website || '' }); }, [vendor?.id]); // eslint-disable-line
  if (!f) return null;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => { e.preventDefault(); setSaving(true); setErrors({}); try { setVendor(await api.put('/vendor/me', f)); toast('Profile updated'); } catch (er) { setErrors(er.errors || {}); toast(er.message, 'error'); } finally { setSaving(false); } };
  const logo = async (file) => { if (!file) return; const fd = new FormData(); fd.append('logo', file); try { const r = await api.upload('/vendor/me/logo', fd); setVendor({ ...vendor, logo: r.logo }); toast('Logo updated'); } catch (er) { toast(er.message, 'error'); } };
  const T = (k, label, p = {}) => (<div><label className="label">{label}</label><input value={f[k]} onChange={set(k)} className="input" {...p} />{errors[k] && <p className="text-xs text-red-500 mt-1">{errors[k]}</p>}</div>);
  return (
    <div className="space-y-5 max-w-4xl">
      <h1 className="text-2xl font-black text-gray-900 dark:text-white">My Profile</h1>
      <div className="card p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
        <div className="relative">{vendor.logo ? <img src={vendor.logo} alt="" className="w-20 h-20 rounded-2xl object-cover" /> : <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600 text-white flex items-center justify-center text-3xl font-black">{vendor.name.charAt(0)}</div>}
          <button onClick={() => fileRef.current.click()} className="absolute -bottom-2 -right-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full p-1.5 shadow" aria-label="Change logo"><Camera size={14} /></button><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => logo(e.target.files[0])} /></div>
        <div className="min-w-0"><p className="text-lg font-bold truncate">{vendor.name}</p><p className="text-sm text-gray-500">{vendor.vendor_type_label} · <span className="font-mono">{vendor.vendor_code}</span></p>
          <div className="flex flex-wrap gap-2 mt-2 text-xs"><span className="badge-approved">Approved</span>{vendor.docs_verified ? <span className="status-badge bg-emerald-50 text-emerald-700"><ShieldCheck size={12} />Documents verified</span> : <span className="status-badge bg-gray-100 text-gray-600"><Clock size={12} />Documents not yet verified</span>}<span className="text-gray-400 self-center">Member since {fmtDate(vendor.created_at)}</span></div></div>
      </div>
      <form onSubmit={save} className="card p-5 sm:p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="label">Email (login)</label><input value={vendor.email} disabled className="input opacity-70" /></div>
          {T('name', 'Vendor name', { required: true })}{T('contact_person', 'Contact person')}{T('mobile', 'Mobile', { type: 'tel' })}{T('organization', 'Organization')}{T('country', 'Country')}
          <div><label className="label">Division</label><select value={f.division} onChange={set('division')} className="input"><option value="">Select…</option>{meta.divisions.map((d) => <option key={d}>{d}</option>)}</select></div>
          {T('district', 'District')}{T('upazila', 'Upazila')}{T('website', 'Website / social', { type: 'url' })}
        </div>
        {T('address', 'Address')}
        <button disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
      <div className="card p-5"><h3 className="font-bold mb-2">Account permissions</h3><ul className="text-sm text-gray-600 dark:text-gray-400 grid sm:grid-cols-2 gap-1"><li>Submit news: <b>{vendor.permissions.can_submit ? 'Yes' : 'No'}</b></li><li>Upload media: <b>{vendor.permissions.can_upload_media ? 'Yes' : 'No'}</b></li><li>Upload video: <b>{vendor.permissions.can_upload_video ? 'Yes' : 'No'}</b></li><li>Storage limit: <b>{vendor.permissions.max_storage_mb} MB</b></li></ul></div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate, Link, useLocation, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Newspaper, Upload, CheckCircle2, ShieldAlert, Clock, Ban } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../services/api.js';

const NEWS_SITE = import.meta.env.VITE_NEWS_SITE_URL || '/news/';

function Shell({ title, subtitle, children, wide }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-brand-950 to-gray-950 flex items-center justify-center p-4 py-8">
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-600 to-purple-700 shadow-2xl shadow-brand-600/40 mb-3"><Newspaper size={26} className="text-white" /></div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight"><span className="text-brand-400">SHOLOK</span> NEWS</h1>
          <p className="text-gray-400 text-sm mt-1">{subtitle || 'Vendor Portal'}</p>
        </div>
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-2xl p-6 sm:p-8">
          {title && <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-5">{title}</h2>}
          {children}
        </div>
        <p className="text-center text-xs text-gray-500 mt-5"><a href={NEWS_SITE} className="hover:text-gray-300">← Back to Sholok News</a></p>
      </div>
    </div>
  );
}

function Field({ label, error, children, hint }) {
  return (<div><label className="label">{label}</label>{children}{hint && !error && <p className="text-[11px] text-gray-400 mt-1">{hint}</p>}{error && <p className="text-xs text-red-500 mt-1">{error}</p>}</div>);
}

function PasswordInput({ value, onChange, placeholder = '••••••••', autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} value={value} onChange={onChange} className="input pr-10" placeholder={placeholder} autoComplete={autoComplete} required />
      <button type="button" aria-label="Show password" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
    </div>
  );
}

const STATUS_BOX = {
  VENDOR_PENDING: { icon: Clock, cls: 'bg-amber-50 border-amber-200 text-amber-800', title: 'Application under review' },
  VENDOR_REJECTED: { icon: ShieldAlert, cls: 'bg-red-50 border-red-200 text-red-800', title: 'Application rejected' },
  VENDOR_SUSPENDED: { icon: Ban, cls: 'bg-red-50 border-red-200 text-red-800', title: 'Account suspended' },
};

export function Login() {
  const { login, vendor } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [blocked, setBlocked] = useState(loc.state?.expired?.code ? loc.state.expired : null);

  useEffect(() => { if (vendor) navigate(loc.state?.from || '/dashboard', { replace: true }); }, [vendor]); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault(); setLoading(true); setBlocked(null);
    try { await login(form.email.trim(), form.password); navigate(loc.state?.from || '/dashboard', { replace: true }); }
    catch (err) {
      if (STATUS_BOX[err.code]) setBlocked({ code: err.code, message: err.message, reason: err.data?.reason });
      else toast(err.message || 'Login failed', 'error');
    } finally { setLoading(false); }
  };
  const box = blocked && STATUS_BOX[blocked.code];

  return (
    <Shell title="Sign in to your vendor account">
      {box && (
        <div className={`mb-4 p-3.5 rounded-xl border text-sm flex gap-3 ${box.cls}`}>
          <box.icon size={18} className="flex-shrink-0 mt-0.5" />
          <div><p className="font-semibold">{box.title}</p><p className="mt-0.5">{blocked.message}</p>{blocked.reason && <p className="mt-1 text-xs"><b>{blocked.code === 'VENDOR_PENDING' ? 'Note from Sholok News:' : 'Reason:'}</b> {blocked.reason}</p>}</div>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email address"><input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="input" placeholder="your@email.com" autoComplete="username" required /></Field>
        <Field label="Password"><PasswordInput value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} autoComplete="current-password" /></Field>
        <div className="text-right text-sm"><Link to="/forgot-password" className="text-brand-600 hover:underline font-medium">Forgot password?</Link></div>
        <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 text-base disabled:opacity-60">
          {loading && <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />}{loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
      <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-6">New to Sholok News? <Link to="/register" className="text-brand-600 font-semibold hover:underline">Apply as a Vendor</Link></p>
    </Shell>
  );
}

export function Register() {
  const { toast } = useToast();
  const [meta, setMeta] = useState({ vendor_types: [], divisions: [] });
  const [f, setF] = useState({ name: '', contact_person: '', email: '', mobile: '', organization: '', vendor_type: '', country: 'Bangladesh', division: '', district: '', upazila: '', address: '', website: '', password: '', confirm_password: '' });
  const [logo, setLogo] = useState(null); const [doc, setDoc] = useState(null);
  const [errors, setErrors] = useState({}); const [loading, setLoading] = useState(false); const [done, setDone] = useState(false);

  useEffect(() => { api.public.get('/vendor/meta').then(setMeta).catch(() => {}); }, []);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.vendor_type) er.vendor_type = 'Choose a vendor type';
    if (f.password !== f.confirm_password) er.confirm_password = 'Passwords do not match';
    if (!doc) er.document = 'Upload your NID / organisation verification document';
    if (Object.keys(er).length) { setErrors(er); return; }
    setLoading(true); setErrors({});
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      if (logo) fd.append('logo', logo); fd.append('document', doc);
      await api.public.form('/vendor/auth/register', fd);
      setDone(true);
    } catch (err) { setErrors(err.errors || {}); toast(err.message, 'error'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    finally { setLoading(false); }
  };

  if (done) return (
    <Shell title={null}>
      <div className="text-center py-4">
        <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Application submitted</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">Thank you! Your application is <b>pending review</b>. An administrator will verify your details and documents. You can sign in once your account is approved.</p>
        <Link to="/login" className="btn-primary mt-6 inline-flex">Go to Sign In</Link>
      </div>
    </Shell>
  );

  const I = (k, p = {}) => <input value={f[k]} onChange={set(k)} className="input" {...p} />;
  return (
    <Shell title="Apply as a Sholok News Vendor" wide>
      <form onSubmit={submit} className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Vendor / publisher name *" error={errors.name}>{I('name', { required: true, maxLength: 150 })}</Field>
          <Field label="Contact person *" error={errors.contact_person}>{I('contact_person', { required: true, maxLength: 150 })}</Field>
          <Field label="Email *" error={errors.email}>{I('email', { type: 'email', required: true, autoComplete: 'email' })}</Field>
          <Field label="Mobile *" error={errors.mobile} hint="e.g. 01712345678">{I('mobile', { type: 'tel', required: true })}</Field>
          <Field label="Organization *" error={errors.organization}>{I('organization', { required: true, maxLength: 200 })}</Field>
          <Field label="Vendor type *" error={errors.vendor_type}>
            <select value={f.vendor_type} onChange={set('vendor_type')} className="input" required><option value="">Select type…</option>{meta.vendor_types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          </Field>
          <Field label="Country *" error={errors.country}>{I('country', { required: true })}</Field>
          <Field label="Division *" error={errors.division}>
            <select value={f.division} onChange={set('division')} className="input" required><option value="">Select…</option>{meta.divisions.map((d) => <option key={d}>{d}</option>)}</select>
          </Field>
          <Field label="District *" error={errors.district}>{I('district', { required: true })}</Field>
          <Field label="Upazila / Thana" error={errors.upazila}>{I('upazila')}</Field>
        </div>
        <Field label="Address *" error={errors.address}>{I('address', { required: true, maxLength: 500 })}</Field>
        <Field label="Website / social link" error={errors.website}>{I('website', { type: 'url', placeholder: 'https://' })}</Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Logo (optional)" error={errors.logo}>
            <label className="input flex items-center gap-2 cursor-pointer text-gray-500"><Upload size={14} /><span className="truncate">{logo ? logo.name : 'JPG / PNG / WebP, max 8 MB'}</span><input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setLogo(e.target.files[0] || null)} /></label>
          </Field>
          <Field label="NID / organisation document *" error={errors.document} hint="PDF, JPG or PNG, max 5 MB. Stored privately — only reviewed by administrators.">
            <label className="input flex items-center gap-2 cursor-pointer text-gray-500"><Upload size={14} /><span className="truncate">{doc ? doc.name : 'Choose file…'}</span><input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => setDoc(e.target.files[0] || null)} /></label>
          </Field>
          <Field label="Password *" error={errors.password} hint="At least 8 characters with a letter and a number"><PasswordInput value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
          <Field label="Confirm password *" error={errors.confirm_password}><PasswordInput value={f.confirm_password} onChange={set('confirm_password')} autoComplete="new-password" /></Field>
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 text-base disabled:opacity-60">{loading ? 'Submitting…' : 'Submit Application'}</button>
        <p className="text-center text-sm text-gray-500">Already approved? <Link to="/login" className="text-brand-600 font-semibold hover:underline">Sign in</Link></p>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(null); const [loading, setLoading] = useState(false); const { toast } = useToast();
  const submit = async (e) => {
    e.preventDefault(); setLoading(true);
    try { const r = await api.public.post('/vendor/auth/forgot-password', { email: email.trim() }); setSent(r.message); }
    catch (err) { toast(err.message, 'error'); } finally { setLoading(false); }
  };
  return (
    <Shell title="Reset your password">
      {sent ? (
        <div className="text-sm text-gray-600 dark:text-gray-300 space-y-3"><p className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">{sent}</p><p>A Sholok News administrator will send you a secure, single-use reset link (valid for 24 hours).</p><Link to="/login" className="text-brand-600 font-semibold hover:underline">← Back to sign in</Link></div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-gray-500">Enter your account email. We will notify the Sholok News team to issue you a password reset link.</p>
          <Field label="Email address"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" required /></Field>
          <button disabled={loading} className="btn-primary w-full justify-center py-3 disabled:opacity-60">{loading ? 'Sending…' : 'Request reset link'}</button>
          <p className="text-center text-sm"><Link to="/login" className="text-brand-600 hover:underline">Back to sign in</Link></p>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams(); const token = sp.get('token') || '';
  const navigate = useNavigate(); const { toast } = useToast();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [loading, setLoading] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== pw2) return toast('Passwords do not match', 'error');
    setLoading(true);
    try { await api.public.post('/vendor/auth/reset-password', { token, password: pw }); toast('Password updated. Please sign in.'); navigate('/login'); }
    catch (err) { toast(err.message, 'error'); } finally { setLoading(false); }
  };
  return (
    <Shell title="Choose a new password">
      {!token ? <p className="text-sm text-red-600">This reset link is invalid. Please request a new one.</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" hint="At least 8 characters with a letter and a number"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
          <button disabled={loading} className="btn-primary w-full justify-center py-3 disabled:opacity-60">{loading ? 'Saving…' : 'Update password'}</button>
        </form>
      )}
    </Shell>
  );
}

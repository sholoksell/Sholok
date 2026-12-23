// Vendor management modules for the existing Sholok News Admin (inline styles, same look as the other admin pages).
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../App';

const P = '#5D0096', A = '#D31710';
const BADGE = {
  pending: ['#FEF3C7', '#92400E'], approved: ['#D1FAE5', '#065F46'], rejected: ['#FEE2E2', '#991B1B'], suspended: ['#FFE4E6', '#9F1239'],
  draft: ['#F3F4F6', '#4B5563'], submitted: ['#DBEAFE', '#1E40AF'], under_review: ['#FEF3C7', '#92400E'], revision_required: ['#FFEDD5', '#9A3412'],
  scheduled: ['#EDE9FE', '#5B21B6'], published: ['#DCFCE7', '#166534'], archived: ['#F3F4F6', '#6B7280'],
};
const lbl = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const fmt = (d, t) => (d ? new Date(d).toLocaleString('en-GB', t ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const bytes = (n) => { n = Number(n) || 0; return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`; };

const card = { background: '#fff', borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', padding: 20 };
const th = { textAlign: 'left', padding: '10px 12px', fontSize: 12, color: '#6B7280', fontWeight: 600, background: '#F9FAFB', whiteSpace: 'nowrap' };
const td = { padding: '10px 12px', fontSize: 13, color: '#374151', borderTop: '1px solid #F3F4F6', verticalAlign: 'top' };
const input = { padding: '8px 12px', border: '1px solid #D1D5DB', borderRadius: 8, fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box' };
const btn = (bg = P, color = '#fff') => ({ padding: '8px 16px', border: 'none', borderRadius: 8, background: bg, color, fontSize: 13, fontWeight: 600, cursor: 'pointer' });

export const Badge = ({ s }) => { const [bg, fg] = BADGE[s] || ['#F3F4F6', '#374151']; return <span style={{ background: bg, color: fg, padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{lbl(s)}</span>; };
const Title = ({ children, sub, right }) => (<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}><div><h2 style={{ margin: 0, color: P, fontSize: 22 }}>{children}</h2>{sub && <p style={{ margin: '4px 0 0', color: '#6B7280', fontSize: 13 }}>{sub}</p>}</div>{right}</div>);
const Err = ({ m }) => (m ? <div style={{ background: '#FEE2E2', color: '#991B1B', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>{m}</div> : null);
const Ok = ({ m }) => (m ? <div style={{ background: '#D1FAE5', color: '#065F46', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>{m}</div> : null);
const Pager = ({ d, page, setPage }) => { if (!d) return null; const n = Math.max(1, Math.ceil(d.total / d.limit)); if (n <= 1) return null; return (<div style={{ display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center', marginTop: 16, fontSize: 13 }}><button disabled={page <= 1} onClick={() => setPage(page - 1)} style={{ ...btn('#E5E7EB', '#374151'), opacity: page <= 1 ? 0.5 : 1 }}>Prev</button>Page {page} / {n}<button disabled={page >= n} onClick={() => setPage(page + 1)} style={{ ...btn('#E5E7EB', '#374151'), opacity: page >= n ? 0.5 : 1 }}>Next</button></div>); };
const Scroll = ({ children }) => <div style={{ overflowX: 'auto' }}>{children}</div>;
function Modal({ title, onClose, children, width = 560 }) {
  return (<div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
    <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: width, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}><h3 style={{ margin: 0, color: P }}>{title}</h3><button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 20, cursor: 'pointer' }} aria-label="Close">×</button></div>{children}</div></div>);
}
function useGuard() { const { user } = useAuth(); return { manage: ['super_admin', 'news_manager'].includes(user?.role), review: ['super_admin', 'news_manager', 'editor'].includes(user?.role) }; }
const NoAccess = () => <div style={{ ...card, color: '#991B1B' }}>Your role does not have access to this module.</div>;

// ───────── Overview ─────────
export function VendorOverview() {
  const g = useGuard(); const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { if (g.review) api.get('/vendor-admin/overview').then(setD).catch((e) => setErr(e.message)); }, [g.review]);
  if (!g.review) return <NoAccess />;
  const V = (k) => d?.vendors?.[k] || 0; const N = (k) => d?.articles?.[k] || 0;
  const Stat = ({ t, v, c, to }) => (<Link to={to} style={{ ...card, textDecoration: 'none', borderTop: `3px solid ${c}` }}><div style={{ fontSize: 12, color: '#6B7280' }}>{t}</div><div style={{ fontSize: 28, fontWeight: 800, color: '#111' }}>{d ? v : '…'}</div></Link>);
  return (<div><Title sub="Multi-vendor publishing overview">Vendor Overview</Title><Err m={err} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 14, marginBottom: 20 }}>
      <Stat t="Total vendors" v={['pending', 'approved', 'rejected', 'suspended'].reduce((s, k) => s + V(k), 0)} c={P} to="/vendors" /><Stat t="Pending vendors" v={V('pending')} c="#F59E0B" to="/vendors?status=pending" /><Stat t="Approved vendors" v={V('approved')} c="#10B981" to="/vendors?status=approved" />
      <Stat t="Rejected vendors" v={V('rejected')} c={A} to="/vendors?status=rejected" /><Stat t="Suspended vendors" v={V('suspended')} c="#BE123C" to="/vendors?status=suspended" />
      <Stat t="Total vendor news" v={Object.entries(d?.articles || {}).reduce((s, [k, n]) => s + (k === 'draft' ? 0 : n), 0)} c="#8B5CF6" to="/vendor-news?status=" /><Stat t="News awaiting review" v={N('submitted') + N('under_review')} c="#3B82F6" to="/vendor-news?status=queue" /><Stat t="Approved, unpublished" v={N('approved')} c="#14B8A6" to="/vendor-news?status=approved" /><Stat t="Vendor news published" v={N('published')} c="#16A34A" to="/vendor-news?status=published" />
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
      <div style={card}><h4 style={{ margin: '0 0 10px' }}>Newest applications</h4>{d?.recent_vendors?.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>No vendors yet.</p>}{d?.recent_vendors?.map((v) => (<div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid #F3F4F6', fontSize: 13 }}><Link to={`/vendors/${v.id}`} style={{ color: P, fontWeight: 600, textDecoration: 'none' }}>{v.name}</Link><Badge s={v.status} /></div>))}</div>
      <div style={card}><h4 style={{ margin: '0 0 10px' }}>Approval queue</h4>{d?.queue?.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>Queue is empty.</p>}{d?.queue?.map((a) => (<div key={a.id} style={{ padding: '8px 0', borderTop: '1px solid #F3F4F6', fontSize: 13 }}><Link to={`/vendor-news/${a.id}`} style={{ color: P, fontWeight: 600, textDecoration: 'none' }}>{a.title}</Link><div style={{ color: '#6B7280', fontSize: 12 }}>{a.vendor_name} · {fmt(a.submitted_at, true)}</div></div>))}</div>
    </div></div>);
}

// ───────── Vendor list (All / Pending / Approved / Rejected / Suspended) ─────────
const TABS = [['', 'All Vendors'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['suspended', 'Suspended']];
export function VendorList() {
  const g = useGuard(); const [sp, setSp] = useSearchParams(); const status = sp.get('status') || '';
  const [q, setQ] = useState(''); const [search, setSearch] = useState(''); const [page, setPage] = useState(1); const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { setPage(1); }, [status, search]);
  useEffect(() => { if (!g.manage) return; setD(null); api.get(`/vendor-admin/vendors?${new URLSearchParams({ ...(status && { status }), ...(search && { search }), page, limit: 20 })}`).then(setD).catch((e) => setErr(e.message)); }, [status, search, page, g.manage]);
  if (!g.manage) return <NoAccess />;
  return (<div><Title sub={d ? `${d.total} vendor${d.total === 1 ? '' : 's'}` : ''}>Vendors</Title><Err m={err} />
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>{TABS.map(([k, l]) => (<button key={k} onClick={() => setSp(k ? { status: k } : {})} style={{ ...btn(status === k ? P : '#fff', status === k ? '#fff' : '#374151'), border: '1px solid #D1D5DB' }}>{l}</button>))}</div>
    <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={{ display: 'flex', gap: 8, marginBottom: 14, maxWidth: 460 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, mobile, code…" style={input} /><button style={btn()}>Search</button></form>
    <div style={{ ...card, padding: 0 }}><Scroll><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['ID', 'Vendor', 'Type', 'Contact', 'Address', 'Status', 'Docs', 'News', 'Applied', ''].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
      {!d && <tr><td colSpan={10} style={{ ...td, textAlign: 'center', color: '#9CA3AF' }}>Loading…</td></tr>}{d?.items.length === 0 && <tr><td colSpan={10} style={{ ...td, textAlign: 'center', color: '#9CA3AF', padding: 30 }}>No vendors found</td></tr>}
      {d?.items.map((v) => (<tr key={v.id}><td style={td}><code>{v.vendor_code}</code></td><td style={td}><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{v.logo ? <img src={v.logo} alt="" style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }} /> : <span style={{ width: 34, height: 34, borderRadius: 8, background: '#EDE9FE', color: P, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{v.name.charAt(0)}</span>}<div><b>{v.name}</b><div style={{ fontSize: 12, color: '#6B7280' }}>{v.organization}</div></div></div></td><td style={td}>{v.vendor_type_label}</td><td style={td}>{v.email}<div style={{ fontSize: 12, color: '#6B7280' }}>{v.mobile}</div></td><td style={{ ...td, maxWidth: 200, fontSize: 12 }}>{[v.upazila, v.district, v.division].filter(Boolean).join(', ') || '—'}</td><td style={td}><Badge s={v.status} /></td><td style={td}>{v.docs_verified ? '✅ Verified' : '—'}</td><td style={td}>{v.published}/{v.articles}</td><td style={td}>{fmt(v.created_at)}</td><td style={td}><Link to={`/vendors/${v.id}`} style={{ ...btn(), textDecoration: 'none', display: 'inline-block' }}>Review</Link></td></tr>))}
    </tbody></table></Scroll></div><Pager d={d} page={page} setPage={setPage} /></div>);
}

// ───────── Vendor detail: verification, approve/reject/suspend, permissions ─────────
export function VendorDetail() {
  const g = useGuard(); const { id } = useParams(); const [d, setD] = useState(null); const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState(null); const [reason, setReason] = useState(''); const [perm, setPerm] = useState(null); const [link, setLink] = useState(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get(`/vendor-admin/vendors/${id}`).then((r) => { setD(r); setPerm(r.vendor.permissions); }).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { if (g.manage) load(); }, [load, g.manage]);
  if (!g.manage) return <NoAccess />;
  if (!d) return <div>{err ? <Err m={err} /> : 'Loading…'}</div>;
  const v = d.vendor;
  const act = async (action, body) => { setBusy(true); setErr(''); setOk(''); try { await api.post(`/vendor-admin/vendors/${id}/${action}`, body || {}); setOk(action === 'verify' ? 'Document verification updated.' : action === 'request-info' ? 'Information request saved and the applicant was notified.' : `Vendor ${{ approve: 'approved', reject: 'rejected', suspend: 'suspended', reactivate: 'reactivated' }[action]}.`); setDlg(null); setReason(''); await load(); } catch (e) { setErr(e.message); } setBusy(false); };
  const openDoc = async (doc) => {
    try { const r = await fetch(`/news-api/vendor-admin/vendors/${id}/documents/${doc.id}/file`, { headers: { Authorization: `Bearer ${localStorage.getItem('news_admin_token')}` } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Could not open document'); const b = await r.blob(); window.open(URL.createObjectURL(b), '_blank'); } catch (e) { setErr(e.message); }
  };
  const savePerm = async () => { try { const r = await api.put(`/vendor-admin/vendors/${id}/permissions`, perm); setPerm(r); setOk('Permissions saved.'); } catch (e) { setErr(e.message); } };
  const reset = async () => { try { setLink(await api.post(`/vendor-admin/vendors/${id}/reset-link`, {})); } catch (e) { setErr(e.message); } };
  const R = ({ k, v: val }) => <div style={{ display: 'flex', gap: 10, padding: '6px 0', borderTop: '1px solid #F3F4F6', fontSize: 13 }}><span style={{ width: 130, color: '#6B7280', flexShrink: 0 }}>{k}</span><span style={{ wordBreak: 'break-word' }}>{val || '—'}</span></div>;
  return (<div>
    <Title sub={<>{v.vendor_code} · {v.vendor_type_label}</>} right={<Link to="/vendors" style={{ color: P, fontSize: 13 }}>← All vendors</Link>}>{v.name} <Badge s={v.status} /></Title>
    <Err m={err} /><Ok m={ok} />
    {v.info_request && v.status === 'pending' && <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', padding: 10, borderRadius: 8, fontSize: 13, marginBottom: 14 }}><b>Information requested from applicant:</b> {v.info_request}</div>}
    {v.rejection_reason && v.status === 'rejected' && <Err m={`Rejection reason: ${v.rejection_reason}`} />}{v.suspension_reason && v.status === 'suspended' && <Err m={`Suspension reason: ${v.suspension_reason}`} />}
    <div style={{ ...card, marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      {['pending', 'rejected'].includes(v.status) && <button disabled={busy} onClick={() => act('approve')} style={btn('#059669')}>✔ Approve</button>}
      {v.status === 'pending' && <button disabled={busy} onClick={() => setDlg('request-info')} style={btn('#EA580C')}>❓ Request more information…</button>}
      {['pending', 'approved'].includes(v.status) && <button disabled={busy} onClick={() => setDlg('reject')} style={btn(A)}>✖ Reject…</button>}
      {v.status === 'approved' && <button disabled={busy} onClick={() => setDlg('suspend')} style={btn('#BE123C')}>⏸ Suspend…</button>}
      {v.status === 'suspended' && <button disabled={busy} onClick={() => act('reactivate')} style={btn('#059669')}>▶ Reactivate</button>}
      <button disabled={busy} onClick={() => act('verify', { docs_verified: !v.docs_verified })} style={btn('#2563EB')}>{v.docs_verified ? 'Unmark documents verified' : '🛡 Mark documents verified'}</button>
      <button disabled={busy} onClick={reset} style={btn('#6B7280')}>🔑 Password reset link</button>
      {v.reset_requested && <span style={{ alignSelf: 'center', fontSize: 12, color: '#B45309' }}>A reset link is currently active/requested</span>}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
      <div style={card}><h4 style={{ margin: '0 0 8px' }}>Profile</h4><R k="Contact person" v={v.contact_person} /><R k="Email" v={v.email} /><R k="Mobile" v={v.mobile} /><R k="Organization" v={v.organization} /><R k="Location" v={[v.upazila, v.district, v.division, v.country].filter(Boolean).join(', ')} /><R k="Address" v={v.address} /><R k="Website" v={v.website} /><R k="Applied" v={fmt(v.created_at, true)} /><R k="Approved" v={fmt(v.approved_at, true)} /><R k="Last login" v={fmt(v.last_login, true)} />{v.logo && <img src={v.logo} alt="" style={{ marginTop: 10, maxHeight: 70, borderRadius: 8 }} />}</div>
      <div style={card}><h4 style={{ margin: '0 0 8px' }}>Verification documents</h4>{d.documents.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>No documents uploaded.</p>}{d.documents.map((doc) => (<div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid #F3F4F6', fontSize: 13 }}><span>{lbl(doc.doc_type)} · {doc.original_name} <span style={{ color: '#9CA3AF' }}>({bytes(doc.size)})</span></span><button onClick={() => openDoc(doc)} style={btn('#EDE9FE', P)}>Open</button></div>))}<p style={{ fontSize: 11, color: '#9CA3AF', margin: '8px 0 0' }}>Documents are stored privately; every view is audit-logged.</p>
        <h4 style={{ margin: '18px 0 8px' }}>Articles</h4><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{Object.entries(d.article_stats).map(([k, n]) => <span key={k} style={{ fontSize: 12 }}><Badge s={k} /> {n}</span>)}{Object.keys(d.article_stats).length === 0 && <span style={{ fontSize: 13, color: '#9CA3AF' }}>None</span>}</div><p style={{ marginTop: 10 }}><Link to={`/vendor-news?vendor_id=${v.id}`} style={{ color: P, fontSize: 13 }}>View this vendor’s news →</Link></p>
        <p style={{ fontSize: 12, color: '#6B7280' }}>Media: {d.media.count} files · {bytes(d.media.bytes)}</p></div>
      <div style={card}><h4 style={{ margin: '0 0 8px' }}>Roles & permissions</h4>{perm && <>
        {[['can_submit', 'Can submit news'], ['can_upload_media', 'Can upload images'], ['can_upload_video', 'Can upload video files']].map(([k, l]) => (<label key={k} style={{ display: 'flex', gap: 8, padding: '6px 0', fontSize: 13, alignItems: 'center' }}><input type="checkbox" checked={!!perm[k]} onChange={(e) => setPerm({ ...perm, [k]: e.target.checked })} />{l}</label>))}
        <label style={{ fontSize: 13, display: 'block', marginTop: 6 }}>Storage limit (MB)<input type="number" min={10} max={5000} value={perm.max_storage_mb} onChange={(e) => setPerm({ ...perm, max_storage_mb: e.target.value })} style={{ ...input, marginTop: 4, maxWidth: 160 }} /></label><button onClick={savePerm} style={{ ...btn(), marginTop: 12 }}>Save permissions</button></>}</div>
      <div style={card}><h4 style={{ margin: '0 0 8px' }}>Recent activity</h4>{d.activity.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>No activity.</p>}{d.activity.map((l, i) => (<div key={i} style={{ padding: '6px 0', borderTop: '1px solid #F3F4F6', fontSize: 12 }}><b>{lbl(l.action)}</b> <span style={{ color: '#6B7280' }}>by {l.actor_name || l.actor_type} · {fmt(l.created_at, true)}</span></div>))}</div>
    </div>
    {dlg && <Modal title={dlg === 'reject' ? 'Reject application' : dlg === 'request-info' ? 'Request more information' : 'Suspend vendor'} onClose={() => setDlg(null)} width={460}><p style={{ fontSize: 13, color: '#6B7280' }}>{dlg === 'request-info' ? 'This note is shown to the applicant when they try to sign in. The application stays pending.' : 'The reason is shown to the vendor.'}</p><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} style={input} placeholder={dlg === 'request-info' ? 'What information is needed? (required)' : 'Reason (required)'} /><div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}><button onClick={() => setDlg(null)} style={btn('#E5E7EB', '#374151')}>Cancel</button><button disabled={!reason.trim() || busy} onClick={() => act(dlg, dlg === 'request-info' ? { message: reason } : { reason })} style={{ ...btn(dlg === 'request-info' ? '#EA580C' : A), opacity: reason.trim() ? 1 : 0.5 }}>{dlg === 'reject' ? 'Reject' : dlg === 'request-info' ? 'Send request' : 'Suspend'}</button></div></Modal>}
    {link && <Modal title="Password reset link" onClose={() => setLink(null)}><p style={{ fontSize: 13 }}>Send this single-use link to the vendor (valid {link.expires_in_hours} hours). It is shown only once.</p><textarea readOnly value={link.url} rows={3} style={{ ...input, fontFamily: 'monospace' }} onFocus={(e) => e.target.select()} /><div style={{ textAlign: 'right', marginTop: 10 }}><button onClick={() => navigator.clipboard?.writeText(link.url)} style={btn()}>Copy</button></div></Modal>}
  </div>);
}

// ───────── Vendor news: approval queue + review ─────────
const NEWS_TABS = [['queue', 'Approval queue'], ['approved', 'Approved'], ['scheduled', 'Scheduled'], ['published', 'Published'], ['revision_required', 'Revision required'], ['rejected', 'Rejected'], ['archived', 'Archived'], ['', 'All']];
export function VendorNews() {
  const g = useGuard(); const [sp, setSp] = useSearchParams(); const status = sp.get('status') ?? 'queue'; const vendorId = sp.get('vendor_id') || '';
  const [q, setQ] = useState(''); const [search, setSearch] = useState(''); const [page, setPage] = useState(1); const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { setPage(1); }, [status, search, vendorId]);
  useEffect(() => { if (!g.review) return; setD(null); api.get(`/vendor-admin/articles?${new URLSearchParams({ ...(status && { status }), ...(search && { search }), ...(vendorId && { vendor_id: vendorId }), page, limit: 20 })}`).then(setD).catch((e) => setErr(e.message)); }, [status, search, vendorId, page, g.review]);
  if (!g.review) return <NoAccess />;
  const setStatus = (k) => { const n = new URLSearchParams(sp); n.set('status', k); setSp(n); };
  return (<div><Title sub={vendorId ? `Filtered by vendor #${vendorId}` : 'Only approved & published articles appear on the public site'}>Vendor News</Title><Err m={err} />
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>{NEWS_TABS.map(([k, l]) => (<button key={k} onClick={() => setStatus(k)} style={{ ...btn(status === k ? P : '#fff', status === k ? '#fff' : '#374151'), border: '1px solid #D1D5DB' }}>{l}</button>))}</div>
    <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} style={{ display: 'flex', gap: 8, marginBottom: 14, maxWidth: 460 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or vendor…" style={input} /><button style={btn()}>Search</button></form>
    <div style={{ ...card, padding: 0 }}><Scroll><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Title', 'Vendor', 'Category', 'Status', 'Editor', 'Submitted', ''].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
      {!d && <tr><td colSpan={7} style={{ ...td, textAlign: 'center', color: '#9CA3AF' }}>Loading…</td></tr>}{d?.items.length === 0 && <tr><td colSpan={7} style={{ ...td, textAlign: 'center', color: '#9CA3AF', padding: 30 }}>Nothing here</td></tr>}
      {d?.items.map((a) => (<tr key={a.id}><td style={{ ...td, maxWidth: 320 }}><b>{a.title}</b>{a.has_live_version && a.status !== 'published' && <div style={{ fontSize: 11, color: '#059669' }}>Revision — previous version is live</div>}</td><td style={td}>{a.vendor_name}<div style={{ fontSize: 11, color: '#9CA3AF' }}>{a.vendor_code}</div></td><td style={td}>{a.category_name || '—'}</td><td style={td}><Badge s={a.status} />{a.status === 'scheduled' && <div style={{ fontSize: 11 }}>{fmt(a.scheduled_at, true)}</div>}</td><td style={td}>{a.editor_name || '—'}</td><td style={td}>{fmt(a.submitted_at, true)}</td><td style={td}><Link to={`/vendor-news/${a.id}`} style={{ ...btn(), textDecoration: 'none', display: 'inline-block' }}>Review</Link></td></tr>))}
    </tbody></table></Scroll></div><Pager d={d} page={page} setPage={setPage} /></div>);
}

export function VendorNewsReview() {
  const g = useGuard(); const { id } = useParams(); const navigate = useNavigate(); const [a, setA] = useState(null); const [editors, setEditors] = useState([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [dlg, setDlg] = useState(null); const [note, setNote] = useState(''); const [when, setWhen] = useState(''); const [editor, setEditor] = useState(''); const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null); const [rev, setRev] = useState(null);
  const load = useCallback(() => api.get(`/vendor-admin/articles/${id}`).then(setA).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { if (g.review) { load(); api.get('/vendor-admin/editors').then(setEditors).catch(() => {}); } }, [load, g.review]);
  if (!g.review) return <NoAccess />;
  if (!a) return <div>{err ? <Err m={err} /> : 'Loading…'}</div>;
  const run = async (action, body) => { setBusy(true); setErr(''); setOk(''); try { await api.post(`/vendor-admin/articles/${id}/${action}`, body || {}); setOk(`Done: ${lbl(action)}`); setDlg(null); setNote(''); await load(); } catch (e) { setErr(e.message); } setBusy(false); };
  const S = a.status;
  const saveEdit = async () => { try { await api.put(`/vendor-admin/articles/${id}`, edit); setEdit(null); setOk('Content updated'); await load(); } catch (e) { setErr(e.message); } };
  const openRev = async (r) => { try { setRev(await api.get(`/vendor-admin/articles/${id}/revisions/${r.id}`)); } catch (e) { setErr(e.message); } };
  const Act = ({ children, onClick, bg }) => <button disabled={busy} onClick={onClick} style={btn(bg)}>{children}</button>;
  return (<div>
    <Title sub={<>by <Link to={`/vendors/${a.vendor_id}`} style={{ color: P }}>{a.vendor_name}</Link> ({a.vendor_code}) · submitted {fmt(a.submitted_at, true)}{a.revision_no > 1 ? ` · revision ${a.revision_no}` : ''}</>} right={<Link to="/vendor-news" style={{ color: P, fontSize: 13 }}>← Queue</Link>}>{a.title} <Badge s={S} /></Title>
    <Err m={err} /><Ok m={ok} />
    {a.vendor_status !== 'approved' && <Err m={`This vendor is ${a.vendor_status}; their news cannot be published until the account is approved.`} />}
    <div style={{ ...card, marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      {S === 'submitted' && <Act bg="#2563EB" onClick={() => setDlg('start-review')}>▶ Start review / assign editor</Act>}
      {['submitted', 'under_review'].includes(S) && <Act bg="#059669" onClick={() => run('approve')}>✔ Approve</Act>}
      {['submitted', 'under_review', 'approved'].includes(S) && <Act bg="#EA580C" onClick={() => setDlg('revision')}>↩ Request revision</Act>}
      {['submitted', 'under_review', 'approved'].includes(S) && <Act bg={A} onClick={() => setDlg('reject')}>✖ Reject</Act>}
      {['approved', 'scheduled'].includes(S) && <Act bg="#7C3AED" onClick={() => setDlg('schedule')}>🕒 Schedule</Act>}
      {['approved', 'scheduled'].includes(S) && <Act bg="#16A34A" onClick={() => run('publish')}>🚀 Publish now</Act>}
      {['published', 'scheduled'].includes(S) && <Act bg="#6B7280" onClick={() => { if (window.confirm('Remove this article from the public site?')) run('unpublish'); }}>Unpublish</Act>}
      {['published', 'approved', 'scheduled', 'rejected', 'revision_required'].includes(S) && <Act bg="#374151" onClick={() => { if (window.confirm('Archive this article?')) run('archive'); }}>Archive</Act>}
      {['submitted', 'under_review', 'approved'].includes(S) && <button onClick={() => setEdit({ title: a.title, subtitle: a.subtitle || '', summary: a.summary || '', body: a.body || '' })} style={btn('#EDE9FE', P)}>✏️ Edit content</button>}
      {S === 'published' && a.public_url && <a href={a.public_url.replace(/^\/news/, '/news')} target="_blank" rel="noreferrer" style={{ ...btn('#EDE9FE', P), textDecoration: 'none' }}>View live ↗</a>}
      <span style={{ fontSize: 12, color: '#6B7280' }}>Editor: {a.editor_name || 'unassigned'}</span>
    </div>
    {a.review_note && <div style={{ background: '#FFF7ED', border: '1px solid #FED7AA', padding: 12, borderRadius: 8, fontSize: 13, marginBottom: 16 }}><b>Last review note:</b> {a.review_note}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(260px,1fr)', gap: 16 }} className="vn-grid">
      <div style={card}>
        {a.featured_image && <img src={a.featured_image} alt="" style={{ maxWidth: '100%', borderRadius: 10, marginBottom: 8 }} />}{a.image_caption && <p style={{ fontSize: 12, color: '#6B7280' }}>{a.image_caption}{a.image_credit ? ` — ${a.image_credit}` : ''}</p>}
        <h3 style={{ margin: '6px 0' }}>{a.title}</h3>{a.subtitle && <p style={{ color: '#4B5563', margin: 0 }}>{a.subtitle}</p>}{a.summary && <p style={{ fontWeight: 600, fontSize: 14 }}>{a.summary}</p>}
        <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-line', color: '#1F2937' }}>{a.body}</div>
        {a.gallery?.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>{a.gallery.map((u) => <img key={u} src={u} alt="" style={{ height: 80, borderRadius: 6 }} />)}</div>}
        {a.video_url && <p style={{ fontSize: 13 }}>Video: <a href={a.video_url} target="_blank" rel="noreferrer noopener">{a.video_url}</a></p>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={card}><h4 style={{ margin: '0 0 8px' }}>Details</h4>{[['Category', a.category_name], ['Language', a.language === 'bn' ? 'বাংলা' : 'English'], ['Tags', (a.tags || []).join(', ')], ['Source', a.news_source], ['Reporter', a.reporter_name], ['Location', a.location], ['SEO title', a.seo_title], ['SEO description', a.seo_description], ['Live views', a.live_views]].map(([k, v]) => (<div key={k} style={{ display: 'flex', gap: 8, padding: '5px 0', borderTop: '1px solid #F3F4F6', fontSize: 12 }}><span style={{ width: 95, color: '#6B7280', flexShrink: 0 }}>{k}</span><span style={{ wordBreak: 'break-word' }}>{v == null || v === '' ? '—' : v}</span></div>))}</div>
        <div style={card}><h4 style={{ margin: '0 0 8px' }}>History</h4>{a.history.map((h, i) => (<div key={i} style={{ padding: '6px 0', borderTop: '1px solid #F3F4F6', fontSize: 12 }}><Badge s={h.to_status} /> <span style={{ color: '#6B7280' }}>{h.actor_name || h.actor_type} · {fmt(h.created_at, true)}</span>{h.note && <div style={{ marginTop: 3 }}>{h.note}</div>}</div>))}</div>
        {a.revisions?.length > 0 && <div style={card}><h4 style={{ margin: '0 0 8px' }}>Submitted versions</h4>{a.revisions.map((r) => (<div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #F3F4F6', fontSize: 12 }}><span>Revision {r.revision_no} · {fmt(r.created_at, true)}</span><button onClick={() => openRev(r)} style={{ border: 'none', background: 'none', color: P, cursor: 'pointer' }}>View</button></div>))}</div>}
      </div>
    </div>
    {dlg === 'start-review' && <Modal title="Start review" onClose={() => setDlg(null)} width={440}><label style={{ fontSize: 13 }}>Assign editor<select value={editor} onChange={(e) => setEditor(e.target.value)} style={{ ...input, marginTop: 4 }}><option value="">Me</option>{editors.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}</select></label><div style={{ textAlign: 'right', marginTop: 14 }}><button disabled={busy} onClick={() => run('start-review', { assign_editor_id: editor || undefined })} style={btn()}>Start review</button></div></Modal>}
    {['reject', 'revision'].includes(dlg) && <Modal title={dlg === 'reject' ? 'Reject article' : 'Request revision'} onClose={() => setDlg(null)} width={480}><p style={{ fontSize: 13, color: '#6B7280' }}>This message is shown to the vendor.</p><textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} style={input} placeholder={dlg === 'reject' ? 'Rejection reason (required)' : 'What should the vendor change? (required)'} /><div style={{ textAlign: 'right', marginTop: 12 }}><button disabled={!note.trim() || busy} onClick={() => run(dlg, dlg === 'reject' ? { reason: note } : { comments: note })} style={{ ...btn(dlg === 'reject' ? A : '#EA580C'), opacity: note.trim() ? 1 : 0.5 }}>Send</button></div></Modal>}
    {dlg === 'schedule' && <Modal title="Schedule publication" onClose={() => setDlg(null)} width={420}><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} style={input} /><p style={{ fontSize: 12, color: '#6B7280' }}>Local time. It goes live automatically at that time.</p><div style={{ textAlign: 'right', marginTop: 12 }}><button disabled={!when || busy} onClick={() => run('schedule', { scheduled_at: new Date(when).toISOString() })} style={{ ...btn('#7C3AED'), opacity: when ? 1 : 0.5 }}>Schedule</button></div></Modal>}
    {edit && <Modal title="Edit content" onClose={() => setEdit(null)} width={760}>{['title', 'subtitle'].map((k) => <label key={k} style={{ fontSize: 12, color: '#6B7280', display: 'block', marginBottom: 8 }}>{lbl(k)}<input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} style={input} /></label>)}<label style={{ fontSize: 12, color: '#6B7280', display: 'block', marginBottom: 8 }}>Summary<textarea rows={3} value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} style={input} /></label><label style={{ fontSize: 12, color: '#6B7280', display: 'block' }}>Body<textarea rows={14} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} style={input} /></label><div style={{ textAlign: 'right', marginTop: 12 }}><button onClick={saveEdit} style={btn()}>Save</button></div></Modal>}
    {rev && <Modal title={`Revision ${rev.revision_no}`} onClose={() => setRev(null)} width={720}><h4>{rev.snapshot.title}</h4><p style={{ fontWeight: 600 }}>{rev.snapshot.summary}</p><div style={{ whiteSpace: 'pre-line', fontSize: 13 }}>{rev.snapshot.body}</div></Modal>}
  </div>);
}

// ───────── Media management ─────────
export function VendorMedia() {
  const g = useGuard(); const [d, setD] = useState(null); const [page, setPage] = useState(1); const [err, setErr] = useState(''); const [q, setQ] = useState('');
  const load = useCallback(() => api.get(`/vendor-admin/media?${new URLSearchParams({ page, limit: 30, ...(q && { search: q }) })}`).then(setD).catch((e) => setErr(e.message)), [page, q]);
  useEffect(() => { if (g.manage) load(); }, [load, g.manage]);
  if (!g.manage) return <NoAccess />;
  const del = async (m) => { if (!window.confirm(`Delete "${m.original_name || m.filename}"? It will be removed from the vendor’s library.`)) return; try { await api.del(`/vendor-admin/media/${m.id}`); load(); } catch (e) { setErr(e.message); } };
  return (<div><Title sub={d ? `${d.total} files · ${bytes(d.bytes)}` : ''}>Vendor Media</Title><Err m={err} />
    <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search file name or caption…" style={{ ...input, maxWidth: 380, marginBottom: 14 }} />
    {d?.items.length === 0 && <div style={{ ...card, color: '#9CA3AF', textAlign: 'center' }}>No vendor media.</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12 }}>{d?.items.map((m) => (<div key={m.id} style={{ ...card, padding: 8 }}>{m.kind === 'video' ? <div style={{ height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F3F4F6', borderRadius: 8 }}>🎬</div> : <img src={m.url} alt="" loading="lazy" style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 8 }} />}<div style={{ fontSize: 11, marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.original_name || m.filename}</div><div style={{ fontSize: 10, color: '#9CA3AF' }}>{m.vendor_name} · {bytes(m.size)}</div><button onClick={() => del(m)} style={{ border: 'none', background: 'none', color: A, fontSize: 11, cursor: 'pointer', padding: 0, marginTop: 4 }}>Delete</button></div>))}</div>
    <Pager d={d} page={page} setPage={setPage} /></div>);
}

// ───────── Activity logs ─────────
export function VendorLogs() {
  const g = useGuard(); const [d, setD] = useState(null); const [page, setPage] = useState(1); const [actor, setActor] = useState(''); const [action, setAction] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { if (!g.review) return; api.get(`/vendor-admin/logs?${new URLSearchParams({ page, limit: 30, ...(actor && { actor_type: actor }), ...(action && { action }) })}`).then(setD).catch((e) => setErr(e.message)); }, [page, actor, action, g.review]);
  if (!g.review) return <NoAccess />;
  return (<div><Title sub="Audit trail of vendor, admin and system actions">Activity Logs</Title><Err m={err} />
    <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}><select value={actor} onChange={(e) => { setActor(e.target.value); setPage(1); }} style={{ ...input, width: 160 }}><option value="">All actors</option><option value="vendor">Vendor</option><option value="admin">Admin</option><option value="system">System</option></select><input value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="Filter action (e.g. login)" style={{ ...input, width: 220 }} /></div>
    <div style={{ ...card, padding: 0 }}><Scroll><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Time', 'Actor', 'Action', 'Vendor', 'Entity', 'IP'].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
      {!d && <tr><td colSpan={6} style={{ ...td, textAlign: 'center' }}>Loading…</td></tr>}{d?.items.map((l) => (<tr key={l.id}><td style={td}>{fmt(l.created_at, true)}</td><td style={td}>{l.actor_name || '—'} <span style={{ color: '#9CA3AF' }}>({l.actor_type})</span></td><td style={td}><b>{lbl(l.action)}</b></td><td style={td}>{l.vendor_name || '—'}</td><td style={td}>{l.entity_type ? `${l.entity_type} #${l.entity_id}` : '—'}</td><td style={td}>{l.ip || '—'}</td></tr>))}
    </tbody></table></Scroll></div><Pager d={d} page={page} setPage={setPage} /></div>);
}

// ───────── Reports ─────────
export function VendorReports() {
  const g = useGuard(); const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { if (g.review) api.get('/vendor-admin/reports').then(setD).catch((e) => setErr(e.message)); }, [g.review]);
  if (!g.review) return <NoAccess />;
  const max = Math.max(1, ...(d?.submissions_30d || []).map((x) => x.count));
  return (<div><Title sub="Real data from vendor submissions">Reports</Title><Err m={err} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginBottom: 16 }}>
      <div style={card}><h4 style={{ margin: '0 0 10px' }}>Submissions — last 30 days</h4>{d && d.submissions_30d.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>No submissions yet.</p>}<div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 110 }}>{d?.submissions_30d.map((x) => <div key={x.date} title={`${fmt(x.date)}: ${x.count}`} style={{ flex: 1, background: P, borderRadius: 3, height: `${(x.count / max) * 100}%`, minHeight: 3 }} />)}</div></div>
      <div style={card}><h4 style={{ margin: '0 0 10px' }}>Vendors by type</h4>{d?.by_type.length === 0 && <p style={{ color: '#9CA3AF', fontSize: 13 }}>No vendors yet.</p>}{d?.by_type.map((t) => <div key={t.type} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13, borderTop: '1px solid #F3F4F6' }}><span>{t.label}</span><b>{t.count}</b></div>)}</div>
    </div>
    <div style={{ ...card, padding: 0 }}><div style={{ padding: '14px 16px', fontWeight: 700 }}>Vendor performance</div><Scroll><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Vendor', 'Status', 'Submitted', 'Published', 'In pipeline', 'Rejected', 'Views'].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
      {d?.vendors.length === 0 && <tr><td colSpan={7} style={{ ...td, textAlign: 'center', color: '#9CA3AF' }}>No data</td></tr>}{d?.vendors.map((v) => (<tr key={v.id}><td style={td}><Link to={`/vendors/${v.id}`} style={{ color: P, textDecoration: 'none', fontWeight: 600 }}>{v.name}</Link> <span style={{ color: '#9CA3AF', fontSize: 11 }}>{v.vendor_code}</span></td><td style={td}><Badge s={v.status} /></td><td style={td}>{v.total}</td><td style={td}>{v.published}</td><td style={td}>{v.in_pipeline}</td><td style={td}>{v.rejected}</td><td style={td}>{v.views.toLocaleString()}</td></tr>))}
    </tbody></table></Scroll></div></div>);
}

// ───────── Support messages ─────────
export function VendorMessages() {
  const g = useGuard(); const [t, setT] = useState(null); const [sel, setSel] = useState(null); const [reply, setReply] = useState(''); const [err, setErr] = useState('');
  const load = useCallback(() => api.get('/vendor-admin/messages').then(setT).catch((e) => setErr(e.message)), []);
  useEffect(() => { if (g.review) load(); }, [load, g.review]);
  if (!g.review) return <NoAccess />;
  const cur = t?.find((x) => x.id === sel);
  const send = async (e) => { e.preventDefault(); try { await api.post(`/vendor-admin/messages/${sel}/reply`, { body: reply }); setReply(''); load(); } catch (er) { setErr(er.message); } };
  return (<div><Title sub="Vendor support requests">Vendor Messages</Title><Err m={err} />
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px,1fr) minmax(0,2fr)', gap: 16 }}>
      <div style={{ ...card, padding: 0, maxHeight: '65vh', overflowY: 'auto' }}>{t?.length === 0 && <p style={{ padding: 20, color: '#9CA3AF', fontSize: 13 }}>No messages.</p>}{t?.map((x) => (<div key={x.id} onClick={() => setSel(x.id)} style={{ padding: 12, borderBottom: '1px solid #F3F4F6', cursor: 'pointer', background: sel === x.id ? '#F5F3FF' : '#fff' }}><div style={{ fontWeight: 600, fontSize: 13 }}>{x.subject || 'Conversation'} {x.unread > 0 && <span style={{ background: A, color: '#fff', borderRadius: 10, fontSize: 10, padding: '1px 6px' }}>{x.unread}</span>}</div><div style={{ fontSize: 12, color: '#6B7280' }}>{x.vendor_name}</div></div>))}</div>
      <div style={card}>{!cur ? <p style={{ color: '#9CA3AF', fontSize: 13 }}>Select a conversation.</p> : <><h4 style={{ margin: '0 0 10px' }}>{cur.subject} <span style={{ fontWeight: 400, color: '#6B7280', fontSize: 13 }}>— {cur.vendor_name}</span></h4><div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '45vh', overflowY: 'auto' }}>{cur.messages.map((m) => <div key={m.id} style={{ alignSelf: m.sender === 'admin' ? 'flex-end' : 'flex-start', maxWidth: '85%', background: m.sender === 'admin' ? P : '#F3F4F6', color: m.sender === 'admin' ? '#fff' : '#111', padding: '8px 12px', borderRadius: 12, fontSize: 13, whiteSpace: 'pre-line' }}>{m.body}<div style={{ fontSize: 10, opacity: 0.7, marginTop: 3 }}>{m.sender_name} · {fmt(m.created_at, true)}</div></div>)}</div>
        <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 12 }}><input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply…" style={input} /><button disabled={!reply.trim()} style={btn()}>Send</button></form></>}</div>
    </div></div>);
}

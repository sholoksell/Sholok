import { useCallback, useEffect, useState } from 'react';
import { Search, Plus, Eye, Edit, Trash2, ExternalLink, History } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { api, qs } from '../../services/api.js';
import { badge, label, fmtDate } from '../../utils.js';

const STATUSES = ['all', 'draft', 'submitted', 'under_review', 'revision_required', 'approved', 'scheduled', 'published', 'rejected', 'archived'];
const EDITABLE = ['draft', 'revision_required', 'rejected', 'published'];

export function ArticleHistory({ id, onClose }) {
  const [a, setA] = useState(null);
  useEffect(() => { if (id) api.get(`/vendor/articles/${id}`).then(setA).catch(() => setA(null)); else setA(null); }, [id]);
  return (
    <Modal open={!!id} onClose={onClose} title={a ? a.title : 'Article'} size="md">
      {!a ? <p className="text-sm text-gray-400">Loading…</p> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2 items-center"><span className={badge(a.status)}>{label(a.status)}</span><span className="text-gray-500">{a.category_name}</span>{a.public_url && <a href={a.public_url} target="_blank" rel="noreferrer" className="text-brand-600 inline-flex items-center gap-1"><ExternalLink size={12} />View on Sholok News</a>}</div>
          {a.review_note && <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-orange-900"><p className="font-semibold text-xs uppercase mb-1">Editor feedback</p>{a.review_note}</div>}
          {a.has_live_version && a.status !== 'published' && <p className="text-xs text-gray-500">The previously approved version stays live while this revision is reviewed.</p>}
          <div><p className="font-semibold mb-2 flex items-center gap-1.5"><History size={14} />Status history</p>
            <ol className="space-y-2 border-l-2 border-gray-100 dark:border-gray-800 pl-4">
              {(a.history || []).map((h, i) => (<li key={i} className="relative"><span className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full bg-brand-500" /><span className={badge(h.to_status)}>{label(h.to_status)}</span> <span className="text-xs text-gray-400">{fmtDate(h.created_at, true)}</span>{h.note && <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{h.note}</p>}</li>))}
              {(a.history || []).length === 0 && <li className="text-xs text-gray-400">No history yet</li>}
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function MyNews() {
  const navigate = useNavigate(); const { toast } = useToast(); const [sp, setSp] = useSearchParams();
  const status = sp.get('status') || 'all'; const search = sp.get('search') || '';
  const [q, setQ] = useState(search); const [page, setPage] = useState(1);
  const [data, setData] = useState(null); const [err, setErr] = useState('');
  const [del, setDel] = useState(null); const [view, setView] = useState(null);

  const load = useCallback(() => { setErr(''); api.get(`/vendor/articles${qs({ status, search, page, limit: 15 })}`).then(setData).catch((e) => setErr(e.message)); }, [status, search, page]);
  useEffect(() => { setPage(1); }, [status, search]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => setQ(search), [search]);
  const setParam = (k, v) => { const n = new URLSearchParams(sp); if (v && v !== 'all') n.set(k, v); else n.delete(k); setSp(n); };

  const confirmDelete = async () => { try { await api.del(`/vendor/articles/${del}`); toast('Draft deleted'); setDel(null); load(); } catch (e) { toast(e.message, 'error'); setDel(null); } };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gray-900 dark:text-white">My News</h1><p className="text-gray-500 text-sm">{data ? `${data.total} article${data.total === 1 ? '' : 's'}` : 'Loading…'}</p></div>
        <button onClick={() => navigate('/submit-news')} className="btn-primary flex-shrink-0"><Plus size={15} />Submit New</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setParam('search', q.trim()); }} className="card p-4 flex gap-3">
        <div className="relative flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search articles…" className="input pl-9" /></div>
        <button className="btn-secondary">Search</button>
      </form>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {STATUSES.map((s) => (<button key={s} onClick={() => setParam('status', s)} className={`flex-shrink-0 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all ${status === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-brand-400'}`}>{s === 'all' ? 'All' : label(s)}</button>))}
      </div>
      {err && <p className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{err}</p>}
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full">
        <thead className="bg-gray-50 dark:bg-gray-800/50"><tr><th className="table-th">Article</th><th className="table-th hidden md:table-cell">Category</th><th className="table-th">Status</th><th className="table-th hidden lg:table-cell">Views</th><th className="table-th hidden xl:table-cell">Updated</th><th className="table-th text-right">Actions</th></tr></thead>
        <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
          {!data && <tr><td colSpan={6} className="table-td text-center py-12 text-gray-400">Loading…</td></tr>}
          {data && data.items.length === 0 && <tr><td colSpan={6} className="table-td text-center py-12 text-gray-400">No articles found</td></tr>}
          {data?.items.map((a) => (
            <tr key={a.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
              <td className="table-td max-w-xs"><p className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-2">{a.title || '(untitled)'}</p>{a.has_live_version && a.status !== 'published' && <span className="text-[10px] text-emerald-600 font-semibold">Live version online</span>}</td>
              <td className="table-td hidden md:table-cell"><span className="text-xs bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 px-2 py-0.5 rounded-lg">{a.category_name || '—'}</span></td>
              <td className="table-td"><span className={badge(a.status)}>{label(a.status)}</span>{a.status === 'scheduled' && <p className="text-[10px] text-gray-500 mt-1">{fmtDate(a.scheduled_at, true)}</p>}{a.review_note && ['revision_required', 'rejected'].includes(a.status) && <p className="text-[10px] text-orange-600 mt-1 max-w-[220px] truncate" title={a.review_note}>{a.review_note}</p>}</td>
              <td className="table-td hidden lg:table-cell text-xs text-gray-500">{a.live_views != null ? a.live_views.toLocaleString() : '—'}</td>
              <td className="table-td hidden xl:table-cell text-xs text-gray-500">{fmtDate(a.updated_at)}</td>
              <td className="table-td"><div className="flex items-center justify-end gap-1">
                <button onClick={() => setView(a.id)} className="btn-ghost py-1.5 px-2" title="Details & history" aria-label="Details"><Eye size={13} /></button>
                {a.public_url && <a href={a.public_url} target="_blank" rel="noreferrer" className="btn-ghost py-1.5 px-2" title="View live"><ExternalLink size={13} /></a>}
                {EDITABLE.includes(a.status) && <button onClick={() => navigate(`/submit-news/${a.id}`)} className="btn-ghost py-1.5 px-2 text-brand-600" title={a.status === 'published' ? 'Edit (creates a revision)' : 'Edit'} aria-label="Edit"><Edit size={13} /></button>}
                {a.status === 'draft' && !a.has_live_version && <button onClick={() => setDel(a.id)} className="btn-ghost py-1.5 px-2 text-red-500" title="Delete" aria-label="Delete"><Trash2 size={13} /></button>}
              </div></td>
            </tr>))}
        </tbody></table></div></div>
      {data && pages > 1 && <div className="flex items-center justify-center gap-3 text-sm"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-secondary disabled:opacity-40">Prev</button><span className="text-gray-500">Page {page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-secondary disabled:opacity-40">Next</button></div>}
      <ArticleHistory id={view} onClose={() => setView(null)} />
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete draft" footer={<><button onClick={() => setDel(null)} className="btn-secondary">Cancel</button><button onClick={confirmDelete} className="btn-danger">Delete</button></>}><p className="text-gray-600 dark:text-gray-400">Delete this draft permanently? This cannot be undone.</p></Modal>
    </div>
  );
}

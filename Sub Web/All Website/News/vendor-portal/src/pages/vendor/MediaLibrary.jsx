import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Film, Search, Copy } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { api, qs } from '../../services/api.js';
import { bytes, fmtDate } from '../../utils.js';

export function uploadMany(files, onProgress, toast) {
  return Promise.all([...files].map((f) => { const fd = new FormData(); fd.append('file', f); return api.upload('/vendor/media', fd, onProgress).catch((e) => { toast(`${f.name}: ${e.message}`, 'error'); return null; }); }));
}

export default function MediaLibrary() {
  const { toast } = useToast(); const inp = useRef();
  const [d, setD] = useState(null); const [kind, setKind] = useState(''); const [search, setSearch] = useState(''); const [page, setPage] = useState(1);
  const [prog, setProg] = useState(null); const [del, setDel] = useState(null);
  const load = useCallback(() => api.get(`/vendor/media${qs({ kind, search, page, limit: 24 })}`).then(setD).catch((e) => toast(e.message, 'error')), [kind, search, page]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  const onFiles = async (files) => { if (!files.length) return; setProg(0); const r = await uploadMany(files, setProg, toast); setProg(null); if (r.some(Boolean)) toast('Upload complete'); setPage(1); load(); if (inp.current) inp.current.value = ''; };
  const remove = async (m) => { try { await api.del(`/vendor/media/${m.id}`); toast('Deleted'); setDel(null); load(); } catch (e) { toast(e.message, 'error'); } };
  const st = d?.storage; const pct = st ? Math.min(100, Math.round((st.used_bytes / st.limit_bytes) * 100)) : 0;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.limit)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h1 className="text-2xl font-black text-gray-900 dark:text-white">Media Library</h1><p className="text-sm text-gray-500">Your uploaded images and videos. Only you and Sholok News staff can see this library.</p></div>
        <button onClick={() => inp.current.click()} className="btn-primary flex-shrink-0"><Upload size={15} />Upload</button>
        <input ref={inp} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="hidden" onChange={(e) => onFiles(e.target.files)} />
      </div>
      {st && <div className="card p-4"><div className="flex justify-between text-xs text-gray-500 mb-1.5"><span>Storage used</span><span>{bytes(st.used_bytes)} of {bytes(st.limit_bytes)}</span></div><div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden"><div className={`h-full ${pct > 90 ? 'bg-red-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} /></div></div>}
      {prog !== null && <div className="card p-3 text-sm text-gray-600">Uploading… {prog}%<div className="h-1.5 bg-gray-100 rounded mt-2"><div className="h-full bg-brand-500 rounded" style={{ width: `${prog}%` }} /></div></div>}
      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); setPage(1); load(); }}><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or caption…" className="input pl-9" /></form>
        <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} className="input sm:w-40"><option value="">All files</option><option value="image">Images</option><option value="video">Videos</option></select>
      </div>
      {d && d.items.length === 0 && <div className="card p-12 text-center text-gray-400">No media yet. Upload your first image.</div>}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
        {d?.items.map((m) => (
          <div key={m.id} className="card overflow-hidden group">
            <div className="aspect-square bg-gray-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden">{m.kind === 'video' ? <Film size={32} className="text-gray-400" /> : <img src={m.url} alt={m.alt_text || m.original_name || ''} loading="lazy" className="w-full h-full object-cover" />}</div>
            <div className="p-2.5"><p className="text-xs font-medium text-gray-800 dark:text-gray-200 truncate" title={m.original_name}>{m.original_name || m.filename}</p><p className="text-[10px] text-gray-400">{bytes(m.size)} · {fmtDate(m.created_at)}</p>
              <div className="flex gap-1 mt-1.5"><button onClick={() => { navigator.clipboard?.writeText(location.origin + m.url).then(() => toast('URL copied')); }} className="btn-ghost py-1 px-1.5" title="Copy URL"><Copy size={12} /></button>
                {del === m.id ? <button onClick={() => remove(m)} className="text-[11px] font-semibold text-red-600 px-1.5">Confirm</button> : <button onClick={() => setDel(m.id)} className="btn-ghost py-1 px-1.5 text-red-500" title="Delete" aria-label="Delete"><Trash2 size={12} /></button>}</div></div>
          </div>))}
      </div>
      {d && pages > 1 && <div className="flex items-center justify-center gap-3 text-sm"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-secondary disabled:opacity-40">Prev</button><span className="text-gray-500">Page {page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-secondary disabled:opacity-40">Next</button></div>}
    </div>
  );
}

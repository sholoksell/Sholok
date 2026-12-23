import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api.js';
import { useNotifs } from '../../context/NotifContext.jsx';
import { timeAgo } from '../../utils.js';

export default function Notifications() {
  const navigate = useNavigate(); const nf = useNotifs();
  const [d, setD] = useState(null); const [page, setPage] = useState(1);
  const load = useCallback(() => api.get(`/vendor/notifications?page=${page}&limit=20`).then(setD).catch(() => {}), [page]);
  useEffect(() => { load(); }, [load]);
  const open = async (n) => { if (!n.is_read) { await api.post(`/vendor/notifications/${n.id}/read`); nf.reload(); load(); } if (n.link) navigate(n.link); };
  const all = async () => { await api.post('/vendor/notifications/read-all'); nf.reload(); load(); };
  const pages = d ? Math.max(1, Math.ceil(d.total / d.limit)) : 1;
  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between"><div><h1 className="text-2xl font-black text-gray-900 dark:text-white">Notifications</h1><p className="text-sm text-gray-500">{d ? `${d.unread} unread` : ''}</p></div>{d?.unread > 0 && <button onClick={all} className="btn-secondary"><CheckCheck size={14} />Mark all read</button>}</div>
      <div className="card divide-y divide-gray-50 dark:divide-gray-800">
        {!d && <p className="p-6 text-sm text-gray-400">Loading…</p>}
        {d && d.items.length === 0 && <div className="p-12 text-center text-gray-400"><Bell size={30} className="mx-auto mb-2 opacity-50" />No notifications yet</div>}
        {d?.items.map((n) => (<div key={n.id} onClick={() => open(n)} className={`p-4 flex gap-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/40 ${!n.is_read ? 'bg-brand-50/50 dark:bg-brand-900/10' : ''}`}><div className={`w-2 h-2 mt-2 rounded-full flex-shrink-0 ${!n.is_read ? 'bg-brand-500' : ''}`} /><div className="min-w-0"><p className="text-sm font-semibold text-gray-900 dark:text-white">{n.title}</p><p className="text-sm text-gray-600 dark:text-gray-400">{n.message}</p><p className="text-xs text-gray-400 mt-1">{timeAgo(n.created_at)}</p></div></div>))}
      </div>
      {d && pages > 1 && <div className="flex items-center justify-center gap-3 text-sm"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-secondary disabled:opacity-40">Prev</button><span className="text-gray-500">Page {page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-secondary disabled:opacity-40">Next</button></div>}
    </div>
  );
}

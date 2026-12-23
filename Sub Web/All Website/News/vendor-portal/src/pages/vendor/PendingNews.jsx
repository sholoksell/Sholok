import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { api } from '../../services/api.js';
import { badge, label, fmtDate } from '../../utils.js';
import { ArticleHistory } from './MyNews.jsx';

export default function PendingNews() {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [view, setView] = useState(null);
  useEffect(() => { api.get('/vendor/articles?status=pending&limit=50').then(setD).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-black text-gray-900 dark:text-white">Pending Approval</h1><p className="text-sm text-gray-500">Articles submitted and waiting for editorial review, approval or scheduled publishing.</p></div>
      {err && <p className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{err}</p>}
      <div className="space-y-3">
        {!d && <p className="text-sm text-gray-400">Loading…</p>}
        {d && d.items.length === 0 && <div className="card p-10 text-center text-gray-400"><Clock size={32} className="mx-auto mb-2 opacity-50" />Nothing is waiting for review.</div>}
        {d?.items.map((a) => (
          <div key={a.id} onClick={() => setView(a.id)} className="card p-4 flex items-center gap-4 cursor-pointer hover:shadow-md transition-shadow">
            <div className="flex-1 min-w-0"><p className="font-semibold text-gray-900 dark:text-white truncate">{a.title}</p><p className="text-xs text-gray-500 mt-1">{a.category_name || 'No category'} · submitted {fmtDate(a.submitted_at, true)}{a.status === 'scheduled' ? ` · goes live ${fmtDate(a.scheduled_at, true)}` : ''}</p></div>
            <span className={badge(a.status)}>{label(a.status)}</span>
          </div>))}
      </div>
      <ArticleHistory id={view} onClose={() => setView(null)} />
    </div>
  );
}

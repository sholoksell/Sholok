import { useEffect, useState } from 'react';
import { FileText, Eye, Clock, CheckCircle, XCircle, Archive, MessageSquare, Share2, PenSquare, ArrowRight, FileEdit, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import StatCard from '../../components/common/StatCard.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { badge, label, fmtDate, timeAgo } from '../../utils.js';

export default function Dashboard() {
  const { vendor } = useAuth();
  const navigate = useNavigate();
  const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api.get('/vendor/dashboard').then(setD).catch((e) => setErr(e.message)); }, []);
  const s = d?.stats; const L = !d;
  const num = (v) => (v == null ? '—' : Number(v).toLocaleString());
  const rev = d?.recent?.filter((a) => a.status === 'revision_required') || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">Welcome back, {vendor?.contact_person?.split(' ')[0] || vendor?.name}</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm mt-0.5">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{s ? ` • ${s.total_submitted + s.drafts} total articles` : ''}</p>
        </div>
        <button onClick={() => navigate('/submit-news')} className="btn-primary flex-shrink-0"><PenSquare size={15} />Submit News</button>
      </div>
      {err && <p className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{err}</p>}
      {vendor && !vendor.permissions?.can_submit && <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex gap-2"><AlertCircle size={16} className="mt-0.5" />Submitting news is currently disabled for your account. Contact support.</p>}
      {rev.length > 0 && <p className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-sm flex gap-2"><AlertCircle size={16} className="mt-0.5" />{rev.length} article{rev.length > 1 ? 's need' : ' needs'} revision. Open the article to read the editor’s comments.</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard loading={L} title="Total Submitted" value={num(s?.total_submitted)} icon={FileText} />
        <StatCard loading={L} title="Published" value={num(s?.published)} icon={CheckCircle} iconBg="bg-emerald-100 dark:bg-emerald-900/30" iconColor="text-emerald-600" />
        <StatCard loading={L} title="Pending Review" value={num(s?.pending)} icon={Clock} iconBg="bg-amber-100 dark:bg-amber-900/30" iconColor="text-amber-600" />
        <StatCard loading={L} title="Rejected" value={num(s?.rejected)} icon={XCircle} iconBg="bg-red-100 dark:bg-red-900/30" iconColor="text-red-600" />
        <StatCard loading={L} title="Total Views" value={num(s?.total_views)} sub="published articles" icon={Eye} iconBg="bg-blue-100 dark:bg-blue-900/30" iconColor="text-blue-600" />
        <StatCard loading={L} title="Drafts" value={num(s?.drafts)} icon={Archive} iconBg="bg-gray-100 dark:bg-gray-800" iconColor="text-gray-500" />
        <StatCard loading={L} title="Comments" value={num(s?.total_comments)} sub="not tracked yet" icon={MessageSquare} iconBg="bg-indigo-100 dark:bg-indigo-900/30" iconColor="text-indigo-600" />
        <StatCard loading={L} title="Shares" value={num(s?.total_shares)} sub="not tracked yet" icon={Share2} iconBg="bg-pink-100 dark:bg-pink-900/30" iconColor="text-pink-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-900 dark:text-white">Recent Submissions</h3>
            <button onClick={() => navigate('/my-news')} className="text-xs text-brand-600 hover:underline font-semibold flex items-center gap-1">View all <ArrowRight size={12} /></button>
          </div>
          {d && d.recent.length === 0 && <p className="text-sm text-gray-400 py-8 text-center">No articles yet. <button onClick={() => navigate('/submit-news')} className="text-brand-600 font-semibold hover:underline">Write your first story</button></p>}
          <div className="space-y-2">
            {(d?.recent || []).map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-xl transition-colors cursor-pointer" onClick={() => navigate(['draft', 'revision_required', 'rejected'].includes(a.status) ? `/submit-news/${a.id}` : '/my-news')}>
                <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center flex-shrink-0">{a.status === 'draft' ? <FileEdit size={14} className="text-brand-600" /> : <FileText size={14} className="text-brand-600" />}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{a.title || '(untitled)'}</p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap"><span className={badge(a.status)}>{label(a.status)}</span><span className="text-xs text-gray-400">{a.category_name || 'No category'}</span><span className="text-xs text-gray-400">· {timeAgo(a.updated_at)}</span></div>
                </div>
                {a.live_views != null && <div className="text-xs text-gray-500 flex items-center gap-1 flex-shrink-0"><Eye size={11} />{a.live_views.toLocaleString()}</div>}
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-bold text-gray-900 dark:text-white mb-3">News Status</h3>
          <div className="space-y-2.5">
            {['draft', 'submitted', 'under_review', 'revision_required', 'approved', 'scheduled', 'published', 'rejected', 'archived'].map((k) => (
              <div key={k} className="flex items-center justify-between"><span className={badge(k)}>{label(k)}</span><span className="text-sm font-bold text-gray-800 dark:text-gray-200">{d?.by_status?.[k] || 0}</span></div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400 mt-4">Joined {fmtDate(vendor?.created_at)}</p>
        </div>
      </div>
    </div>
  );
}

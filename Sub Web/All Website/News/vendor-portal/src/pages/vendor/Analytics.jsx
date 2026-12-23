import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { api } from '../../services/api.js';

const COLORS = ['#7320f5', '#2563EB', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#14B8A6', '#6B7280'];

export default function Analytics() {
  const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api.get('/vendor/analytics').then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <p className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{err}</p>;
  if (!d) return <p className="text-sm text-gray-400">Loading…</p>;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-black text-gray-900 dark:text-white">Analytics</h1><p className="text-sm text-gray-500">Based on your real submissions and page views on Sholok News. Comments and shares are not tracked yet.</p></div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5"><p className="label">Approval rate</p><p className="text-3xl font-black">{d.approval_rate == null ? '—' : `${d.approval_rate}%`}</p><p className="text-xs text-gray-400">published ÷ submitted</p></div>
        <div className="card p-5"><p className="label">Published articles</p><p className="text-3xl font-black">{d.top_articles.length}</p></div>
        <div className="card p-5"><p className="label">Total views</p><p className="text-3xl font-black">{d.top_articles.reduce((s, a) => s + a.views, 0).toLocaleString()}</p></div>
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2"><h3 className="font-bold mb-3">Articles per month</h3>
          {d.monthly.length === 0 ? <p className="text-sm text-gray-400 py-10 text-center">No data yet</p> : <ResponsiveContainer width="100%" height={240}><BarChart data={d.monthly}><XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={30} /><Tooltip /><Legend /><Bar dataKey="created" name="Created" fill="#a06cff" radius={[4, 4, 0, 0]} /><Bar dataKey="published" name="Published" fill="#10B981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>}</div>
        <div className="card p-5"><h3 className="font-bold mb-3">By category</h3>
          {d.categories.length === 0 ? <p className="text-sm text-gray-400 py-10 text-center">No data yet</p> : <><ResponsiveContainer width="100%" height={170}><PieChart><Pie data={d.categories} dataKey="value" innerRadius={42} outerRadius={70} strokeWidth={0}>{d.categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer>
            <div className="space-y-1 mt-2">{d.categories.map((c, i) => <div key={c.name} className="flex justify-between text-xs"><span className="flex items-center gap-2"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />{c.name}</span><b>{c.value}</b></div>)}</div></>}</div>
      </div>
      <div className="card overflow-hidden"><div className="p-4 border-b border-gray-100 dark:border-gray-800 font-bold">Top articles</div>
        <div className="overflow-x-auto"><table className="w-full"><thead className="bg-gray-50 dark:bg-gray-800/50"><tr><th className="table-th">Title</th><th className="table-th text-right">Views</th></tr></thead><tbody className="divide-y divide-gray-50 dark:divide-gray-800">
          {d.top_articles.length === 0 && <tr><td colSpan={2} className="table-td text-center text-gray-400 py-8">No published articles yet</td></tr>}
          {d.top_articles.map((a) => <tr key={a.id}><td className="table-td">{a.title}</td><td className="table-td text-right font-semibold">{a.views.toLocaleString()}</td></tr>)}</tbody></table></div></div>
    </div>
  );
}

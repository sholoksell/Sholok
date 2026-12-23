import { useEffect, useState } from 'react';
import { Send, Plus, MessageSquare } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../services/api.js';
import { fmtDate } from '../../utils.js';

export default function Messages() {
  const { toast } = useToast();
  const [threads, setThreads] = useState(null); const [sel, setSel] = useState(null); const [reply, setReply] = useState('');
  const [nw, setNw] = useState(false); const [subject, setSubject] = useState(''); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false);
  const load = (keep) => api.get('/vendor/messages').then((t) => { setThreads(t); if (!keep && t[0] && !nw) setSel(t[0].id); }).catch((e) => toast(e.message, 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const cur = threads?.find((t) => t.id === sel);

  const send = async (payload, after) => { setBusy(true); try { const r = await api.post('/vendor/messages', payload); after?.(r); await load(true); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); } };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><div><h1 className="text-2xl font-black text-gray-900 dark:text-white">Messages & Support</h1><p className="text-sm text-gray-500">Contact the Sholok News editorial / support team.</p></div><button onClick={() => { setNw(true); setSel(null); }} className="btn-primary"><Plus size={14} />New message</button></div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card overflow-hidden md:col-span-1 max-h-[60vh] overflow-y-auto">
          {!threads && <p className="p-4 text-sm text-gray-400">Loading…</p>}
          {threads?.length === 0 && <div className="p-8 text-center text-gray-400 text-sm"><MessageSquare size={26} className="mx-auto mb-2 opacity-50" />No conversations yet</div>}
          {threads?.map((t) => { const last = t.messages[t.messages.length - 1]; return (<button key={t.id} onClick={() => { setSel(t.id); setNw(false); }} className={`w-full text-left p-3.5 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/40 ${sel === t.id ? 'bg-brand-50 dark:bg-brand-900/20' : ''}`}><p className="text-sm font-semibold truncate">{t.subject || 'Conversation'}</p><p className="text-xs text-gray-500 truncate">{last.sender === 'admin' ? 'Support: ' : 'You: '}{last.body}</p><p className="text-[10px] text-gray-400 mt-0.5">{fmtDate(last.created_at, true)}</p></button>); })}
        </div>
        <div className="card md:col-span-2 p-4 min-h-[300px] flex flex-col">
          {nw ? (
            <div className="space-y-3"><h3 className="font-bold">New message</h3><input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" maxLength={255} className="input" /><textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={5000} placeholder="How can we help?" className="input" />
              <button disabled={busy || !subject.trim() || !body.trim()} onClick={() => send({ subject, body }, (r) => { setNw(false); setSubject(''); setBody(''); setSel(r.thread_id); toast('Message sent'); })} className="btn-primary disabled:opacity-50"><Send size={14} />Send</button></div>
          ) : cur ? (<>
            <h3 className="font-bold mb-3">{cur.subject}</h3>
            <div className="flex-1 space-y-3 overflow-y-auto max-h-[45vh] pr-1">{cur.messages.map((m) => (<div key={m.id} className={`max-w-[85%] p-3 rounded-2xl text-sm whitespace-pre-line ${m.sender === 'vendor' ? 'ml-auto bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}>{m.body}<p className={`text-[10px] mt-1 ${m.sender === 'vendor' ? 'text-white/70' : 'text-gray-400'}`}>{m.sender === 'admin' ? (m.sender_name || 'Support') : 'You'} · {fmtDate(m.created_at, true)}</p></div>))}</div>
            <form onSubmit={(e) => { e.preventDefault(); if (reply.trim()) send({ thread_id: cur.id, body: reply }, () => setReply('')); }} className="flex gap-2 mt-3"><input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" className="input" maxLength={5000} /><button disabled={busy || !reply.trim()} className="btn-primary disabled:opacity-50" aria-label="Send"><Send size={14} /></button></form>
          </>) : <p className="text-sm text-gray-400 m-auto">Select a conversation or start a new one.</p>}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, Send, Eye, Image as ImageIcon, X, Plus, Upload, AlertCircle, ExternalLink } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { api } from '../../services/api.js';
import { badge, label, fmtDate } from '../../utils.js';

const EMPTY = { title: '', subtitle: '', summary: '', body: '', language: 'en', category_id: '', subcategory: '', tags: [], featured_image: '', gallery: [], video_url: '', image_caption: '', image_credit: '', news_source: '', reporter_name: '', location: '', seo_title: '', seo_description: '', seo_keywords: '' };
const TABS = [['content', 'Content'], ['media', 'Media'], ['seo', 'SEO'], ['source', 'Source & Info']];
const LOCKED = ['submitted', 'under_review', 'approved', 'scheduled', 'archived'];

export default function SubmitNews() {
  const { id } = useParams(); const navigate = useNavigate(); const { toast } = useToast(); const { vendor } = useAuth();
  const [f, setF] = useState(EMPTY); const [art, setArt] = useState(null); const [meta, setMeta] = useState({ categories: [] });
  const [tab, setTab] = useState('content'); const [errors, setErrors] = useState({}); const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false); const [savedAt, setSavedAt] = useState(null); const [preview, setPreview] = useState(false);
  const [tag, setTag] = useState(''); const [picker, setPicker] = useState(null); const [media, setMedia] = useState([]); const [prog, setProg] = useState(null); const [loading, setLoading] = useState(!!id);
  const idRef = useRef(id ? Number(id) : null); const fileRef = useRef(); const busy = useRef(false);

  useEffect(() => { api.public.get('/vendor/meta').then(setMeta).catch(() => {}); }, []);
  useEffect(() => {
    if (!id) return;
    api.get(`/vendor/articles/${id}`).then((a) => { setArt(a); setF({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, a[k] ?? EMPTY[k]])), category_id: a.category_id || '' }); idRef.current = a.id; })
      .catch((e) => { toast(e.message, 'error'); navigate('/my-news'); }).finally(() => setLoading(false));
  }, [id]); // eslint-disable-line

  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setDirty(true); setErrors((e) => ({ ...e, [k]: undefined })); };
  const locked = art && LOCKED.includes(art.status);
  const payload = () => ({ ...f, category_id: f.category_id || null });

  // returns the article id or null
  const save = useCallback(async ({ silent = false } = {}) => {
    if (busy.current || locked) return idRef.current;
    if (!f.title.trim() || f.title.trim().length < 5) { if (!silent) { setErrors((e) => ({ ...e, title: 'Headline must be at least 5 characters' })); setTab('content'); toast('Add a headline (5+ characters) to save', 'warning'); } return null; }
    busy.current = true; setSaving(true);
    try {
      const a = idRef.current ? await api.put(`/vendor/articles/${idRef.current}`, payload()) : await api.post('/vendor/articles', payload());
      idRef.current = a.id; setArt(a); setDirty(false); setSavedAt(new Date());
      if (!id) navigate(`/submit-news/${a.id}`, { replace: true });
      if (!silent) toast('Draft saved');
      return a.id;
    } catch (e) { setErrors(e.errors || {}); if (!silent) toast(e.message, 'error'); return null; }
    finally { busy.current = false; setSaving(false); }
  }, [f, locked, id]); // eslint-disable-line

  // autosave every 25s while there are unsaved changes
  const saveRef = useRef(save); saveRef.current = save;
  useEffect(() => { const t = setInterval(() => { if (dirty && idRef.current !== undefined && f.title.trim().length >= 5) saveRef.current({ silent: true }); }, 25000); return () => clearInterval(t); }, [dirty, f.title]);
  useEffect(() => { const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);

  const submit = async () => {
    const aid = await save({ silent: true }) || (!dirty && idRef.current);
    if (!aid) { toast('Fix the highlighted fields first', 'error'); return; }
    try { const a = await api.post(`/vendor/articles/${aid}/submit`); setArt(a); setDirty(false); toast('Submitted for review'); navigate('/pending'); }
    catch (e) { setErrors(e.errors || {}); toast(e.message, 'error'); if (e.errors) setTab('content'); }
  };

  const openPicker = (mode) => { setPicker(mode); api.get('/vendor/media?kind=image&limit=60').then((r) => setMedia(r.items)).catch(() => {}); };
  const pick = (url) => { if (picker === 'featured') set('featured_image', url); else if (!f.gallery.includes(url)) set('gallery', [...f.gallery, url].slice(0, 12)); setPicker(null); };
  const upload = async (files) => {
    for (const file of files) { const fd = new FormData(); fd.append('file', file); setProg(0); try { const m = await api.upload('/vendor/media', fd, setProg); pick(m.url); } catch (e) { toast(e.message, 'error'); } }
    setProg(null); if (fileRef.current) fileRef.current.value = '';
  };
  const addTag = () => { const t = tag.trim().replace(/,$/, ''); if (t && !f.tags.includes(t) && f.tags.length < 10) set('tags', [...f.tags, t]); setTag(''); };
  const E = (k) => errors[k] && <p className="text-xs text-red-500 mt-1">{errors[k]}</p>;

  if (loading) return <p className="text-sm text-gray-400">Loading…</p>;
  const canSubmit = vendor?.permissions?.can_submit !== false;

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">{id ? 'Edit News' : 'Submit News'}</h1>
          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">{art && <span className={badge(art.status)}>{label(art.status)}</span>}{art?.revision_no > 1 && <span>Revision {art.revision_no}</span>}{saving ? 'Saving…' : savedAt ? `Saved ${savedAt.toLocaleTimeString()}` : dirty ? 'Unsaved changes' : ''}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setPreview(true)} className="btn-secondary"><Eye size={14} />Preview</button>
          <button onClick={() => save()} disabled={saving || locked} className="btn-secondary disabled:opacity-50"><Save size={14} />Save Draft</button>
          <button onClick={submit} disabled={saving || locked || !canSubmit} className="btn-primary disabled:opacity-50"><Send size={14} />{art && ['rejected', 'revision_required'].includes(art.status) ? 'Resubmit' : 'Submit for Review'}</button>
        </div>
      </div>

      {art?.review_note && ['revision_required', 'rejected'].includes(art.status) && <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-900 text-sm flex gap-2"><AlertCircle size={16} className="mt-0.5 flex-shrink-0" /><div><p className="font-semibold">{art.status === 'rejected' ? 'Rejected' : 'Revision requested'}</p>{art.review_note}</div></div>}
      {locked && <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm">This article is “{label(art.status)}” and can’t be edited now.</div>}
      {art?.status === 'published' && <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex gap-2 items-center flex-wrap">Editing a published article creates a revision. The current version stays live until your changes are approved. {art.public_url && <a href={art.public_url} target="_blank" rel="noreferrer" className="font-semibold inline-flex items-center gap-1"><ExternalLink size={12} />View live</a>}</div>}
      {!canSubmit && <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">Submitting is currently disabled for your account. You can still save drafts.</div>}

      <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl overflow-x-auto">{TABS.map(([k, l]) => (<button key={k} onClick={() => setTab(k)} className={`flex-1 min-w-[90px] px-3 py-2 text-sm font-semibold rounded-lg transition-all ${tab === k ? 'bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white' : 'text-gray-500'}`}>{l}</button>))}</div>

      <fieldset disabled={locked} className="card p-5 sm:p-6 space-y-5 disabled:opacity-70">
        {tab === 'content' && <>
          <div><label className="label">Headline *</label><input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={500} className="input text-lg font-semibold" placeholder="Write a clear, factual headline" />{E('title')}</div>
          <div><label className="label">Sub-headline</label><input value={f.subtitle} onChange={(e) => set('subtitle', e.target.value)} maxLength={500} className="input" />{E('subtitle')}</div>
          <div><label className="label">Short description *</label><textarea value={f.summary} onChange={(e) => set('summary', e.target.value)} maxLength={2000} rows={3} className="input" placeholder="1–2 sentence summary shown on the homepage" />{E('summary')}</div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div><label className="label">Category *</label><select value={f.category_id} onChange={(e) => set('category_id', e.target.value)} className="input"><option value="">Select…</option>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select>{E('category_id')}</div>
            <div><label className="label">Sub-category</label><input value={f.subcategory} onChange={(e) => set('subcategory', e.target.value)} className="input" /></div>
            <div><label className="label">Language *</label><select value={f.language} onChange={(e) => set('language', e.target.value)} className="input"><option value="en">English</option><option value="bn">বাংলা</option></select></div>
          </div>
          <div><label className="label">Full story *</label><textarea value={f.body} onChange={(e) => set('body', e.target.value)} rows={16} className="input font-sans leading-relaxed" placeholder="Write the full story. Leave a blank line between paragraphs." />
            <p className="text-[11px] text-gray-400 mt-1">{f.body.trim().split(/\s+/).filter(Boolean).length} words · plain text, paragraphs separated by blank lines{E('body')}</p></div>
          <div><label className="label">Tags</label><div className="flex flex-wrap gap-1.5 mb-2">{f.tags.map((t) => <span key={t} className="inline-flex items-center gap-1 bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 text-xs px-2 py-1 rounded-lg">{t}<button type="button" onClick={() => set('tags', f.tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}><X size={11} /></button></span>)}</div>
            <div className="flex gap-2"><input value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } }} placeholder="Add a tag and press Enter" className="input" /><button type="button" onClick={addTag} className="btn-secondary"><Plus size={14} /></button></div></div>
        </>}

        {tab === 'media' && <>
          <div><label className="label">Featured image</label>
            {f.featured_image ? <div className="relative inline-block"><img src={f.featured_image} alt="" className="max-h-56 rounded-xl border border-gray-200" /><button type="button" onClick={() => set('featured_image', '')} className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1" aria-label="Remove"><X size={14} /></button></div>
              : <button type="button" onClick={() => openPicker('featured')} className="w-full border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl py-10 text-gray-500 flex flex-col items-center gap-2 hover:border-brand-400"><ImageIcon size={28} />Choose or upload an image</button>}
            {f.featured_image && <button type="button" onClick={() => openPicker('featured')} className="btn-secondary mt-2">Change</button>}{E('featured_image')}
          </div>
          <div className="grid sm:grid-cols-2 gap-4"><div><label className="label">Image caption</label><input value={f.image_caption} onChange={(e) => set('image_caption', e.target.value)} className="input" /></div><div><label className="label">Image credit</label><input value={f.image_credit} onChange={(e) => set('image_credit', e.target.value)} className="input" placeholder="Photo: …" /></div></div>
          <div><label className="label">Gallery ({f.gallery.length}/12)</label><div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{f.gallery.map((u) => <div key={u} className="relative"><img src={u} alt="" className="aspect-square object-cover rounded-lg" /><button type="button" onClick={() => set('gallery', f.gallery.filter((x) => x !== u))} className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5" aria-label="Remove"><X size={12} /></button></div>)}
            {f.gallery.length < 12 && <button type="button" onClick={() => openPicker('gallery')} className="aspect-square border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg flex items-center justify-center text-gray-400 hover:border-brand-400"><Plus size={22} /></button>}</div>{E('gallery')}</div>
          <div><label className="label">Video URL (YouTube / Vimeo)</label><input value={f.video_url} onChange={(e) => set('video_url', e.target.value)} className="input" placeholder="https://youtube.com/watch?v=…" />{E('video_url')}</div>
        </>}

        {tab === 'seo' && <>
          <div><label className="label">SEO title <span className="normal-case text-gray-400">({f.seo_title.length}/70)</span></label><input value={f.seo_title} onChange={(e) => set('seo_title', e.target.value)} maxLength={255} className="input" /></div>
          <div><label className="label">Meta description <span className="normal-case text-gray-400">({f.seo_description.length}/160)</span></label><textarea value={f.seo_description} onChange={(e) => set('seo_description', e.target.value)} rows={3} maxLength={1000} className="input" /></div>
          <div><label className="label">Keywords</label><input value={f.seo_keywords} onChange={(e) => set('seo_keywords', e.target.value)} className="input" placeholder="comma, separated" /></div>
        </>}

        {tab === 'source' && <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="label">News source</label><input value={f.news_source} onChange={(e) => set('news_source', e.target.value)} className="input" /></div>
          <div><label className="label">Reporter name</label><input value={f.reporter_name} onChange={(e) => set('reporter_name', e.target.value)} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Location</label><input value={f.location} onChange={(e) => set('location', e.target.value)} className="input" placeholder="e.g. Savar, Dhaka" /></div>
        </div>}
      </fieldset>

      <Modal open={!!picker} onClose={() => setPicker(null)} title="Select an image" size="lg" footer={<><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files)} /><button onClick={() => fileRef.current.click()} className="btn-primary"><Upload size={14} />{prog !== null ? `Uploading ${prog}%` : 'Upload new'}</button></>}>
        {media.length === 0 ? <p className="text-sm text-gray-400 text-center py-8">No images yet — upload one.</p> : <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{media.map((m) => <button key={m.id} type="button" onClick={() => pick(m.url)} className="aspect-square rounded-lg overflow-hidden border-2 border-transparent hover:border-brand-500"><img src={m.url} alt="" className="w-full h-full object-cover" /></button>)}</div>}
      </Modal>

      <Modal open={preview} onClose={() => setPreview(false)} title="Preview" size="lg">
        <article className="max-w-none">
          {f.featured_image && <img src={f.featured_image} alt="" className="w-full rounded-xl mb-3" />}
          {f.image_caption && <p className="text-xs text-gray-500 mb-3">{f.image_caption}{f.image_credit ? ` — ${f.image_credit}` : ''}</p>}
          <h2 className="text-2xl font-black text-gray-900 dark:text-white">{f.title || 'Headline'}</h2>
          {f.subtitle && <p className="text-lg text-gray-600 dark:text-gray-300 mt-1">{f.subtitle}</p>}
          <p className="text-xs text-gray-400 mt-2">{vendor?.organization || vendor?.name}{f.reporter_name ? ` · ${f.reporter_name}` : ''}{f.location ? ` · ${f.location}` : ''} · {fmtDate(new Date())}</p>
          {f.summary && <p className="mt-4 font-medium text-gray-800 dark:text-gray-200">{f.summary}</p>}
          <div className="mt-4 space-y-3 text-gray-700 dark:text-gray-300">{f.body.split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}</div>
        </article>
      </Modal>
    </div>
  );
}

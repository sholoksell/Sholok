import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { uploadImage } from '../api';

const P = '#5D0096', A = '#D31710';

const Field = ({ label, children, required }) => (
  <div style={{ marginBottom: 18 }}>
    <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#444', marginBottom: 6 }}>
      {label}{required && <span style={{ color: A }}> *</span>}
    </label>
    {children}
  </div>
);

const Input = ({ style, ...props }) => (
  <input style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #e0d6f5', borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box', ...style }} {...props} />
);

const Textarea = ({ style, ...props }) => (
  <textarea style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #e0d6f5', borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box', resize: 'vertical', ...style }} {...props} />
);

const TrBtn = ({ onClick, disabled, loading, children }) => (
  <button type="button" onClick={onClick} disabled={disabled} style={{
    padding: '6px 12px', background: disabled ? '#eee' : '#ede9f7',
    border: `1.5px solid ${disabled ? '#ccc' : P}`, borderRadius: 6, fontSize: 12, color: disabled ? '#999' : P,
    cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600, whiteSpace: 'nowrap',
  }}>
    {loading ? '⏳ Translating…' : children}
  </button>
);

const imgSrc = (u) => (!u ? '' : /^(https?:|\/|blob:|data:)/i.test(u) ? u : '/news-uploads/' + u.split('/').pop());
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMG_MAX = 10 * 1024 * 1024;

export default function NewsForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const fileRef = useRef(null);

  const [form, setForm] = useState({
    title_en: '', title_bn: '', slug: '', summary_en: '', summary_bn: '',
    body_en: '', body_bn: '', featured_image: '', category_id: '',
    author_id: '', source_id: '', source_url: '', source_credit: '',
    status: 'draft', is_featured: false, is_breaking: false,
    publish_at: '', tags: '', meta_title: '', meta_description: '',
  });
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [sources, setSources] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('en');
  const [uploading, setUploading] = useState(false);
  const [translating, setTranslating] = useState({});
  const [transMsg, setTransMsg] = useState({});
  const busyRef = useRef({});
  const [img, setImg] = useState({ phase: 'idle', pct: 0, msg: '' });
  const [localPreview, setLocalPreview] = useState('');
  const [imgBroken, setImgBroken] = useState(false);
  const [slugEdited, setSlugEdited] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/categories?limit=100'),
      api.get('/authors?limit=100'),
      api.get('/sources?limit=100').catch(() => []),
    ]).then(([cats, auths, srcs]) => {
      setCategories(Array.isArray(cats) ? cats : (cats.categories || []));
      setAuthors(Array.isArray(auths) ? auths : (auths.authors || []));
      setSources(Array.isArray(srcs) ? srcs : (srcs.sources || []));
    });
    if (isEdit) {
      api.get(`/news/${id}`).then(r => {
        const a = r.article;
        setForm({
          title_en: a.title_en || '', title_bn: a.title_bn || '',
          slug: a.slug || '', summary_en: a.summary_en || '', summary_bn: a.summary_bn || '',
          body_en: a.body_en || '', body_bn: a.body_bn || '',
          featured_image: a.featured_image || '', category_id: a.category_id || '',
          author_id: a.author_id || '', source_id: a.source_id || '',
          source_url: a.source_url || '', source_credit: a.source_credit || '',
          status: a.status || 'draft', is_featured: !!a.is_featured, is_breaking: !!a.is_breaking,
          publish_at: a.publish_at ? a.publish_at.slice(0, 16) : '',
          tags: (r.tags || []).map(t => t.name).join(', '),
          meta_title: a.meta_title || '', meta_description: a.meta_description || '',
        });
      }).catch(() => navigate('/news')).finally(() => setLoading(false));
    }
  }, [id, isEdit, navigate]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const autoSlug = (title) => title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 100);

  const readDims = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { resolve({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(url); };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as an image.')); };
    im.src = url;
  });

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!file || img.phase === 'uploading') return;
    setError('');
    const fail = (msg) => setImg({ phase: 'error', pct: 0, msg });
    if (!IMG_TYPES.includes(file.type)) return fail('Only JPG, JPEG, PNG and WebP images are allowed.');
    if (file.size > IMG_MAX) return fail(`Image is too large (${(file.size / 1048576).toFixed(1)} MB). Maximum is 10 MB.`);
    let dims;
    try { dims = await readDims(file); } catch (err) { return fail(err.message); }
    if (dims.w < 100 || dims.h < 100) return fail(`Image is too small (${dims.w}×${dims.h}). Minimum is 100×100 px.`);
    if (dims.w > 10000 || dims.h > 10000) return fail(`Image dimensions are too large (${dims.w}×${dims.h}). Maximum is 10000×10000 px.`);
    // immediate preview from the chosen file, while it uploads
    setLocalPreview(URL.createObjectURL(file)); setImgBroken(false);
    setImg({ phase: 'uploading', pct: 0, msg: 'Uploading…' });
    try {
      const r = await uploadImage(file, (pct) => setImg({ phase: 'uploading', pct, msg: pct >= 100 ? 'Processing…' : 'Uploading…' }));
      set('featured_image', r.url);
      setLocalPreview('');
      setImg({ phase: 'done', pct: 100, msg: `Uploaded (${r.width}×${r.height}${r.reused ? ', existing file reused' : ''}). Click Save/Update to keep it on the article.` });
    } catch (err) {
      setLocalPreview('');
      setImg({ phase: 'error', pct: 0, msg: 'Image upload failed: ' + (err.message || 'Unknown error') });
    }
  };

  const removeImage = () => {
    set('featured_image', ''); setLocalPreview(''); setImgBroken(false);
    setImg({ phase: 'idle', pct: 0, msg: 'Image removed. Click Save/Update to apply.' });
  };

  const LANG_NAME = { en: 'English', bn: 'Bengali' };
  const FIELD_NAME = { title: 'Title', summary: 'Summary', body: 'Description' };

  const translate = async (field, fromLang, toLang) => {
    const text = form[`${field}_${fromLang}`] || '';
    const key = `${field}_${toLang}`;
    const say = (type, msg) => setTransMsg(m => ({ ...m, [field]: { type, text: msg } }));
    if (busyRef.current[field]) return;                       // duplicate request guard
    if (!text.trim()) { say('err', `Write the ${LANG_NAME[fromLang]} ${FIELD_NAME[field].toLowerCase()} first, then translate.`); return; }
    if ((form[key] || '').trim() && !window.confirm(`The ${LANG_NAME[toLang]} ${FIELD_NAME[field]} already has text.\n\nReplace it with the new translation?`)) return;
    busyRef.current[field] = true;
    setTranslating(t => ({ ...t, [key]: true }));
    say('info', `Translating ${FIELD_NAME[field].toLowerCase()} to ${LANG_NAME[toLang]}…`);
    try {
      const r = await api.post('/translate', { text, from: fromLang, to: toLang });
      if (!r.translation || !r.translation.trim()) throw new Error('The translation service returned an empty result.');
      set(key, r.translation);
      if (field === 'title' && toLang === 'en' && !isEdit && !slugEdited) set('slug', autoSlug(r.translation));
      setTab(toLang);
      say('ok', `✓ ${FIELD_NAME[field]} translated to ${LANG_NAME[toLang]}${r.parts > 1 ? ` (${r.parts} parts)` : ''}. You can still edit it.`);
    } catch (err) {
      say('err', 'Translation failed: ' + (err.message || 'Translation service unavailable') + ' — your existing text was not changed.');
    } finally {
      busyRef.current[field] = false;
      setTranslating(t => ({ ...t, [key]: false }));
    }
  };

  const trRow = (field) => {
    const busy = !!(translating[`${field}_en`] || translating[`${field}_bn`]);
    const m = transMsg[field];
    return (
      <div style={{ marginTop: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <TrBtn onClick={() => translate(field, 'bn', 'en')} disabled={busy || !(form[`${field}_bn`] || '').trim()} loading={translating[`${field}_en`]}>🌐 Translate to English</TrBtn>
          <TrBtn onClick={() => translate(field, 'en', 'bn')} disabled={busy || !(form[`${field}_en`] || '').trim()} loading={translating[`${field}_bn`]}>🌐 Translate to Bengali</TrBtn>
        </div>
        {m && <div style={{ marginTop: 6, fontSize: 12, color: m.type === 'ok' ? '#059669' : m.type === 'err' ? A : '#6b7280' }}>{m.text}</div>}
      </div>
    );
  };

  const handleSubmit = async (e, status) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      const payload = {
        ...form,
        status: status || form.status,
        tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
      };
      if (isEdit) {
        await api.put(`/news/${id}`, payload);
      } else {
        await api.post('/news', payload);
      }
      navigate('/news');
    } catch (err) {
      setError(err.message || 'Save failed');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: P }}>Loading…</div>;

  const sel = { padding: '9px 12px', border: '1.5px solid #e0d6f5', borderRadius: 8, fontSize: 14, outline: 'none', width: '100%', background: '#fff' };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, color: P, margin: 0 }}>{isEdit ? 'Edit Article' : 'New Article'}</h2>
        <button onClick={() => navigate('/news')} style={{ background: 'none', border: `1.5px solid #e0d6f5`, borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontSize: 14, color: '#555' }}>← Back</button>
      </div>

      {error && <div style={{ background: '#fff0f0', border: `1px solid ${A}`, borderRadius: 8, padding: '10px 14px', marginBottom: 20, color: A, fontSize: 14 }}>{error}</div>}

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 24, alignItems: 'start' }}>
          {/* Main */}
          <div>
            {/* Language Tabs */}
            <div style={{ display: 'flex', gap: 0, marginBottom: 20, border: '1.5px solid #e0d6f5', borderRadius: 8, overflow: 'hidden', width: 'fit-content' }}>
              {[['en', 'English'], ['bn', 'বাংলা']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)} style={{
                  padding: '8px 20px', background: tab === k ? P : '#fff', color: tab === k ? '#fff' : P,
                  border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600,
                }}>{l}</button>
              ))}
            </div>

            <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 8px rgba(93,0,150,0.07)', marginBottom: 24 }}>
              <Field label={`Title (${tab === 'en' ? 'English' : 'Bengali'})`} required>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Input value={form[`title_${tab}`]} onChange={e => {
                    set(`title_${tab}`, e.target.value);
                    if (tab === 'en' && !isEdit) set('slug', autoSlug(e.target.value));
                  }} />
                </div>
              {trRow('title')}
              </Field>
              <Field label="Slug" required>
                <Input value={form.slug} onChange={e => { set('slug', e.target.value); setSlugEdited(true); }} placeholder="auto-generated from title" />
              </Field>
              <Field label={`Summary (${tab === 'en' ? 'English' : 'Bengali'})`}>
                <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                  <Textarea rows={3} value={form[`summary_${tab}`]} onChange={e => set(`summary_${tab}`, e.target.value)} />
                </div>
              {trRow('summary')}
              </Field>
              <Field label={`Body (${tab === 'en' ? 'English' : 'Bengali'})`} required>
                <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                  <Textarea rows={16} value={form[`body_${tab}`]} onChange={e => set(`body_${tab}`, e.target.value)} placeholder="Article content (HTML supported)" />
                </div>
              {trRow('body')}
              </Field>
            </div>

            {/* Source */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 8px rgba(93,0,150,0.07)', marginBottom: 24 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: P, margin: '0 0 16px' }}>Source Credit</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Field label="Source Name (Credit)">
                  <Input value={form.source_credit} onChange={e => set('source_credit', e.target.value)} placeholder="e.g. Prothom Alo, BBC" />
                </Field>
                <Field label="Source URL">
                  <Input type="url" value={form.source_url} onChange={e => set('source_url', e.target.value)} placeholder="https://…" />
                </Field>
              </div>
            </div>

            {/* SEO */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 2px 8px rgba(93,0,150,0.07)' }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: P, margin: '0 0 16px' }}>SEO</h3>
              <Field label="Meta Title"><Input value={form.meta_title} onChange={e => set('meta_title', e.target.value)} /></Field>
              <Field label="Meta Description"><Textarea rows={2} value={form.meta_description} onChange={e => set('meta_description', e.target.value)} /></Field>
            </div>
          </div>

          {/* Sidebar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Publish Actions */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(93,0,150,0.07)' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: P, margin: '0 0 14px' }}>Publish</h3>
              <Field label="Status">
                <select value={form.status} onChange={e => set('status', e.target.value)} style={sel}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="pending">Pending Review</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
              {form.status === 'scheduled' && (
                <Field label="Publish At">
                  <Input type="datetime-local" value={form.publish_at} onChange={e => set('publish_at', e.target.value)} />
                </Field>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                {[['is_featured', '⭐ Featured'], ['is_breaking', '🔴 Breaking News']].map(([k, l]) => (
                  <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14, color: '#444' }}>
                    <input type="checkbox" checked={form[k]} onChange={e => set(k, e.target.checked)} style={{ accentColor: P }} />
                    {l}
                  </label>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="submit" disabled={saving || img.phase === 'uploading'} style={{ padding: '10px', background: P, color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                  {saving ? 'Saving…' : (isEdit ? 'Update' : 'Save')}
                </button>
                {!isEdit && (
                  <button type="button" disabled={saving || img.phase === 'uploading'} onClick={e => handleSubmit(e, 'published')} style={{ padding: '10px', background: '#059669', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                    Publish Now
                  </button>
                )}
              </div>
            </div>

            {/* Category & Author */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(93,0,150,0.07)' }}>
              <Field label="Category">
                <select value={form.category_id} onChange={e => set('category_id', e.target.value)} style={sel}>
                  <option value="">Select category</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                </select>
              </Field>
              <Field label="Author">
                <select value={form.author_id} onChange={e => set('author_id', e.target.value)} style={sel}>
                  <option value="">Select author</option>
                  {authors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
            </div>

            {/* Featured Image */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(93,0,150,0.07)' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: P, margin: '0 0 14px' }}>Featured Image</h3>
              <div style={{ border: '2px dashed #d8c9f1', borderRadius: 10, background: '#faf7ff', minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
                {(localPreview || form.featured_image) && !imgBroken ? (
                  <img src={localPreview || imgSrc(form.featured_image)} alt="Featured preview" onError={() => setImgBroken(true)}
                    style={{ width: '100%', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
                ) : (
                  <div style={{ padding: 18, textAlign: 'center', fontSize: 13, color: imgBroken ? A : '#8a7aa8' }}>
                    {imgBroken ? '⚠ The image could not be loaded. Check the URL or upload a new image.' : 'No image selected'}
                  </div>
                )}
              </div>
              {img.phase === 'uploading' && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ height: 8, background: '#ede9f7', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${img.pct}%`, height: '100%', background: P, transition: 'width .15s' }} /></div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>{img.msg} {img.pct}%</div>
                </div>
              )}
              {img.phase !== 'uploading' && img.msg && (
                <div style={{ marginTop: 8, fontSize: 12, color: img.phase === 'error' ? A : img.phase === 'done' ? '#059669' : '#6b7280' }}>{img.phase === 'done' ? '✓ ' : ''}{img.msg}</div>
              )}
              <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={img.phase === 'uploading'}
                  style={{ padding: '8px 14px', background: img.phase === 'uploading' ? '#ccc' : '#ede9f7', border: `1.5px solid ${P}`, borderRadius: 7, fontSize: 13, color: P, cursor: img.phase === 'uploading' ? 'not-allowed' : 'pointer', fontWeight: 600 }}>
                  {img.phase === 'uploading' ? 'Uploading…' : (form.featured_image ? '🔄 Replace Image' : '📂 Choose Image')}
                </button>
                {(form.featured_image || localPreview) && img.phase !== 'uploading' && (
                  <button type="button" onClick={removeImage}
                    style={{ padding: '8px 10px', background: '#fff0f0', border: `1.5px solid ${A}`, borderRadius: 7, fontSize: 12, color: A, cursor: 'pointer' }}>
                    ✕ Remove
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" style={{ display: 'none' }} onChange={handleImageUpload} />
              <div style={{ fontSize: 11, color: '#8a7aa8', marginTop: 8 }}>JPG, JPEG, PNG or WebP · max 10 MB · 100–10000 px</div>
              <div style={{ marginTop: 10 }}>
                <label style={{ fontSize: 11, color: '#8a7aa8' }}>Or paste an image URL</label>
                <Input value={form.featured_image} onChange={e => { set('featured_image', e.target.value); setLocalPreview(''); setImgBroken(false); }} placeholder="https://… or /news-uploads/…" style={{ marginTop: 4 }} />
              </div>
            </div>

            {/* Tags */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(93,0,150,0.07)' }}>
              <Field label="Tags (comma separated)">
                <Input value={form.tags} onChange={e => set('tags', e.target.value)} placeholder="politics, economy, sports" />
              </Field>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

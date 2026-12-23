// Vendor management + editorial approval, integrated into the EXISTING News Admin (admin JWT). Mounted at /vendor-admin.
// Vendor approval (this file: /vendors/*) and news approval (/articles/*) are separate, independent gates.
const router = require('express').Router();
const crypto = require('crypto');
const fs = require('fs');
const pool = require('../db');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/adminRole');
const U = require('../lib/vendorUtil');
const UP = require('../lib/vendorUpload');
const { cleanArticle, shapeArticle } = require('./vendor');

const MANAGE = requireRole('super_admin', 'news_manager');                 // vendor accounts, permissions, media moderation
const REVIEW = requireRole('super_admin', 'news_manager', 'editor');       // news review & publication
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ts = (d) => (d ? new Date(d).toISOString() : null);
const PORTAL_URL = (process.env.VENDOR_PORTAL_URL || '').replace(/\/$/, '');

router.use(auth);
const adminName = (req) => req.admin.name || req.admin.email || `admin#${req.admin.id}`;
const alog = (req, extra) => U.logActivity(null, { actorType: 'admin', actorId: req.admin.id, actorName: adminName(req), ip: U.clientIp(req), ...extra });

function vendorRow(v, extra = {}) {
  return {
    id: v.id, vendor_code: v.vendor_code, name: v.name, contact_person: v.contact_person, email: v.email, mobile: v.mobile,
    organization: v.organization, vendor_type: v.vendor_type, vendor_type_label: U.VENDOR_TYPE_LABELS[v.vendor_type],
    country: v.country, division: v.division, district: v.district, upazila: v.upazila, address: v.address, website: v.website, logo: v.logo,
    status: v.status, info_request: v.info_request || null, rejection_reason: v.rejection_reason, suspension_reason: v.suspension_reason,
    email_verified: !!v.email_verified, docs_verified: !!v.docs_verified, permissions: U.parsePermissions(v.permissions),
    approved_at: ts(v.approved_at), last_login: ts(v.last_login), created_at: ts(v.created_at),
    reset_requested: !!(v.reset_token_hash && v.reset_expires && new Date(v.reset_expires) > new Date()), ...extra,
  };
}

// ───────────────────────── overview / reports / logs ─────────────────────────
router.get('/overview', REVIEW, wrap(async (req, res) => {
  const [vs] = await pool.query('SELECT status, COUNT(*) c FROM vendors GROUP BY status');
  const [as] = await pool.query('SELECT status, COUNT(*) c FROM vendor_articles GROUP BY status');
  const [recent] = await pool.query('SELECT id, vendor_code, name, vendor_type, status, created_at FROM vendors ORDER BY id DESC LIMIT 6');
  const [queue] = await pool.query(
    `SELECT a.id, a.title, a.status, a.submitted_at, v.name vendor_name FROM vendor_articles a JOIN vendors v ON v.id=a.vendor_id
     WHERE a.status IN ('submitted','under_review') ORDER BY a.submitted_at ASC LIMIT 6`);
  res.json({
    vendors: Object.fromEntries(vs.map((r) => [r.status, Number(r.c)])),
    articles: Object.fromEntries(as.map((r) => [r.status, Number(r.c)])),
    recent_vendors: recent.map((r) => ({ ...r, vendor_type_label: U.VENDOR_TYPE_LABELS[r.vendor_type] })), queue,
  });
}));

router.get('/reports', REVIEW, wrap(async (req, res) => {
  const [perVendor] = await pool.query(
    `SELECT v.id, v.vendor_code, v.name, v.status,
            COUNT(a.id) total, SUM(a.status='published') published, SUM(a.status='rejected') rejected,
            SUM(a.status IN ('submitted','under_review','revision_required','approved','scheduled')) in_pipeline,
            COALESCE(SUM(n.view_count),0) views
     FROM vendors v LEFT JOIN vendor_articles a ON a.vendor_id=v.id AND a.status<>'draft' LEFT JOIN news_articles n ON n.id=a.published_article_id
     GROUP BY v.id ORDER BY published DESC, total DESC LIMIT 200`);
  const [daily] = await pool.query(
    `SELECT DATE(submitted_at) d, COUNT(*) c FROM vendor_articles WHERE submitted_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) GROUP BY d ORDER BY d`);
  const [byType] = await pool.query('SELECT vendor_type, COUNT(*) c FROM vendors GROUP BY vendor_type');
  res.json({
    vendors: perVendor.map((r) => ({ ...r, total: Number(r.total), published: Number(r.published || 0), rejected: Number(r.rejected || 0), in_pipeline: Number(r.in_pipeline || 0), views: Number(r.views) })),
    submissions_30d: daily.map((r) => ({ date: r.d, count: Number(r.c) })),
    by_type: byType.map((r) => ({ type: r.vendor_type, label: U.VENDOR_TYPE_LABELS[r.vendor_type], count: Number(r.c) })),
  });
}));

router.get('/logs', REVIEW, wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 30, 100);
  const where = []; const p = [];
  if (req.query.vendor_id) { where.push('l.vendor_id=?'); p.push(parseInt(req.query.vendor_id, 10) || 0); }
  if (req.query.actor_type) { where.push('l.actor_type=?'); p.push(String(req.query.actor_type)); }
  if (req.query.action) { where.push('l.action LIKE ?'); p.push(`%${String(req.query.action).slice(0, 60)}%`); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(`SELECT l.*, v.name vendor_name FROM vendor_activity_logs l LEFT JOIN vendors v ON v.id=l.vendor_id ${w} ORDER BY l.id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM vendor_activity_logs l ${w}`, p);
  res.json({ items: rows, total, page, limit });
}));

router.get('/editors', REVIEW, wrap(async (req, res) => {
  const [rows] = await pool.query("SELECT id, name, role FROM news_admin_users WHERE is_active=1 AND role IN ('super_admin','news_manager','editor') ORDER BY name");
  res.json(rows);
}));

// ───────────────────────── vendors ─────────────────────────
router.get('/vendors', MANAGE, wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 20, 100);
  const where = []; const p = [];
  if (['pending', 'approved', 'rejected', 'suspended'].includes(req.query.status)) { where.push('v.status=?'); p.push(req.query.status); }
  if (U.VENDOR_TYPES.includes(req.query.type)) { where.push('v.vendor_type=?'); p.push(req.query.type); }
  if (req.query.search) { const q = `%${String(req.query.search).slice(0, 80)}%`; where.push('(v.name LIKE ? OR v.email LIKE ? OR v.mobile LIKE ? OR v.organization LIKE ? OR v.vendor_code LIKE ?)'); p.push(q, q, q, q, q); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(
    `SELECT v.*, (SELECT COUNT(*) FROM vendor_articles a WHERE a.vendor_id=v.id AND a.status<>'draft') articles,
            (SELECT COUNT(*) FROM vendor_articles a WHERE a.vendor_id=v.id AND a.status='published') published
     FROM vendors v ${w} ORDER BY v.id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM vendors v ${w}`, p);
  res.json({ items: rows.map((v) => vendorRow(v, { articles: Number(v.articles), published: Number(v.published) })), total, page, limit });
}));

router.get('/vendors/:id', MANAGE, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const [[v]] = await pool.query('SELECT * FROM vendors WHERE id=?', [id]);
  if (!v) return res.status(404).json({ message: 'Vendor not found' });
  const [docs] = await pool.query('SELECT id, doc_type, original_name, mime_type, size, verified, verified_at, created_at FROM vendor_documents WHERE vendor_id=? ORDER BY id', [id]);
  const [st] = await pool.query('SELECT status, COUNT(*) c FROM vendor_articles WHERE vendor_id=? GROUP BY status', [id]);
  const [logs] = await pool.query('SELECT action, actor_type, actor_name, details, created_at FROM vendor_activity_logs WHERE vendor_id=? ORDER BY id DESC LIMIT 25', [id]);
  const [[m]] = await pool.query('SELECT COUNT(*) c, COALESCE(SUM(size),0) s FROM vendor_media WHERE vendor_id=?', [id]);
  res.json({ vendor: vendorRow(v), documents: docs, article_stats: Object.fromEntries(st.map((r) => [r.status, Number(r.c)])), activity: logs, media: { count: Number(m.c), bytes: Number(m.s) } });
}));

router.get('/vendors/:id/documents/:docId/file', MANAGE, wrap(async (req, res) => {
  const [[d]] = await pool.query('SELECT * FROM vendor_documents WHERE id=? AND vendor_id=?', [parseInt(req.params.docId, 10) || 0, parseInt(req.params.id, 10) || 0]);
  if (!d) return res.status(404).json({ message: 'Document not found' });
  const p = UP.privateDocPath(d.vendor_id, d.file_name);
  if (!fs.existsSync(p)) return res.status(404).json({ message: 'File missing' });
  await alog(req, { vendorId: d.vendor_id, action: 'document_viewed', entityType: 'document', entityId: d.id });
  res.setHeader('Content-Type', d.mime_type || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `inline; filename="vendor-${d.vendor_id}-doc-${d.id}${require('path').extname(d.file_name)}"`);
  fs.createReadStream(p).pipe(res);
}));

async function setVendorStatus(req, res, { from, to, needReason, label }) {
  const id = parseInt(req.params.id, 10) || 0;
  const reason = String(req.body.reason || '').trim().slice(0, 1000);
  if (needReason && !reason) return res.status(422).json({ message: 'A reason is required' });
  const [[v]] = await pool.query('SELECT * FROM vendors WHERE id=?', [id]);
  if (!v) return res.status(404).json({ message: 'Vendor not found' });
  const sets = ['status=?', 'token_version=token_version+1']; const p = [to];
  if (to === 'approved') { sets.push('approved_by=?', 'approved_at=NOW()', 'rejection_reason=NULL', 'suspension_reason=NULL', 'info_request=NULL'); p.push(req.admin.id); }
  if (to === 'rejected') { sets.push('rejection_reason=?'); p.push(reason); }
  if (to === 'suspended') { sets.push('suspension_reason=?'); p.push(reason); }
  const [r] = await pool.query(`UPDATE vendors SET ${sets.join(',')} WHERE id=? AND status IN (${from.map(() => '?').join(',')})`, [...p, id, ...from]);
  if (!r.affectedRows) return res.status(409).json({ message: `Vendor is "${v.status}" — cannot ${label}.` });
  await alog(req, { vendorId: id, action: `vendor_${to}`, entityType: 'vendor', entityId: id, details: reason || null });
  const msgs = {
    approved: ['Account approved', 'Your vendor account has been approved. You can now submit news.'],
    rejected: ['Application rejected', `Your vendor application was rejected. ${reason}`],
    suspended: ['Account suspended', `Your vendor account has been suspended. ${reason}`],
  };
  if (msgs[to]) await U.notify(null, id, `vendor_${to}`, msgs[to][0], msgs[to][1]);
  const [[nv]] = await pool.query('SELECT * FROM vendors WHERE id=?', [id]);
  res.json(vendorRow(nv));
}
router.post('/vendors/:id/approve', MANAGE, wrap((req, res) => setVendorStatus(req, res, { from: ['pending', 'rejected'], to: 'approved', label: 'approve' })));
router.post('/vendors/:id/reject', MANAGE, wrap((req, res) => setVendorStatus(req, res, { from: ['pending', 'approved'], to: 'rejected', needReason: true, label: 'reject' })));
router.post('/vendors/:id/suspend', MANAGE, wrap((req, res) => setVendorStatus(req, res, { from: ['approved'], to: 'suspended', needReason: true, label: 'suspend' })));
router.post('/vendors/:id/reactivate', MANAGE, wrap((req, res) => setVendorStatus(req, res, { from: ['suspended'], to: 'approved', label: 'reactivate' })));

router.post('/vendors/:id/request-info', MANAGE, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const message = String(req.body.message || '').trim().slice(0, 1000);
  if (!message) return res.status(422).json({ message: 'Write what additional information is needed' });
  const [r] = await pool.query("UPDATE vendors SET info_request=? WHERE id=? AND status='pending'", [message, id]);
  if (!r.affectedRows) return res.status(409).json({ message: 'Only pending applications can be sent an information request.' });
  await alog(req, { vendorId: id, action: 'vendor_info_requested', entityType: 'vendor', entityId: id, details: message });
  await U.notify(null, id, 'vendor_info_requested', 'More information needed', message);
  const [[nv]] = await pool.query('SELECT * FROM vendors WHERE id=?', [id]);
  res.json(vendorRow(nv));
}));

router.post('/vendors/:id/verify', MANAGE, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const [[v]] = await pool.query('SELECT id FROM vendors WHERE id=?', [id]);
  if (!v) return res.status(404).json({ message: 'Vendor not found' });
  const docs = !!req.body.docs_verified;
  await pool.query('UPDATE vendor_documents SET verified=?, verified_by=?, verified_at=IF(?,NOW(),NULL) WHERE vendor_id=?', [docs ? 1 : 0, req.admin.id, docs ? 1 : 0, id]);
  const sets = ['docs_verified=?']; const p = [docs ? 1 : 0];
  if (req.body.email_verified !== undefined) { sets.push('email_verified=?'); p.push(req.body.email_verified ? 1 : 0); }
  await pool.query(`UPDATE vendors SET ${sets.join(',')} WHERE id=?`, [...p, id]);
  await alog(req, { vendorId: id, action: docs ? 'documents_verified' : 'documents_unverified', entityType: 'vendor', entityId: id });
  const [[nv]] = await pool.query('SELECT * FROM vendors WHERE id=?', [id]);
  res.json(vendorRow(nv));
}));

router.put('/vendors/:id/permissions', MANAGE, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const [[v]] = await pool.query('SELECT permissions FROM vendors WHERE id=?', [id]);
  if (!v) return res.status(404).json({ message: 'Vendor not found' });
  const cur = U.parsePermissions(v.permissions); const b = req.body || {};
  const next = {
    can_submit: b.can_submit === undefined ? cur.can_submit : !!b.can_submit,
    can_upload_media: b.can_upload_media === undefined ? cur.can_upload_media : !!b.can_upload_media,
    can_upload_video: b.can_upload_video === undefined ? cur.can_upload_video : !!b.can_upload_video,
    max_storage_mb: b.max_storage_mb === undefined ? cur.max_storage_mb : Math.min(5000, Math.max(10, parseInt(b.max_storage_mb, 10) || cur.max_storage_mb)),
  };
  await pool.query('UPDATE vendors SET permissions=? WHERE id=?', [JSON.stringify(next), id]);
  await alog(req, { vendorId: id, action: 'permissions_changed', entityType: 'vendor', entityId: id, details: next });
  res.json(next);
}));

router.post('/vendors/:id/reset-link', MANAGE, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const [[v]] = await pool.query('SELECT id FROM vendors WHERE id=?', [id]);
  if (!v) return res.status(404).json({ message: 'Vendor not found' });
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('UPDATE vendors SET reset_token_hash=?, reset_expires=DATE_ADD(NOW(), INTERVAL 24 HOUR) WHERE id=?', [U.sha256(token), id]);
  await alog(req, { vendorId: id, action: 'reset_link_issued', entityType: 'vendor', entityId: id });
  res.json({ url: `${PORTAL_URL}/reset-password?token=${token}`, expires_in_hours: 24 });
}));

// ───────────────────────── vendor news (approval queue) ─────────────────────────
const ART_SELECT = `SELECT a.*, c.name_en AS category_name, n.view_count AS live_views, v.name AS vendor_name, v.vendor_code, v.status AS vendor_status, u.name AS editor_name
  FROM vendor_articles a JOIN vendors v ON v.id=a.vendor_id LEFT JOIN news_categories c ON c.id=a.category_id
  LEFT JOIN news_articles n ON n.id=a.published_article_id LEFT JOIN news_admin_users u ON u.id=a.assigned_editor_id`;

const adminShape = (r) => ({ ...shapeArticle(r), vendor_id: r.vendor_id, vendor_name: r.vendor_name, vendor_code: r.vendor_code, vendor_status: r.vendor_status, assigned_editor_id: r.assigned_editor_id, editor_name: r.editor_name });

router.get('/articles', REVIEW, wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 20, 100);
  const where = ["a.status<>'draft'"]; const p = [];
  const st = String(req.query.status || '');
  if (st === 'queue') where.push("a.status IN ('submitted','under_review')");
  else if (st) { where.push('a.status=?'); p.push(st); }
  if (req.query.vendor_id) { where.push('a.vendor_id=?'); p.push(parseInt(req.query.vendor_id, 10) || 0); }
  if (req.query.search) { const q = `%${String(req.query.search).slice(0, 100)}%`; where.push('(a.title LIKE ? OR v.name LIKE ?)'); p.push(q, q); }
  const w = 'WHERE ' + where.join(' AND ');
  const [rows] = await pool.query(`${ART_SELECT} ${w} ORDER BY (a.status IN ('submitted','under_review')) DESC, a.submitted_at ASC, a.id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM vendor_articles a JOIN vendors v ON v.id=a.vendor_id ${w}`, p);
  res.json({ items: rows.map((r) => { const s = adminShape(r); delete s.body; return s; }), total, page, limit });
}));

router.get('/articles/:id', REVIEW, wrap(async (req, res) => {
  const [[r]] = await pool.query(`${ART_SELECT} WHERE a.id=?`, [parseInt(req.params.id, 10) || 0]);
  if (!r || r.status === 'draft') return res.status(404).json({ message: 'Article not found' });
  const [hist] = await pool.query('SELECT from_status, to_status, actor_type, actor_name, note, created_at FROM vendor_article_history WHERE article_id=? ORDER BY id DESC LIMIT 200', [r.id]);
  const [revs] = await pool.query('SELECT id, revision_no, created_at FROM vendor_article_revisions WHERE article_id=? ORDER BY id DESC', [r.id]);
  res.json({ ...adminShape(r), history: hist, revisions: revs });
}));

router.get('/articles/:id/revisions/:revId', REVIEW, wrap(async (req, res) => {
  const [[r]] = await pool.query('SELECT * FROM vendor_article_revisions WHERE id=? AND article_id=?', [parseInt(req.params.revId, 10) || 0, parseInt(req.params.id, 10) || 0]);
  if (!r) return res.status(404).json({ message: 'Revision not found' });
  res.json({ ...r, snapshot: U.safeJson(r.snapshot, {}) });
}));

router.put('/articles/:id', REVIEW, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const [[cur]] = await pool.query('SELECT * FROM vendor_articles WHERE id=?', [id]);
  if (!cur) return res.status(404).json({ message: 'Article not found' });
  if (!['submitted', 'under_review', 'approved'].includes(cur.status)) return res.status(409).json({ message: 'Only submitted, under-review or approved articles can be edited by editors.' });
  const { out, errors } = await cleanArticle(cur.vendor_id, req.body || {});
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  const cols = Object.keys(out);
  if (!cols.length) return res.json({ message: 'No changes' });
  await pool.query(`UPDATE vendor_articles SET ${cols.map((c) => `${c}=?`).join(',')}, content_hash=? WHERE id=?`, [...cols.map((c) => out[c]), U.contentHash({ ...cur, ...out }), id]);
  await U.addHistory(null, id, cur.status, cur.status, 'admin', req.admin.id, adminName(req), 'Content edited by editor');
  await alog(req, { vendorId: cur.vendor_id, action: 'article_edited_by_editor', entityType: 'article', entityId: id });
  const [[r]] = await pool.query(`${ART_SELECT} WHERE a.id=?`, [id]);
  res.json(adminShape(r));
}));

// ---- publication helpers ----
function embedHtml(url) {
  try {
    const u = new URL(url); const host = u.hostname.replace(/^www\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'm.youtube.com') id = u.searchParams.get('v') || (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : null);
    if (id && /^[\w-]{6,20}$/.test(id)) return `<iframe src="https://www.youtube.com/embed/${id}" width="100%" height="420" frameborder="0" allowfullscreen loading="lazy"></iframe>`;
    if (host === 'vimeo.com' && /^\d+$/.test(u.pathname.slice(1))) return `<iframe src="https://player.vimeo.com/video/${u.pathname.slice(1)}" width="100%" height="420" frameborder="0" allowfullscreen loading="lazy"></iframe>`;
  } catch { /* fall through */ }
  return null;
}

function buildBodyHtml(a) {
  // The public page injects body as HTML after a \n\n→<p> transform, so the vendor text MUST be escaped.
  let body = U.esc(String(a.body || '').replace(/\r\n/g, '\n').trim());
  const extra = [];
  for (const g of U.safeJson(a.gallery, [])) if (/^https?:\/\//.test(g)) extra.push(`<img src="${U.esc(g)}" alt="${U.esc(a.title).slice(0, 120)}" loading="lazy" style="max-width:100%;border-radius:8px">`);
  if (a.video_url) {
    const e = embedHtml(a.video_url);
    if (e) extra.push(e); else if (/^https?:\/\//.test(a.video_url)) extra.push(`<a href="${U.esc(a.video_url)}" target="_blank" rel="noopener noreferrer">${U.esc(a.video_url)}</a>`);
  }
  return extra.length ? `${body}\n\n${extra.join('\n\n')}` : body;
}

async function uniqueNewsSlug(conn, base, excludeId) {
  let slug = base, i = 1;
  for (;;) {
    const [[row]] = await conn.query('SELECT id FROM news_articles WHERE slug=? AND id<>?', [slug, excludeId || 0]);
    if (!row) return slug;
    slug = `${base}-${i++}`;
  }
}

async function ensureAuthor(conn, v) {
  if (v.author_id) return v.author_id;
  const slug = await (async () => { let s = `vendor-${(v.vendor_code || v.id).toString().toLowerCase()}`, i = 1; for (;;) { const [[x]] = await conn.query('SELECT id FROM news_authors WHERE slug=?', [s]); if (!x) return s; s = `${s}-${i++}`; } })();
  const [r] = await conn.query('INSERT INTO news_authors (name, slug, email, bio, avatar, designation, is_active) VALUES (?,?,?,?,?,?,1)',
    [(v.organization || v.name).slice(0, 100), slug, null, null, v.logo || null, U.VENDOR_TYPE_LABELS[v.vendor_type] || null]);
  await conn.query('UPDATE vendors SET author_id=? WHERE id=?', [r.insertId, v.id]);
  return r.insertId;
}

async function saveTags(conn, articleId, tags) {
  await conn.query('DELETE FROM news_article_tags WHERE article_id=?', [articleId]);
  for (const name of tags) {
    const slug = U.slugify(name); if (!slug) continue;
    let [[tag]] = await conn.query('SELECT id FROM news_tags WHERE slug=?', [slug]);
    if (!tag) { await conn.query('INSERT IGNORE INTO news_tags (name, slug) VALUES (?,?)', [name.slice(0, 50), slug]); [[tag]] = await conn.query('SELECT id FROM news_tags WHERE slug=?', [slug]); }
    if (tag) await conn.query('INSERT IGNORE INTO news_article_tags (article_id, tag_id) VALUES (?,?)', [articleId, tag.id]);
  }
}

// Creates or UPDATES the public news_articles row for a vendor article. Must run inside a transaction holding the vendor_articles row lock.
async function writePublic(conn, a, v, adminId, publishAt) {
  const authorId = await ensureAuthor(conn, v);
  const bn = a.language === 'bn';
  const html = buildBodyHtml(a);
  const slug = a.slug || await uniqueNewsSlug(conn, U.slugify(a.title) || `article-${a.id}`, a.published_article_id);
  const credit = a.image_credit ? (a.image_caption ? `${a.image_credit} — ${a.image_caption}` : a.image_credit) : (a.image_caption || null);
  const f = {
    title_en: a.title, title_bn: bn ? a.title : null, summary_en: a.summary, summary_bn: bn ? a.summary : null,
    body_en: html, body_bn: bn ? html : null, featured_image: a.featured_image, image_credit: credit, category_id: a.category_id,
    author_id: authorId, source_credit: a.news_source, meta_title: a.seo_title || a.title, meta_description: a.seo_description || a.summary,
    meta_keywords: a.seo_keywords, updated_by: adminId,
  };
  let pubId = a.published_article_id;
  if (pubId) {
    const keys = Object.keys(f);
    await conn.query(`UPDATE news_articles SET ${keys.map((k) => `${k}=?`).join(',')}, status='published', publish_at=?, is_political=0 WHERE id=?`, [...keys.map((k) => f[k]), publishAt, pubId]);
  } else {
    const keys = Object.keys(f);
    const [r] = await conn.query(`INSERT INTO news_articles (${keys.join(',')}, slug, status, publish_at, is_political, created_by) VALUES (${keys.map(() => '?').join(',')}, ?, 'published', ?, 0, ?)`,
      [...keys.map((k) => f[k]), slug, publishAt, adminId]);
    pubId = r.insertId;
  }
  await saveTags(conn, pubId, U.safeJson(a.tags, []));
  return { pubId, slug };
}

const TRANSITIONS = {
  'start-review': { from: ['submitted'], to: 'under_review' },
  approve: { from: ['submitted', 'under_review'], to: 'approved' },
  reject: { from: ['submitted', 'under_review', 'approved'], to: 'rejected', need: 'reason' },
  revision: { from: ['submitted', 'under_review', 'approved'], to: 'revision_required', need: 'comments' },
  schedule: { from: ['approved', 'scheduled'], to: 'scheduled', need: 'scheduled_at' },
  publish: { from: ['approved', 'scheduled'], to: 'published' },
  unpublish: { from: ['published', 'scheduled'], to: 'approved' },
  archive: { from: ['published', 'approved', 'scheduled', 'rejected', 'revision_required'], to: 'archived' },
};

router.post('/articles/:id/:action', REVIEW, wrap(async (req, res) => {
  const t = TRANSITIONS[req.params.action];
  if (!t) return res.status(404).json({ message: 'Unknown action' });
  const id = parseInt(req.params.id, 10) || 0;
  const body = req.body || {};
  const note = String(body.reason || body.comments || body.note || '').trim().slice(0, 4000);
  if (t.need === 'reason' || t.need === 'comments') if (!note) return res.status(422).json({ message: t.need === 'reason' ? 'A rejection reason is required' : 'Revision comments are required' });
  let schedAt = null;
  if (t.need === 'scheduled_at') {
    schedAt = new Date(body.scheduled_at);
    if (isNaN(schedAt) || schedAt <= new Date()) return res.status(422).json({ message: 'Choose a future date and time for scheduled publication' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[a]] = await conn.query('SELECT * FROM vendor_articles WHERE id=? FOR UPDATE', [id]);          // row lock → no double publish
    if (!a || a.status === 'draft') { await conn.rollback(); return res.status(404).json({ message: 'Article not found' }); }
    if (!t.from.includes(a.status)) { await conn.rollback(); return res.status(409).json({ message: `Cannot ${req.params.action.replace('-', ' ')}: article is "${a.status.replace('_', ' ')}".` }); }
    const [[v]] = await conn.query('SELECT * FROM vendors WHERE id=? FOR UPDATE', [a.vendor_id]);
    const sets = ['status=?', 'reviewed_at=NOW()']; const p = [t.to];
    let msg = null; let pub = null;

    if (req.params.action === 'start-review') {
      const ed = parseInt(body.assign_editor_id, 10) || req.admin.id;
      sets.push('assigned_editor_id=?'); p.push(ed);
    }
    if (req.params.action === 'reject') { sets.push('review_note=?'); p.push(note); msg = ['Article rejected', `"${a.title}" was rejected: ${note}`]; }
    if (req.params.action === 'revision') { sets.push('review_note=?'); p.push(note); msg = ['Revision requested', `"${a.title}" needs changes: ${note}`]; }
    if (req.params.action === 'approve') { sets.push('review_note=?'); p.push(note || null); msg = ['Article approved', `"${a.title}" was approved and is awaiting publication.`]; }
    if (req.params.action === 'schedule' || req.params.action === 'publish') {
      if (v.status !== 'approved') { await conn.rollback(); return res.status(409).json({ message: `Vendor account is "${v.status}" — cannot publish its news.` }); }
      if (!a.category_id || (a.body || '').trim().length < 50 || !a.title.trim()) { await conn.rollback(); return res.status(422).json({ message: 'Article is incomplete (title, body and category are required).' }); }
      // MySQL rounds fractional seconds UP; a sub-second future publish_at would hide the article for a moment, so floor to the second.
      const at = req.params.action === 'schedule' ? schedAt : new Date(Math.floor(Date.now() / 1000) * 1000);
      pub = await writePublic(conn, a, v, req.admin.id, at);
      sets.push('published_article_id=?', 'slug=?'); p.push(pub.pubId, pub.slug);
      if (req.params.action === 'schedule') { sets.push('scheduled_at=?'); p.push(schedAt); msg = ['Publication scheduled', `"${a.title}" will go live on ${schedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC.`]; }
      else { sets.push('published_at=NOW()', 'scheduled_at=NULL'); msg = ['Article published', `"${a.title}" is now live on Sholok News.`]; }
    }
    if (req.params.action === 'unpublish' || req.params.action === 'archive') {
      if (a.published_article_id) await conn.query('UPDATE news_articles SET status=?, updated_by=? WHERE id=?', [req.params.action === 'archive' ? 'archived' : 'draft', req.admin.id, a.published_article_id]);
      if (req.params.action === 'unpublish') { sets.push('scheduled_at=NULL'); msg = ['Article unpublished', `"${a.title}" was taken offline by an editor.`]; }
    }
    const [r] = await conn.query(`UPDATE vendor_articles SET ${sets.join(',')} WHERE id=? AND status IN (${t.from.map(() => '?').join(',')})`, [...p, id, ...t.from]);
    if (!r.affectedRows) { await conn.rollback(); return res.status(409).json({ message: 'The article changed while you were reviewing it. Reload and retry.' }); }
    await U.addHistory(conn, id, a.status, t.to, 'admin', req.admin.id, adminName(req), note || (schedAt ? `Scheduled for ${schedAt.toISOString()}` : null));
    await U.logActivity(conn, { vendorId: a.vendor_id, actorType: 'admin', actorId: req.admin.id, actorName: adminName(req), action: `article_${req.params.action.replace('-', '_')}`, entityType: 'article', entityId: id, details: a.title, ip: U.clientIp(req) });
    if (msg) await U.notify(conn, a.vendor_id, `article_${t.to}`, msg[0], msg[1], '/my-news');
    await conn.commit();
    const [[nr]] = await pool.query(`${ART_SELECT} WHERE a.id=?`, [id]);
    res.json(adminShape(nr));
  } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
}));

// Flip scheduled → published once the time has come (public visibility itself is already time-gated by publish_at).
async function syncScheduled() {
  const [due] = await pool.query("SELECT id, vendor_id, title FROM vendor_articles WHERE status='scheduled' AND scheduled_at<=NOW() LIMIT 100");
  for (const a of due) {
    const [r] = await pool.query("UPDATE vendor_articles SET status='published', published_at=scheduled_at WHERE id=? AND status='scheduled'", [a.id]);
    if (r.affectedRows) {
      await U.addHistory(null, a.id, 'scheduled', 'published', 'system', null, 'scheduler', 'Scheduled publication time reached');
      await U.notify(null, a.vendor_id, 'article_published', 'Article published', `"${a.title}" is now live on Sholok News.`, '/my-news');
    }
  }
}
router.syncScheduled = syncScheduled;

// ───────────────────────── vendor media (moderation) / messages ─────────────────────────
router.get('/media', MANAGE, wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 30, 100);
  const where = []; const p = [];
  if (req.query.vendor_id) { where.push('m.vendor_id=?'); p.push(parseInt(req.query.vendor_id, 10) || 0); }
  if (req.query.search) { const q = `%${String(req.query.search).slice(0, 80)}%`; where.push('(m.original_name LIKE ? OR m.caption LIKE ?)'); p.push(q, q); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(`SELECT m.*, v.name vendor_name FROM vendor_media m JOIN vendors v ON v.id=m.vendor_id ${w} ORDER BY m.id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[t]] = await pool.query(`SELECT COUNT(*) total, COALESCE(SUM(m.size),0) bytes FROM vendor_media m ${w}`, p);
  res.json({ items: rows, total: Number(t.total), bytes: Number(t.bytes), page, limit });
}));

router.delete('/media/:id', MANAGE, wrap(async (req, res) => {
  const [[m]] = await pool.query('SELECT * FROM vendor_media WHERE id=?', [parseInt(req.params.id, 10) || 0]);
  if (!m) return res.status(404).json({ message: 'Media not found' });
  const [[live]] = await pool.query('SELECT COUNT(*) c FROM news_articles WHERE featured_image=?', [m.url]);
  const [[inUse]] = await pool.query("SELECT COUNT(*) c FROM vendor_articles WHERE status<>'archived' AND (featured_image=? OR gallery LIKE ?)", [m.url, `%${m.url}%`]);
  if (Number(live.c) || Number(inUse.c)) return res.status(409).json({ message: 'This file is used by an article and cannot be deleted.' });
  await pool.query('DELETE FROM vendor_media WHERE id=?', [m.id]);
  UP.removeVendorFile(m.vendor_id, m.filename);
  await alog(req, { vendorId: m.vendor_id, action: 'media_deleted_by_admin', entityType: 'media', entityId: m.id });
  res.json({ message: 'Deleted' });
}));

router.get('/messages', REVIEW, wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.id, m.vendor_id, v.name vendor_name, m.thread_id, m.sender, m.sender_name, m.subject, m.body, m.is_read, m.created_at
     FROM vendor_messages m JOIN vendors v ON v.id=m.vendor_id ORDER BY m.id DESC LIMIT 300`);
  const threads = new Map();
  for (const m of rows.reverse()) {
    const key = m.thread_id || m.id;
    if (!threads.has(key)) threads.set(key, { id: key, vendor_id: m.vendor_id, vendor_name: m.vendor_name, subject: null, unread: 0, messages: [] });
    const t = threads.get(key); if (m.subject && !t.subject) t.subject = m.subject;
    if (m.sender === 'vendor' && !m.is_read) t.unread++;
    t.messages.push(m);
  }
  res.json([...threads.values()].reverse());
}));

router.post('/messages/:threadId/reply', REVIEW, wrap(async (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 5000);
  if (!body) return res.status(422).json({ message: 'Reply cannot be empty' });
  const tid = parseInt(req.params.threadId, 10) || 0;
  const [[t]] = await pool.query('SELECT id, vendor_id FROM vendor_messages WHERE id=? AND thread_id IS NULL', [tid]);
  if (!t) return res.status(404).json({ message: 'Conversation not found' });
  await pool.query('INSERT INTO vendor_messages (vendor_id, thread_id, sender, sender_name, body, is_read) VALUES (?,?,?,?,?,0)', [t.vendor_id, tid, 'admin', adminName(req), body]);
  await pool.query("UPDATE vendor_messages SET is_read=1 WHERE (id=? OR thread_id=?) AND sender='vendor'", [tid, tid]);
  await U.notify(null, t.vendor_id, 'message', 'New reply from support', body.slice(0, 120), '/messages');
  res.status(201).json({ message: 'Sent' });
}));

module.exports = router;

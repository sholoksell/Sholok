// Vendor-facing API (dedicated Vendor Portal). Mounted at /vendor.
// Every protected route derives the vendor from the verified token (req.vendor) — client-supplied vendor ids are never trusted.
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const pool = require('../db');
const rateLimit = require('../middleware/rateLimit');
const { vendorAuth, signVendorToken, STATUS_MSG } = require('../middleware/vendorAuth');
const U = require('../lib/vendorUtil');
const UP = require('../lib/vendorUpload');

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-sholok', 10);

const limRegister = rateLimit({ name: 'v-reg', windowMs: 60 * 60 * 1000, max: 8, message: 'Too many registration attempts. Please try again later.' });
const limLogin = rateLimit({ name: 'v-login', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login attempts. Please wait a few minutes.' });
const limForgot = rateLimit({ name: 'v-forgot', windowMs: 60 * 60 * 1000, max: 6, message: 'Too many reset requests. Please try again later.' });
const limUpload = rateLimit({ name: 'v-upload', windowMs: 60 * 60 * 1000, max: 120, keyFn: (r) => 'v' + (r.vendor && r.vendor.id), message: 'Upload limit reached. Please try again later.' });
const limWrite = rateLimit({ name: 'v-write', windowMs: 60 * 1000, max: 90, keyFn: (r) => 'v' + (r.vendor && r.vendor.id) });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ts = (d) => (d ? new Date(d).toISOString() : null);

function publicVendor(v) {
  return {
    id: v.id, vendor_code: v.vendor_code, name: v.name, contact_person: v.contact_person, email: v.email, mobile: v.mobile,
    organization: v.organization, vendor_type: v.vendor_type, vendor_type_label: U.VENDOR_TYPE_LABELS[v.vendor_type],
    country: v.country, division: v.division, district: v.district, upazila: v.upazila, address: v.address, website: v.website,
    logo: v.logo, status: v.status, email_verified: !!v.email_verified, docs_verified: !!v.docs_verified,
    permissions: U.parsePermissions(v.permissions), created_at: ts(v.created_at), last_login: ts(v.last_login),
  };
}

// ───────────────────────── public: meta / register / login / reset ─────────────────────────
router.get('/meta', wrap(async (req, res) => {
  const [cats] = await pool.query('SELECT id, name_en, name_bn, slug FROM news_categories WHERE is_active=1 ORDER BY sort_order ASC, id ASC');
  res.json({
    vendor_types: U.VENDOR_TYPES.map((v) => ({ value: v, label: U.VENDOR_TYPE_LABELS[v] })),
    categories: cats,
    divisions: ['Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Barishal', 'Sylhet', 'Rangpur', 'Mymensingh'],
  });
}));

const regUpload = UP.memUpload(UP.DOC_MAX, 2).fields([{ name: 'logo', maxCount: 1 }, { name: 'document', maxCount: 1 }]);

router.post('/auth/register', limRegister, wrap(async (req, res) => {
  try { await UP.runMulter(regUpload, req, res); }
  catch (err) { const m = UP.multerMessage(err, 5); return res.status(m.status).json({ message: m.message }); }
  const b = req.body || {};
  const str = (k, max) => String(b[k] == null ? '' : b[k]).trim().slice(0, max);
  const errors = {};
  const name = str('name', 150), contact = str('contact_person', 150), org = str('organization', 200);
  const email = str('email', 255).toLowerCase();
  const mobile = U.normalizeMobile(b.mobile);
  const type = str('vendor_type', 40);
  if (name.length < 2) errors.name = 'Vendor name is required';
  if (!contact) errors.contact_person = 'Contact person is required';
  if (!U.isEmail(email)) errors.email = 'Enter a valid email address';
  if (!mobile) errors.mobile = 'Enter a valid Bangladeshi mobile number (e.g. 01712345678)';
  if (!U.VENDOR_TYPES.includes(type)) errors.vendor_type = 'Select a vendor type';
  if (!str('country', 80)) errors.country = 'Country is required';
  if (!str('address', 1000)) errors.address = 'Full address is required';
  const website = str('website', 500);
  if (website && !U.isHttpUrl(website)) errors.website = 'Website / social link must start with http:// or https://';
  const pwErr = U.validatePassword(b.password); if (pwErr) errors.password = pwErr;
  if (b.confirm_password !== undefined && b.confirm_password !== b.password) errors.confirm_password = 'Passwords do not match';
  const doc = req.files && req.files.document && req.files.document[0];
  if (!doc) errors.document = 'Upload your NID / organization verification document';
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });

  // pre-check uniqueness (the UNIQUE keys remain the real guarantee)
  const [[dup]] = await pool.query('SELECT email, mobile FROM vendors WHERE email=? OR mobile=? LIMIT 1', [email, mobile]);
  if (dup) return res.status(409).json({ message: dup.email === email ? 'An account with this email already exists' : 'An account with this mobile number already exists', errors: { [dup.email === email ? 'email' : 'mobile']: 'Already registered' } });

  const hash = await bcrypt.hash(b.password, 10);
  const conn = await pool.getConnection();
  const written = [];
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      `INSERT INTO vendors (name, contact_person, email, mobile, organization, vendor_type, country, division, district, upazila, address, website, password_hash, status, permissions)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending', ?)`,
      [name, contact, email, mobile, org || null, type, str('country', 80), str('division', 80) || null, str('district', 80) || null, str('upazila', 80) || null,
       str('address', 1000), website || null, hash, JSON.stringify(U.DEFAULT_PERMISSIONS)]);
    const id = r.insertId;
    await conn.query("UPDATE vendors SET vendor_code=CONCAT('SV', LPAD(id,5,'0')) WHERE id=?", [id]);
    const saved = UP.saveVendorDocument(id, doc.buffer);
    written.push(['doc', id, saved.filename]);
    await conn.query('INSERT INTO vendor_documents (vendor_id, doc_type, file_name, original_name, mime_type, size) VALUES (?,?,?,?,?,?)',
      [id, 'verification', saved.filename, String(doc.originalname || '').slice(0, 255), saved.mime, saved.size]);
    const logo = req.files.logo && req.files.logo[0];
    if (logo) {
      const img = await UP.saveVendorImage(id, logo.buffer, 'logo');
      written.push(['img', id, img.filename]);
      await conn.query('UPDATE vendors SET logo=? WHERE id=?', [img.url, id]);
    }
    await U.logActivity(conn, { vendorId: id, actorType: 'vendor', actorId: id, actorName: name, action: 'vendor_registered', entityType: 'vendor', entityId: id, ip: U.clientIp(req) });
    await conn.commit();
    res.status(201).json({ message: 'Application submitted. You can log in after an administrator approves your account.', status: 'pending' });
  } catch (e) {
    await conn.rollback().catch(() => {});
    for (const [k, id, f] of written) { if (k === 'img') UP.removeVendorFile(id, f); else { try { fs.unlinkSync(UP.privateDocPath(id, f)); } catch { /* ignore */ } } }
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'An account with this email or mobile number already exists' });
    if (e.status) return res.status(e.status).json({ message: e.message });
    throw e;
  } finally { conn.release(); }
}));

router.post('/auth/login', limLogin, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });
  const [[v]] = await pool.query('SELECT * FROM vendors WHERE email=?', [email]);
  if (v && v.locked_until && new Date(v.locked_until) > new Date()) {
    return res.status(429).json({ message: 'Too many failed attempts. Your account is locked for a few minutes — please try again later.' });
  }
  const ok = await bcrypt.compare(password, v ? v.password_hash : DUMMY_HASH);
  if (!v || !ok) {
    if (v) {
      const fails = v.failed_logins + 1;
      if (fails >= 5) await pool.query('UPDATE vendors SET failed_logins=0, locked_until=DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id=?', [v.id]);
      else await pool.query('UPDATE vendors SET failed_logins=? WHERE id=?', [fails, v.id]);
      await U.logActivity(null, { vendorId: v.id, actorType: 'vendor', actorId: v.id, actorName: v.name, action: 'login_failed', ip: U.clientIp(req) });
    }
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (v.status !== 'approved') {
    return res.status(403).json({
      code: 'VENDOR_' + v.status.toUpperCase(), status: v.status, message: STATUS_MSG[v.status],
      reason: v.status === 'rejected' ? v.rejection_reason : v.status === 'suspended' ? v.suspension_reason : v.status === 'pending' ? v.info_request : null,
    });
  }
  await pool.query('UPDATE vendors SET failed_logins=0, locked_until=NULL, last_login=NOW() WHERE id=?', [v.id]);
  await U.logActivity(null, { vendorId: v.id, actorType: 'vendor', actorId: v.id, actorName: v.name, action: 'login', ip: U.clientIp(req) });
  res.json({ token: signVendorToken(v), vendor: publicVendor(v) });
}));

router.post('/auth/forgot-password', limForgot, wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const generic = { message: 'If an account exists for that email, a password reset request has been recorded. Our team will send you a secure reset link.' };
  if (!U.isEmail(email)) return res.json(generic);
  const [[v]] = await pool.query('SELECT id, name FROM vendors WHERE email=?', [email]);
  if (v) {
    const token = crypto.randomBytes(32).toString('hex');
    await pool.query('UPDATE vendors SET reset_token_hash=?, reset_expires=DATE_ADD(NOW(), INTERVAL 24 HOUR) WHERE id=?', [U.sha256(token), v.id]);
    await U.logActivity(null, { vendorId: v.id, actorType: 'vendor', actorId: v.id, actorName: v.name, action: 'password_reset_requested', ip: U.clientIp(req) });
    // No outbound mail server is configured: the token is NOT returned here. Admin issues a reset link from the vendor admin.
  }
  res.json(generic);
}));

router.post('/auth/reset-password', limForgot, wrap(async (req, res) => {
  const token = String(req.body.token || '');
  const pwErr = U.validatePassword(req.body.password);
  if (pwErr) return res.status(422).json({ message: pwErr });
  if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ message: 'Invalid or expired reset link' });
  const [r] = await pool.query(
    'UPDATE vendors SET password_hash=?, reset_token_hash=NULL, reset_expires=NULL, token_version=token_version+1, failed_logins=0, locked_until=NULL WHERE reset_token_hash=? AND reset_expires > NOW()',
    [await bcrypt.hash(req.body.password, 10), U.sha256(token)]);
  if (!r.affectedRows) return res.status(400).json({ message: 'Invalid or expired reset link' });
  res.json({ message: 'Password updated. You can now log in.' });
}));

// ───────────────────────── protected ─────────────────────────
router.use(vendorAuth);
router.use((req, res, next) => (req.method === 'GET' ? next() : limWrite(req, res, next)));

router.get('/me', (req, res) => res.json(publicVendor(req.vendor)));

router.put('/me', wrap(async (req, res) => {
  const b = req.body || {};
  const str = (k, max) => String(b[k] == null ? '' : b[k]).trim().slice(0, max);
  const errors = {};
  const name = str('name', 150), contact = str('contact_person', 150);
  if (name.length < 2) errors.name = 'Name is required';
  let mobile = req.vendor.mobile;
  if (b.mobile && U.normalizeMobile(b.mobile) !== req.vendor.mobile) {
    mobile = U.normalizeMobile(b.mobile);
    if (!mobile) errors.mobile = 'Enter a valid mobile number';
  }
  const website = str('website', 500);
  if (website && !U.isHttpUrl(website)) errors.website = 'Website must start with http:// or https://';
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  try {
    await pool.query(
      'UPDATE vendors SET name=?, contact_person=?, mobile=?, organization=?, country=?, division=?, district=?, upazila=?, address=?, website=? WHERE id=?',
      [name, contact || null, mobile, str('organization', 200) || null, str('country', 80) || null, str('division', 80) || null, str('district', 80) || null, str('upazila', 80) || null, str('address', 1000) || null, website || null, req.vendor.id]);
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That mobile number is already registered', errors: { mobile: 'Already registered' } }); throw e; }
  await U.logActivity(null, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: name, action: 'profile_updated', ip: U.clientIp(req) });
  const [[v]] = await pool.query('SELECT * FROM vendors WHERE id=?', [req.vendor.id]);
  res.json(publicVendor(v));
}));

router.post('/me/logo', limUpload, wrap(async (req, res) => {
  const mw = UP.memUpload(UP.IMG_MAX, 1).single('file');
  try { await UP.runMulter(mw, req, res); } catch (err) { const m = UP.multerMessage(err, 8); return res.status(m.status).json({ message: m.message }); }
  if (!req.file) return res.status(400).json({ message: 'Choose an image' });
  try {
    const img = await UP.saveVendorImage(req.vendor.id, req.file.buffer, 'logo');
    await pool.query('UPDATE vendors SET logo=? WHERE id=?', [img.url, req.vendor.id]);
    res.json({ logo: img.url });
  } catch (e) { if (e.status) return res.status(e.status).json({ message: e.message }); throw e; }
}));

router.put('/me/password', wrap(async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!(await bcrypt.compare(String(current_password || ''), req.vendor.password_hash))) return res.status(401).json({ message: 'Current password is incorrect' });
  const pwErr = U.validatePassword(new_password); if (pwErr) return res.status(422).json({ message: pwErr });
  await pool.query('UPDATE vendors SET password_hash=?, token_version=token_version+1 WHERE id=?', [await bcrypt.hash(new_password, 10), req.vendor.id]);
  await U.logActivity(null, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: req.vendor.name, action: 'password_changed', ip: U.clientIp(req) });
  const [[v]] = await pool.query('SELECT * FROM vendors WHERE id=?', [req.vendor.id]);
  res.json({ message: 'Password changed', token: signVendorToken(v) });
}));

// ───────────────────────── articles ─────────────────────────
const EDITABLE = ['draft', 'revision_required', 'rejected'];       // content can be changed in these states
const SUBMITTABLE = ['draft', 'revision_required', 'rejected'];

function shapeArticle(r) {
  if (!r) return r;
  return {
    id: r.id, title: r.title, subtitle: r.subtitle, summary: r.summary, body: r.body, language: r.language,
    category_id: r.category_id, category_name: r.category_name || null, subcategory: r.subcategory,
    tags: U.safeJson(r.tags, []), featured_image: r.featured_image, gallery: U.safeJson(r.gallery, []), video_url: r.video_url,
    image_caption: r.image_caption, image_credit: r.image_credit, news_source: r.news_source, reporter_name: r.reporter_name, location: r.location,
    seo_title: r.seo_title, seo_description: r.seo_description, seo_keywords: r.seo_keywords,
    status: r.status, revision_no: r.revision_no, review_note: r.review_note, slug: r.slug,
    has_live_version: !!r.published_article_id, live_article_id: r.published_article_id || null, live_views: r.live_views == null ? null : Number(r.live_views),
    scheduled_at: ts(r.scheduled_at), submitted_at: ts(r.submitted_at), reviewed_at: ts(r.reviewed_at), published_at: ts(r.published_at),
    created_at: ts(r.created_at), updated_at: ts(r.updated_at),
    public_url: r.status === 'published' && r.slug ? `/news/article/${r.slug}` : null,
  };
}

const ART_SELECT = `SELECT a.*, c.name_en AS category_name, n.view_count AS live_views
  FROM vendor_articles a LEFT JOIN news_categories c ON c.id=a.category_id LEFT JOIN news_articles n ON n.id=a.published_article_id`;

async function ownMediaUrl(vendorId, url) {
  if (!url) return null;
  const [[m]] = await pool.query('SELECT id FROM vendor_media WHERE vendor_id=? AND url=? LIMIT 1', [vendorId, url]);
  return m ? url : false;
}

async function cleanArticle(vendorId, b, { partial = false } = {}) {
  const errors = {}; const out = {};
  const has = (k) => b[k] !== undefined;
  const str = (k, max) => String(b[k] == null ? '' : b[k]).trim().slice(0, max);
  if (has('title')) out.title = str('title', 500);
  if (has('subtitle')) out.subtitle = str('subtitle', 500) || null;
  if (has('summary')) out.summary = str('summary', 2000) || null;
  if (has('body')) { out.body = String(b.body == null ? '' : b.body).slice(0, 300000); }
  if (has('language')) { if (!['en', 'bn'].includes(b.language)) errors.language = 'Invalid language'; else out.language = b.language; }
  if (has('category_id')) {
    if (b.category_id === '' || b.category_id == null) out.category_id = null;
    else {
      const [[c]] = await pool.query('SELECT id FROM news_categories WHERE id=? AND is_active=1', [parseInt(b.category_id, 10) || 0]);
      if (!c) errors.category_id = 'Invalid category'; else out.category_id = c.id;
    }
  }
  if (has('subcategory')) out.subcategory = str('subcategory', 120) || null;
  if (has('tags')) {
    const t = (Array.isArray(b.tags) ? b.tags : []).map((x) => String(x).trim().slice(0, 50)).filter(Boolean);
    out.tags = JSON.stringify([...new Set(t)].slice(0, 10));
  }
  if (has('featured_image')) {
    const u = b.featured_image ? await ownMediaUrl(vendorId, String(b.featured_image)) : null;
    if (u === false) errors.featured_image = 'Featured image must be one of your uploaded images'; else out.featured_image = u;
  }
  if (has('gallery')) {
    const g = [];
    for (const x of (Array.isArray(b.gallery) ? b.gallery : []).slice(0, 12)) {
      const u = await ownMediaUrl(vendorId, String(x));
      if (u === false) { errors.gallery = 'Gallery images must be your own uploaded images'; break; }
      if (u) g.push(u);
    }
    if (!errors.gallery) out.gallery = JSON.stringify(g);
  }
  if (has('video_url')) {
    const v = str('video_url', 500);
    if (v && !U.isHttpUrl(v)) errors.video_url = 'Video URL must start with http:// or https://'; else out.video_url = v || null;
  }
  for (const [k, max] of [['image_caption', 500], ['image_credit', 255], ['news_source', 255], ['reporter_name', 150], ['location', 255], ['seo_title', 255], ['seo_description', 1000], ['seo_keywords', 1000]]) {
    if (has(k)) out[k] = str(k, max) || null;
  }
  return { out, errors };
}

router.get('/articles', wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 15, 50);
  const where = ['a.vendor_id=?']; const p = [req.vendor.id];
  const st = String(req.query.status || '');
  if (st === 'pending') where.push("a.status IN ('submitted','under_review','approved','scheduled')");
  else if (st) { where.push('a.status=?'); p.push(st); }
  if (req.query.search) { where.push('(a.title LIKE ? OR a.summary LIKE ?)'); p.push(`%${String(req.query.search).slice(0, 100)}%`, `%${String(req.query.search).slice(0, 100)}%`); }
  const w = 'WHERE ' + where.join(' AND ');
  const [rows] = await pool.query(`${ART_SELECT} ${w} ORDER BY a.updated_at DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM vendor_articles a ${w}`, p);
  res.json({ items: rows.map((r) => { const s = shapeArticle(r); delete s.body; return s; }), total, page, limit });
}));

async function getOwn(req, id) {
  const [[r]] = await pool.query(`${ART_SELECT} WHERE a.id=? AND a.vendor_id=?`, [parseInt(id, 10) || 0, req.vendor.id]);
  return r || null;
}

router.get('/articles/:id', wrap(async (req, res) => {
  const r = await getOwn(req, req.params.id);
  if (!r) return res.status(404).json({ message: 'Article not found' });
  const [hist] = await pool.query('SELECT from_status, to_status, actor_type, actor_name, note, created_at FROM vendor_article_history WHERE article_id=? ORDER BY id DESC LIMIT 100', [r.id]);
  res.json({ ...shapeArticle(r), history: hist });
}));

router.post('/articles', wrap(async (req, res) => {
  const { out, errors } = await cleanArticle(req.vendor.id, req.body || {});
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  if (!out.title) out.title = 'Untitled draft';
  const cols = Object.keys(out);
  const [r] = await pool.query(`INSERT INTO vendor_articles (vendor_id, status, ${cols.join(',')}) VALUES (?, 'draft', ${cols.map(() => '?').join(',')})`, [req.vendor.id, ...cols.map((c) => out[c])]);
  await U.addHistory(null, r.insertId, null, 'draft', 'vendor', req.vendor.id, req.vendor.name, 'Draft created');
  await U.logActivity(null, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: req.vendor.name, action: 'article_created', entityType: 'article', entityId: r.insertId, ip: U.clientIp(req) });
  res.status(201).json(shapeArticle(await getOwn(req, r.insertId)));
}));

router.put('/articles/:id', wrap(async (req, res) => {
  const cur = await getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ message: 'Article not found' });
  // A published article may be revised: the live version stays public until the revision is approved again.
  const canEdit = EDITABLE.includes(cur.status) || cur.status === 'published';
  if (!canEdit) return res.status(409).json({ message: `This article is "${cur.status.replace('_', ' ')}" and cannot be edited right now.` });
  const { out, errors } = await cleanArticle(req.vendor.id, req.body || {});
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  if (out.title === '') out.title = cur.title || 'Untitled draft';
  const cols = Object.keys(out);
  let newStatus = cur.status;
  if (cur.status === 'published') newStatus = 'draft';
  if (cols.length || newStatus !== cur.status) {
    const sets = [...cols.map((c) => `${c}=?`), 'status=?'];
    const [r] = await pool.query(`UPDATE vendor_articles SET ${sets.join(',')} WHERE id=? AND vendor_id=? AND status=?`, [...cols.map((c) => out[c]), newStatus, cur.id, req.vendor.id, cur.status]);
    if (!r.affectedRows) return res.status(409).json({ message: 'The article changed while you were editing. Please reload.' });
    if (newStatus !== cur.status) await U.addHistory(null, cur.id, cur.status, newStatus, 'vendor', req.vendor.id, req.vendor.name, 'Revision started on a published article (live version stays public until approved)');
  }
  res.json(shapeArticle(await getOwn(req, cur.id)));
}));

router.delete('/articles/:id', wrap(async (req, res) => {
  const cur = await getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ message: 'Article not found' });
  if (cur.status !== 'draft' || cur.published_article_id) return res.status(409).json({ message: 'Only drafts that were never published can be deleted.' });
  const [r] = await pool.query("DELETE FROM vendor_articles WHERE id=? AND vendor_id=? AND status='draft' AND published_article_id IS NULL", [cur.id, req.vendor.id]);
  if (!r.affectedRows) return res.status(409).json({ message: 'Could not delete this article.' });
  await U.logActivity(null, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: req.vendor.name, action: 'article_deleted', entityType: 'article', entityId: cur.id, details: cur.title, ip: U.clientIp(req) });
  res.json({ message: 'Draft deleted' });
}));

router.post('/articles/:id/submit', wrap(async (req, res) => {
  const perms = U.parsePermissions(req.vendor.permissions);
  if (!perms.can_submit) return res.status(403).json({ message: 'Your account is not permitted to submit news. Contact support.' });
  const cur = await getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ message: 'Article not found' });
  if (!SUBMITTABLE.includes(cur.status)) return res.status(409).json({ message: `This article is already "${cur.status.replace('_', ' ')}".` });
  const errors = {};
  if ((cur.title || '').trim().length < 10 || cur.title === 'Untitled draft') errors.title = 'Title must be at least 10 characters';
  if (!(cur.summary || '').trim()) errors.summary = 'Short description is required';
  if ((cur.body || '').trim().length < 50) errors.body = 'Full content must be at least 50 characters';
  if (!cur.category_id) errors.category_id = 'Select a category';
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Complete the required fields before submitting', errors });

  const hash = U.contentHash(cur);
  const [[dupV]] = await pool.query("SELECT id, vendor_id FROM vendor_articles WHERE content_hash=? AND id<>? AND status<>'archived' LIMIT 1", [hash, cur.id]);
  if (dupV) return res.status(409).json({ message: 'A very similar article has already been submitted. Please make your article original before submitting.', code: 'DUPLICATE' });
  const [[dupN]] = await pool.query('SELECT id FROM news_articles WHERE LOWER(title_en)=LOWER(?) AND id<>? LIMIT 1', [cur.title, cur.published_article_id || 0]);
  if (dupN) return res.status(409).json({ message: 'An article with the same title already exists on Sholok News. Please change the headline.', code: 'DUPLICATE' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Conditional update guards against double submission / concurrent state changes.
    const [r] = await conn.query(
      `UPDATE vendor_articles SET status='submitted', content_hash=?, submitted_at=NOW(), review_note=NULL, revision_no=revision_no+1
       WHERE id=? AND vendor_id=? AND status IN ('draft','revision_required','rejected')`, [hash, cur.id, req.vendor.id]);
    if (!r.affectedRows) { await conn.rollback(); return res.status(409).json({ message: 'This article was already submitted.' }); }
    const [[fresh]] = await conn.query('SELECT * FROM vendor_articles WHERE id=?', [cur.id]);
    await conn.query('INSERT INTO vendor_article_revisions (article_id, revision_no, snapshot) VALUES (?,?,?)', [cur.id, fresh.revision_no, JSON.stringify(shapeArticle(fresh))]);
    await U.addHistory(conn, cur.id, cur.status, 'submitted', 'vendor', req.vendor.id, req.vendor.name, cur.published_article_id ? 'Revision of a published article submitted for review' : 'Submitted for editorial approval');
    await U.logActivity(conn, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: req.vendor.name, action: 'article_submitted', entityType: 'article', entityId: cur.id, details: cur.title, ip: U.clientIp(req) });
    await U.notify(conn, req.vendor.id, 'submission', 'Submitted for review', `"${cur.title}" is now in the editorial queue.`, `/my-news`);
    await conn.commit();
  } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
  res.json(shapeArticle(await getOwn(req, cur.id)));
}));

router.get('/articles/:id/history', wrap(async (req, res) => {
  const cur = await getOwn(req, req.params.id);
  if (!cur) return res.status(404).json({ message: 'Article not found' });
  const [rows] = await pool.query('SELECT from_status, to_status, actor_type, actor_name, note, created_at FROM vendor_article_history WHERE article_id=? ORDER BY id DESC LIMIT 200', [cur.id]);
  res.json(rows);
}));

// ───────────────────────── dashboard / analytics ─────────────────────────
router.get('/dashboard', wrap(async (req, res) => {
  const id = req.vendor.id;
  const [byStatus] = await pool.query('SELECT status, COUNT(*) c FROM vendor_articles WHERE vendor_id=? GROUP BY status', [id]);
  const s = Object.fromEntries(byStatus.map((r) => [r.status, Number(r.c)]));
  const total = byStatus.reduce((a, r) => a + Number(r.c), 0);
  const [[views]] = await pool.query('SELECT COALESCE(SUM(n.view_count),0) v FROM vendor_articles a JOIN news_articles n ON n.id=a.published_article_id WHERE a.vendor_id=?', [id]);
  const [recent] = await pool.query(`${ART_SELECT} WHERE a.vendor_id=? ORDER BY a.updated_at DESC LIMIT 6`, [id]);
  const [[unread]] = await pool.query('SELECT COUNT(*) c FROM vendor_notifications WHERE vendor_id=? AND is_read=0', [id]);
  res.json({
    stats: {
      total_submitted: total - (s.draft || 0), published: s.published || 0, pending: (s.submitted || 0) + (s.under_review || 0) + (s.approved || 0) + (s.scheduled || 0),
      rejected: s.rejected || 0, drafts: s.draft || 0, revision_required: s.revision_required || 0, total_views: Number(views.v),
      total_comments: null, total_shares: null,   // the public site has no comments/share tracking yet
    },
    by_status: s, unread_notifications: Number(unread.c),
    recent: recent.map((r) => { const x = shapeArticle(r); delete x.body; return x; }),
  });
}));

router.get('/analytics', wrap(async (req, res) => {
  const id = req.vendor.id;
  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(created_at,'%Y-%m') m, COUNT(*) created, SUM(status='published') published FROM vendor_articles
     WHERE vendor_id=? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) GROUP BY m ORDER BY m`, [id]);
  const [cats] = await pool.query(
    `SELECT COALESCE(c.name_en,'Uncategorised') name, COUNT(*) value FROM vendor_articles a LEFT JOIN news_categories c ON c.id=a.category_id WHERE a.vendor_id=? GROUP BY name ORDER BY value DESC LIMIT 8`, [id]);
  const [top] = await pool.query(
    `SELECT a.id, a.title, a.slug, n.view_count views, n.publish_at FROM vendor_articles a JOIN news_articles n ON n.id=a.published_article_id
     WHERE a.vendor_id=? ORDER BY n.view_count DESC LIMIT 10`, [id]);
  const [[t]] = await pool.query(
    `SELECT COUNT(*) total, SUM(status='published') published, SUM(status='rejected') rejected FROM vendor_articles WHERE vendor_id=? AND status NOT IN ('draft')`, [id]);
  res.json({
    monthly: monthly.map((r) => ({ month: r.m, created: Number(r.created), published: Number(r.published) })),
    categories: cats.map((r) => ({ name: r.name, value: Number(r.value) })),
    top_articles: top.map((r) => ({ ...r, views: Number(r.views) })),
    approval_rate: t.total ? Math.round((Number(t.published || 0) / Number(t.total)) * 100) : null,
    comments_tracked: false, shares_tracked: false,
  });
}));

// ───────────────────────── media library ─────────────────────────
router.get('/media', wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 24, 60);
  const where = ['vendor_id=?']; const p = [req.vendor.id];
  if (req.query.kind === 'image' || req.query.kind === 'video') { where.push('kind=?'); p.push(req.query.kind); }
  if (req.query.search) { const q = `%${String(req.query.search).slice(0, 80)}%`; where.push('(original_name LIKE ? OR caption LIKE ? OR alt_text LIKE ?)'); p.push(q, q, q); }
  const w = 'WHERE ' + where.join(' AND ');
  const [rows] = await pool.query(`SELECT * FROM vendor_media ${w} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...p, limit, offset]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM vendor_media ${w}`, p);
  const [[u]] = await pool.query('SELECT COALESCE(SUM(size),0) used FROM vendor_media WHERE vendor_id=?', [req.vendor.id]);
  const perms = U.parsePermissions(req.vendor.permissions);
  res.json({ items: rows, total, page, limit, storage: { used_bytes: Number(u.used), limit_bytes: perms.max_storage_mb * 1024 * 1024 } });
}));

router.post('/media', limUpload, wrap(async (req, res) => {
  const perms = U.parsePermissions(req.vendor.permissions);
  if (!perms.can_upload_media) return res.status(403).json({ message: 'Media upload is disabled for your account.' });
  const mw = UP.memUpload(UP.VIDEO_MAX, 1).single('file');
  try { await UP.runMulter(mw, req, res); } catch (err) { const m = UP.multerMessage(err, Math.round(UP.VIDEO_MAX / 1048576)); return res.status(m.status).json({ message: m.message }); }
  const f = req.file;
  if (!f || !f.size) return res.status(400).json({ message: 'No file received' });
  const isVideo = /^video\//.test(f.mimetype);
  if (isVideo && !perms.can_upload_video) return res.status(403).json({ message: 'Video upload is not enabled for your account. You can add a video URL instead.' });
  if (!isVideo && f.size > UP.IMG_MAX) return res.status(413).json({ message: 'Image is too large (max 8 MB).' });
  const [[u]] = await pool.query('SELECT COALESCE(SUM(size),0) used FROM vendor_media WHERE vendor_id=?', [req.vendor.id]);
  if (Number(u.used) + f.size > perms.max_storage_mb * 1024 * 1024) return res.status(413).json({ message: `Storage limit reached (${perms.max_storage_mb} MB).` });
  let saved;
  try { saved = isVideo ? UP.saveVendorVideo(req.vendor.id, f.buffer) : await UP.saveVendorImage(req.vendor.id, f.buffer, 'img'); }
  catch (e) { if (e.status) return res.status(e.status).json({ message: e.message }); throw e; }
  const [[exist]] = await pool.query('SELECT * FROM vendor_media WHERE vendor_id=? AND url=?', [req.vendor.id, saved.url]);
  if (exist) return res.status(200).json({ ...exist, reused: true });
  const [r] = await pool.query(
    'INSERT INTO vendor_media (vendor_id, kind, filename, url, original_name, mime_type, size, width, height, caption, alt_text) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    [req.vendor.id, saved.kind, saved.filename, saved.url, String(f.originalname || '').slice(0, 255), saved.mime, saved.size, saved.width, saved.height,
     String(req.body.caption || '').slice(0, 500) || null, String(req.body.alt_text || '').slice(0, 255) || null]);
  const [[row]] = await pool.query('SELECT * FROM vendor_media WHERE id=?', [r.insertId]);
  await U.logActivity(null, { vendorId: req.vendor.id, actorType: 'vendor', actorId: req.vendor.id, actorName: req.vendor.name, action: 'media_uploaded', entityType: 'media', entityId: r.insertId, ip: U.clientIp(req) });
  res.status(201).json(row);
}));

router.put('/media/:id', wrap(async (req, res) => {
  const [r] = await pool.query('UPDATE vendor_media SET caption=?, alt_text=? WHERE id=? AND vendor_id=?',
    [String(req.body.caption || '').slice(0, 500) || null, String(req.body.alt_text || '').slice(0, 255) || null, parseInt(req.params.id, 10) || 0, req.vendor.id]);
  if (!r.affectedRows) return res.status(404).json({ message: 'Media not found' });
  const [[row]] = await pool.query('SELECT * FROM vendor_media WHERE id=? AND vendor_id=?', [parseInt(req.params.id, 10), req.vendor.id]);
  res.json(row);
}));

router.delete('/media/:id', wrap(async (req, res) => {
  const [[m]] = await pool.query('SELECT * FROM vendor_media WHERE id=? AND vendor_id=?', [parseInt(req.params.id, 10) || 0, req.vendor.id]);
  if (!m) return res.status(404).json({ message: 'Media not found' });
  const like = `%${m.url}%`;
  const [[inUse]] = await pool.query("SELECT COUNT(*) c FROM vendor_articles WHERE vendor_id=? AND status<>'archived' AND (featured_image=? OR gallery LIKE ?)", [req.vendor.id, m.url, like]);
  const [[live]] = await pool.query('SELECT COUNT(*) c FROM news_articles WHERE featured_image=?', [m.url]);
  if (Number(inUse.c) || Number(live.c)) return res.status(409).json({ message: 'This file is used by one of your articles and cannot be deleted.' });
  await pool.query('DELETE FROM vendor_media WHERE id=? AND vendor_id=?', [m.id, req.vendor.id]);
  UP.removeVendorFile(req.vendor.id, m.filename);
  res.json({ message: 'Deleted' });
}));

// ───────────────────────── notifications / messages ─────────────────────────
router.get('/notifications', wrap(async (req, res) => {
  const { page, limit, offset } = U.paging(req.query, 20, 50);
  const [rows] = await pool.query('SELECT * FROM vendor_notifications WHERE vendor_id=? ORDER BY id DESC LIMIT ? OFFSET ?', [req.vendor.id, limit, offset]);
  const [[{ total }]] = await pool.query('SELECT COUNT(*) total FROM vendor_notifications WHERE vendor_id=?', [req.vendor.id]);
  const [[{ unread }]] = await pool.query('SELECT COUNT(*) unread FROM vendor_notifications WHERE vendor_id=? AND is_read=0', [req.vendor.id]);
  res.json({ items: rows, total, unread: Number(unread), page, limit });
}));
router.post('/notifications/read-all', wrap(async (req, res) => { await pool.query('UPDATE vendor_notifications SET is_read=1 WHERE vendor_id=?', [req.vendor.id]); res.json({ message: 'ok' }); }));
router.post('/notifications/:id/read', wrap(async (req, res) => { await pool.query('UPDATE vendor_notifications SET is_read=1 WHERE id=? AND vendor_id=?', [parseInt(req.params.id, 10) || 0, req.vendor.id]); res.json({ message: 'ok' }); }));

router.get('/messages', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, thread_id, sender, sender_name, subject, body, is_read, created_at FROM vendor_messages WHERE vendor_id=? ORDER BY id ASC LIMIT 500', [req.vendor.id]);
  await pool.query("UPDATE vendor_messages SET is_read=1 WHERE vendor_id=? AND sender='admin' AND is_read=0", [req.vendor.id]);
  const threads = new Map();
  for (const m of rows) {
    const key = m.thread_id || m.id;
    if (!threads.has(key)) threads.set(key, { id: key, subject: null, messages: [] });
    const t = threads.get(key); if (m.subject && !t.subject) t.subject = m.subject; t.messages.push(m);
  }
  res.json([...threads.values()].reverse());
}));

router.post('/messages', wrap(async (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 5000);
  if (!body) return res.status(422).json({ message: 'Message cannot be empty' });
  let threadId = null; let subject = String(req.body.subject || '').trim().slice(0, 255) || null;
  if (req.body.thread_id) {
    const [[t]] = await pool.query('SELECT id FROM vendor_messages WHERE id=? AND vendor_id=? AND thread_id IS NULL', [parseInt(req.body.thread_id, 10) || 0, req.vendor.id]);
    if (!t) return res.status(404).json({ message: 'Conversation not found' });
    threadId = t.id; subject = null;
  } else if (!subject) return res.status(422).json({ message: 'Subject is required' });
  const [r] = await pool.query('INSERT INTO vendor_messages (vendor_id, thread_id, sender, sender_name, subject, body) VALUES (?,?,?,?,?,?)', [req.vendor.id, threadId, 'vendor', req.vendor.name, subject, body]);
  res.status(201).json({ id: r.insertId, thread_id: threadId || r.insertId });
}));

// JSON error handler for this router (multer / validation surprises)
router.use((err, req, res, next) => {
  console.error('[vendor]', err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong. Please try again.' });
});

module.exports = router;
module.exports.cleanArticle = cleanArticle;
module.exports.shapeArticle = shapeArticle;

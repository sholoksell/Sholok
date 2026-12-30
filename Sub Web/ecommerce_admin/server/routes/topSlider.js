/**
 * Homepage top slider. The storefront reads GET /public; everything else needs an admin.
 * Schedule times are stored in UTC, admins enter Asia/Dhaka time (same rule as flash sales).
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const { parseBdDateTime } = require('../lib/flashDeals');
const { imageInfo } = require('../lib/imageInfo');

const router = express.Router();
const uploadDir = path.join(__dirname, '..', 'uploads');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const DEFAULT_SETTINGS = {
  enabled: true, autoplay: true, autoplayInterval: 6, transitionSpeed: 700, transition: 'per-slide',
  showArrows: true, showDots: true, pauseOnHover: true, pauseOnTouch: true, infiniteLoop: true,
};

class Invalid extends Error {
  constructor(errors, status = 400) {
    super(Object.values(errors)[0]);
    this.errors = errors;
    this.status = status;
  }
}

const oneOf = (value, list, fallback) => (list.includes(value) ? value : fallback);
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const bool = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
const num = (value, min, max, fallback) => {
  const n = Number(value);
  return value === '' || value === null || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, Math.round(n)));
};
const color = (value, fallback) => (/^#[0-9a-fA-F]{6}$/.test(value || '') ? value : fallback);
// No javascript:/data: URLs: these end up in href and src on the public homepage.
const isLink = (v) => /^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(v) && !/[\s"'<>\\]/.test(v);
const isImage = (v) => /^(\/(?!\/)|https?:\/\/)/i.test(v) && !/["'<>\\]/.test(v);

function cleanButton(input = {}, primary) {
  return {
    enabled: bool(input.enabled, primary),
    text: text(input.text, 40),
    textBn: text(input.textBn, 60),
    link: text(input.link, 500),
    icon: oneOf(input.icon, ['none', 'arrow-right', 'shopping-bag', 'sparkles', 'tag', 'heart', 'star', 'zap', 'gift'], 'none'),
    iconPosition: oneOf(input.iconPosition, ['left', 'right'], 'right'),
    style: oneOf(input.style, ['primary', 'secondary', 'outline'], primary ? 'primary' : 'outline'),
    backgroundColor: color(input.backgroundColor, '#5D0096'),
    textColor: color(input.textColor, primary ? '#FFFFFF' : '#5D0096'),
    hoverBackgroundColor: color(input.hoverBackgroundColor, '#45006F'),
    hoverTextColor: color(input.hoverTextColor, '#FFFFFF'),
    target: oneOf(input.target, ['same', 'new'], 'same'),
  };
}

const cleanMeta = (m) => (m && m.width && m.height
  ? { width: num(m.width, 1, 20000, 0), height: num(m.height, 1, 20000, 0), size: num(m.size, 0, MAX_IMAGE_BYTES, 0) }
  : null);

function cleanContent(input = {}) {
  const desktopImage = text(input.desktopImage, 500);
  const mobileImage = text(input.mobileImage, 500);
  return {
    tagline: text(input.tagline, 60), taglineBn: text(input.taglineBn, 90),
    heading: text(input.heading, 120), headingBn: text(input.headingBn, 160),
    subheading: text(input.subheading, 220), subheadingBn: text(input.subheadingBn, 300),
    description: text(input.description, 300), descriptionBn: text(input.descriptionBn, 400),
    desktopImage, mobileImage,
    desktopImageMeta: desktopImage ? cleanMeta(input.desktopImageMeta) : null,
    mobileImageMeta: mobileImage ? cleanMeta(input.mobileImageMeta) : null,
    altText: text(input.altText, 200),
    focalPoint: oneOf(input.focalPoint, ['left top', 'center top', 'right top', 'left center', 'center', 'right center', 'left bottom', 'center bottom', 'right bottom'], 'center'),
    imageFit: oneOf(input.imageFit, ['cover', 'contain'], 'cover'),
    backgroundColor: color(input.backgroundColor, '#F3E8FF'),
    overlayEnabled: bool(input.overlayEnabled, true),
    overlayColor: color(input.overlayColor, '#FFFFFF'),
    overlayOpacity: num(input.overlayOpacity, 0, 100, 18),
    textAlign: oneOf(input.textAlign, ['left', 'center', 'right'], 'left'),
    verticalAlign: oneOf(input.verticalAlign, ['top', 'center', 'bottom'], 'center'),
    headingColor: color(input.headingColor, '#3B0764'),
    taglineColor: color(input.taglineColor, '#D31710'),
    subheadingColor: color(input.subheadingColor, '#4B5563'),
    headingFontSize: num(input.headingFontSize, 24, 88, 52),
    subheadingFontSize: num(input.subheadingFontSize, 12, 32, 18),
    textMaxWidth: num(input.textMaxWidth, 280, 900, 560),
    buttons: [cleanButton(input.buttons?.[0], true), cleanButton(input.buttons?.[1], false)],
    transition: oneOf(input.transition, ['fade', 'slide'], 'fade'),
    textAnimation: oneOf(input.textAnimation, ['fade-in', 'slide-up', 'slide-left', 'none'], 'slide-up'),
    buttonAnimation: oneOf(input.buttonAnimation, ['fade-in', 'slide-up', 'none'], 'fade-in'),
    animationDuration: num(input.animationDuration, 0, 2000, 600),
    animationDelay: num(input.animationDelay, 0, 2000, 100),
  };
}

function cleanSchedule(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const d = parseBdDateTime(value);
  if (!d) throw new Invalid({ [field]: 'Enter a valid date and time.' });
  return d;
}

function cleanSlide(body = {}) {
  const name = text(body.name, 150);
  const status = oneOf(body.status, ['draft', 'active', 'inactive'], 'draft');
  const content = cleanContent(body);
  const startAt = cleanSchedule(body.startAt, 'startAt');
  const endAt = cleanSchedule(body.endAt, 'endAt');
  const errors = {};
  if (!name) errors.name = 'Slide name is required.';
  if (!content.heading) errors.heading = 'Main heading is required.';
  if (!content.desktopImage) errors.desktopImage = 'Upload a desktop slider image.';
  else if (!isImage(content.desktopImage)) errors.desktopImage = 'The desktop image address is not valid.';
  if (content.mobileImage && !isImage(content.mobileImage)) errors.mobileImage = 'The mobile image address is not valid.';
  content.buttons.forEach((b, i) => {
    if (b.link && !isLink(b.link)) errors[`button${i + 1}Link`] = 'Enter a valid URL, path, or #anchor.';
    if (!b.enabled) return;
    if (!b.text) errors[`button${i + 1}Text`] = 'Button text is required when enabled.';
    if (!b.link) errors[`button${i + 1}Link`] = 'Enter a valid URL, path, or #anchor.';
  });
  if (startAt && endAt && endAt <= startAt) errors.endAt = 'End time must be after the start time.';
  if (Object.keys(errors).length) throw new Invalid(errors);
  return { name, status, content, startAt, endAt };
}

const parseJson = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
const iso = (v) => (v ? new Date(v).toISOString() : null);

function stateOf(row, now = Date.now()) {
  if (row.status !== 'active') return row.status;
  if (row.start_at && new Date(row.start_at).getTime() > now) return 'scheduled';
  if (row.end_at && new Date(row.end_at).getTime() <= now) return 'expired';
  return 'published';
}

const fmt = (row) => ({
  ...parseJson(row.content),
  id: row.id,
  name: row.name,
  status: row.status,
  state: stateOf(row),
  position: row.sort_order,
  startAt: iso(row.start_at),
  endAt: iso(row.end_at),
  createdAt: iso(row.created_at),
  updatedAt: iso(row.updated_at),
  updatedBy: row.updated_by || '',
});

const adminName = (req) => String(req.admin?.email || req.admin?.id || '').slice(0, 190);

async function loadSettings(db = pool) {
  const [[row]] = await db.query('SELECT settings, updated_at, updated_by FROM top_slider_settings WHERE id = 1');
  return {
    settings: { ...DEFAULT_SETTINGS, ...(row ? parseJson(row.settings) : {}) },
    updatedAt: iso(row?.updated_at),
    updatedBy: row?.updated_by || '',
  };
}

async function findSlide(db, id, lock = false) {
  const [[row]] = await db.query(`SELECT * FROM top_slides WHERE id = ?${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!row) throw new Invalid({ slide: 'Slide not found.' }, 404);
  return row;
}

async function audit(db, req, action, label, slideId = null, snapshot = null) {
  await db.query(
    'INSERT INTO top_slider_history (action, slide_id, label, snapshot, admin_name) VALUES (?, ?, ?, ?, ?)',
    [action, slideId, String(label).slice(0, 190), snapshot ? JSON.stringify(snapshot) : null, adminName(req)]
  );
}

/** Rewrites sort_order as 1..n in the given id order. */
async function writeOrder(db, ids) {
  for (let i = 0; i < ids.length; i += 1) {
    // updated_at = updated_at: moving a neighbour is not an edit of this slide
    await db.query('UPDATE top_slides SET sort_order = ?, updated_at = updated_at WHERE id = ?', [i + 1, ids[i]]);
  }
}

const orderedIds = async (db) => {
  const [rows] = await db.query('SELECT id FROM top_slides ORDER BY sort_order, id FOR UPDATE');
  return rows.map((r) => r.id);
};

async function moveTo(db, id, position) {
  const ids = (await orderedIds(db)).filter((x) => x !== id);
  ids.splice(num(position, 1, ids.length + 1, ids.length + 1) - 1, 0, id);
  await writeOrder(db, ids);
}

async function insertSlide(db, req, slide) {
  const [result] = await db.query(
    'INSERT INTO top_slides (name, status, sort_order, start_at, end_at, content, updated_by) VALUES (?, ?, 0, ?, ?, ?, ?)',
    [slide.name, slide.status, slide.startAt, slide.endAt, JSON.stringify(slide.content), adminName(req)]
  );
  return result.insertId;
}

/** Runs fn in a transaction and turns known failures into clear responses. */
const handle = (fn) => async (req, res) => {
  let db;
  try {
    db = await pool.getConnection();
    await db.beginTransaction();
    const out = await fn(req, db);
    await db.commit();
    res.status(out.httpStatus || 200).json(out.httpStatus ? out.body : out);
  } catch (error) {
    if (db) await db.rollback().catch(() => {});
    if (error instanceof Invalid) return res.status(error.status).json({ message: error.message, errors: error.errors });
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Another slide already uses this name.', errors: { name: 'Another slide already uses this name.' } });
    }
    console.error('[top-slider]', error);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  } finally {
    if (db) db.release();
  }
};

// ---------- public ----------
router.get('/public', async (req, res) => {
  try {
    const { settings } = await loadSettings();
    let slides = [];
    if (settings.enabled) {
      const [rows] = await pool.query(
        `SELECT id, content FROM top_slides
          WHERE status = 'active'
            AND (start_at IS NULL OR start_at <= UTC_TIMESTAMP())
            AND (end_at IS NULL OR end_at > UTC_TIMESTAMP())
          ORDER BY sort_order, id`
      );
      slides = rows.map((r) => ({ id: r.id, ...parseJson(r.content) }));
    }
    res.set('Cache-Control', 'no-cache'); // revalidate (ETag) so publishing shows up at once
    res.json({ settings, slides });
  } catch (error) {
    console.error('[top-slider]', error);
    res.status(500).json({ message: 'Slider is unavailable' });
  }
});

// ---------- admin ----------
router.use(authMiddleware, (req, res, next) =>
  (req.admin?.role ? next() : res.status(403).json({ message: 'Admin access required' })));

router.get('/slides', handle(async (req, db) => {
  const [rows] = await db.query('SELECT * FROM top_slides ORDER BY sort_order, id');
  return { slides: rows.map(fmt) };
}));

router.get('/slides/:id', handle(async (req, db) => fmt(await findSlide(db, req.params.id))));

router.post('/slides', handle(async (req, db) => {
  const slide = cleanSlide(req.body);
  const id = await insertSlide(db, req, slide);
  await moveTo(db, id, req.body.position);
  const saved = fmt(await findSlide(db, id));
  await audit(db, req, 'create', saved.name, id, saved);
  return { httpStatus: 201, body: saved };
}));

router.put('/slides/:id', handle(async (req, db) => {
  const before = await findSlide(db, req.params.id, true);
  const slide = cleanSlide(req.body);
  // Refuse to overwrite a newer save made in another tab or by another admin.
  if (req.body.baseUpdatedAt && req.body.baseUpdatedAt !== iso(before.updated_at)) {
    throw new Invalid({ slide: 'This slide was changed elsewhere. Reload it before saving.' }, 409);
  }
  await db.query(
    'UPDATE top_slides SET name = ?, status = ?, start_at = ?, end_at = ?, content = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [slide.name, slide.status, slide.startAt, slide.endAt, JSON.stringify(slide.content), adminName(req), before.id]
  );
  if (req.body.position !== undefined) await moveTo(db, before.id, req.body.position);
  const saved = fmt(await findSlide(db, before.id));
  await audit(db, req, 'update', saved.name, before.id, fmt(before));
  return saved;
}));

router.patch('/slides/:id/status', handle(async (req, db) => {
  const before = await findSlide(db, req.params.id, true);
  const status = oneOf(req.body.status, ['draft', 'active', 'inactive'], null);
  if (!status) throw new Invalid({ status: 'Unknown status.' });
  // "Publish now" drops a future start and a past end so the slide really goes live.
  const now = Date.now();
  const publishNow = status === 'active' && req.body.publishNow === true;
  const startAt = publishNow && before.start_at && new Date(before.start_at).getTime() > now ? null : before.start_at;
  const endAt = publishNow && before.end_at && new Date(before.end_at).getTime() <= now ? null : before.end_at;
  await db.query('UPDATE top_slides SET status = ?, start_at = ?, end_at = ?, updated_by = ? WHERE id = ?',
    [status, startAt, endAt, adminName(req), before.id]);
  const saved = fmt(await findSlide(db, before.id));
  await audit(db, req, `status:${status}`, saved.name, before.id, fmt(before));
  return saved;
}));

router.post('/slides/:id/duplicate', handle(async (req, db) => {
  const source = fmt(await findSlide(db, req.params.id));
  const [names] = await db.query('SELECT name FROM top_slides');
  const taken = new Set(names.map((r) => r.name.toLowerCase()));
  const base = source.name.replace(/ \(copy(?: \d+)?\)$/, '').slice(0, 135);
  let name = `${base} (copy)`;
  for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${base} (copy ${n})`;
  const id = await insertSlide(db, req, {
    name, status: 'draft', content: cleanContent(source),
    startAt: source.startAt ? new Date(source.startAt) : null,
    endAt: source.endAt ? new Date(source.endAt) : null,
  });
  await moveTo(db, id, source.position + 1);
  const saved = fmt(await findSlide(db, id));
  await audit(db, req, 'duplicate', name, id, saved);
  return { httpStatus: 201, body: saved };
}));

router.put('/reorder', handle(async (req, db) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number);
  const current = await orderedIds(db);
  if (ids.length !== current.length || new Set(ids).size !== ids.length || !current.every((id) => ids.includes(id))) {
    throw new Invalid({ ids: 'The slide list changed. Reload and try again.' }, 409);
  }
  await writeOrder(db, ids);
  await audit(db, req, 'reorder', `${ids.length} slides`, null, { ids: current });
  const [rows] = await db.query('SELECT * FROM top_slides ORDER BY sort_order, id');
  return { slides: rows.map(fmt) };
}));

// The image files are kept on purpose: history can restore the slide.
router.delete('/slides/:id', handle(async (req, db) => {
  const before = await findSlide(db, req.params.id, true);
  await db.query('DELETE FROM top_slides WHERE id = ?', [before.id]);
  await writeOrder(db, await orderedIds(db));
  await audit(db, req, 'delete', before.name, before.id, fmt(before));
  return { message: 'Slide deleted' };
}));

router.get('/settings', handle(async (req, db) => loadSettings(db)));

router.put('/settings', handle(async (req, db) => {
  const { settings: before } = await loadSettings(db);
  const b = req.body || {};
  const next = {
    enabled: bool(b.enabled, before.enabled),
    autoplay: bool(b.autoplay, before.autoplay),
    autoplayInterval: num(b.autoplayInterval, 2, 30, before.autoplayInterval),
    transitionSpeed: num(b.transitionSpeed, 200, 1500, before.transitionSpeed),
    transition: oneOf(b.transition, ['per-slide', 'fade', 'slide'], before.transition),
    showArrows: bool(b.showArrows, before.showArrows),
    showDots: bool(b.showDots, before.showDots),
    pauseOnHover: bool(b.pauseOnHover, before.pauseOnHover),
    pauseOnTouch: bool(b.pauseOnTouch, before.pauseOnTouch),
    infiniteLoop: bool(b.infiniteLoop, before.infiniteLoop),
  };
  await db.query(
    'INSERT INTO top_slider_settings (id, settings, updated_by) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE settings = VALUES(settings), updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP',
    [JSON.stringify(next), adminName(req)]
  );
  await audit(db, req, 'settings', 'Global settings', null, before);
  return loadSettings(db);
}));

router.get('/history', handle(async (req, db) => {
  const [rows] = await db.query(
    `SELECT id, action, slide_id AS slideId, label, admin_name AS adminName, created_at AS createdAt,
            snapshot IS NOT NULL AS restorable
       FROM top_slider_history ORDER BY id DESC LIMIT 100`
  );
  return { history: rows.map((r) => ({ ...r, restorable: !!r.restorable && r.action !== 'reorder' })) };
}));

// Puts a saved version back. A deleted slide returns as a draft so nothing goes live by surprise.
router.post('/history/:id/restore', handle(async (req, db) => {
  const [[entry]] = await db.query('SELECT * FROM top_slider_history WHERE id = ?', [req.params.id]);
  if (!entry || !entry.snapshot || entry.action === 'reorder') throw new Invalid({ history: 'This entry cannot be restored.' }, 404);
  const snapshot = parseJson(entry.snapshot);

  if (entry.action === 'settings') {
    const { settings: before } = await loadSettings(db);
    await db.query('INSERT INTO top_slider_settings (id, settings, updated_by) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE settings = VALUES(settings), updated_by = VALUES(updated_by)',
      [JSON.stringify(snapshot), adminName(req)]);
    await audit(db, req, 'settings', 'Global settings (restored)', null, before);
    return { message: 'Settings restored' };
  }

  const [[current]] = await db.query('SELECT * FROM top_slides WHERE id = ? FOR UPDATE', [entry.slide_id]);
  const slide = cleanSlide(snapshot);
  let id = entry.slide_id;
  if (current) {
    await db.query('UPDATE top_slides SET name = ?, status = ?, start_at = ?, end_at = ?, content = ?, updated_by = ? WHERE id = ?',
      [slide.name, slide.status, slide.startAt, slide.endAt, JSON.stringify(slide.content), adminName(req), id]);
  } else {
    id = await insertSlide(db, req, { ...slide, status: 'draft' });
    await moveTo(db, id, snapshot.position);
  }
  await audit(db, req, 'restore', slide.name, id, current ? fmt(current) : null);
  return fmt(await findSlide(db, id));
}));

// ---------- images ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });

router.post('/upload', (req, res) => {
  upload.single('image')(req, res, (error) => {
    if (error) {
      return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'The image is larger than 5 MB.' : 'Upload failed.' });
    }
    if (!req.file) return res.status(400).json({ message: 'Choose an image to upload.' });
    // The file's own bytes decide the type, not its name or the browser's claim.
    const info = imageInfo(req.file.buffer);
    if (!info) return res.status(400).json({ message: 'Only JPG, PNG and WebP images are supported.' });
    const slug = path.parse(req.file.originalname).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'slide';
    const filename = `top-slider-${slug}-${crypto.randomBytes(4).toString('hex')}.${info.ext}`;
    try {
      fs.writeFileSync(path.join(uploadDir, filename), req.file.buffer, { flag: 'wx' }); // never overwrites
    } catch (e) {
      console.error('[top-slider] upload', e);
      return res.status(500).json({ message: 'The image could not be saved.' });
    }
    res.status(201).json({ url: `/uploads/${filename}`, width: info.width, height: info.height, size: req.file.size });
  });
});

module.exports = router;

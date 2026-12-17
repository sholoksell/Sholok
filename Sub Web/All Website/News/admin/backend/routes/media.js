const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const multer = require('multer');
const sharp = require('sharp');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads', 'news');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB (nginx /news-api/ allows 12 MB)
const MIN_DIM = 100;                // px
const MAX_DIM = 10000;              // px
const FORMATS = { jpeg: 'jpg', png: 'png', webp: 'webp' };
const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '');

// Files are held in memory so the real content can be verified before anything touches the disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : Object.assign(new Error('Only JPG, JPEG, PNG and WebP images are allowed'), { status: 415 }), ok);
  },
});

router.get('/', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 30;
    const offset = (page - 1) * limit;
    const [rows] = await pool.query('SELECT * FROM news_media ORDER BY created_at DESC LIMIT ? OFFSET ?', [limit, offset]);
    const [[{ total }]] = await pool.query('SELECT COUNT(*) as total FROM news_media');
    res.json({ items: rows, total, page, limit });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

function runUpload(req, res) {
  return new Promise((resolve, reject) => upload.single('image')(req, res, err => (err ? reject(err) : resolve())));
}

router.post('/upload', auth, async (req, res) => {
  try {
    try { await runUpload(req, res); }
    catch (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: `Image is too large. Maximum size is ${MAX_BYTES / 1024 / 1024} MB.` });
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') return res.status(400).json({ message: 'Send exactly one image in the "image" field.' });
      return res.status(err.status || 400).json({ message: err.message || 'Upload failed' });
    }
    if (!req.file || !req.file.buffer || !req.file.size) return res.status(400).json({ message: 'No image received. Choose a JPG, PNG or WebP file.' });

    // Verify the real content (not the client-supplied MIME type / extension)
    let meta;
    try { meta = await sharp(req.file.buffer, { failOn: 'error' }).metadata(); }
    catch (e) { return res.status(415).json({ message: 'This file is not a valid image (it may be corrupted or renamed).' }); }
    const ext = FORMATS[meta.format];
    if (!ext) return res.status(415).json({ message: 'Only JPG, JPEG, PNG and WebP images are allowed.' });
    if (!meta.width || !meta.height) return res.status(415).json({ message: 'Could not read the image dimensions.' });
    if (meta.width < MIN_DIM || meta.height < MIN_DIM) return res.status(422).json({ message: `Image is too small (${meta.width}×${meta.height}). Minimum is ${MIN_DIM}×${MIN_DIM} px.` });
    if (meta.width > MAX_DIM || meta.height > MAX_DIM) return res.status(422).json({ message: `Image is too large (${meta.width}×${meta.height}). Maximum is ${MAX_DIM}×${MAX_DIM} px.` });

    // Content-hash file name: identical uploads reuse the same file (no duplicates)
    const hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex').slice(0, 20);
    const filename = `news_${hash}.${ext}`;
    const target = path.join(UPLOAD_DIR, filename);
    let reused = fs.existsSync(target) && fs.statSync(target).size === req.file.size;
    if (!reused) {
      const tmp = path.join(UPLOAD_DIR, `.${filename}.${process.pid}.tmp`);
      fs.writeFileSync(tmp, req.file.buffer, { mode: 0o644 });
      fs.renameSync(tmp, target);
      fs.chmodSync(target, 0o644);
    }
    if (!fs.existsSync(target) || fs.statSync(target).size !== req.file.size) {
      return res.status(500).json({ message: 'The image could not be saved on the server. Please try again.' });
    }

    const url = `${BASE_URL}/news-uploads/${filename}`;
    let [[row]] = await pool.query('SELECT * FROM news_media WHERE filename=? LIMIT 1', [filename]);
    if (!row) {
      const [r] = await pool.query(
        'INSERT INTO news_media (filename, original_name, mime_type, size, url, alt_text, title, uploaded_by) VALUES (?,?,?,?,?,?,?,?)',
        [filename, String(req.file.originalname || '').slice(0, 255), `image/${meta.format}`, req.file.size, url, req.body.alt_text || '', req.body.title || '', req.admin.id]
      );
      [[row]] = await pool.query('SELECT * FROM news_media WHERE id=?', [r.insertId]);
    }
    res.status(reused ? 200 : 201).json({ ...row, width: meta.width, height: meta.height, reused });
  } catch (e) {
    console.error('media upload error', e);
    res.status(500).json({ message: 'Upload failed: ' + e.message });
  }
});

router.put('/:id', auth, async (req, res) => {
  try {
    const { alt_text, title } = req.body;
    await pool.query('UPDATE news_media SET alt_text=?, title=? WHERE id=?', [alt_text||'', title||'', req.params.id]);
    const [[row]] = await pool.query('SELECT * FROM news_media WHERE id=?', [req.params.id]);
    res.json(row);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM news_media WHERE id=?', [req.params.id]);
    if (!row) return res.status(404).json({ message: 'Not found' });
    // Never delete a file that an article still uses
    const [[{ used }]] = await pool.query('SELECT COUNT(*) AS used FROM news_articles WHERE featured_image LIKE ?', [`%/${row.filename}`]);
    if (used > 0) return res.status(409).json({ message: `This image is used by ${used} article(s) and cannot be deleted.` });
    const filepath = path.join(UPLOAD_DIR, path.basename(row.filename));
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    await pool.query('DELETE FROM news_media WHERE id=?', [req.params.id]);
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = router;

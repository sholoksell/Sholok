const crypto = require('crypto');
const pool = require('../db');

const VENDOR_TYPES = ['individual_journalist', 'news_reporter', 'freelance_journalist', 'news_agency', 'media_organization', 'content_contributor', 'photojournalist'];
const VENDOR_TYPE_LABELS = {
  individual_journalist: 'Individual Journalist', news_reporter: 'News Reporter', freelance_journalist: 'Freelance Journalist',
  news_agency: 'News Agency', media_organization: 'Media Organization', content_contributor: 'Content Contributor', photojournalist: 'Photojournalist',
};
const DEFAULT_PERMISSIONS = { can_submit: true, can_upload_media: true, can_upload_video: false, max_storage_mb: 200 };

function slugify(s) {
  return String(s || '').toLowerCase()
    .replace(/[^ঀ-৿\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').trim().substring(0, 200);
}

function clientIp(req) {
  return String(req.headers['x-real-ip'] || req.ip || '').slice(0, 45);
}

// Bangladesh-friendly mobile normalisation: keeps digits, converts 01XXXXXXXXX / 8801XXXXXXXXX / +8801... to +8801XXXXXXXXX
function normalizeMobile(m) {
  let d = String(m || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('880')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  if (!/^1[3-9]\d{8}$/.test(d)) return null;
  return '+880' + d;
}

function isEmail(e) { return typeof e === 'string' && e.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }

function isHttpUrl(u) {
  try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; } catch { return false; }
}

function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 8) return 'Password must be at least 8 characters';
  if (p.length > 100) return 'Password is too long';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Password must contain at least one letter and one number';
  return null;
}

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function contentHash(a) {
  const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return sha256(norm(a.title) + '|' + norm(a.body).slice(0, 4000));
}

function safeJson(v, fallback) {
  if (v == null || v === '') return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}

function parsePermissions(raw) {
  return { ...DEFAULT_PERMISSIONS, ...(safeJson(raw, {}) || {}) };
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Never let a client provide a limit / page that could load everything
function paging(q, defLimit = 20, maxLimit = 100) {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(q.limit, 10) || defLimit));
  return { page, limit, offset: (page - 1) * limit };
}

async function logActivity(conn, { vendorId = null, actorType, actorId = null, actorName = null, action, entityType = null, entityId = null, details = null, ip = null }) {
  try {
    await (conn || pool).query(
      'INSERT INTO vendor_activity_logs (vendor_id, actor_type, actor_id, actor_name, action, entity_type, entity_id, details, ip) VALUES (?,?,?,?,?,?,?,?,?)',
      [vendorId, actorType, actorId, actorName, action, entityType, entityId, details ? String(typeof details === 'string' ? details : JSON.stringify(details)).slice(0, 4000) : null, ip]
    );
  } catch (e) { console.error('activity log failed', e.message); }
}

async function notify(conn, vendorId, type, title, message, link = null) {
  try {
    await (conn || pool).query('INSERT INTO vendor_notifications (vendor_id, type, title, message, link) VALUES (?,?,?,?,?)', [vendorId, type, String(title).slice(0, 255), message ? String(message).slice(0, 2000) : null, link]);
  } catch (e) { console.error('notify failed', e.message); }
}

async function addHistory(conn, articleId, from, to, actorType, actorId, actorName, note) {
  await (conn || pool).query(
    'INSERT INTO vendor_article_history (article_id, from_status, to_status, actor_type, actor_id, actor_name, note) VALUES (?,?,?,?,?,?,?)',
    [articleId, from, to, actorType, actorId, actorName, note ? String(note).slice(0, 4000) : null]
  );
}

module.exports = {
  VENDOR_TYPES, VENDOR_TYPE_LABELS, DEFAULT_PERMISSIONS, slugify, clientIp, normalizeMobile, isEmail, isHttpUrl, validatePassword,
  sha256, contentHash, safeJson, parsePermissions, esc, paging, logActivity, notify, addHistory,
};

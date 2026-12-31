/** Sholok Suggestion: public, guest-only, read-only. Mounted at /api/assistant. */
const express = require('express');
const path = require('path');
const { createCatalog } = require('../lib/assistant/catalog');
require('../lib/publicDns');
const { createProviders } = require('../lib/assistant/providers');
const { createAgent } = require('../lib/assistant/agent');
const { createVisual } = require('../lib/assistant/visual');
const { createWeb } = require('../lib/assistant/web');

const MAX_MESSAGE = 2000;
const MAX_IMAGE_CHARS = 700 * 1024; // the widget sends a resized JPEG well under this

const SIGNATURES = { jpeg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };

function validImage(value) {
  const m = typeof value === 'string' && value.length <= MAX_IMAGE_CHARS && value.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m) return false;
  const head = Buffer.from(m[2].slice(0, 16), 'base64');
  return SIGNATURES[m[1]].every((byte, i) => head[i] === byte);
}

/** Fixed-window counters in memory: enough for one process, nothing to install. */
function createLimiter(rules, now = Date.now) {
  const hits = new Map();
  return (key, rule) => {
    const { max, windowMs } = rules[rule];
    const id = `${rule}:${key}`;
    if (hits.size > 20000) for (const [k, v] of hits) if (v.reset <= now()) hits.delete(k);
    let entry = hits.get(id);
    if (!entry || entry.reset <= now()) hits.set(id, (entry = { n: 0, reset: now() + windowMs }));
    entry.n += 1;
    return entry.n <= max ? 0 : Math.ceil((entry.reset - now()) / 1000);
  };
}

function createRouter({ db, priceLines, providers, fileExists, web = createWeb() }) {
  const catalog = createCatalog({ db, priceLines, ...(fileExists ? { fileExists } : {}) });
  const visual = createVisual();
setTimeout(() => catalog.photos().then(visual.warm).catch(e => console.warn(`assistant photo index: ${e.message}`)), 3000).unref();
const handle = createAgent({ db, catalog, providers, visual, web });
  const limit = createLimiter({
    minute: { max: 12, windowMs: 60_000 },
    day: { max: 150, windowMs: 86_400_000 },
    image: { max: 10, windowMs: 3_600_000 },
    orderMiss: { max: 5, windowMs: 3_600_000 },
  });
  let active = 0;

  const router = express.Router();
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.get('/status', (req, res) => {
    const all = providers.status();
    res.json({
      ok: true,
      ai: Object.values(all).some(p => p.ready),
      vision: true, // photo search compares with catalog photos, no AI key needed
      providers: Object.fromEntries(Object.entries(all).map(([k, p]) => [k, { configured: p.configured, ready: p.ready }])),
    });
  });

  const ids = (list, max = 8) => (Array.isArray(list) ? list : []).map(Number).filter(n => Number.isInteger(n) && n > 0).slice(-max);

  /** Only the rating is logged: no message text, address or account. */
  router.post('/feedback', (req, res) => {
    const ip = req.headers['x-real-ip'] || req.ip;
    if (limit(ip, 'minute')) return res.status(429).json({ message: 'Too many requests.' });
    console.log(`assistant feedback: ${req.body?.helpful === true ? 'helpful' : 'not helpful'}`);
    res.json({ ok: true });
  });

  router.post('/chat', async (req, res) => {
    const ip = req.headers['x-real-ip'] || req.ip;
    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const image = body.image ?? null;
    const compareIds = Array.isArray(body.compareIds) ? body.compareIds.slice(0, 4) : null;
    if (message.length > MAX_MESSAGE) return res.status(400).json({ message: `Please keep messages under ${MAX_MESSAGE} characters.` });
    if (image !== null && !validImage(image)) return res.status(400).json({ message: 'Please send a JPG, PNG or WebP photo under 500 KB.' });
    const contextImage = !image && body.contextImage && validImage(body.contextImage) ? body.contextImage : null;
    if (!message && !image && !compareIds) return res.status(400).json({ message: 'Message is required.' });

    const wait = limit(ip, 'minute') || limit(ip, 'day') || (image ? limit(ip, 'image') : 0);
    if (wait) return res.set('Retry-After', String(wait)).status(429).json({ message: 'Too many requests. Please wait a moment and try again.' });
    if (active >= 6) return res.status(503).json({ message: 'The assistant is busy. Please try again in a few seconds.' });

    const history = (Array.isArray(body.history) ? body.history : []).slice(-6)
      .filter(h => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
      .map(h => ({ role: h.role, content: h.content.slice(0, 1500) }));
    const prefs = body.prefs && typeof body.prefs === 'object'
      ? { budgetMax: Number(body.prefs.budgetMax) || undefined, budgetMin: Number(body.prefs.budgetMin) || undefined, topic: String(body.prefs.topic || '').slice(0, 60),
          lang: ['bn', 'en'].includes(body.prefs.lang) ? body.prefs.lang : undefined,
          seen: ids(body.prefs.seen), viewed: ids(body.prefs.viewed), focus: ids([body.prefs.focus])[0],
          query: String(body.prefs.query || '').slice(0, 200), shown: ids(body.prefs.shown, 60) }
      : {};

    active += 1;
    try {
      const result = await handle({ message, history, prefs, image, contextImage, compareIds, lang: String(body.lang || 'auto') });
      if (result.orderMiss && limit(ip, 'orderMiss')) return res.status(429).json({ message: 'Too many order lookups. Please call 16469.' });
      delete result.orderMiss;
      res.json(result);
    } catch (error) {
      console.error('assistant:', error.message);
      res.status(500).json({ message: 'Something went wrong. Please try again.' });
    } finally {
      active -= 1;
    }
  });

  return router;
}

/** Production wiring, built on first use so tests can require this file without a database. */
let live;
const router = express.Router();
router.use((req, res, next) => {
  if (!live) {
    live = createRouter({
      db: require('../db'),
      priceLines: require('../lib/discountEngine').priceLines,
      providers: createProviders({ usageFile: path.join(__dirname, '..', '.assistant-usage.json') }),
    });
  }
  live(req, res, next);
});

module.exports = router;
Object.assign(module.exports, { createRouter, createLimiter, validImage });

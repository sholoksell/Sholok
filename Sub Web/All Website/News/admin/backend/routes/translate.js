// Bengali <-> English translation for the News admin.
// Provider: Google Translate public web endpoint (no account / API key) with MyMemory as automatic fallback.
// Long text is split on HTML tags / paragraphs / sentences so no single request exceeds a provider limit;
// every piece is translated and re-assembled in the original order. Nothing is truncated: if any piece
// fails after retries the whole request fails with a clear message (the caller keeps its original text).
const express = require('express');
const auth = require('../middleware/auth');
const router = express.Router();

const LANGS = { en: 'en', bn: 'bn' };
const GOOGLE_LIMIT = 1800;   // chars per request (endpoint accepts ~5000)
const MM_LIMIT = 450;        // MyMemory hard limit is 500 chars/query
const MAX_TOTAL = 300000;    // refuse absurd payloads
const CONCURRENCY = 4;
const TIMEOUT_MS = 15000;

const sleep = ms => new Promise(r => setTimeout(r, ms));

function splitLong(s, limit) {
  if (s.length <= limit) return [s];
  const out = [];
  let cur = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  for (const sent of s.split(/(?<=[।\.!\?;:…])\s+/)) {
    if (sent.length > limit) {                 // very long sentence: split on spaces
      flush();
      let buf = '';
      for (const w of sent.split(/\s+/)) {
        if (buf && (buf.length + 1 + w.length) > limit) { out.push(buf); buf = w; } else buf = buf ? buf + ' ' + w : w;
      }
      if (buf) out.push(buf);
    } else if (cur && (cur.length + 1 + sent.length) > limit) { flush(); cur = sent; }
    else cur = cur ? cur + ' ' + sent : sent;
  }
  flush();
  return out.flatMap(p => (p.length > limit ? p.match(new RegExp('[\\s\\S]{1,' + limit + '}', 'g')) : [p]));
}

const ENT = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };
const decodeEnt = s => s.replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, m => ENT[m]);
const encodeEnt = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Split into raw (kept verbatim) and text parts. Tags, <script>/<style> bodies and whitespace stay untouched.
function segment(text) {
  const html = /<\/?[a-z][^>]*>/i.test(text);
  const parts = [];
  const pushText = chunk => {
    for (const piece of chunk.split(/(\n+)/)) {
      if (!piece) continue;
      if (/^\n+$/.test(piece)) { parts.push({ raw: piece }); continue; }
      const m = piece.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const core = m[2];
      if (!core || !/\p{L}/u.test(core)) { parts.push({ raw: piece }); continue; }
      parts.push({ lead: m[1], core: html ? decodeEnt(core) : core, trail: m[3], html });
    }
  };
  if (!html) { pushText(text); return parts; }
  const re = /(<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\2\s*>|<[^>]+>)/gi;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) pushText(text.slice(last, m.index));
    parts.push({ raw: m[0] });
    last = re.lastIndex;
  }
  if (last < text.length) pushText(text.slice(last));
  return parts;
}

async function fetchJson(url, opts) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function viaGoogle(t, from, to) {
  const body = new URLSearchParams({ q: t });
  const d = await fetchJson(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
  });
  if (!Array.isArray(d) || !Array.isArray(d[0])) throw new Error('Unexpected response');
  const out = d[0].map(x => (x && x[0]) || '').join('');
  if (!out.trim()) throw new Error('Empty translation');
  return out;
}

async function viaMyMemory(t, from, to) {
  const pieces = splitLong(t, MM_LIMIT);
  const res = [];
  for (const p of pieces) {
    const d = await fetchJson('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(p) + '&langpair=' + from + '|' + to);
    const txt = d && d.responseData && d.responseData.translatedText;
    if (Number(d && d.responseStatus) !== 200 || !txt || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(txt) || /QUERY LENGTH LIMIT|USED ALL AVAILABLE/i.test(d.responseDetails || '')) {
      throw new Error((d && d.responseDetails) || 'MyMemory rejected the request');
    }
    res.push(txt);
  }
  return res.join(' ');
}

async function translatePiece(t, from, to) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { return await viaGoogle(t, from, to); }
    catch (e) { lastErr = e; if (attempt < 3) await sleep(500 * attempt * attempt); }
  }
  try { return await viaMyMemory(t, from, to); }
  catch (e2) { throw new Error(`${lastErr.message}; fallback: ${e2.message}`); }
}

async function runPool(jobs, worker) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
    while (true) { const i = next++; if (i >= jobs.length) return; await worker(jobs[i], i); }
  });
  await Promise.all(lanes);
}

async function translateText(text, from, to) {
  const parts = segment(text);
  const jobs = [];
  parts.forEach((p, pi) => {
    if (p.raw !== undefined) return;
    p.pieces = splitLong(p.core, GOOGLE_LIMIT);
    p.out = new Array(p.pieces.length);
    p.pieces.forEach((t, k) => jobs.push({ pi, k, t }));
  });
  let failed = null;
  await runPool(jobs, async (job, idx) => {
    if (failed) return;
    try { parts[job.pi].out[job.k] = await translatePiece(job.t, from, to); }
    catch (e) { if (!failed) failed = { part: idx + 1, error: e.message }; }
  });
  if (failed) {
    const err = new Error(`Translation stopped at part ${failed.part} of ${jobs.length} (${failed.error}). Your text was not changed — please try again.`);
    err.failedPart = failed.part; err.totalParts = jobs.length;
    throw err;
  }
  const result = parts.map(p => {
    if (p.raw !== undefined) return p.raw;
    const joined = p.out.map(s => s.trim()).join(' ');
    return p.lead + (p.html ? encodeEnt(joined) : joined) + p.trail;
  }).join('');
  return { translation: result, parts: jobs.length };
}

router.post('/', auth, async (req, res) => {
  try {
    const { text, from, to } = req.body || {};
    if (typeof text !== 'string' || !text.trim() || !LANGS[from] || !LANGS[to]) return res.status(400).json({ message: 'text, from and to (en|bn) are required' });
    if (from === to) return res.json({ translation: text, parts: 0 });
    if (text.length > MAX_TOTAL) return res.status(413).json({ message: `Text is too long to translate in one go (${text.length} chars, max ${MAX_TOTAL}).` });
    const out = await translateText(text, LANGS[from], LANGS[to]);
    res.json({ ...out, provider: 'google-web+mymemory-fallback' });
  } catch (err) {
    res.status(502).json({ message: err.message || 'Translation service unavailable', retryable: true, failedPart: err.failedPart, totalParts: err.totalParts });
  }
});

module.exports = router;
module.exports._internals = { segment, splitLong, translateText };

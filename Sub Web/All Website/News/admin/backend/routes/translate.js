const express = require('express');
const auth = require('../middleware/auth');
const router = express.Router();

const LANG_MAP = { en: 'en', bn: 'bn-BD' };
const CHUNK_SIZE = 450;

function splitText(text) {
  const paras = text.split(/\n\n+/);
  const chunks = [];
  for (const para of paras) {
    if (para.length <= CHUNK_SIZE) { if (para.trim()) chunks.push(para.trim()); continue; }
    const sents = para.split(/(?<=[।\.!?])\s+/);
    let cur = '';
    for (const s of sents) {
      if (cur.length + s.length + 1 > CHUNK_SIZE && cur) { chunks.push(cur.trim()); cur = s; }
      else cur += (cur ? ' ' : '') + s;
    }
    if (cur.trim()) chunks.push(cur.trim());
  }
  return chunks.filter(c => c.length > 0);
}

router.post('/', auth, async (req, res) => {
  const { text, from, to } = req.body;
  if (!text || !from || !to) return res.status(400).json({ message: 'text, from, to required' });
  const lf = LANG_MAP[from] || from;
  const lt = LANG_MAP[to] || to;
  async function doChunk(t) {
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(t) + '&langpair=' + lf + '|' + lt;
    const r = await fetch(url);
    const d = await r.json();
    if (d.responseStatus !== 200) throw new Error(d.responseDetails || 'Translation chunk failed');
    return d.responseData.translatedText;
  }
  if (text.length <= CHUNK_SIZE) {
    try { return res.json({ translation: await doChunk(text) }); }
    catch (err) { return res.status(502).json({ message: err.message || 'Translation service unavailable' }); }
  }
  const chunks = splitText(text);
  try {
    const out = [];
    for (const c of chunks) {
      out.push(await doChunk(c));
      await new Promise(r => setTimeout(r, 200));
    }
    res.json({ translation: out.join('\n\n') });
  } catch (err) {
    res.status(502).json({ message: err.message || 'Translation service unavailable' });
  }
});

module.exports = router;

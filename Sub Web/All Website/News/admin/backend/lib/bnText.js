/**
 * Bangla headlines and summaries for stories that have none (most are imported in English).
 * Translated on demand, cached in a file; the articles in the database are never changed.
 */
const fs = require('fs');
const path = require('path');
require('./publicDns');
const { translateText } = require('../routes/translate')._internals;

const FILE = path.join(__dirname, '..', '.bn-cache.json');
const MAX_ENTRIES = 6000;
let cache = {};
try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* first run */ }

const pending = new Map();
const failedAt = new Map();
let active = 0;
const waiting = [];
let saveTimer = null;

function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const keys = Object.keys(cache);
    keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).forEach(k => delete cache[k]);
    fs.writeFile(FILE, JSON.stringify(cache), () => {});
  }, 2000);
}

function pump() {
  while (active < 4 && waiting.length) {
    active += 1;
    waiting.shift()().finally(() => { active -= 1; pump(); });
  }
}

function translate(text) {
  if (cache[text] || Date.now() - (failedAt.get(text) || 0) < 600_000 || waiting.length > 200) return null;
  if (!pending.has(text)) {
    pending.set(text, new Promise(resolve => {
      waiting.push(() => translateText(text, 'en', 'bn')
        .then(out => { cache[text] = out.translation; save(); })
        .catch(e => { failedAt.set(text, Date.now()); console.warn(`bn translation: ${e.message}`); })
        .finally(() => { pending.delete(text); resolve(); }));
    }));
    pump();
  }
  return pending.get(text);
}

/** Fills title_bn / summary_bn in place; whatever is not ready within waitMs stays English for now. */
async function addBangla(rows, waitMs = 6000) {
  const list = rows.filter(Boolean).slice(0, 20);
  const jobs = list.flatMap(r => [!r.title_bn && r.title_en, !r.summary_bn && r.summary_en]).filter(Boolean).map(translate).filter(Boolean);
  let timer;
  await Promise.race([Promise.all(jobs), new Promise(done => { timer = setTimeout(done, waitMs); })]);
  clearTimeout(timer);
  for (const r of list) {
    for (const field of ['title', 'summary']) {
      const source = r[`${field}_en`];
      if (!r[`${field}_bn`] && source && cache[source]) { r[`${field}_bn`] = cache[source]; r.machine_translated = true; }
    }
  }
}

module.exports = { addBangla };

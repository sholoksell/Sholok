// Safe date helpers: never produce NaN / Invalid Date.
// Accepts ISO strings, MySQL "YYYY-MM-DD HH:mm:ss", Date objects and unix seconds/milliseconds.
export function parseDate(v) {
  if (v === null || v === undefined || v === '') return null;
  let d;
  if (v instanceof Date) d = v;
  else if (typeof v === 'number') d = new Date(v < 1e12 ? v * 1000 : v);
  else {
    let s = String(v).trim();
    if (!s || s.startsWith('0000-00-00')) return null;
    if (/^\d{4}-\d{2}-\d{2} \d/.test(s)) s = s.replace(' ', 'T');
    d = new Date(s);
  }
  return Number.isNaN(d.getTime()) ? null : d;
}

// Best available publish date of an article (API field is publish_at; others kept for compatibility)
export function articleDate(a) {
  if (!a) return null;
  return parseDate(a.publish_at) || parseDate(a.published_at) || parseDate(a.created_at) || null;
}

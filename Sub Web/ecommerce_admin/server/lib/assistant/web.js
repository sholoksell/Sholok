/** Outside information that needs no account or key. Everything is labelled as not from Sholok. */
require('../publicDns');

const UA = { 'User-Agent': 'SholokSuggestion/1.0 (https://sholok.com)' };
const FILLER = /\b(what|who|where|when|why|how|is|are|was|were|the|a|an|of|about|tell|me|explain|please|define|meaning|information|details|in|on|bangla|english|ki|ke|kothay|somporke|shomporke|bolo|bolun)\b|সম্পর্কে|সম্বন্ধে|বিষয়ে|বিস্তারিত|বলো|বলুন|বল|জানাও|জানান|কী|কি|কে|কোথায়|কাকে|বলে|হলো|হল|এর|ব্যাখ্যা|করো|করুন|দাও|দিন|[?।!.,:'"]/gi;

const topic = text => String(text).replace(FILLER, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
const words = text => String(text).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length > 1);

function createWeb({ fetchImpl = fetch } = {}) {
  const json = async (url, options = {}) => {
    const res = await fetchImpl(url, { ...options, headers: { ...UA, ...options.headers }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };

  /** Wikipedia summary for a question, only when the article is really about what was asked. */
  async function wikipedia(question, lang = 'en') {
    const q = topic(question);
    if (!q) return null;
    const asked = words(q);
    for (const site of [...new Set([/[\u0980-\u09FF]/.test(q) || lang === 'bn' ? 'bn' : 'en', /[\u0980-\u09FF]/.test(q) ? 'bn' : 'en'])]) {
      try {
        const api = `https://${site}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exsentences=4&gsrsearch=${encodeURIComponent(q)}`;
        const pages = Object.values((await json(api)).query?.pages || {}).sort((a, b) => a.index - b.index);
        const page = pages.find(p => {
          const title = words(p.title.replace(/\(.*?\)/g, ''));
          const shared = title.filter(t => asked.some(w => w.startsWith(t) || t.startsWith(w))).length;
          return p.extract && title.length && shared / Math.max(title.length, asked.length) >= 0.5;
        });
        if (page) return { title: page.title, extract: page.extract.trim().slice(0, 900), url: `https://${site}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}` };
      } catch (error) { console.warn(`assistant web: ${error.message}`); }
    }
    return null;
  }

  /** Google's public endpoint first; MyMemory when it refuses (both free, no key). */
  async function translate(text, to) {
    try { return await viaGoogle(text, to); }
    catch (error) {
      console.warn(`assistant web: ${error.message}, trying the second translator`);
      const from = /[\u0980-\u09FF]/.test(text) ? 'bn' : 'en';
      if (from === to || Buffer.byteLength(text) > 450) throw error;
      const data = await json(`https://api.mymemory.translated.net/get?langpair=${from}|${to}&q=${encodeURIComponent(text)}`);
      const out = data?.responseData?.translatedText;
      if (Number(data?.responseStatus) !== 200 || !out || /MYMEMORY WARNING|LIMIT/i.test(out)) throw error;
      return out.trim();
    }
  }

  async function viaGoogle(text, to) {
    const data = await json('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=' + to, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ q: text }),
    });
    const out = (data?.[0] || []).map(part => part?.[0] || '').join('').trim();
    if (!out) throw new Error('empty translation');
    return out;
  }

  /** Search pages on other websites. These are searches to open, not checked results. */
  const shoppingLinks = query => {
    const q = encodeURIComponent(query);
    return [
      { title: `Daraz: ${query}`, url: `https://www.daraz.com.bd/catalog/?q=${q}` },
      { title: `Google: ${query}`, url: `https://www.google.com/search?q=${encodeURIComponent(`${query} price in Bangladesh`)}` },
      { title: `Amazon: ${query}`, url: `https://www.amazon.com/s?k=${q}` },
    ];
  };

  return { wikipedia, translate, shoppingLinks };
}

module.exports = { createWeb, topic };

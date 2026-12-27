'use strict';
require('dotenv').config();
const https = require('https');
const http  = require('http');
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'sholok_news',
  waitForConnections: true,
  connectionLimit: 3,
});

const FEEDS = [
  // ── NEWS / NATIONAL ──────────────────────────────────────────
  { url: 'https://www.thedailystar.net/news/bangladesh/rss.xml',  sourceName: 'The Daily Star', categorySlug: 'national',       maxItems: 10, scrapeOg: true },
  { url: 'https://www.thedailystar.net/news/politics/rss.xml',    sourceName: 'The Daily Star', categorySlug: 'politics',       maxItems: 10, scrapeOg: true },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml',           sourceName: 'BBC News',       categorySlug: 'world',          maxItems: 15, scrapeOg: false },

  // ── TECHNOLOGY ───────────────────────────────────────────────
  { url: 'https://www.wired.com/feed/rss',                        sourceName: 'Wired',          categorySlug: 'technology',     maxItems: 15, scrapeOg: false },
  { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',      sourceName: 'BBC Technology', categorySlug: 'technology',     maxItems: 15, scrapeOg: true  },
  { url: 'https://feeds.arstechnica.com/arstechnica/index', sourceName: 'Ars Technica',   categorySlug: 'technology',     maxItems: 15, scrapeOg: false },
  { url: 'https://www.engadget.com/rss.xml',                 sourceName: 'Engadget',         categorySlug: 'technology',     maxItems: 15, scrapeOg: false },
  { url: 'https://towardsai.net/feed',                       sourceName: 'Towards AI',       categorySlug: 'technology',     maxItems: 10, scrapeOg: false },

  // ── WEBTOON / ENTERTAINMENT ──────────────────────────────────
  { url: 'https://kotaku.com/rss',                                 sourceName: 'Kotaku',         categorySlug: 'entertainment',  maxItems: 12, scrapeOg: false },
  { url: 'https://www.cbr.com/feed/',                              sourceName: 'CBR',            categorySlug: 'entertainment',  maxItems: 10, scrapeOg: false },
  // IGN removed: too many shopping deal articles
  { url: 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', sourceName: 'BBC Entertainment', categorySlug: 'entertainment', maxItems: 10, scrapeOg: false },

  // ── FASHION & BEAUTY ─────────────────────────────────────────
  { url: 'https://fashionista.com/feed',                           sourceName: 'Fashionista',    categorySlug: 'fashion',        maxItems: 15, scrapeOg: false },

  // ── LIVING ───────────────────────────────────────────────────
  { url: 'https://lifehacker.com/rss',                             sourceName: 'Lifehacker',     categorySlug: 'living',         maxItems: 15, scrapeOg: true  },

  // ── FOOD ─────────────────────────────────────────────────────
  { url: 'https://www.bonappetit.com/feed/rss',                    sourceName: 'Bon Appétit',    categorySlug: 'food',           maxItems: 15, scrapeOg: false },
  { url: 'https://www.bbcgoodfood.com/feed',                       sourceName: 'BBC Good Food',  categorySlug: 'food',           maxItems: 10, scrapeOg: false },

  // ── BOOKS ────────────────────────────────────────────────────
  { url: 'https://rss.nytimes.com/services/xml/rss/nyt/Books.xml', sourceName: 'NYT Books',      categorySlug: 'books',          maxItems: 15, scrapeOg: false },
  { url: 'https://feeds.npr.org/1032/rss.xml',                     sourceName: 'NPR Books',      categorySlug: 'books',          maxItems: 10, scrapeOg: true  },

  // ── KNOWLEDGE ────────────────────────────────────────────────
  { url: 'https://www.sciencedaily.com/rss/all.xml',               sourceName: 'Science Daily',  categorySlug: 'science',        maxItems: 15, scrapeOg: true  },
  { url: 'https://www.wired.com/feed/category/science/latest/rss', sourceName: 'Wired Science',  categorySlug: 'science',        maxItems: 10, scrapeOg: false },

  // ── HEALTH ───────────────────────────────────────────────────
  { url: 'https://feeds.bbci.co.uk/news/health/rss.xml',           sourceName: 'BBC Health',     categorySlug: 'health',         maxItems: 15, scrapeOg: false },

  // ── HOME & LIFESTYLE ─────────────────────────────────────────
  { url: 'https://www.dezeen.com/feed/',                           sourceName: 'Dezeen',         categorySlug: 'living',      maxItems: 15, scrapeOg: false },
  { url: 'https://www.apartmenttherapy.com/main.rss',              sourceName: 'Apartment Therapy', categorySlug: 'living',   maxItems: 10, scrapeOg: true  },

  // ── SPORTS ───────────────────────────────────────────────────
  { url: 'https://feeds.bbci.co.uk/sport/rss.xml',                 sourceName: 'BBC Sport',      categorySlug: 'sports',         maxItems: 15, scrapeOg: false },

  // ── BUSINESS ────────────────────────────────────────────────
  { url: 'https://feeds.bbci.co.uk/news/business/rss.xml',         sourceName: 'BBC Business',   categorySlug: 'business',       maxItems: 15, scrapeOg: false },
];

// ── HTTP helpers ─────────────────────────────────────────────────────────────
function fetchURL(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    if (redirects < 0) return reject(new Error('Too many redirects'));
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SholokRSS/3.0)' },
      timeout: 15000,
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const loc = res.headers.location;
        const next = loc.startsWith('http') ? loc : new URL(loc, url).href;
        res.resume();
        return fetchURL(next, redirects - 1).then(resolve, reject);
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    req.on('error', reject);
  });
}

// ── Text helpers ─────────────────────────────────────────────────────────────
function stripHtml(str) {
  return str.replace(/<[^>]*>/g, '').trim();
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&nbsp;/g, ' ');
}

function extractTag(xml, tag) {
  const cdataRe = new RegExp('<' + tag + '[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*<\\/' + tag + '>', 'i');
  let m = cdataRe.exec(xml);
  if (m) return decodeEntities(stripHtml(m[1])).trim();
  const plainRe = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i');
  m = plainRe.exec(xml);
  if (m) return decodeEntities(stripHtml(m[1])).trim();
  return null;
}

function extractAttr(xml, tag, attr) {
  const re = new RegExp('<' + tag + '[^>]+' + attr + '=["\']([^"\']+)["\']', 'i');
  const m = re.exec(xml);
  return m ? m[1] : null;
}

function decodeAmp(s) {
  return s ? s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>') : s;
}

function extractImageFromItem(item) {
  // media:content url
  let m = /media:content[^>]+url=["']([^"']+)["']/i.exec(item);
  if (m && isImageUrl(m[1])) return decodeAmp(m[1]);
  // enclosure image
  m = /enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image/i.exec(item);
  if (!m) m = /enclosure[^>]+type=["']image[^>]+url=["']([^"']+)["']/i.exec(item);
  if (m && isImageUrl(m[1])) return decodeAmp(m[1]);
  // media:thumbnail
  m = /media:thumbnail[^>]+url=["']([^"']+)["']/i.exec(item);
  if (m && isImageUrl(m[1])) return decodeAmp(m[1]);
  // <image><url>
  m = /<image[^>]*>\s*<url[^>]*>([^<]+)<\/url>/i.exec(item);
  if (m && isImageUrl(m[1])) return decodeAmp(m[1]);
  return null;
}

function isImageUrl(url) {
  return url && url.startsWith('http') && !/logo|icon|avatar|sprite/i.test(url);
}

// ── OG image scraping ────────────────────────────────────────────────────────
async function fetchOgImage(articleUrl) {
  try {
    const html = await fetchURL(articleUrl);
    const m = /property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)
           || /content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
    if (m && m[1] && isImageUrl(m[1]) && !m[1].includes('logo')) return m[1];
  } catch (_) {}
  return null;
}

// ── RSS parser ───────────────────────────────────────────────────────────────
function parseRSS(xml) {
  const items = [];
  const parts = xml.split('</item>');
  for (const part of parts) {
    const start = part.lastIndexOf('<item');
    if (start === -1) continue;
    const item = part.slice(start);
    const title = extractTag(item, 'title');
    const link  = extractTag(item, 'link') || extractAttr(item, 'link', 'href');
    const desc  = extractTag(item, 'description') || extractTag(item, 'summary');
    const image = extractImageFromItem(item);
    const pubAt = extractTag(item, 'pubDate') || extractTag(item, 'published') || extractTag(item, 'updated');
    if (!title || !link) continue;
    items.push({ title, link, description: desc, image, pubAt });
  }
  return items;
}

// ── DB helpers ───────────────────────────────────────────────────────────────
const categoryCache = {};
async function getCategoryId(slug) {
  if (categoryCache[slug] !== undefined) return categoryCache[slug];
  const [[row]] = await pool.query('SELECT id FROM news_categories WHERE slug=? LIMIT 1', [slug]);
  categoryCache[slug] = row ? row.id : null;
  return categoryCache[slug];
}

const sourceCache = {};
async function getOrCreateSource(name) {
  if (sourceCache[name] !== undefined) return sourceCache[name];
  const [[row]] = await pool.query('SELECT id FROM news_sources WHERE name=? LIMIT 1', [name]);
  if (row) { sourceCache[name] = row.id; return row.id; }
  const [r] = await pool.query('INSERT INTO news_sources (name, url, is_active) VALUES (?,?,1)', [name, '']);
  sourceCache[name] = r.insertId;
  return r.insertId;
}

function slugify(text) {
  return text.toLowerCase()
    .replace(/[^\w\s-]/g, '').replace(/\s+/g, '-')
    .replace(/-+/g, '-').slice(0, 90);
}

async function uniqueSlug(base) {
  let slug = slugify(base), suffix = 0;
  while (true) {
    const [[row]] = await pool.query(
      'SELECT id FROM news_articles WHERE slug=? LIMIT 1',
      [suffix ? `${slug}-${suffix}` : slug]
    );
    if (!row) return suffix ? `${slug}-${suffix}` : slug;
    suffix++;
  }
}

async function insertArticle(item, categoryId, sourceId, scrapeOg) {
  const SKIP = /is hiring|is seeking|are hiring|internship|account coordinator|account executive|drops to \$\d|off at amazon|plummets to|best gift under|just-discounted|arrives before christmas|today\.\*deal|deal alert|coupon|promo code|\d+% off|% off \w|discount code/i;
  if (SKIP.test(item.title)) return false;

  const [[exists]] = await pool.query(
    'SELECT id FROM news_articles WHERE source_url=? LIMIT 1', [item.link]
  );
  if (exists) return false;

  let image = item.image || null;
  if (!image && scrapeOg && item.link) {
    image = await fetchOgImage(item.link);
  }

  const slug  = await uniqueSlug(item.title);
  const pubAt = item.pubAt ? new Date(item.pubAt) : new Date();
  const now   = new Date();

  await pool.query(`
    INSERT INTO news_articles
      (title_en, title_bn, slug, summary_en, featured_image,
       category_id, source_id, source_url, author_id,
       status, is_featured, is_breaking, is_political,
       publish_at, created_at, updated_at)
    VALUES (?,NULL,?,?,?,?,?,?,NULL,'published',0,0,0,?,?,?)`,
    [item.title, slug,
     item.description ? item.description.slice(0, 500) : null,
     image, categoryId, sourceId, item.link,
     pubAt, now, now]
  );
  return true;
}

// ── National images: retry ───────────────────────────────────────────────────
// The national feed carries no images, so they are read from each article page. A page can come back
// without its photo at import time; keep retrying those rows instead of leaving them blank for good.
async function fillMissingNationalImages({ days = 3, limit = 30, dryRun = false } = {}) {
  const [rows] = await pool.query(
    `SELECT a.id, a.source_url FROM news_articles a
       JOIN news_categories c ON c.id = a.category_id
      WHERE c.slug = 'national' AND (a.featured_image IS NULL OR a.featured_image = '')
        AND a.source_url LIKE 'https://www.thedailystar.net/%'
        AND a.created_at >= NOW() - INTERVAL ? DAY
      ORDER BY a.publish_at DESC, a.id DESC LIMIT ?`,
    [days, limit]
  );
  let filled = 0;
  for (const row of rows) {
    const image = await fetchOgImage(row.source_url);
    if (!image) continue;
    if (!dryRun) {
      await pool.query(
        "UPDATE news_articles SET featured_image=?, updated_at=updated_at WHERE id=? AND (featured_image IS NULL OR featured_image='')",
        [decodeAmp(image), row.id]
      );
    }
    filled++;
  }
  console.log(`  [national images] ${dryRun ? 'would fill' : 'filled'} ${filled}/${rows.length} missing`);
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function runFetch() {
  console.log(`[${new Date().toISOString()}] RSS fetch v3 started — ${FEEDS.length} feeds`);
  let totalNew = 0;

  for (const feed of FEEDS) {
    console.log(`  [${feed.sourceName}] → ${feed.categorySlug}`);
    try {
      const xml      = await fetchURL(feed.url);
      const items    = parseRSS(xml).slice(0, feed.maxItems);
      console.log(`    parsed ${items.length} items`);

      const categoryId = await getCategoryId(feed.categorySlug);
      if (!categoryId) {
        console.log(`    SKIP — unknown category: ${feed.categorySlug}`);
        continue;
      }
      const sourceId = await getOrCreateSource(feed.sourceName);

      let inserted = 0;
      for (const item of items) {
        const ok = await insertArticle(item, categoryId, sourceId, feed.scrapeOg);
        if (ok) inserted++;
      }
      console.log(`    inserted ${inserted}/${items.length}`);
      totalNew += inserted;
    } catch (err) {
      console.error(`    ERROR: ${err.message}`);
    }
  }

  await fillMissingNationalImages().catch(err => console.error(`  [national images] ERROR: ${err.message}`));

  console.log(`[${new Date().toISOString()}] Done — ${totalNew} new articles total`);
  await pool.end();
}

// `--national-images` fills every older national article too (add `--dry-run` to only count).
const run = process.argv.includes('--national-images')
  ? () => fillMissingNationalImages({ days: 36500, limit: 1000, dryRun: process.argv.includes('--dry-run') }).then(() => pool.end())
  : runFetch;

run().catch(err => { console.error(err); process.exit(1); });

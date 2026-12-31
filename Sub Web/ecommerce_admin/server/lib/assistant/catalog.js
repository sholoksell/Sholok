/** Read-only catalog access. Every product card is built here, from the database, never from AI text. */
const fs = require('fs');
const path = require('path');
const { analyzeQuery, hasTerm, CATALOG_WORDS } = require('./nlu');

const SHOP_URL = 'https://shopping.sholok.com';
const UPLOADS = path.join(__dirname, '..', '..', 'uploads');

const VISIBLE = `p.status IN ('active','published') AND p.approval_status = 'approved'
  AND p.visibility = 'visible' AND p.deleted_at IS NULL AND p.regular_price > 0`;

/** Description HTML as separate lines, one per paragraph or bullet. */
const lines = html => String(html || '').split(/<\/(?:p|li|h\d|div)>|<br\s*\/?>|\n/i).map(part => plain(part)).filter(Boolean).slice(0, 20);

const plain = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

/** True when the words differ by one added, dropped, changed or swapped letter. */
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function createCatalog({ db, priceLines, fileExists = fs.existsSync }) {
  async function rows(ids) {
    const [products] = await db.query(
      `SELECT p.id, p.name, p.name_bn, p.slug, p.short_description, p.description, p.short_description_bn, p.description_bn, p.weight_kg, p.category_id, p.brand_id, p.vendor_id,
              p.regular_price, p.sale_price, p.stock, p.thumbnail, p.featured, b.name AS brand_name
       FROM products p LEFT JOIN brands b ON b.id = p.brand_id
       WHERE ${VISIBLE} ${ids ? 'AND p.id IN (?)' : ''} ORDER BY p.created_at DESC LIMIT 2000`, ids ? [ids] : []);
    return products;
  }

  async function categoryMap() {
    const [cats] = await db.query('SELECT id, name, name_bn, slug, parent_id FROM categories WHERE is_active = 1 AND deleted_at IS NULL');
    return new Map(cats.map(c => [c.id, c]));
  }

  function categoryPath(map, id) {
    const names = [];
    for (let c = map.get(id), depth = 0; c && depth < 6; c = map.get(c.parent_id), depth++) names.unshift(c.name, c.name_bn || '');
    return names.filter(Boolean);
  }

  /** The product's own uploaded file, or nothing. A missing file is never replaced by another picture. */
  function imageFor(thumbnail) {
    if (!thumbnail) return null;
    if (/^https:\/\//i.test(thumbnail)) return thumbnail;
    const name = thumbnail.match(/^\/?uploads\/([^?#]+)$/);
    if (!name || name[1].includes('..') || !fileExists(path.join(UPLOADS, name[1]))) return null;
    return `/uploads/${name[1].split('/').map(encodeURIComponent).join('/')}`;
  }

  /** Current selling price comes from the same engine as the storefront and checkout. */
  async function cards(products, map) {
    if (!products.length) return [];
    const priced = await priceLines({ lines: products.map(product => ({ product, quantity: 1 })), customerId: null, listing: true });
    const lines = new Map(priced.map(l => [l.productId, l]));
    return products.map(p => {
      const line = lines.get(p.id);
      const regular = Number(p.regular_price);
      const price = Number(line ? line.unitPrice : (p.sale_price > 0 && Number(p.sale_price) < regular ? p.sale_price : regular));
      const names = categoryPath(map, p.category_id);
      const own = map.get(p.category_id);
      return {
        id: p.id, name: p.name, nameBn: p.name_bn || null, slug: p.slug,
        image: imageFor(p.thumbnail),
        category: own ? own.name : null, categoryPath: names, brand: p.brand_name || null,
        price, regularPrice: regular,
        discountPercent: price < regular ? Math.round((regular - price) * 100 / regular) : 0,
        stock: Number(p.stock), inStock: Number(p.stock) > 0,
        url: `${SHOP_URL}/product/${encodeURIComponent(p.slug)}`,
        summary: plain(p.short_description || p.description).slice(0, 300) || null,
      };
    });
  }

  /**
   * @param q { query, minPrice, maxPrice, brand, inStockOnly, discountOnly, limit, sort }
   * A named product type must actually be in the catalog; we never substitute something else.
   */
  async function search(q = {}) {
    const a = analyzeQuery(String(q.query || ''));
    const min = Number(q.minPrice ?? a.budget.min) || 0;
    const max = Number(q.maxPrice ?? a.budget.max) || Infinity;
    const [products, map] = await Promise.all([rows(), categoryMap()]);
    const [brandRows] = await db.query('SELECT name FROM brands WHERE is_active = 1');
    const brandWanted = String(q.brand || '').toLowerCase()
      || brandRows.map(b => b.name.toLowerCase()).find(b => hasTerm(String(q.query || '').toLowerCase(), b)) || '';

    let scored = products.map(p => {
      const title = `${p.name} ${p.name_bn || ''}`.normalize('NFC').toLowerCase();
      const text = `${title} ${categoryPath(map, p.category_id).join(' ')} ${p.brand_name || ''}`.normalize('NFC').toLowerCase();
      const nounHit = a.nouns.filter(n => CATALOG_WORDS[n].some(t => hasTerm(text, t)));
      const wordHit = a.words.filter(w => text.includes(w));
      const audienceHit = a.audience.filter(x => hasTerm(text, x === 'women' ? "women's" : x === 'men' ? "men's" : 'baby') || hasTerm(text, x));
      return { p, text, nounHit, wordHit, audienceHit, score: nounHit.length * 10 + wordHit.length * 3 + audienceHit.length + (p.stock > 0 ? 0.5 : 0) };
    });

    // One typing mistake in a longer word ("chrizma", "embroiderd") still finds the product.
    if (!a.nouns.length && a.words.length && !scored.some(s => s.wordHit.length)) {
      const vocabulary = [...new Set(scored.flatMap(s => s.text.match(/[a-z]{4,}/g) || []))];
      const fixed = a.words.map(w => (w.length >= 4 && vocabulary.find(v => oneEdit(w, v))) || w);
      for (const s of scored) { s.wordHit = fixed.filter(w => s.text.includes(w)); s.score += s.wordHit.length * 3; }
    }

    if (a.nouns.length) scored = scored.filter(s => s.nounHit.length);
    else if (a.words.length) scored = scored.filter(s => s.wordHit.length);
    if (a.audience.length) scored = scored.filter(s => s.audienceHit.length);
    if (brandWanted) scored = scored.filter(s => String(s.p.brand_name || '').toLowerCase() === brandWanted || s.text.includes(brandWanted));
    if (q.inStockOnly) scored = scored.filter(s => s.p.stock > 0);

    scored.sort((x, y) => y.score - x.score);
    let found = await cards(scored.map(s => s.p), map);
    found = found.filter(c => c.price >= min && c.price <= max);
    if (q.discountOnly ?? a.discountOnly) found = found.filter(c => c.discountPercent > 0);
    const sort = q.sort || (a.cheapest ? 'price_asc' : '');
    if (sort === 'price_asc') found.sort((x, y) => x.price - y.price);
    if (sort === 'price_desc') found.sort((x, y) => y.price - x.price);
    const total = found.length;
    if (q.exclude) found = found.filter(c => !q.exclude.includes(c.id));
    return { total, left: found.length, products: found.slice(0, Math.min(Number(q.limit) || 6, 8)) };
  }

  async function details(ids) {
    const wanted = [...new Set((ids || []).map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 4);
    if (!wanted.length) return [];
    const [products, map] = await Promise.all([rows(wanted), categoryMap()]);
    const found = await cards(products, map);
    return wanted.map(id => found.find(c => c.id === id)).filter(Boolean);
  }

  async function compare(ids) {
    const products = await details(ids);
    if (!products.length) return { products: [], rows: [] };
    const [reviews] = await db.query(
      `SELECT product_id, COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE status = 'approved' AND product_id IN (?) GROUP BY product_id`,
      [products.map(p => p.id)]);
    const rating = p => {
      const r = reviews.find(x => x.product_id === p.id);
      return r ? `${Number(r.avg).toFixed(1)} / 5 (${r.n})` : null;
    };
    const row = (label, get) => ({ label, values: products.map(p => get(p) ?? null) });
    return {
      products,
      rows: [
        row('Price', p => `৳${p.price.toLocaleString('en-US')}`),
        row('Regular price', p => `৳${p.regularPrice.toLocaleString('en-US')}`),
        row('Discount', p => (p.discountPercent ? `${p.discountPercent}%` : 'None')),
        row('Brand', p => p.brand),
        row('Category', p => p.category),
        row('Availability', p => (p.inStock ? `In stock (${p.stock})` : 'Out of stock')),
        row('Rating', rating),
        row('Warranty', () => null),
      ],
    };
  }

  /** Everything recorded about one product, for explaining it. */
  async function full(id) {
    const [card] = await details([id]);
    if (!card) return null;
    const [[row], map, [variants], [reviews]] = await Promise.all([
      rows([card.id]), categoryMap(),
      db.query('SELECT name, price, sale_price, stock FROM product_variants WHERE product_id IN (?)', [[card.id]]),
      db.query("SELECT rating, comment FROM reviews WHERE status = 'approved' AND product_id IN (?) ORDER BY created_at DESC LIMIT 50", [[card.id]]),
    ]);
    const categoryNames = [];
    for (let c = map.get(row.category_id), depth = 0; c && depth < 6; c = map.get(c.parent_id), depth++) categoryNames.unshift({ name: c.name, bn: c.name_bn || null });
    return {
      ...card, categoryNames,
      details: lines(row.description || row.short_description),
      detailsBn: lines(row.description_bn || row.short_description_bn),
      weightKg: Number(row.weight_kg) || null,
      variants: (variants || []).map(v => ({ name: v.name, price: Number(v.sale_price || v.price) || null, stock: v.stock })),
      reviewCount: (reviews || []).length,
      rating: (reviews || []).length ? (reviews.reduce((n, r) => n + Number(r.rating), 0) / reviews.length).toFixed(1) : null,
      reviews: (reviews || []).map(r => plain(r.comment).slice(0, 160)).filter(Boolean).slice(0, 3),
    };
  }

  /** Other in-stock products in the same category (then its parent), cheapest first. */
  async function similar(id, { cheaper = false, limit = 4, exclude = [] } = {}) {
    const [products, map] = await Promise.all([rows(), categoryMap()]);
    const own = products.find(p => p.id === Number(id));
    if (!own) return [];
    const others = products.filter(p => p.id !== own.id && p.stock > 0 && !exclude.includes(p.id));
    let near = others.filter(p => p.category_id === own.category_id);
    const parent = map.get(own.category_id)?.parent_id;
    if (!near.length && parent) near = others.filter(p => map.get(p.category_id)?.parent_id === parent);
    let found = await cards(near, map);
    if (cheaper) {
      const [base] = await cards([own], map);
      found = found.filter(c => c.price < base.price);
    }
    return found.sort((x, y) => x.price - y.price).slice(0, limit);
  }

  /** Categories that currently have something to buy. */
  async function categories() {
    const [products, map] = await Promise.all([rows(), categoryMap()]);
    const top = new Map();
    for (const p of products) {
      let c = map.get(p.category_id);
      while (c && map.get(c.parent_id)) c = map.get(c.parent_id);
      if (c) top.set(c.name, (top.get(c.name) || 0) + 1);
    }
    return [...top].map(([name, count]) => ({ name, count }));
  }

  /** Every visible product's own photo files, for photo search. */
  async function photos() {
    const products = await rows();
    if (!products.length) return [];
    const [gallery] = await db.query('SELECT product_id, image_url FROM product_images WHERE product_id IN (?)', [products.map(p => p.id)]);
    const all = [...products.map(p => [p.id, p.thumbnail]), ...gallery.map(g => [g.product_id, g.image_url])];
    const seen = new Set();
    return all.flatMap(([id, url]) => {
      const name = String(url || '').match(/^\/?uploads\/([^?#]+)$/);
      if (!name || name[1].includes('..')) return [];
      const file = path.join(UPLOADS, name[1]);
      if (seen.has(`${id}|${file}`) || !fileExists(file)) return [];
      seen.add(`${id}|${file}`);
      return [{ id, file }];
    });
  }

  return { search, details, full, similar, compare, categories, photos };
}

module.exports = { createCatalog, SHOP_URL };

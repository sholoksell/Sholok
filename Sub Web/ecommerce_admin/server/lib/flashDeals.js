/**
 * One source of truth for flash sale timing and pricing: the public Flash Sale page,
 * product pages and checkout all use it. DATETIME columns hold UTC; admins work in
 * Bangladesh time (Asia/Dhaka, UTC+06:00, no daylight saving).
 */
const pool = require('../db');

const BD_OFFSET = '+06:00';
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** A value without an explicit offset is Bangladesh wall-clock time. Returns a Date, or null. */
function parseBdDateTime(value) {
  if (value instanceof Date) return value;
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?$/.exec(String(value || '').trim());
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}${m[3] || BD_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** What the product sells for outside a flash sale. */
function sellingPrice(p) {
  const regular = Number(p.regular_price) || 0;
  const sale = Number(p.sale_price) || 0;
  return sale > 0 && (regular === 0 || sale < regular) ? sale : regular;
}

/** The admin's per-product flash price wins; otherwise the campaign discount. Never above the selling price. */
function flashPrice(row) {
  const current = sellingPrice(row);
  let price = Number(row.flash_sale_price) || 0;
  if (price <= 0) {
    const value = Number(row.discount_value) || 0;
    price = row.discount_type === 'percentage' ? current * (1 - value / 100) : current - value;
  }
  return round2(Math.min(current, Math.max(0, price)));
}

/** Running deals, one per product (the cheapest), soonest ending first. */
async function activeDeals({ db = pool, productIds } = {}) {
  if (productIds && !productIds.length) return [];
  const [rows] = await db.query(
    `SELECT fs.id AS flash_sale_id, fs.title, fs.badge, fs.start_date, fs.end_date, fs.discount_type, fs.discount_value,
            fsp.flash_sale_price, fsp.flash_sale_quantity, fsp.per_customer_limit,
            p.id AS product_id, p.name, p.name_bn, p.slug, p.thumbnail, p.regular_price, p.sale_price, p.stock
       FROM flash_sales fs
       JOIN flash_sale_products fsp ON fsp.flash_sale_id = fs.id
       JOIN products p ON p.id = fsp.product_id AND p.deleted_at IS NULL AND p.status IN ('active','published')
      WHERE fs.is_active = 1 AND fs.start_date <= UTC_TIMESTAMP() AND fs.end_date > UTC_TIMESTAMP()
        ${productIds ? 'AND p.id IN (?)' : ''}
      ORDER BY fs.end_date ASC, fs.id ASC`,
    productIds ? [productIds] : []
  );
  const best = new Map();
  for (const row of rows) {
    const deal = { ...row, price: flashPrice(row) };
    const held = best.get(row.product_id);
    if (!held || deal.price < held.price) best.set(row.product_id, deal);
  }
  return [...best.values()];
}

/** Show the running flash price on already-formatted storefront products. */
async function applyDeals(products) {
  const deals = new Map((await activeDeals({ productIds: products.map(p => p._id) })).map(d => [d.product_id, d]));
  for (const product of products) {
    const deal = deals.get(product._id);
    if (!deal || deal.price >= sellingPrice(deal)) continue;
    product.salePrice = deal.price;
    product.price = deal.price;
    product.comparePrice = Number(deal.regular_price);
    product.flashSaleEndsAt = deal.end_date;
  }
  return products;
}

module.exports = { parseBdDateTime, sellingPrice, flashPrice, activeDeals, applyDeals };

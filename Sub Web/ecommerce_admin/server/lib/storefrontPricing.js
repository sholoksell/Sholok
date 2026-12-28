/**
 * Shows the current price on every public product response, whatever its shape (camelCase or
 * snake_case), and prices the cart. Read-only: order totals are calculated again at checkout.
 */
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { priceLines, publicDiscount, round2 } = require('./discountEngine');

const CUSTOMER_JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || 'sholok_customer_secret_key_2024';
const PRODUCT_COLUMNS = 'id, name, thumbnail, regular_price, sale_price, category_id, brand_id, vendor_id';
const PUBLIC_PATHS = /^\/api\/(products\/(public|featured\/list|best-sellers\/list|deals\/list|new-arrivals\/list)|trending-now\/published|search|stores|recommendations|wishlist|campaigns|brands)(\/|$)/;

/** Discounts for one customer must not leak to others, so an invalid or missing token just means "guest". */
function customerIdFrom(req) {
  try { return jwt.verify(req.headers.authorization.split(' ')[1], CUSTOMER_JWT_SECRET).id; } catch { return null; }
}

const idOf = o => Number(o.product_id ?? o.productId ?? o._id ?? o.id);

function collectProducts(node, found, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 6) return;
  if (Array.isArray(node)) { for (const n of node) collectProducts(n, found, depth); return; }
  if ((node.regularPrice != null || node.regular_price != null) && Number.isInteger(idOf(node))) found.push(node);
  for (const value of Object.values(node)) if (value && typeof value === 'object') collectProducts(value, found, depth + 1);
}

const conditions = d => ({
  id: d.id, name: d.name, description: d.description || '', type: d.value_type, value: Number(d.value),
  minPurchase: Number(d.min_purchase) || null, maxDiscount: Number(d.max_discount) || null, endsAt: d.ends_at,
});

async function priceBody(body, customerId) {
  const found = [];
  collectProducts(body, found);
  if (!found.length) return;
  const [rows] = await pool.query(`SELECT ${PRODUCT_COLUMNS} FROM products WHERE id IN (?)`, [[...new Set(found.map(idOf))]]);
  const priced = await priceLines({ lines: rows.map(product => ({ product, quantity: 1 })), customerId, listing: true });
  const lines = new Map(priced.map(l => [l.productId, l]));
  const products = new Map(rows.map(r => [r.id, r]));

  for (const item of found) {
    const line = lines.get(idOf(item));
    const row = products.get(idOf(item));
    // the regular price must agree, otherwise the id belongs to something else (a wishlist or order row)
    if (!line || Number(item.regularPrice ?? item.regular_price) !== Number(row.regular_price)) continue;
    if (line.offers.length) item.availableDiscounts = line.offers.map(conditions);
    if (!line.applied.length && !line.flash) continue;
    const regular = Number(row.regular_price);
    if ('regularPrice' in item) {
      item.salePrice = line.unitPrice; item.price = line.unitPrice; item.comparePrice = regular;
    } else {
      item.sale_price = line.unitPrice;
      if ('price' in item) item.price = line.unitPrice;
      if ('compare_price' in item) item.compare_price = regular;
    }
    if (line.flash) item.flashSaleEndsAt = line.flash.endsAt;
    if (line.applied.length) {
      const amount = round2(line.originalUnit - line.unitPrice);
      item.discountInfo = {
        originalPrice: line.originalUnit, discountedPrice: line.unitPrice, amount,
        percent: line.originalUnit ? Math.round(amount * 100 / line.originalUnit) : 0,
        applied: line.applied.map(publicDiscount),
      };
    }
  }
}

function middleware(req, res, next) {
  if (req.method !== 'GET' || !PUBLIC_PATHS.test(req.path)) return next();
  const json = res.json.bind(res);
  res.json = body => {
    res.json = json;
    if (res.statusCode >= 400) return json(body);
    const customerId = customerIdFrom(req);
    if (customerId) res.set('Cache-Control', 'private, no-store');
    priceBody(body, customerId)
      .catch(err => console.error('storefront pricing:', err.message))
      .finally(() => json(body));
    return res;
  };
  next();
}

// POST /api/pricing/cart { items: [{ productId, quantity }] }
const router = express.Router();
router.post('/cart', async (req, res) => {
  try {
    const wanted = new Map();
    for (const it of (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 100)) {
      const id = parseInt(it.productId, 10), qty = Math.trunc(Number(it.quantity));
      if (id > 0 && qty > 0 && qty <= 99) wanted.set(id, Math.min(99, (wanted.get(id) || 0) + qty));
    }
    if (!wanted.size) return res.json({ items: [], originalTotal: 0, totalDiscount: 0, total: 0 });
    const [rows] = await pool.query(
      `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id IN (?) AND deleted_at IS NULL AND status IN ('active','published')`, [[...wanted.keys()]]);
    const priced = await priceLines({ lines: rows.map(product => ({ product, quantity: wanted.get(product.id) })), customerId: customerIdFrom(req) });
    const items = priced.map(l => ({
      productId: l.productId, quantity: l.quantity, originalPrice: l.originalUnit, unitPrice: l.unitPrice, total: l.total,
      discountAmount: round2(l.originalTotal - l.total), flashSale: l.flash?.title || null, discounts: l.applied.map(publicDiscount),
    }));
    const sum = key => round2(items.reduce((s, i) => s + i[key], 0));
    const originalTotal = round2(priced.reduce((s, l) => s + l.originalTotal, 0));
    res.set('Cache-Control', 'no-store');
    res.json({ items, originalTotal, totalDiscount: sum('discountAmount'), total: sum('total') });
  } catch (error) {
    console.error('cart pricing:', error);
    res.status(500).json({ message: 'Could not price the cart.' });
  }
});

module.exports = { middleware, router, priceBody };

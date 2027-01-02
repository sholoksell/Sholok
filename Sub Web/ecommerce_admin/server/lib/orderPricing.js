/**
 * What a placed order cost before and after discounts. Everything is read from what was saved
 * when the order was placed (order_items, orders.discount, discount_usages.snapshot), so later
 * changes to products or discounts never alter an old order.
 */
const pool = require('../db');

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const offerLabel = s => `${s.name} (${s.type === 'percentage' ? `${Number(s.value)}% off` : `৳${Number(s.value).toLocaleString('en-BD')} off`})`;

/** Map orderId -> saved discount snapshots. */
async function usagesFor(orderIds, db = pool) {
  const map = new Map();
  if (!orderIds.length) return map;
  const [rows] = await db.query('SELECT order_id, amount, snapshot FROM discount_usages WHERE order_id IN (?) ORDER BY id', [orderIds]);
  for (const r of rows) {
    let snapshot;
    try { snapshot = JSON.parse(r.snapshot); } catch { continue; }
    if (!map.has(r.order_id)) map.set(r.order_id, []);
    map.get(r.order_id).push({ ...snapshot, amount: Number(r.amount) });
  }
  return map;
}

/** order: an orders row. items: order_items rows. usages: that order's snapshots. */
function orderPricing(order, items, usages = []) {
  const regular = new Map();
  usages.forEach(u => (u.lines || []).forEach(l => regular.set(Number(l.productId), Number(l.originalUnit))));
  const lines = items.map(it => {
    const price = Number(it.price) || 0;
    const before = regular.get(Number(it.product_id)) || 0;
    return { id: it.id, regularPrice: before > price ? before : price, price, quantity: Number(it.quantity) || 0 };
  });
  const subtotal = Number(order.subtotal) || 0;
  const itemSaving = round2(Math.max(0, lines.reduce((s, l) => s + (l.regularPrice - l.price) * l.quantity, 0)));
  const orderDiscount = Number(order.discount) || 0;
  const labels = [];
  if (itemSaving > 0) usages.forEach(u => labels.push(offerLabel(u)));
  if (orderDiscount > 0) labels.push(order.coupon_code ? `Promo ${order.coupon_code}` : 'Discount');
  return {
    items: lines,
    regularSubtotal: round2(subtotal + itemSaving),
    discountAmount: round2(itemSaving + orderDiscount),
    discountLabel: [...new Set(labels)].join(' + ') || 'Discount',
  };
}

module.exports = { orderPricing, usagesFor, offerLabel };

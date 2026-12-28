/**
 * Authoritative checkout pricing. Used by POST /customer-auth/checkout/quote (what the customer
 * sees) and by POST /customer-auth/orders (what is stored). Nothing price-related from the browser
 * is trusted: products, prices, stock, weight, coupon, bundle offers and delivery come from the DB.
 */
const pool = require('../db');
const { priceLines, publicDiscount, couponBlocker } = require('./discountEngine');
const { computeDeliveryCharge } = require('./deliveryCharge');
const { normalizePhone, OTHER_AREA, isCompleteRow, validateAddress, validateLocation } = require('./addressBook');

const MAX_LINES = 100;
const MAX_QTY = 99;
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function problem(code, message, extra = {}) { return { code, message, ...extra }; }

async function resolveAddress(db, customerId, input) {
  // input: { addressId } | { shippingAddress } (legacy inline address, never saved)
  if (input.addressId != null && input.addressId !== '') {
    const id = parseInt(input.addressId, 10);
    if (!Number.isInteger(id) || id <= 0) return { error: problem('ADDRESS_NOT_FOUND', 'Selected address was not found.') };
    // ownership is enforced in SQL: another customer's address is indistinguishable from a missing one
    const [[row]] = await db.query('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?', [id, customerId]);
    if (!row) return { error: problem('ADDRESS_NOT_FOUND', 'Selected address was not found.') };
    if (!isCompleteRow(row)) return { error: problem('ADDRESS_INCOMPLETE', 'This address needs more details (division, district, area). Please edit it first.', { addressId: id }) };
    const area = row.area === OTHER_AREA ? OTHER_AREA : row.area;
    return {
      addressId: id,
      snapshot: {
        name: row.name, phone: row.phone, street: row.street,
        division: row.division, district: row.city, area, otherArea: row.other_area || '',
        landmark: row.landmark || '', instructions: row.delivery_instructions || '',
        label: row.label,
      },
    };
  }
  // Delivery-fee preview while the address is still being typed: location only, never used to place an order.
  if (input.previewAddress && typeof input.previewAddress === 'object') {
    const { errors, value } = await validateLocation(input.previewAddress);
    if (Object.keys(errors).length) return { error: problem('ADDRESS_INVALID', Object.values(errors)[0]) };
    return { addressId: null, preview: true, snapshot: { name: '', phone: '', street: '', division: value.division, district: value.district, area: value.area, otherArea: '', landmark: '', instructions: '', label: 'Home' } };
  }
  const a = input.shippingAddress;
  // New-style inline address (division / district / area): same strict validation as a saved address, but not saved.
  if (a && typeof a === 'object' && a.division && (a.district || a.city) && a.area) {
    const { errors, value } = await validateAddress(a);
    if (Object.keys(errors).length) return { error: problem('ADDRESS_INVALID', Object.values(errors)[0], { fields: errors }) };
    return {
      addressId: null,
      snapshot: {
        name: value.name, phone: value.phone, street: value.street, division: value.division, district: value.district,
        area: value.area, otherArea: value.otherArea || '', landmark: value.landmark || '', instructions: value.deliveryInstructions || '', label: value.label,
      },
    };
  }
  if (a && typeof a === 'object') {
    const district = String(a.city || a.district || '').trim();
    const area = String(a.areaName || a.area || '').trim();
    const division = String(a.division || '').trim();
    if (!division || !district || !String(a.street || '').trim() || !String(a.name || '').trim() || !normalizePhone(a.phone)) {
      return { error: problem('ADDRESS_INCOMPLETE', 'Please provide a complete delivery address.') };
    }
    return {
      addressId: null,
      snapshot: {
        name: String(a.name).trim().slice(0, 255), phone: normalizePhone(a.phone), street: String(a.street).trim().slice(0, 500),
        division, district, area, otherArea: '', landmark: String(a.landmark || '').trim().slice(0, 255),
        instructions: String(a.deliveryInstructions || '').trim().slice(0, 2000), label: String(a.label || 'Home').slice(0, 20),
      },
    };
  }
  return { error: problem('ADDRESS_REQUIRED', 'Please select a delivery address.') };
}

async function evaluateCoupon(db, customerId, code, subtotal) {
  const [[c]] = await db.query('SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1', [code.toUpperCase()]);
  if (!c) return { error: problem('COUPON_INVALID', 'Coupon not found or inactive') };
  const now = new Date();
  if (c.start_date && new Date(c.start_date) > now) return { error: problem('COUPON_INVALID', 'Coupon not yet active') };
  if (c.end_date && new Date(c.end_date) < now) return { error: problem('COUPON_INVALID', 'Coupon expired') };
  if (c.usage_limit && c.used_count >= c.usage_limit) return { error: problem('COUPON_INVALID', 'Coupon usage limit reached') };
  if (Number(c.min_purchase_amount) && subtotal < Number(c.min_purchase_amount)) {
    return { error: problem('COUPON_INVALID', `Minimum purchase ৳${Number(c.min_purchase_amount)} required`) };
  }
  if (c.usage_per_customer) {
    const [[u]] = await db.query("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ? AND coupon_code = ? AND status <> 'cancelled'", [customerId, c.code]);
    if (Number(u.n) >= c.usage_per_customer) return { error: problem('COUPON_INVALID', 'You have already used this coupon') };
  }
  let discount = c.discount_type === 'percentage'
    ? Math.min((subtotal * Number(c.discount_value)) / 100, Number(c.max_discount_amount) || Infinity)
    : Number(c.discount_value);
  discount = round2(Math.min(discount, subtotal));
  return { coupon: { code: c.code, discount, discountType: c.discount_type, discountValue: Number(c.discount_value) } };
}

/**
 * @param input { items:[{productId,quantity}], addressId?, shippingAddress?, couponCode? }
 * @returns quote object. quote.problems lists blocking problems; quote.ok === (problems.length === 0)
 */
async function buildQuote(db, customerId, input = {}) {
  const problems = [];
  const raw = Array.isArray(input.items) ? input.items : [];
  if (!raw.length) problems.push(problem('CART_EMPTY', 'Your cart is empty.'));
  if (raw.length > MAX_LINES) problems.push(problem('CART_TOO_LARGE', 'Too many items in the cart.'));

  // merge duplicate lines; quantity is a clean integer 1..MAX_QTY
  const wanted = new Map();
  for (const it of raw.slice(0, MAX_LINES)) {
    const id = parseInt(it.productId ?? it._id ?? it.id, 10);
    const qty = Math.trunc(Number(it.quantity));
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(qty) || qty < 1) { problems.push(problem('ITEM_INVALID', 'An item in the cart is invalid.')); continue; }
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  const ids = [...wanted.keys()];
  const items = [];
  let subtotal = 0, weightKg = 0;
  const lines = [], products = new Map();
  if (ids.length) {
    const [prods] = await db.query(
      `SELECT id, name, thumbnail, regular_price, sale_price, stock, status, visibility, weight_kg, deleted_at, category_id, brand_id, vendor_id
       FROM products WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
    const byId = new Map(prods.map(p => [p.id, p]));
    for (const id of ids) {
      const qty = wanted.get(id);
      const p = byId.get(id);
      if (!p || p.deleted_at || !['active', 'published'].includes(p.status)) {
        problems.push(problem('PRODUCT_UNAVAILABLE', 'A product in your cart is no longer available.', { productId: id }));
        continue;
      }
      if (qty > MAX_QTY) { problems.push(problem('QTY_LIMIT', `Maximum ${MAX_QTY} units per product.`, { productId: id })); continue; }
      if (Number(p.stock) < qty) {
        problems.push(problem('OUT_OF_STOCK', Number(p.stock) > 0 ? `Only ${p.stock} left of "${p.name}".` : `"${p.name}" is out of stock.`, { productId: id, available: Math.max(0, Number(p.stock)) }));
        continue;
      }
      const w = Number(p.weight_kg) > 0 ? Number(p.weight_kg) : 0.5;
      weightKg += w * qty;
      lines.push({ product: p, quantity: qty });
      products.set(id, p);
      items.push({ productId: id, name: p.name, image: p.thumbnail || '', quantity: qty, stock: Number(p.stock) });
    }
  }
  // flash sales and discounts, decided for the whole cart at once (minimum purchase and caps are cart-wide)
  const priced = await priceLines({ db, lines, customerId });
  let originalSubtotal = 0;
  items.forEach((item, i) => {
    const line = priced[i];
    Object.assign(item, {
      unitPrice: line.unitPrice, total: line.total, originalPrice: line.originalUnit,
      discountAmount: round2(line.originalTotal - line.total), discounts: line.applied.map(publicDiscount),
      flashSale: line.flash?.title || null,
    });
    subtotal += line.total;
    originalSubtotal += line.originalTotal;
  });
  originalSubtotal = round2(originalSubtotal);
  subtotal = round2(subtotal);
  weightKg = round2(weightKg) || 0.5;

  // address + delivery
  let address = null, addressId = null, delivery = { available: false, charge: null, message: 'Select a delivery address to see the delivery charge.' };
  if (input.addressId != null || input.shippingAddress || input.previewAddress) {
    const r = await resolveAddress(db, customerId, input);
    if (r.error) problems.push(r.error);
    else {
      address = r.snapshot; addressId = r.addressId; if (r.preview) address = { ...address, preview: true };
      const areaForRate = address.area === OTHER_AREA ? '' : address.area;
      const d = await computeDeliveryCharge(db, { division: address.division, district: address.district, area: areaForRate, weight: weightKg });
      if (d.disabled) {
        delivery = { available: false, charge: null, message: 'Delivery is not available for the selected area. Please choose a different address.' };
        problems.push(problem('DELIVERY_UNAVAILABLE', delivery.message));
      } else if (!d.matched || d.charge == null) {
        delivery = { available: false, charge: null, message: 'No delivery rate is configured for this area. Please choose a different address or contact support.' };
        problems.push(problem('DELIVERY_UNAVAILABLE', delivery.message));
      } else {
        let estimatedDays = null;
        try {
          const [[ar]] = await db.query('SELECT estimated_delivery_days FROM delivery_areas WHERE city = ? AND name = ? AND is_active = 1 LIMIT 1', [address.district, address.area]);
          if (ar && Number(ar.estimated_delivery_days) > 0) estimatedDays = Number(ar.estimated_delivery_days);
        } catch { /* optional */ }
        delivery = { available: true, charge: round2(d.charge), groupName: d.groupName, source: d.source, storeLocation: d.storeLocation || null, weightKg, estimatedDays, message: null };
      }
    }
  } else {
    problems.push(problem('ADDRESS_REQUIRED', 'Please select a delivery address.'));
  }

  // bundle savings (server-side)
  let bundleSavings = 0, bundles = [];
  if (items.length) {
    try {
      const { checkCart } = require('../routes/bundleOffers');
      const { applicable } = await checkCart(items.map(i => ({ productId: i.productId, quantity: i.quantity })));
      bundles = (applicable || []).map(o => ({ id: o.id, name: o.name, discount: round2(o.discount_amount || 0) }));
      bundleSavings = round2(bundles.reduce((s, o) => s + o.discount, 0));
    } catch { /* offers optional */ }
  }

  // coupon (server-side)
  let coupon = null, couponError = null;
  const code = String(input.couponCode || '').trim();
  if (code && items.length) {
    const blockedBy = await couponBlocker(db, priced);
    const r = blockedBy
      ? { error: problem('COUPON_INVALID', `Promo codes cannot be combined with "${blockedBy}".`) }
      : await evaluateCoupon(db, customerId, code, subtotal);
    if (r.error) { couponError = r.error; problems.push(r.error); } else coupon = r.coupon;
  }
  const couponDiscount = coupon ? coupon.discount : 0;
  const discount = round2(couponDiscount + bundleSavings);
  const deliveryCharge = delivery.available ? delivery.charge : 0;
  const total = round2(Math.max(0, subtotal + deliveryCharge - discount));

  return {
    ok: problems.length === 0, problems, items, subtotal, weightKg,
    delivery, deliveryCharge, bundleSavings, bundles, coupon, couponError, couponDiscount, discount, total,
    address, addressId, originalSubtotal, itemDiscount: round2(originalSubtotal - subtotal),
    priced, products, // internal: used to record discount usage with the order
  };
}

module.exports = { buildQuote, round2 };

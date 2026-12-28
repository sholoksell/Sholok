/**
 * Central Pricing & Discount Calculation Engine. Product listings, the cart, the checkout quote and
 * order placement all price through here, so flash sales, discounts and coupons follow one rule set.
 *
 * Rules:
 *  - A discount works on the selling price (sale price if valid, else regular), never below zero.
 *  - "Maximum discount" caps what one discount takes off one order.
 *  - Priority 1 is highest. Ties go to the bigger saving.
 *  - Several discounts combine only if stacking is allowed in Settings AND each one is stackable.
 *  - Flash sale + discount combine only if both switches allow it; otherwise the customer gets
 *    whichever single price is lower.
 */
const pool = require('../db');
const { activeDeals, sellingPrice } = require('./flashDeals');

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const DEFAULT_SETTINGS = { allow_stacking: 0, allow_with_coupon: 1, allow_with_flash: 0 };

/** Status shown to people. Nothing needs a cron job: scheduled and expired follow the clock. */
function statusOf(d, now = new Date()) {
  if (d.state === 'draft') return 'draft';
  if (new Date(d.ends_at) <= now) return 'expired';
  if (d.max_usage && d.used_count >= d.max_usage) return 'usage_limit_reached';
  if (d.state === 'paused') return 'paused';
  if (d.state === 'inactive') return 'inactive';
  return new Date(d.starts_at) > now ? 'scheduled' : 'active';
}

async function loadSettings(db = pool) {
  const [[row]] = await db.query('SELECT * FROM discount_settings WHERE id = 1');
  return row || DEFAULT_SETTINGS;
}

async function attachTargets(db, rows) {
  if (!rows.length) return rows;
  const [targets] = await db.query('SELECT * FROM discount_targets WHERE discount_id IN (?)', [rows.map(r => r.id)]);
  const byId = new Map(rows.map(r => [r.id, r]));
  for (const r of rows) r.targets = { product: new Set(), category: new Set(), brand: new Set(), customer: new Set(), group: new Set() };
  for (const t of targets) byId.get(t.discount_id).targets[t.target_type].add(String(t.target_id));
  return rows;
}

async function loadRunning(db) {
  const [rows] = await db.query(
    `SELECT * FROM discounts WHERE state = 'published' AND deleted_at IS NULL
        AND starts_at <= UTC_TIMESTAMP() AND ends_at > UTC_TIMESTAMP()
        AND (max_usage IS NULL OR used_count < max_usage)`);
  return attachTargets(db, rows);
}

async function loadCustomer(db, customerId) {
  if (!customerId) return null;
  const [[c]] = await db.query('SELECT id, customer_group, total_points_earned FROM customers WHERE id = ?', [customerId]);
  return c ? { id: String(c.id), group: c.customer_group, loyalty: Number(c.total_points_earned) > 0 } : null;
}

function eligible(d, customer) {
  if (d.customer_scope === 'all') return true;
  if (!customer) return false;
  if (d.customer_scope === 'specific') return d.targets.customer.has(customer.id);
  return d.targets.group.has(customer.group) || (customer.loyalty && d.targets.group.has('loyalty'));
}

/** product: a products row. parents: Map category id -> parent id (a category covers its subcategories). */
function matches(d, product, parents) {
  if (d.provider === 'seller') { if (!d.vendor_id || product.vendor_id !== d.vendor_id) return false; }
  else if (product.vendor_id && !d.include_seller_products) return false;
  const { product: ps, category: cs, brand: bs } = d.targets;
  if (!ps.size && !cs.size && !bs.size) return true;
  if (ps.has(String(product.id))) return true;
  if (product.brand_id && bs.has(String(product.brand_id))) return true;
  for (let id = product.category_id, hops = 0; id && hops < 10; id = parents.get(id), hops++) {
    if (cs.has(String(id))) return true;
  }
  return false;
}

const unitSaving = (d, price) => (d.value_type === 'percentage' ? price * Number(d.value) / 100 : Math.min(Number(d.value), price));

/** Takes the chosen discounts off one line in order, respecting each discount's remaining cap. */
function takeOff(chosen, unitPrice, qty, remaining) {
  const applied = [];
  let lineTotal = round2(unitPrice * qty);
  for (const d of chosen) {
    let amount = round2(unitSaving(d, lineTotal / qty) * qty);
    const left = remaining.has(d.id) ? remaining.get(d.id) : (Number(d.max_discount) > 0 ? Number(d.max_discount) : Infinity);
    amount = round2(Math.min(amount, left, lineTotal));
    if (amount <= 0) continue;
    remaining.set(d.id, round2(left - amount));
    lineTotal = round2(lineTotal - amount);
    applied.push({ discount: d, amount });
  }
  return { applied, lineTotal };
}

/**
 * Pure calculation.
 * lines: [{ product, quantity, flash }] where flash is the running flash deal for the product or undefined.
 * listing: a single unit on a product page or card, so order-level minimum purchases cannot be assumed met.
 */
function calculate({ lines, discounts, settings, customer, parents, listing = false }) {
  const subtotal = lines.reduce((s, l) => s + sellingPrice(l.product) * l.quantity, 0);
  const remaining = new Map();
  const usable = discounts.filter(d => eligible(d, customer));

  return lines.map(({ product, quantity, flash }) => {
    const base = sellingPrice(product);
    const fitting = usable.filter(d => matches(d, product, parents));
    const candidates = fitting
      .filter(d => !(Number(d.min_purchase) > 0) || (!listing && subtotal >= Number(d.min_purchase)))
      .sort((a, b) => a.priority - b.priority || unitSaving(b, base) - unitSaving(a, base) || a.id - b.id);

    let chosen = candidates.slice(0, 1);
    if (settings.allow_stacking && chosen[0]?.stackable) chosen = candidates.filter(d => d.stackable);

    const flashPrice = flash && flash.price < base ? flash.price : null;
    const stackFlash = flashPrice != null && settings.allow_with_flash && chosen.length > 0 && chosen.every(d => d.with_flash);
    const trial = new Map(remaining);
    let { applied, lineTotal } = takeOff(chosen, stackFlash ? flashPrice : base, quantity, trial);
    let usedFlash = stackFlash;

    if (flashPrice != null && !stackFlash && !(applied.length && lineTotal < round2(flashPrice * quantity))) {
      applied = []; lineTotal = round2(flashPrice * quantity); usedFlash = true;
    } else {
      for (const [k, v] of trial) remaining.set(k, v);
    }
    return {
      productId: product.id, quantity, originalUnit: base, originalTotal: round2(base * quantity),
      total: lineTotal, unitPrice: round2(lineTotal / quantity),
      flash: usedFlash ? { id: flash.flash_sale_id, title: flash.title, endsAt: flash.end_date, regular: Number(flash.regular_price) } : null,
      applied,
      // includes conditional offers, so a product page can say "spend X to get Y"
      offers: fitting,
    };
  });
}

/** Loads everything the calculation needs. products: rows with id, prices, category_id, brand_id, vendor_id. */
async function priceLines({ db = pool, lines, customerId, listing = false }) {
  if (!lines.length) return [];
  let discounts = [], settings = DEFAULT_SETTINGS, customer = null, parents = new Map();
  try {
    [discounts, settings] = await Promise.all([loadRunning(db), loadSettings(db)]);
    if (discounts.length) {
      customer = await loadCustomer(db, customerId);
      // a discount this customer has used up is not offered to them again
      if (customer) {
        const [used] = await db.query(
          "SELECT discount_id, COUNT(*) AS n FROM discount_usages WHERE customer_id = ? AND status = 'applied' GROUP BY discount_id", [customerId]);
        const spent = new Map(used.map(u => [u.discount_id, Number(u.n)]));
        discounts = discounts.filter(d => !d.usage_per_customer || (spent.get(d.id) || 0) < d.usage_per_customer);
      }
      const [cats] = await db.query('SELECT id, parent_id FROM categories');
      parents = new Map(cats.map(c => [c.id, c.parent_id]));
    }
  } catch (err) { console.error('discounts unavailable:', err.message); discounts = []; }
  let deals = new Map();
  try {
    deals = new Map((await activeDeals({ db, productIds: lines.map(l => l.product.id) })).map(d => [d.product_id, d]));
  } catch (err) { console.error('flash deals unavailable:', err.message); }
  return calculate({
    lines: lines.map(l => ({ ...l, flash: deals.get(l.product.id) })),
    discounts, settings, customer, parents, listing,
  });
}

/** What the customer is told about one applied discount. */
const publicDiscount = ({ discount: d, amount }) => ({
  id: d.id, name: d.name, type: d.value_type, value: Number(d.value), amount,
  source: d.funding === 'shared' ? 'Sholok & Seller' : d.funding === 'seller' ? 'Seller' : 'Sholok',
});

/** A coupon is refused when any applied discount (or the global rule) forbids combining. */
async function couponBlocker(db, priced) {
  const applied = priced.flatMap(l => l.applied);
  if (!applied.length) return null;
  const settings = await loadSettings(db);
  const blocker = settings.allow_with_coupon ? applied.find(a => !a.discount.with_coupon) : applied[0];
  return blocker ? blocker.discount.name : null;
}

class DiscountUnavailable extends Error {}

/**
 * Inside the order transaction: locks each applied discount, re-checks it and records the usage.
 * The row lock is what stops two simultaneous orders from both taking the last use.
 */
async function recordUsage(conn, { orderId, customerId, priced, products }) {
  const byDiscount = new Map();
  for (const line of priced) {
    for (const a of line.applied) {
      const entry = byDiscount.get(a.discount.id) || { amount: 0, sellerLines: 0, lines: [] };
      entry.amount = round2(entry.amount + a.amount);
      if (products.get(line.productId)?.vendor_id) entry.sellerLines = round2(entry.sellerLines + a.amount);
      entry.lines.push({ productId: line.productId, quantity: line.quantity, originalUnit: line.originalUnit, amount: a.amount, vendorId: products.get(line.productId)?.vendor_id || null });
      byDiscount.set(a.discount.id, entry);
    }
  }
  for (const id of [...byDiscount.keys()].sort((a, b) => a - b)) {
    const [[d]] = await conn.query('SELECT * FROM discounts WHERE id = ? FOR UPDATE', [id]);
    if (!d || d.deleted_at || statusOf(d) !== 'active') throw new DiscountUnavailable('A discount on your order is no longer available.');
    if (d.usage_per_customer) {
      const [mine] = await conn.query("SELECT id FROM discount_usages WHERE discount_id = ? AND customer_id = ? AND status = 'applied' FOR UPDATE", [id, customerId]);
      if (mine.length >= d.usage_per_customer) throw new DiscountUnavailable(`You have already used "${d.name}" the maximum number of times.`);
    }
    const use = byDiscount.get(id);
    // the seller can only be charged for the seller's own goods
    const share = d.funding === 'seller' ? 1 : d.funding === 'shared' ? Number(d.seller_share) / 100 : 0;
    const seller = round2(use.sellerLines * share);
    const snapshot = {
      id: d.id, name: d.name, type: d.value_type, value: Number(d.value), provider: d.provider, vendorId: d.vendor_id,
      funding: d.funding, sellerShare: Number(d.seller_share), maxDiscount: d.max_discount == null ? null : Number(d.max_discount), lines: use.lines,
    };
    await conn.query(
      `INSERT INTO discount_usages (discount_id, order_id, customer_id, amount, sholok_amount, seller_amount, funding, snapshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [id, orderId, customerId, use.amount, round2(use.amount - seller), seller, d.funding, JSON.stringify(snapshot)]);
    await conn.query('UPDATE discounts SET used_count = used_count + 1 WHERE id = ?', [id]);
  }
}

/** A cancelled or refunded order gives its uses back; a re-opened order takes them again. */
async function syncUsageWithOrder(db, orderId, orderStatus) {
  const next = ['cancelled', 'refunded'].includes(orderStatus) ? 'cancelled' : 'applied';
  try {
    const [rows] = await db.query('SELECT id, discount_id FROM discount_usages WHERE order_id = ? AND status <> ?', [orderId, next]);
    for (const u of rows) {
      const [r] = await db.query('UPDATE discount_usages SET status = ? WHERE id = ? AND status <> ?', [next, u.id, next]);
      if (r.affectedRows) await db.query(`UPDATE discounts SET used_count = GREATEST(0, used_count ${next === 'cancelled' ? '-' : '+'} 1) WHERE id = ?`, [u.discount_id]);
    }
  } catch (err) { console.error('discount usage sync:', err.message); }
}

module.exports = {
  round2, statusOf, calculate, priceLines, loadSettings, attachTargets, publicDiscount, couponBlocker,
  recordUsage, syncUsageWithOrder, DiscountUnavailable,
};

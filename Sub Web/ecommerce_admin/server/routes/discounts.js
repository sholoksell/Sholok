/**
 * Discount Management API. The same handlers serve admins (/api/discounts) and sellers
 * (/api/vendor-discounts); every query a seller makes is pinned to their own vendor id.
 */
const express = require('express');
const pool = require('../db');
const adminAuth = require('../middleware/auth');
const vendorAuth = require('../middleware/vendorAuth');
const { parseBdDateTime } = require('../lib/flashDeals');
const { statusOf, loadSettings, attachTargets, round2 } = require('../lib/discountEngine');

const STATUSES = ['draft', 'scheduled', 'active', 'inactive', 'paused', 'expired', 'usage_limit_reached'];
const GROUPS = ['regular', 'wholesale', 'vip', 'dealer', 'loyalty'];
const FIELDS = ['name', 'description', 'value_type', 'value', 'provider', 'vendor_id', 'include_seller_products', 'funding', 'seller_share',
  'customer_scope', 'starts_at', 'ends_at', 'min_purchase', 'max_discount', 'max_usage', 'usage_per_customer', 'priority',
  'stackable', 'with_coupon', 'with_flash', 'state'];

const fail = (status, message) => Object.assign(new Error(message), { status });
const handle = fn => async (req, res) => {
  try { await fn(req, res); } catch (err) {
    if (!err.status) console.error('discounts:', err);
    res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
  }
};

/** Who is acting. Super Admin and Admin manage; Manager can only look; a seller only sees their own. */
async function adminActor(req, res, next) {
  try {
    const [[a]] = await pool.query('SELECT id, name, role, is_active FROM admins WHERE id = ?', [req.admin.id]);
    if (!a || !a.is_active) return res.status(403).json({ message: 'Admin access required' });
    if (req.method !== 'GET' && !['super_admin', 'admin'].includes(a.role)) return res.status(403).json({ message: 'Your role can view discounts but not change them.' });
    req.actor = { type: 'admin', id: a.id, name: a.name, role: a.role === 'super_admin' ? 'Sholok Super Admin' : 'Sholok Admin', canEdit: ['super_admin', 'admin'].includes(a.role) };
    next();
  } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
}
function sellerActor(req, res, next) {
  req.actor = { type: 'vendor', id: req.vendor.id, name: req.vendor.store_name || req.vendor.name, role: 'Seller', canEdit: true, vendorId: req.vendor.id };
  next();
}

const scope = (actor, alias = 'd') => actor.vendorId ? { sql: ` AND ${alias}.vendor_id = ?`, params: [actor.vendorId] } : { sql: '', params: [] };

function present(d, products) {
  const ids = k => [...d.targets[k]];
  const numberOrNull = v => (v == null ? null : Number(v));
  const kind = d.targets.product.size ? 'product' : d.targets.category.size ? 'category' : d.targets.brand.size ? 'brand'
    : d.customer_scope === 'specific' ? 'customer' : d.customer_scope === 'groups' ? 'group' : 'all';
  return {
    id: d.id, name: d.name, description: d.description || '', valueType: d.value_type, value: Number(d.value), kind,
    provider: d.provider, vendorId: d.vendor_id, sellerName: d.seller_name || null, includeSellerProducts: !!d.include_seller_products,
    funding: d.funding, sellerShare: Number(d.seller_share), customerScope: d.customer_scope,
    productIds: ids('product').map(Number), categoryIds: ids('category').map(Number), brandIds: ids('brand').map(Number),
    customerIds: ids('customer').map(Number), groups: ids('group'),
    productNames: products ? ids('product').map(i => products.get(Number(i))).filter(Boolean) : undefined,
    startsAt: d.starts_at, endsAt: d.ends_at, minPurchase: numberOrNull(d.min_purchase), maxDiscount: numberOrNull(d.max_discount),
    maxUsage: d.max_usage, usagePerCustomer: d.usage_per_customer, usedCount: d.used_count, priority: d.priority,
    stackable: !!d.stackable, withCoupon: !!d.with_coupon, withFlash: !!d.with_flash,
    state: d.state, status: statusOf(d), createdBy: d.created_by_name, createdByRole: d.created_by_role,
    createdAt: d.created_at, lastModifiedBy: d.modified_by_name || d.created_by_name, lastModifiedAt: d.modified_at,
  };
}

async function loadAll(actor, db = pool, id) {
  const s = scope(actor);
  const [rows] = await db.query(
    `SELECT d.*, COALESCE(v.store_name, v.name) AS seller_name FROM discounts d LEFT JOIN vendors v ON v.id = d.vendor_id
      WHERE d.deleted_at IS NULL${id ? ' AND d.id = ?' : ''}${s.sql} ORDER BY d.id DESC`, [...(id ? [id] : []), ...s.params]);
  await attachTargets(db, rows);
  const productIds = [...new Set(rows.flatMap(r => [...r.targets.product]))];
  const [prods] = productIds.length ? await db.query('SELECT id, name FROM products WHERE id IN (?)', [productIds]) : [[]];
  const names = new Map(prods.map(p => [p.id, p.name]));
  return rows.map(r => present(r, names));
}

async function findOne(actor, id, db = pool) {
  const [d] = await loadAll(actor, db, parseInt(id, 10) || -1);
  if (!d) throw fail(404, 'Discount not found');
  return d;
}

// ── validation ──────────────────────────────────────────────────────────────

const optionalNumber = (v, label, { integer = false, min = 0 } = {}) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || (integer && !Number.isInteger(n))) throw fail(400, `${label} must be ${integer ? 'a whole number' : 'a number'} of at least ${min}.`);
  return n;
};
const idList = v => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];

async function requireExisting(table, ids, label, extra = '', params = []) {
  if (!ids.length) return;
  const [rows] = await pool.query(`SELECT id FROM ${table} WHERE id IN (?) ${extra}`, [ids, ...params]);
  if (rows.length !== ids.length) throw fail(400, `One or more selected ${label} are not available.`);
}

async function validate(body, actor) {
  const name = String(body.name || '').trim();
  if (!name || name.length > 150) throw fail(400, 'Discount name is required (up to 150 characters).');
  if (!['percentage', 'fixed'].includes(body.valueType)) throw fail(400, 'Choose Percentage or Fixed Amount.');
  const value = Number(body.value);
  if (!Number.isFinite(value) || value <= 0) throw fail(400, 'Discount value must be greater than zero.');
  if (body.valueType === 'percentage' && value > 100) throw fail(400, 'A percentage discount cannot be more than 100.');
  const starts = parseBdDateTime(body.startsAt), ends = parseBdDateTime(body.endsAt);
  if (!starts || !ends) throw fail(400, 'Start and end date and time are required.');
  if (ends <= starts) throw fail(400, 'The end must be after the start.');

  const seller = !!actor.vendorId;
  const provider = seller ? 'seller' : (body.provider === 'seller' ? 'seller' : 'sholok');
  const vendorId = seller ? actor.vendorId : provider === 'seller' ? Number(body.vendorId) || null : null;
  if (provider === 'seller' && !vendorId) throw fail(400, 'Select the seller.');
  if (vendorId) await requireExisting('vendors', [vendorId], 'sellers');
  const includeSellerProducts = provider === 'sholok' && !!body.includeSellerProducts;
  const funding = seller ? 'seller' : ['sholok', 'seller', 'shared'].includes(body.funding) ? body.funding : 'sholok';
  if (funding !== 'sholok' && provider === 'sholok' && !includeSellerProducts) throw fail(400, 'Seller or shared funding needs seller products: choose a seller, or include seller products.');
  const sellerShare = funding === 'seller' ? 100 : funding === 'shared' ? Number(body.sellerShare) : 0;
  if (funding === 'shared' && !(sellerShare > 0 && sellerShare < 100)) throw fail(400, 'For a shared discount the seller share must be between 1 and 99 percent.');

  const customerScope = ['all', 'specific', 'groups'].includes(body.customerScope) ? body.customerScope : 'all';
  if (seller && customerScope === 'specific') throw fail(403, 'Sellers cannot target individual customers.');
  const productIds = idList(body.productIds), categoryIds = idList(body.categoryIds), brandIds = idList(body.brandIds);
  const customerIds = customerScope === 'specific' ? idList(body.customerIds) : [];
  const groups = customerScope === 'groups' ? [...new Set((body.groups || []).filter(g => GROUPS.includes(g)))] : [];
  if (customerScope === 'specific' && !customerIds.length) throw fail(400, 'Select at least one customer.');
  if (customerScope === 'groups' && !groups.length) throw fail(400, 'Select at least one customer group.');
  await requireExisting('products', productIds, seller ? 'products (only your own can be used)' : 'products',
    'AND deleted_at IS NULL' + (vendorId ? ' AND vendor_id = ?' : ''), vendorId ? [vendorId] : []);
  await requireExisting('categories', categoryIds, 'categories');
  await requireExisting('brands', brandIds, 'brands');
  await requireExisting('customers', customerIds, 'customers');

  return {
    row: {
      name, description: String(body.description || '').trim().slice(0, 2000) || null, value_type: body.valueType, value: round2(value),
      provider, vendor_id: vendorId, include_seller_products: includeSellerProducts ? 1 : 0, funding, seller_share: sellerShare,
      customer_scope: customerScope, starts_at: starts, ends_at: ends,
      min_purchase: optionalNumber(body.minPurchase, 'Minimum purchase'), max_discount: optionalNumber(body.maxDiscount, 'Maximum discount'),
      max_usage: optionalNumber(body.maxUsage, 'Total usage limit', { integer: true, min: 1 }),
      usage_per_customer: optionalNumber(body.usagePerCustomer, 'Usage limit per customer', { integer: true, min: 1 }),
      priority: optionalNumber(body.priority, 'Priority', { integer: true, min: 1 }) || 100,
      stackable: body.stackable ? 1 : 0, with_coupon: body.withCoupon === false ? 0 : 1, with_flash: body.withFlash ? 1 : 0,
    },
    targets: [
      ...productIds.map(i => ['product', i]), ...categoryIds.map(i => ['category', i]), ...brandIds.map(i => ['brand', i]),
      ...customerIds.map(i => ['customer', i]), ...groups.map(g => ['group', g]),
    ],
  };
}

// ── writing, always with history ────────────────────────────────────────────

async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

const history = (db, id, action, actor, before, after) => db.query(
  `INSERT INTO discount_history (discount_id, action, actor_type, actor_id, actor_name, before_data, after_data, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
  [id, action, actor.type, actor.id, actor.name, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]);

async function saveTargets(db, id, targets) {
  await db.query('DELETE FROM discount_targets WHERE discount_id = ?', [id]);
  if (targets.length) await db.query('INSERT INTO discount_targets (discount_id, target_type, target_id) VALUES ?', [targets.map(([t, v]) => [id, t, String(v)])]);
}

async function insert(db, actor, row, targets, action) {
  const [r] = await db.query(
    `INSERT INTO discounts SET ?, created_by_type = ?, created_by_id = ?, created_by_name = ?, created_by_role = ?, created_at = UTC_TIMESTAMP(), modified_at = UTC_TIMESTAMP()`,
    [row, actor.type, actor.id, actor.name, actor.role]);
  await saveTargets(db, r.insertId, targets);
  await history(db, r.insertId, action, actor, null, await findOne(actor, r.insertId, db));
  return r.insertId;
}

async function update(db, actor, id, changes, action, targets) {
  const before = await findOne(actor, id, db);
  await db.query('UPDATE discounts SET ?, modified_by_name = ?, modified_at = UTC_TIMESTAMP() WHERE id = ?', [changes, actor.name, before.id]);
  if (targets) await saveTargets(db, before.id, targets);
  const after = await findOne(actor, before.id, db);
  await history(db, before.id, action, actor, before, after);
  return after;
}

// ── routes ──────────────────────────────────────────────────────────────────

function build(guards) {
  const router = express.Router();
  router.use(guards);

  router.get('/', handle(async (req, res) => {
    const q = req.query;
    const all = await loadAll(req.actor);
    const wanted = String(q.status || '').split(',').filter(s => STATUSES.includes(s));
    const search = String(q.search || '').trim().toLowerCase();
    const from = q.from ? parseBdDateTime(`${q.from}T00:00`) : null, to = q.to ? parseBdDateTime(`${q.to}T23:59`) : null;
    const list = all.filter(d =>
      (!wanted.length || wanted.includes(d.status))
      && (!search || d.name.toLowerCase().includes(search) || String(d.id) === search)
      && (!q.valueType || d.valueType === q.valueType)
      && (!q.kind || d.kind === q.kind)
      && (!q.product || (d.productNames || []).some(n => n.toLowerCase().includes(String(q.product).toLowerCase())))
      && (!from || new Date(d.endsAt) >= from) && (!to || new Date(d.startsAt) <= to));
    const limit = Math.min(Math.max(parseInt(q.limit, 10) || 10, 1), 100), page = Math.max(parseInt(q.page, 10) || 1, 1);
    res.json({ discounts: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit, canEdit: req.actor.canEdit });
  }));

  router.get('/options', handle(async (req, res) => {
    const v = req.actor.vendorId;
    const [products] = await pool.query(
      `SELECT id, name, sku, regular_price, sale_price, vendor_id, category_id, brand_id FROM products WHERE deleted_at IS NULL${v ? ' AND vendor_id = ?' : ''} ORDER BY name`, v ? [v] : []);
    const [categories] = await pool.query('SELECT id, name, parent_id FROM categories WHERE deleted_at IS NULL ORDER BY sort_order, name');
    const [brands] = await pool.query('SELECT id, name FROM brands ORDER BY name');
    const [customers] = v ? [[]] : await pool.query('SELECT id, name, email, phone, customer_group FROM customers ORDER BY name');
    const [sellers] = v ? [[]] : await pool.query('SELECT id, COALESCE(store_name, name) AS name FROM vendors ORDER BY 2');
    res.json({ products, categories, brands, customers, sellers, groups: GROUPS, seller: !!v });
  }));

  const usageFilter = req => {
    const s = scope(req.actor);
    const id = parseInt(req.query.discountId, 10);
    return { where: `WHERE 1=1${s.sql}${id ? ' AND u.discount_id = ?' : ''}`, params: [...s.params, ...(id ? [id] : [])] };
  };

  router.get('/usages', handle(async (req, res) => {
    const f = usageFilter(req);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100), page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const from = 'FROM discount_usages u JOIN discounts d ON d.id = u.discount_id LEFT JOIN orders o ON o.id = u.order_id LEFT JOIN customers c ON c.id = u.customer_id';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${from} ${f.where}`, f.params);
    const [rows] = await pool.query(
      `SELECT u.id, u.discount_id, u.amount, u.sholok_amount, u.seller_amount, u.funding, u.status, u.created_at, u.snapshot,
              o.order_number, o.total AS order_total, o.status AS order_status, c.name AS customer_name ${from} ${f.where}
        ORDER BY u.id DESC LIMIT ? OFFSET ?`, [...f.params, limit, (page - 1) * limit]);
    res.json({
      total, page, limit,
      usages: rows.map(r => {
        const snap = JSON.parse(r.snapshot);
        const mine = req.actor.vendorId;
        return {
          id: r.id, discountId: r.discount_id, discountName: snap.name, orderNumber: r.order_number, orderStatus: r.order_status,
          // sellers see their own funding figures, not who bought
          customerName: mine ? null : r.customer_name, orderTotal: mine ? null : Number(r.order_total),
          amount: Number(r.amount), sholokAmount: Number(r.sholok_amount), sellerAmount: Number(r.seller_amount),
          funding: r.funding, status: r.status, usedAt: r.created_at, lines: snap.lines,
        };
      }),
    });
  }));

  // figures come from recorded orders; cancelled ones are left out
  router.get('/stats', handle(async (req, res) => {
    const all = await loadAll(req.actor);
    const s = scope(req.actor);
    const [rows] = await pool.query(
      `SELECT u.discount_id, d.name, d.deleted_at, COUNT(*) AS uses, COUNT(DISTINCT u.order_id) AS orders, COUNT(DISTINCT u.customer_id) AS customers,
              SUM(u.amount) AS amount, SUM(u.sholok_amount) AS sholok, SUM(u.seller_amount) AS seller,
              SUM(IF(u.funding = 'shared', u.amount, 0)) AS shared, COALESCE(SUM(o.total), 0) AS revenue
         FROM discount_usages u JOIN discounts d ON d.id = u.discount_id LEFT JOIN orders o ON o.id = u.order_id
        WHERE u.status = 'applied'${s.sql} GROUP BY u.discount_id, d.name, d.deleted_at`, s.params);
    const report = rows.map(r => ({
      discountId: r.discount_id, name: r.name, deleted: !!r.deleted_at, uses: Number(r.uses), orders: Number(r.orders), customers: Number(r.customers),
      amount: Number(r.amount), sholokAmount: Number(r.sholok), sellerAmount: Number(r.seller), sharedAmount: Number(r.shared),
      revenue: req.actor.vendorId ? null : Number(r.revenue),
    }));
    const count = st => all.filter(d => d.status === st).length;
    const sum = k => round2(report.reduce((n, r) => n + r[k], 0));
    res.json({
      totals: {
        total: all.length, draft: count('draft'), active: count('active'), scheduled: count('scheduled'), inactive: count('inactive'),
        paused: count('paused'), expired: count('expired'), usageLimitReached: count('usage_limit_reached'),
        usage: sum('uses'), amount: sum('amount'), sholokFunded: sum('sholokAmount'), sellerFunded: sum('sellerAmount'), shared: sum('sharedAmount'),
      },
      mostUsed: [...report].sort((a, b) => b.uses - a.uses).slice(0, 5),
      bestPerforming: [...report].sort((a, b) => (b.revenue ?? b.amount) - (a.revenue ?? a.amount)).slice(0, 5),
      report: report.sort((a, b) => b.amount - a.amount),
    });
  }));

  router.get('/settings', handle(async (req, res) => {
    const s = await loadSettings();
    res.json({ allowStacking: !!s.allow_stacking, allowWithCoupon: !!s.allow_with_coupon, allowWithFlash: !!s.allow_with_flash, canEdit: req.actor.type === 'admin' && req.actor.canEdit });
  }));
  router.put('/settings', handle(async (req, res) => {
    if (req.actor.type !== 'admin') throw fail(403, 'Only Sholok admins change the combining rules.');
    const b = req.body || {};
    const next = [b.allowStacking ? 1 : 0, b.allowWithCoupon ? 1 : 0, b.allowWithFlash ? 1 : 0];
    await transaction(async db => {
      const before = await loadSettings(db);
      await db.query('REPLACE INTO discount_settings (id, allow_stacking, allow_with_coupon, allow_with_flash) VALUES (1, ?, ?, ?)', next);
      await history(db, 0, 'settings', req.actor, before, b);
    });
    res.json({ ok: true });
  }));

  // live or upcoming discounts that can hit the same product at the same time; the engine settles them by priority
  router.get('/conflicts', handle(async (req, res) => {
    const list = (await loadAll(req.actor)).filter(d => ['active', 'scheduled'].includes(d.status));
    const overlap = (a, b) => (!a.length || !b.length) ? true : a.some(x => b.includes(x));
    const out = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (new Date(a.startsAt) >= new Date(b.endsAt) || new Date(b.startsAt) >= new Date(a.endsAt)) continue;
      if (a.vendorId && b.vendorId && a.vendorId !== b.vendorId) continue;
      const any = d => !d.productIds.length && !d.categoryIds.length && !d.brandIds.length;
      const shared = any(a) || any(b) || (a.productIds.some(x => b.productIds.includes(x)) || a.categoryIds.some(x => b.categoryIds.includes(x)) || a.brandIds.some(x => b.brandIds.includes(x)));
      if (!shared || !overlap(a.customerIds, b.customerIds)) continue;
      const winner = a.priority !== b.priority ? (a.priority < b.priority ? a : b) : null;
      out.push({ a: { id: a.id, name: a.name, priority: a.priority, stackable: a.stackable }, b: { id: b.id, name: b.name, priority: b.priority, stackable: b.stackable }, winner: winner?.name || null });
    }
    res.json({ conflicts: out });
  }));

  router.get('/:id', handle(async (req, res) => {
    const discount = await findOne(req.actor, req.params.id);
    const [rows] = await pool.query('SELECT id, action, actor_type, actor_name, before_data, after_data, created_at FROM discount_history WHERE discount_id = ? ORDER BY id DESC LIMIT 100', [discount.id]);
    res.json({
      discount,
      history: rows.map(h => ({ id: h.id, action: h.action, actorType: h.actor_type, actorName: h.actor_name, at: h.created_at, before: h.before_data && JSON.parse(h.before_data), after: h.after_data && JSON.parse(h.after_data) })),
    });
  }));

  router.post('/', handle(async (req, res) => {
    const { row, targets } = await validate(req.body || {}, req.actor);
    row.state = req.body.publish ? 'published' : 'draft';
    if (row.state === 'published' && row.ends_at <= new Date()) throw fail(400, 'The end time has already passed.');
    const id = await transaction(db => insert(db, req.actor, row, targets, 'created'));
    res.status(201).json(await findOne(req.actor, id));
  }));

  router.put('/:id', handle(async (req, res) => {
    const current = await findOne(req.actor, req.params.id);
    const { row, targets } = await validate(req.body || {}, req.actor);
    if (req.body.publish && current.state === 'draft') row.state = 'published';
    res.json(await transaction(db => update(db, req.actor, current.id, row, 'modified', targets)));
  }));

  const ACTIONS = {
    activate: { from: ['draft', 'inactive'], to: 'published', log: 'activated' },
    deactivate: { from: ['published', 'paused'], to: 'inactive', log: 'deactivated' },
    pause: { from: ['published'], to: 'paused', log: 'paused' },
    resume: { from: ['paused'], to: 'published', log: 'resumed' },
  };
  router.post('/:id/duplicate', handle(async (req, res) => {
    const source = await findOne(req.actor, req.params.id);
    const id = await transaction(async db => {
      const [[raw]] = await db.query('SELECT * FROM discounts WHERE id = ?', [source.id]);
      const row = Object.fromEntries(FIELDS.map(f => [f, raw[f]]));
      row.name = `${raw.name} (Copy)`.slice(0, 150);
      row.state = 'draft';
      const [targets] = await db.query('SELECT target_type, target_id FROM discount_targets WHERE discount_id = ?', [source.id]);
      return insert(db, req.actor, row, targets.map(t => [t.target_type, t.target_id]), 'duplicated');
    });
    res.status(201).json(await findOne(req.actor, id));
  }));
  router.post('/:id/priority', handle(async (req, res) => {
    const priority = optionalNumber(req.body?.priority, 'Priority', { integer: true, min: 1 });
    if (!priority) throw fail(400, 'Priority must be 1 or more.');
    res.json(await transaction(db => update(db, req.actor, req.params.id, { priority }, 'priority changed')));
  }));
  router.post('/:id/:action', handle(async (req, res) => {
    const action = Object.hasOwn(ACTIONS, req.params.action) ? ACTIONS[req.params.action] : null;
    if (!action) throw fail(404, 'Unknown action');
    const d = await findOne(req.actor, req.params.id);
    if (!action.from.includes(d.state)) throw fail(409, `A ${d.status.replace(/_/g, ' ')} discount cannot be ${action.log}.`);
    if (action.to === 'published' && new Date(d.endsAt) <= new Date()) throw fail(409, 'This discount has expired. Change its end time first.');
    res.json(await transaction(db => update(db, req.actor, d.id, { state: action.to }, action.log)));
  }));

  // kept in the database (history and past orders still point at it), hidden everywhere else
  router.delete('/:id', handle(async (req, res) => {
    const d = await findOne(req.actor, req.params.id);
    if (['active', 'scheduled'].includes(d.status)) throw fail(409, 'Deactivate this discount before deleting it.');
    await transaction(async db => {
      await db.query('UPDATE discounts SET deleted_at = UTC_TIMESTAMP(), modified_by_name = ? WHERE id = ?', [req.actor.name, d.id]);
      await history(db, d.id, 'deleted', req.actor, d, null);
    });
    res.json({ ok: true });
  }));

  return router;
}

module.exports = { admin: build([adminAuth, adminActor]), seller: build([vendorAuth, sellerActor]) };

/**
 * Customer address book helpers: additive schema migration, validation, formatting.
 * Table: customer_addresses (existing). city = district, state = division are kept in sync so
 * older readers (legacy checkout, emails, admin) keep working.
 */
const pool = require('../db');

const OTHER_AREA = 'Other Area';
const LABELS = ['Home', 'Office'];
const MAX_ADDRESSES = 20;

async function hasColumn(table, column) {
  const [[r]] = await pool.query(
    'SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [table, column]
  );
  return Number(r.n) > 0;
}

/** Additive, idempotent. Never drops or rewrites data. */
async function ensureAddressSchema() {
  const adds = [
    ['division', 'VARCHAR(100) NOT NULL DEFAULT \'\''],
    ['area', 'VARCHAR(200) NOT NULL DEFAULT \'\''],
    ['other_area', 'VARCHAR(150) NOT NULL DEFAULT \'\''],
    ['landmark', 'VARCHAR(255) NOT NULL DEFAULT \'\''],
    ['delivery_instructions', 'VARCHAR(500) NOT NULL DEFAULT \'\''],
  ];
  for (const [col, def] of adds) {
    if (!(await hasColumn('customer_addresses', col))) await pool.query(`ALTER TABLE customer_addresses ADD COLUMN ${col} ${def}`);
  }
  // NOTE: "one default per customer" is enforced inside a per-customer row lock (see withCustomerLock in routes/customerAuth.js);
  // a generated-column UNIQUE index is not possible because customer_id carries an ON DELETE CASCADE foreign key.
  // order → address reference (the order keeps its own snapshot in the shipping_* columns)
  if (!(await hasColumn('orders', 'shipping_address_id'))) {
    await pool.query('ALTER TABLE orders ADD COLUMN shipping_address_id INT UNSIGNED NULL, ADD KEY idx_orders_shipping_address (shipping_address_id)');
  }
}

const str = (v, max) => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').slice(0, max);
const multi = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function normalizePhone(p) {
  const s = String(p || '').replace(/[\s()-]/g, '');
  if (!/^(?:\+?880|0)1[3-9]\d{8}$/.test(s)) return null;
  return '0' + s.slice(-10);
}

/** Valid divisions/districts/areas come from the same data the Admin Shipping uses. */
async function loadLocationSets(division, district) {
  let BD_STD = {};
  try { BD_STD = require('../routes/deliveryCoverage').BD_STD || {}; } catch { /* ignore */ }
  const [divRows] = await pool.query('SELECT DISTINCT division FROM delivery_area_assignments WHERE division IS NOT NULL');
  const divisions = new Set([...Object.keys(BD_STD), ...divRows.map(r => r.division)]);
  let districts = new Set();
  if (division && divisions.has(division)) {
    const [dRows] = await pool.query('SELECT DISTINCT district FROM delivery_area_assignments WHERE division = ? AND district IS NOT NULL', [division]);
    districts = new Set([...(BD_STD[division] || []), ...dRows.map(r => r.district)]);
  }
  let areas = new Set();
  if (district) {
    const [aRows] = await pool.query('SELECT name FROM delivery_areas WHERE city = ? AND is_active = 1', [district]);
    areas = new Set(aRows.map(r => r.name));
  }
  return { divisions, districts, areas };
}

/**
 * Validate a new-style address payload.
 * @returns {{errors: object, value: object|null}}
 */
async function validateAddress(body = {}) {
  const errors = {};
  const v = {
    label: str(body.label, 20) || 'Home',
    name: str(body.name ?? body.fullName, 100),
    phone: '',
    division: str(body.division, 100),
    district: str(body.district ?? body.city, 100),
    area: str(body.area, 200),
    otherArea: str(body.otherArea, 150),
    street: str(body.street, 250),
    landmark: str(body.landmark, 150),
    deliveryInstructions: multi(body.deliveryInstructions ?? body.notes, 300),
    isDefault: !!body.isDefault,
  };
  if (!LABELS.includes(v.label)) errors.label = 'Label must be Home or Office.';
  if (!v.name) errors.name = 'Please enter the full name.';
  const ph = normalizePhone(body.phone);
  if (!ph) errors.phone = 'Enter a valid Bangladesh mobile number (01XXXXXXXXX or +8801XXXXXXXXX).'; else v.phone = ph;
  if (!v.street) errors.street = 'Please enter house, road or block details.';

  const sets = await loadLocationSets(v.division, v.district);
  if (!sets.divisions.has(v.division)) errors.division = 'Please select a valid division.';
  else if (!sets.districts.has(v.district)) errors.district = 'Please select a district in this division.';
  else if (!v.area) errors.area = 'Please select your area / upazila.';
  else if (v.area !== OTHER_AREA && !sets.areas.has(v.area)) errors.area = 'Please select a valid area for this district.';
  else if (v.area === OTHER_AREA && !v.otherArea) errors.otherArea = 'Please enter your locality.';
  if (v.area !== OTHER_AREA) v.otherArea = '';

  return { errors, value: Object.keys(errors).length ? null : v };
}

/** Location-only check (used for the delivery-fee preview while the customer is still typing an address). */
async function validateLocation(body = {}) {
  const errors = {};
  const v = { division: str(body.division, 100), district: str(body.district ?? body.city, 100), area: str(body.area, 200), otherArea: '' };
  const sets = await loadLocationSets(v.division, v.district);
  if (!sets.divisions.has(v.division)) errors.division = 'Please select a valid division.';
  else if (!sets.districts.has(v.district)) errors.district = 'Please select a district in this division.';
  else if (v.area && v.area !== OTHER_AREA && !sets.areas.has(v.area)) errors.area = 'Please select a valid area for this district.';
  return { errors, value: Object.keys(errors).length ? null : v };
}

function isCompleteRow(row) {
  return !!(row.name && row.phone && normalizePhone(row.phone) && row.division && row.city && (row.area || row.other_area) && row.street);
}

function fmtAddr(row) {
  return {
    _id: row.id, label: row.label, name: row.name, phone: row.phone,
    street: row.street, city: row.city, state: row.state,
    zipCode: row.zip_code, country: row.country,
    type: row.type, isDefault: !!row.is_default,
    division: row.division || '', district: row.city || '', area: row.area || '',
    otherArea: row.other_area || '', landmark: row.landmark || '',
    deliveryInstructions: row.delivery_instructions || '',
    complete: isCompleteRow(row),
  };
}

async function listAddresses(db, customerId) {
  const [rows] = await db.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC', [customerId]);
  return rows.map(fmtAddr);
}

module.exports = { ensureAddressSchema, validateAddress, validateLocation, normalizePhone, fmtAddr, listAddresses, isCompleteRow, OTHER_AREA, MAX_ADDRESSES };

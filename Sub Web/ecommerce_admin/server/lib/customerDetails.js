// Single source of truth for how an order's customer / delivery address is
// read from the `orders` row and rendered (Admin, invoice, print, shipments).
//
// New orders store: shipping_street (house/road), delivery_area, shipping_city
// (district), shipping_division, delivery_landmark, delivery_instructions.
// Older orders only have shipping_street / shipping_city / shipping_state
// (where state was either the area or the division) – those are mapped
// read-only, nothing in the database is rewritten.
const pool = require('../db');

const TTL_MS = 5 * 60 * 1000;
let cache = { at: 0, divisions: new Map(), districtToDivision: new Map() };

const s = (v) => (v === null || v === undefined ? '' : String(v).trim());
const key = (v) => s(v).toLowerCase();

// Division/district lookup comes from the delivery coverage tables (no hardcoded values).
async function getDivisionMaps() {
  if (Date.now() - cache.at < TTL_MS && cache.divisions.size) return cache;
  try {
    const [rows] = await pool.query(
      'SELECT DISTINCT division, district FROM delivery_area_assignments WHERE division IS NOT NULL AND division <> ""'
    );
    const divisions = new Map();
    const districtToDivision = new Map();
    for (const r of rows) {
      divisions.set(key(r.division), s(r.division));
      if (r.district && !districtToDivision.has(key(r.district))) districtToDivision.set(key(r.district), s(r.division));
    }
    cache = { at: Date.now(), divisions, districtToDivision };
  } catch {
    /* lookup tables unavailable – fall back to whatever is stored on the order */
  }
  return cache;
}

function normalizeAddress(row, maps = cache) {
  const hasShipping = row.shipping_name || row.shipping_street || row.shipping_city || row.shipping_state || row.shipping_division;
  let name, phone, street, city, stateRaw, division, area, zipCode, country;
  if (hasShipping) {
    name = s(row.shipping_name); phone = s(row.shipping_phone);
    street = s(row.shipping_street); city = s(row.shipping_city);
    stateRaw = s(row.shipping_state); division = s(row.shipping_division);
    area = s(row.delivery_area); zipCode = s(row.shipping_zip_code);
    country = s(row.shipping_country);
  } else {
    name = s(row.delivery_full_name); phone = s(row.delivery_phone);
    street = [row.delivery_address_line1, row.delivery_address_line2].map(s).filter(Boolean).join(', ');
    city = s(row.delivery_city); stateRaw = ''; division = '';
    area = s(row.delivery_area); zipCode = s(row.delivery_postal_code);
    country = '';
  }

  // `shipping_state` was the division for admin-created orders and the area for checkout orders.
  if (!division) {
    if (stateRaw && maps.divisions.has(key(stateRaw))) division = maps.divisions.get(key(stateRaw));
    else if (!area && stateRaw && key(stateRaw) !== key(city)) area = stateRaw;
  } else if (!area && stateRaw && key(stateRaw) !== key(division) && key(stateRaw) !== key(city)) {
    area = stateRaw;
  }
  if (!division && city && maps.districtToDivision.has(key(city))) division = maps.districtToDivision.get(key(city));

  return {
    name, phone, street, area, city, division,
    state: division,                       // kept for older clients: "state" == division
    landmark: s(row.delivery_landmark),
    deliveryInstructions: s(row.delivery_instructions),
    zipCode, country: country || 'Bangladesh',
  };
}

// Standard Customer Details block. Optional parts are omitted, never rendered blank.
function customerDetailsLines(a, fallbackName = '') {
  const area = s(a.area), city = s(a.city), division = s(a.division || a.state), street = s(a.street);
  const loc = [area && `Area: ${area}`, city && `City / District: ${city}`].filter(Boolean);
  const lines = [];
  lines.push({ key: 'name', text: s(a.name) || s(fallbackName) });
  if (street) lines.push({ key: 'address', text: `Address: ${street}` });
  if (loc.length) lines.push({ key: 'location', text: loc.join(', ') + (division ? ',' : '.') });
  if (division) lines.push({ key: 'division', text: `Division: ${division}.` });
  if (s(a.landmark)) lines.push({ key: 'landmark', text: `Landmark: ${s(a.landmark)}` });
  if (s(a.phone)) lines.push({ key: 'phone', text: `Phone: ${s(a.phone)}` });
  return lines.filter(l => l.text);
}

const esc = (v) => String(v === null || v === undefined ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function customerDetailsHtml(a, fallbackName = '') {
  return customerDetailsLines(a, fallbackName)
    .map((l, i) => `<p>${i === 0 ? `<strong>${esc(l.text)}</strong>` : esc(l.text)}</p>`).join('');
}

// Escaped, line-break preserving text for the optional Delivery Instructions section.
function instructionsHtml(text) {
  const t = s(text);
  return t ? esc(t).replace(/\r?\n/g, '<br>') : '';
}

module.exports = { getDivisionMaps, normalizeAddress, customerDetailsLines, customerDetailsHtml, instructionsHtml, esc };

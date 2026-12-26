/**
 * Single source of truth for the delivery charge.
 *
 * Reads the Admin Shipping configuration:
 *   delivery_rate_groups → delivery_area_assignments → delivery_zone_rate_overrides
 * (+ delivery_area_overrides for disabled areas, + legacy delivery_areas as the last fallback).
 *
 * Used by GET /api/delivery-rates/charge AND by checkout quote / order creation so that the
 * fee a customer sees is exactly the fee the server stores.
 *
 * Store location rule (unchanged): when no store location is given, the buyer's division is used,
 * i.e. the same-division store ships the parcel (Dhaka buyer → Dhaka store).
 * Every assignment row belongs to one store, so every lookup prefers the requested store.
 */

const RATE_COLS = `g.base_rate, g.additional_per_kg, g.weight_slabs, g.name AS group_name,
                a.district, a.division, a.area, a.store_location,
                o.base_rate AS override_base, o.additional_per_kg AS override_additional, o.weight_slabs AS override_slabs`;
const RATE_JOIN = `FROM delivery_area_assignments a
         JOIN delivery_rate_groups g ON g.id = a.group_id AND g.is_active = 1
         LEFT JOIN delivery_zone_rate_overrides o ON o.assignment_key = a.assignment_key`;

function priceFromRow(row, kg) {
  const base = row.override_base != null ? Number(row.override_base) : Number(row.base_rate);
  const extra = row.override_additional != null ? Number(row.override_additional) : Number(row.additional_per_kg);
  const slabs = row.override_slabs || row.weight_slabs;
  let charge;
  if (slabs) {
    const parsed = slabs.split(',').map(s => { const [m, p] = s.trim().split(':'); return { maxKg: parseFloat(m), price: parseFloat(p) }; })
      .filter(s => !isNaN(s.maxKg) && !isNaN(s.price));
    const slab = parsed.find(s => kg <= s.maxKg);
    charge = slab ? slab.price : base + extra * Math.max(0, kg - 1);
  } else {
    charge = kg <= 1 ? base : base + Math.ceil(kg - 1) * extra;
  }
  return { charge, base, extra };
}

/**
 * @param db  mysql2 pool or connection
 * @param p   { division, district, area, storeLocation, weight }
 * @returns   { charge, base, additionalPerKg, groupName, district, division, area, storeLocation, matched, source }
 *            or { charge:null, matched:false, disabled?:true }
 */
async function computeDeliveryCharge(db, { division, district, area, storeLocation, weight = 1 } = {}) {
  const store = storeLocation || division || undefined;
  const kg = Math.max(1, parseFloat(weight) || 1);

  // Area explicitly disabled by the admin → delivery unavailable
  if (division && district && area) {
    const [disabledRows] = await db.query(
      `SELECT status FROM delivery_area_overrides WHERE area_key = ? AND status = 'Disable' LIMIT 1`,
      [`${division}|${district}|${area}`]
    );
    if (disabledRows.length) return { charge: null, groupName: null, matched: false, disabled: true };
  }

  const storeOrder = 'ORDER BY CASE WHEN a.store_location = ? THEN 0 ELSE 1 END';
  let row;
  let source = 'rate_group';

  // 1. Precise lookup by area id (division|district|area), preferring the requested store
  if (division && district && area) {
    const [rows] = await db.query(
      `SELECT ${RATE_COLS} ${RATE_JOIN}
       WHERE a.area_id = ? ${storeOrder}, g.base_rate DESC LIMIT 1`,
      [`${division}|${district}|${area}`, store || '']
    );
    if (rows.length) row = rows[0];
  }
  // 2. Fallback: exact area + district name match (store-aware)
  if (!row && area && district) {
    const [rows] = await db.query(
      `SELECT ${RATE_COLS} ${RATE_JOIN}
       WHERE LOWER(a.area) = LOWER(?) AND LOWER(a.district) = LOWER(?) ${storeOrder}, g.base_rate DESC LIMIT 1`,
      [area, district, store || '']
    );
    if (rows.length) row = rows[0];
  }
  // 3. District-only fallback (store-aware, deterministic: the requested store's highest group rate in that district)
  if (!row && district) {
    const [rows] = await db.query(
      `SELECT ${RATE_COLS} ${RATE_JOIN}
       WHERE LOWER(a.district) = LOWER(?) ${storeOrder}, g.base_rate DESC LIMIT 1`,
      [district, store || '']
    );
    if (rows.length) { row = rows[0]; if (!area) source = 'district_rate'; else source = 'district_fallback'; }
  }
  // 4. Final fallback: legacy delivery_areas table
  if (!row) {
    let legacyCharge = null;
    if (area && district) {
      const [lr] = await db.query(
        `SELECT delivery_charge FROM delivery_areas
         WHERE LOWER(name) = LOWER(?) AND LOWER(city) = LOWER(?) AND is_active = 1 LIMIT 1`,
        [area, district]
      );
      if (lr.length) legacyCharge = Number(lr[0].delivery_charge);
    }
    if (legacyCharge === null && district) {
      const [lr] = await db.query(
        `SELECT MIN(delivery_charge) AS min_charge FROM delivery_areas
         WHERE LOWER(city) = LOWER(?) AND is_active = 1`,
        [district]
      );
      if (lr.length && lr[0].min_charge !== null) legacyCharge = Number(lr[0].min_charge);
    }
    if (legacyCharge !== null) {
      return {
        charge: legacyCharge, base: legacyCharge, additionalPerKg: 0,
        groupName: 'Standard Rate', district, area, matched: true, source: 'area_table',
      };
    }
    return { charge: null, groupName: null, matched: false };
  }

  const { charge, base, extra } = priceFromRow(row, kg);
  return {
    charge, base, additionalPerKg: extra,
    groupName: row.group_name,
    district: row.district, division: row.division, area: row.area,
    storeLocation: row.store_location,
    matched: true, source,
  };
}

module.exports = { computeDeliveryCharge };

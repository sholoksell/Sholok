const express = require('express');
const router = express.Router();
const pool = require('../db');
const authMiddleware = require('../middleware/auth');
const { getDivisionMaps, normalizeAddress, customerDetailsLines } = require('../lib/customerDetails');

function fmt(r) {
  return {
    _id: r.id, shipmentNumber: r.shipment_number, orderId: r.order_id,
    sourceType: r.source_type, sourceId: r.source_id, sourceLabel: r.source_label,
    status: r.status, courierId: r.courier_id, courierName: r.courier_name,
    trackingNumber: r.tracking_number, dispatchDate: r.dispatch_date,
    estimatedDeliveryDate: r.estimated_delivery_date,
    estimatedDaysMin: r.estimated_days_min, estimatedDaysMax: r.estimated_days_max,
    totalWeightKg: r.total_weight_kg ? Number(r.total_weight_kg) : null,
    deliveryCharge: Number(r.delivery_charge || 0),
    deliveryDate: r.delivery_date, deliverySlotId: r.delivery_slot_id,
    notes: r.notes, deliveredAt: r.delivered_at, cancelledAt: r.cancelled_at,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

// Adds orderNumber + the standard customer details (same formatter as orders/invoices) to shipment rows.
async function withOrderInfo(list) {
  const ids = [...new Set(list.map(s => s.orderId).filter(Boolean))];
  if (!ids.length) return list;
  const [orders] = await pool.query('SELECT * FROM orders WHERE id IN (?)', [ids]);
  const maps = await getDivisionMaps();
  const byId = new Map(orders.map(o => [o.id, o]));
  return list.map(s => {
    const o = byId.get(Number(s.orderId));
    if (!o) return { ...s, orderNumber: null, orderMissing: true };
    const address = normalizeAddress(o, maps);
    return { ...s, orderNumber: o.order_number, orderMissing: false, customerName: address.name, customerPhone: address.phone, customerAddress: address, customerDetails: customerDetailsLines(address).map(l => l.text) };
  });
}

function genShipmentNumber() {
  return 'SH' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();
}

// GET /api/shipments
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { order_id, status, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    let where = '1=1';
    const params = [];
    if (order_id) { where += ' AND s.order_id=?'; params.push(order_id); }
    if (status) { where += ' AND s.status=?'; params.push(status); }
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total FROM shipments s WHERE ${where}`, params);
    const [rows] = await pool.query(
      `SELECT s.* FROM shipments s WHERE ${where} ORDER BY s.created_at DESC LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );
    const shipments = await Promise.all(rows.map(async r => {
      const [items] = await pool.query('SELECT * FROM shipment_items WHERE shipment_id=?', [r.id]);
      return { ...fmt(r), items };
    }));
    res.json({ shipments: await withOrderInfo(shipments), total, page: Number(page), limit: Number(limit) });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /api/shipments/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM shipments WHERE id=?', [req.params.id]);
    if (!row) return res.status(404).json({ message: 'Not found' });
    const [items] = await pool.query('SELECT * FROM shipment_items WHERE shipment_id=?', [row.id]);
    const [events] = await pool.query('SELECT * FROM shipment_tracking_events WHERE shipment_id=? ORDER BY created_at ASC', [row.id]);
    const [one] = await withOrderInfo([{ ...fmt(row), items, trackingEvents: events }]);
    res.json(one);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /api/shipments/order/:orderId — all shipments for an order (used by frontend)
router.get('/order/:orderId', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM shipments WHERE order_id=? ORDER BY created_at ASC', [req.params.orderId]);
    const shipments = await Promise.all(rows.map(async r => {
      const [items] = await pool.query('SELECT * FROM shipment_items WHERE shipment_id=?', [r.id]);
      const [events] = await pool.query('SELECT * FROM shipment_tracking_events WHERE shipment_id=? ORDER BY created_at ASC', [r.id]);
      return { ...fmt(r), items, trackingEvents: events };
    }));
    res.json(shipments);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /api/shipments — create shipment
// Checkout auto-creates an unassigned placeholder shipment (source_type='order', no courier/tracking).
// Creating a real shipment for the same products promotes that placeholder instead of duplicating it,
// and products already covered by an active shipment cannot be shipped twice.
router.post('/', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      order_id, source_type = 'sholok', source_id, source_label,
      courier_id, courier_name, tracking_number,
      dispatch_date, estimated_delivery_date, estimated_days_min, estimated_days_max,
      total_weight_kg, delivery_charge = 0,
      delivery_date, delivery_slot_id, notes, items = []
    } = req.body;
    if (!order_id) return res.status(400).json({ message: 'order_id required' });

    await conn.beginTransaction();
    const [[ord]] = await conn.query('SELECT id FROM orders WHERE id=? FOR UPDATE', [order_id]);
    if (!ord) { await conn.rollback(); return res.status(404).json({ message: 'Order not found' }); }

    const [orderItems] = await conn.query('SELECT id, product_id, quantity, vendor_id FROM order_items WHERE order_id=?', [order_id]);
    const [active] = await conn.query("SELECT * FROM shipments WHERE order_id=? AND status<>'cancelled' ORDER BY id ASC", [order_id]);
    const isPlaceholder = s => s.source_type === 'order' && !s.courier_name && !s.tracking_number && (s.status || 'pending') === 'pending';
    const placeholder = active.find(isPlaceholder) || null;
    const activeIds = active.map(s => s.id);
    const [shipItems] = activeIds.length ? await conn.query('SELECT * FROM shipment_items WHERE shipment_id IN (?)', [activeIds]) : [[]];

    const matchOI = (it) => it.order_item_id
      ? orderItems.find(oi => oi.id === Number(it.order_item_id))
      : orderItems.find(oi => it.product_id && oi.product_id === Number(it.product_id));
    const requested = (items.length ? items : orderItems.map(oi => ({ order_item_id: oi.id, product_id: oi.product_id, quantity: oi.quantity })));
    if (items.length === 0 && active.length && !placeholder) { await conn.rollback(); return res.status(409).json({ message: 'This order already has a shipment' }); }

    // quantity already allocated to real (non-placeholder) active shipments
    const reqByOI = new Map();
    for (const it of requested) {
      const oi = matchOI(it);
      if (!oi) continue;
      reqByOI.set(oi.id, (reqByOI.get(oi.id) || 0) + (Number(it.quantity) || 1));
    }
    // ownership rules: Sholok-owned and vendor-owned products are never mixed in one shipment
    {
      const vids = [...new Set([...reqByOI.keys()].map(id => orderItems.find(o => o.id === id).vendor_id || null))];
      const hasSholok = vids.includes(null), vendorIds = vids.filter(Boolean);
      const fail = async (m) => { await conn.rollback(); return res.status(400).json({ message: m }); };
      if (hasSholok && vendorIds.length) return fail('Cannot mix Sholok-owned and vendor-owned products in one shipment.');
      if (vendorIds.length > 1) return fail('Cannot mix products from different vendors in one shipment.');
      if (vendorIds.length === 1) {
        if (source_type !== 'vendor') return fail('Vendor-owned products must be fulfilled by the vendor.');
        if (source_id && Number(source_id) !== Number(vendorIds[0])) return fail('Selected vendor does not own these products.');
      } else if (hasSholok) {
        if (source_type === 'vendor') return fail('Sholok-owned products must be fulfilled from a Sholok warehouse.');
        if (source_type === 'warehouse' && source_id) {
          const [[wh]] = await conn.query('SELECT is_active FROM warehouses WHERE id=?', [source_id]);
          if (!wh || !wh.is_active) return fail('Selected warehouse is not active.');
        }
      }
    }
    for (const [oiId, qty] of reqByOI) {
      const oi = orderItems.find(o => o.id === oiId);
      const already = shipItems
        .filter(si => (!placeholder || si.shipment_id !== placeholder.id) && ((si.order_item_id && si.order_item_id === oiId) || (!si.order_item_id && si.product_id === oi.product_id)))
        .reduce((sum, si) => sum + (Number(si.quantity) || 0), 0);
      if (already + qty > Number(oi.quantity)) {
        await conn.rollback();
        return res.status(409).json({ message: 'One or more selected products are already included in an existing shipment for this order' });
      }
    }

    // release the requested products from the placeholder
    let reuse = null;
    if (placeholder) {
      for (const [oiId, qty] of reqByOI) {
        const oi = orderItems.find(o => o.id === oiId);
        let left = qty;
        for (const si of shipItems.filter(x => x.shipment_id === placeholder.id && ((x.order_item_id && x.order_item_id === oiId) || (!x.order_item_id && x.product_id === oi.product_id)))) {
          if (left <= 0) break;
          if (Number(si.quantity) <= left) { await conn.query('DELETE FROM shipment_items WHERE id=?', [si.id]); left -= Number(si.quantity); }
          else { await conn.query('UPDATE shipment_items SET quantity=quantity-? WHERE id=?', [left, si.id]); left = 0; }
        }
      }
      const [[{ remaining }]] = await conn.query('SELECT COUNT(*) AS remaining FROM shipment_items WHERE shipment_id=?', [placeholder.id]);
      if (remaining === 0) reuse = placeholder;
    }

    let shipmentId, shipmentNumber;
    if (reuse) {
      shipmentId = reuse.id; shipmentNumber = reuse.shipment_number;
      await conn.query(
        `UPDATE shipments SET source_type=?, source_id=?, source_label=?, courier_id=?, courier_name=?, tracking_number=?, dispatch_date=?, estimated_delivery_date=?,
         estimated_days_min=?, estimated_days_max=?, total_weight_kg=?, delivery_charge=COALESCE(?, delivery_charge), delivery_date=?, delivery_slot_id=?, notes=? WHERE id=?`,
        [source_type, source_id || null, source_label || null, courier_id || null, courier_name || null, tracking_number || null, dispatch_date || null, estimated_delivery_date || null, estimated_days_min || null, estimated_days_max || null, total_weight_kg || null, delivery_charge || null, delivery_date || null, delivery_slot_id || null, notes || null, shipmentId]
      );
    } else {
      shipmentNumber = genShipmentNumber();
      const [r] = await conn.query(
        `INSERT INTO shipments (shipment_number, order_id, source_type, source_id, source_label, courier_id, courier_name, tracking_number, dispatch_date, estimated_delivery_date, estimated_days_min, estimated_days_max, total_weight_kg, delivery_charge, delivery_date, delivery_slot_id, notes, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending')`,
        [shipmentNumber, order_id, source_type, source_id || null, source_label || null, courier_id || null, courier_name || null, tracking_number || null, dispatch_date || null, estimated_delivery_date || null, estimated_days_min || null, estimated_days_max || null, total_weight_kg || null, delivery_charge, delivery_date || null, delivery_slot_id || null, notes || null]
      );
      shipmentId = r.insertId;
    }
    for (const item of requested) {
      const oi = matchOI(item);
      await conn.query('INSERT INTO shipment_items (shipment_id, order_item_id, product_id, product_name, quantity, weight_kg) VALUES (?,?,?,?,?,?)',
        [shipmentId, (oi && oi.id) || item.order_item_id || null, (oi && oi.product_id) || item.product_id || null, item.product_name || null, item.quantity || 1, item.weight_kg || 0.5]);
    }
    await conn.query('INSERT INTO shipment_tracking_events (shipment_id, status, description, created_by) VALUES (?,?,?,?)',
      [shipmentId, 'pending', reuse ? 'Shipment details assigned' : 'Shipment created', req.user?.id || null]);
    await conn.commit();
    const [[created]] = await pool.query('SELECT * FROM shipments WHERE id=?', [shipmentId]);
    res.status(reuse ? 200 : 201).json({ ...fmt(created), reusedPlaceholder: !!reuse });
  } catch (e) {
    try { await conn.rollback(); } catch {}
    res.status(500).json({ message: e.message });
  } finally { conn.release(); }
});

// PUT /api/shipments/:id/status — update status
router.put('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status, description, location, tracking_number, courier_id, courier_name } = req.body;
    if (!status) return res.status(400).json({ message: 'status required' });
    const updates = { status };
    if (tracking_number) updates.tracking_number = tracking_number;
    if (courier_id) updates.courier_id = courier_id;
    if (courier_name) updates.courier_name = courier_name;
    if (status === 'delivered') updates.delivered_at = new Date();
    if (status === 'cancelled') updates.cancelled_at = new Date();
    const setClauses = Object.keys(updates).map(k => `${k}=?`).join(', ');
    await pool.query(`UPDATE shipments SET ${setClauses} WHERE id=?`, [...Object.values(updates), req.params.id]);
    await pool.query('INSERT INTO shipment_tracking_events (shipment_id, status, description, location, created_by) VALUES (?,?,?,?,?)',
      [req.params.id, status, description || null, location || null, req.user?.id]);
    res.json({ message: 'Status updated', status });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// PUT /api/shipments/:id — general update (courier, tracking, dates)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { courier_id, courier_name, tracking_number, dispatch_date, estimated_delivery_date, estimated_days_min, estimated_days_max, total_weight_kg, delivery_charge, notes } = req.body;
    await pool.query(
      `UPDATE shipments SET courier_id=COALESCE(?,courier_id), courier_name=COALESCE(?,courier_name), tracking_number=COALESCE(?,tracking_number),
       dispatch_date=COALESCE(?,dispatch_date), estimated_delivery_date=COALESCE(?,estimated_delivery_date),
       estimated_days_min=COALESCE(?,estimated_days_min), estimated_days_max=COALESCE(?,estimated_days_max),
       total_weight_kg=COALESCE(?,total_weight_kg), delivery_charge=COALESCE(?,delivery_charge), notes=COALESCE(?,notes) WHERE id=?`,
      [courier_id, courier_name, tracking_number, dispatch_date, estimated_delivery_date, estimated_days_min, estimated_days_max, total_weight_kg, delivery_charge, notes, req.params.id]
    );
    const [[updated]] = await pool.query('SELECT * FROM shipments WHERE id=?', [req.params.id]);
    res.json(fmt(updated));
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /api/shipments/:id/split — split shipment into two
router.post('/:id/split', authMiddleware, async (req, res) => {
  try {
    const { item_ids } = req.body;
    if (!item_ids || !item_ids.length) return res.status(400).json({ message: 'item_ids required' });
    const [[orig]] = await pool.query('SELECT * FROM shipments WHERE id=?', [req.params.id]);
    if (!orig) return res.status(404).json({ message: 'Shipment not found' });
    const newNumber = genShipmentNumber();
    const [r] = await pool.query(
      `INSERT INTO shipments (shipment_number, order_id, source_type, source_id, source_label, status) VALUES (?,?,?,?,?,'pending')`,
      [newNumber, orig.order_id, orig.source_type, orig.source_id, orig.source_label]
    );
    const newId = r.insertId;
    await pool.query(`UPDATE shipment_items SET shipment_id=? WHERE id IN (${item_ids.map(() => '?').join(',')})`, [newId, ...item_ids]);
    await pool.query('INSERT INTO shipment_tracking_events (shipment_id, status, description) VALUES (?,?,?)', [newId, 'pending', `Split from shipment #${orig.shipment_number}`]);
    res.json({ message: 'Split successful', newShipmentId: newId, newShipmentNumber: newNumber });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /api/shipments/merge — merge multiple shipments
router.post('/merge', authMiddleware, async (req, res) => {
  try {
    const { shipment_ids } = req.body;
    if (!shipment_ids || shipment_ids.length < 2) return res.status(400).json({ message: 'At least 2 shipment_ids required' });
    const [primary] = shipment_ids;
    const rest = shipment_ids.slice(1);
    await pool.query(`UPDATE shipment_items SET shipment_id=? WHERE shipment_id IN (${rest.map(() => '?').join(',')})`, [primary, ...rest]);
    await pool.query(`UPDATE shipments SET status='cancelled', cancelled_at=NOW() WHERE id IN (${rest.map(() => '?').join(',')})`, rest);
    await pool.query('INSERT INTO shipment_tracking_events (shipment_id, status, description) VALUES (?,?,?)',
      [primary, 'pending', `Merged shipments: ${rest.join(', ')}`]);
    res.json({ message: 'Merge successful', primaryShipmentId: primary });
  } catch (e) { res.status(500).json({ message: e.message }); }
});


// DELETE /api/shipments/:id — removes the shipment and its own items/tracking events only
router.delete('/:id', authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[row]] = await conn.query('SELECT * FROM shipments WHERE id=? FOR UPDATE', [req.params.id]);
    if (!row) { await conn.rollback(); return res.status(404).json({ message: 'Shipment not found (it may already have been deleted)' }); }
    const blocked = ['delivered', 'in_transit', 'out_for_delivery'];
    if (blocked.includes((row.status || '').toLowerCase())) {
      await conn.rollback();
      return res.status(400).json({ message: 'Cannot delete a shipment with status: ' + row.status });
    }
    await conn.query('DELETE FROM shipment_tracking_events WHERE shipment_id=?', [row.id]);
    await conn.query('DELETE FROM shipment_items WHERE shipment_id=?', [row.id]);
    await conn.query('DELETE FROM shipments WHERE id=?', [row.id]);
    await conn.commit();
    res.json({ message: 'Shipment deleted successfully', shipmentNumber: row.shipment_number, orderId: row.order_id });
  } catch (e) {
    try { await conn.rollback(); } catch {}
    res.status(500).json({ message: e.message });
  } finally { conn.release(); }
});
module.exports = router;

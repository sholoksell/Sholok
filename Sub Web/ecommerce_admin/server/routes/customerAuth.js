const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

let sendMail, renderOrderConfirmationHtml;
try {
  ({ sendMail, renderOrderConfirmationHtml } = require('../lib/mailer'));
} catch { /* mailer not configured */ }

let OAuth2Client;
try { ({ OAuth2Client } = require('google-auth-library')); } catch { /* installed later */ }

const CUSTOMER_JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || 'sholok_customer_secret_key_2024';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_VERIFY_SECRET = process.env.GOOGLE_VERIFY_SECRET || 'sholok_gv_secret_2024';

// ── One-time DB migration for Google auth ─────────────────────────────────────
;(async () => {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS customer_otps (
      id INT PRIMARY KEY AUTO_INCREMENT,
      email VARCHAR(255) NOT NULL,
      otp_hash VARCHAR(255) NOT NULL,
      purpose VARCHAR(50) DEFAULT 'google_login',
      attempts INT DEFAULT 0,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_otp_email (email)
    )`);
    // ADD COLUMN IF NOT EXISTS workaround for MySQL < 8
    const [[cols]] = await pool.query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='customers' AND COLUMN_NAME='google_id'`);
    if (!cols) {
      await pool.query(`ALTER TABLE customers ADD COLUMN google_id VARCHAR(100) DEFAULT NULL`);
      await pool.query(`ALTER TABLE customers ADD COLUMN google_email VARCHAR(255) DEFAULT NULL`);
    }
    // email_verified column — default 1 so existing accounts keep working
    const [[evCol]] = await pool.query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='customers' AND COLUMN_NAME='email_verified'`);
    if (!evCol) {
      await pool.query(`ALTER TABLE customers ADD COLUMN email_verified TINYINT(1) DEFAULT 1`);
    }
  } catch (e) { console.error('[customerAuth] migration:', e.message); }
})();

const customerAuthMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'No token, authorization denied' });
  try {
    const decoded = jwt.verify(token, CUSTOMER_JWT_SECRET);
    req.customer = decoded;
    next();
  } catch {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

function fmtCustomer(row) {
  if (!row) return null;
  return {
    _id:        row.id,
    name:       row.name,
    email:      row.email,
    phone:      row.phone,
    status:     row.status,
    group:      row.customer_group,
    totalOrders: row.total_orders,
    totalSpent:  row.total_spent,
    rewardPoints: row.reward_points,
    createdAt:  row.created_at,
    updatedAt:  row.updated_at,
  };
}

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please enter all required fields' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const [existing] = await pool.query('SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
    if (existing.length) {
      return res.status(400).json({ message: 'An account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO customers (name, email, phone, password, status) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone || '', hashedPassword, 'active']
    );

    const customerId = result.insertId;
    const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [customerId]);
    const customer = rows[0];

    const token = jwt.sign(
      { id: customer.id, email: customer.email, type: 'customer' },
      CUSTOMER_JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please enter email and password' });
    }

    const [rows] = await pool.query('SELECT * FROM customers WHERE email = ? LIMIT 1', [email]);
    if (!rows.length) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const customer = rows[0];

    if (customer.status === 'blocked') {
      return res.status(403).json({ message: 'Your account has been blocked' });
    }
    if (!customer.password) {
      return res.status(400).json({ message: 'No password set. Please register again.' });
    }

    const isMatch = await bcrypt.compare(password, customer.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    await pool.query('UPDATE customers SET last_login_date = NOW() WHERE id = ?', [customer.id]);

    const token = jwt.sign(
      { id: customer.id, email: customer.email, type: 'customer' },
      CUSTOMER_JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get current customer profile
router.get('/me', customerAuthMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, status, customer_group, total_orders, total_spent, reward_points, created_at, updated_at FROM customers WHERE id = ? LIMIT 1',
      [req.customer.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Customer not found' });
    res.json(fmtCustomer(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update profile
router.put('/profile', customerAuthMiddleware, async (req, res) => {
  try {
    const { name, phone } = req.body;
    await pool.query('UPDATE customers SET name = ?, phone = ? WHERE id = ?', [name, phone, req.customer.id]);
    const [rows] = await pool.query(
      'SELECT id, name, email, phone, status, customer_group, total_orders, total_spent, reward_points FROM customers WHERE id = ?',
      [req.customer.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Customer not found' });
    res.json(fmtCustomer(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── ORDER ROUTES (customer-facing) ──────────────────────────────────────────

function fmtOrder(row, items) {
  return {
    _id: row.id,
    orderNumber: row.order_number,
    customerId: row.customer_id,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    subtotal: row.subtotal,
    shipping: row.shipping,
    tax: row.tax,
    discount: row.discount,
    total: row.total,
    shippingAddress: {
      name: row.shipping_name,
      phone: row.shipping_phone,
      street: row.shipping_street,
      city: row.shipping_city,
      state: row.shipping_state,
      zipCode: row.shipping_zip_code,
      country: row.shipping_country,
    },
    trackingNumber: row.tracking_number,
    courierName: row.courier_name,
    notes: row.notes,
    items: items || [],
    deliveredAt: row.delivered_at,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// GET /customer-auth/orders
router.get('/orders', customerAuthMiddleware, async (req, res) => {
  try {
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC',
      [req.customer.id]
    );

    const result = [];
    for (const o of orders) {
      const [items] = await pool.query(
        'SELECT oi.*, p.thumbnail AS product_thumbnail FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?',
        [o.id]
      );
      result.push(fmtOrder(o, items.map(it => ({
        _id: it.id,
        productId: { _id: it.product_id, name: it.product_name, thumbnail: it.product_image || it.product_thumbnail, images: it.product_image ? [it.product_image] : [] },
        productName: it.product_name,
        quantity: it.quantity,
        price: it.price,
        total: it.total,
      }))));
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /customer-auth/orders — place a new order
router.post('/orders', customerAuthMiddleware, async (req, res) => {
  try {
    const { items, shippingAddress = {}, paymentMethod, subtotal, shippingCost, deliveryCharge, total, couponCode, discount = 0 } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    const paymentMap = { cod: 'cash_on_delivery', online: 'credit_card' };
    const mappedPayment = paymentMap[paymentMethod] || 'cash_on_delivery';

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Reduce stock
      for (const item of items) {
        await conn.query('UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?', [item.quantity, item.productId]);
      }

      // Generate order number
      const [[{ cnt }]] = await conn.query('SELECT COUNT(*) AS cnt FROM orders');
      const orderNumber = `ORD-${String(cnt + 1).padStart(5, '0')}`;

      // Server-side weight-based delivery charge calculation (source of truth)
      let finalDeliveryCharge = null;
      const district = shippingAddress.city || shippingAddress.district || '';
      const areaNameForRate = shippingAddress.areaName || shippingAddress.area || '';
      const divisionForRate = shippingAddress.division || '';
      if (district) {
        try {
          let totalWeightKg = 0;
          for (const item of items) {
            const pid = item.productId || item.product_id;
            if (pid) {
              const [wRows] = await conn.query('SELECT COALESCE(weight_kg, 0.5) AS w FROM products WHERE id = ? LIMIT 1', [pid]);
              const w = wRows.length ? Number(wRows[0].w) : 0.5;
              totalWeightKg += w * (item.quantity || 1);
            } else {
              totalWeightKg += 0.5 * (item.quantity || 1);
            }
          }
          if (totalWeightKg === 0) totalWeightKg = 0.5;
          const kg = totalWeightKg;

          // Check disabled status first
          if (divisionForRate && district && areaNameForRate) {
            const aKey = `${divisionForRate}|${district}|${areaNameForRate}`;
            const [disabledRows] = await conn.query(
              `SELECT status FROM delivery_area_overrides WHERE area_key = ? AND status = 'Disable' LIMIT 1`,
              [aKey]
            );
            if (disabledRows.length) {
              finalDeliveryCharge = -1; // sentinel: area disabled, order should be blocked
            }
          }

          if (finalDeliveryCharge !== -1) {
            let rateRow = null;

            // 1. Precise assignment_key lookup (PRIMARY KEY)
            if (divisionForRate && district && areaNameForRate) {
              const aKey = `${divisionForRate}|${district}|${areaNameForRate}`;
              const [rows] = await conn.query(
                `SELECT g.base_rate, g.additional_per_kg, g.weight_slabs, g.name AS group_name,
                        o.base_rate AS override_base, o.additional_per_kg AS override_additional, o.weight_slabs AS override_slabs
                 FROM delivery_area_assignments a
                 JOIN delivery_rate_groups g ON g.id = a.group_id
                 LEFT JOIN delivery_zone_rate_overrides o ON o.assignment_key = a.assignment_key
                 WHERE a.assignment_key = ?
                 LIMIT 1`,
                [aKey]
              );
              if (rows.length) rateRow = rows[0];
            }
            // 2. Fallback: exact area + district name match (case-insensitive)
            if (!rateRow && areaNameForRate && district) {
              const [rows] = await conn.query(
                `SELECT g.base_rate, g.additional_per_kg, g.weight_slabs, g.name AS group_name,
                        o.base_rate AS override_base, o.additional_per_kg AS override_additional, o.weight_slabs AS override_slabs
                 FROM delivery_area_assignments a
                 JOIN delivery_rate_groups g ON g.id = a.group_id
                 LEFT JOIN delivery_zone_rate_overrides o ON o.assignment_key = a.assignment_key
                 WHERE LOWER(a.area) = LOWER(?) AND LOWER(a.district) = LOWER(?)
                 LIMIT 1`,
                [areaNameForRate, district]
              );
              if (rows.length) rateRow = rows[0];
            }
            // 3. District-only fallback
            if (!rateRow && district) {
              const [rows] = await conn.query(
                `SELECT g.base_rate, g.additional_per_kg, g.weight_slabs, g.name AS group_name,
                        o.base_rate AS override_base, o.additional_per_kg AS override_additional, o.weight_slabs AS override_slabs
                 FROM delivery_area_assignments a
                 JOIN delivery_rate_groups g ON g.id = a.group_id
                 LEFT JOIN delivery_zone_rate_overrides o ON o.assignment_key = a.assignment_key
                 WHERE LOWER(a.district) = LOWER(?)
                 LIMIT 1`,
                [district]
              );
              if (rows.length) rateRow = rows[0];
            }

            if (rateRow) {
              const base  = rateRow.override_base != null ? Number(rateRow.override_base) : Number(rateRow.base_rate);
              const extra = rateRow.override_additional != null ? Number(rateRow.override_additional) : Number(rateRow.additional_per_kg);
              const slabs = rateRow.override_slabs || rateRow.weight_slabs;
              if (slabs) {
                const parsed = slabs.split(',').map(s => { const [m, p] = s.trim().split(':'); return { maxKg: parseFloat(m), price: parseFloat(p) }; }).filter(s => !isNaN(s.maxKg) && !isNaN(s.price));
                const slab = parsed.find(s => kg <= s.maxKg);
                finalDeliveryCharge = slab ? slab.price : base + extra * Math.max(0, kg - 1);
              } else {
                finalDeliveryCharge = kg <= 1 ? base : base + Math.ceil(kg - 1) * extra;
              }
            }

            // 4. Legacy delivery_areas fallback (unassigned areas)
            if (finalDeliveryCharge === null && district) {
              const [areaRows] = await conn.query(
                `SELECT delivery_charge FROM delivery_areas
                 WHERE LOWER(city) = LOWER(?) AND LOWER(name) = LOWER(?) AND is_active = 1 LIMIT 1`,
                [district, areaNameForRate]
              );
              if (areaRows.length) {
                finalDeliveryCharge = Number(areaRows[0].delivery_charge);
              } else {
                const [distRows] = await conn.query(
                  `SELECT MIN(delivery_charge) AS min_charge FROM delivery_areas WHERE LOWER(city) = LOWER(?) AND is_active = 1`,
                  [district]
                );
                if (distRows.length && distRows[0].min_charge !== null) {
                  finalDeliveryCharge = Number(distRows[0].min_charge);
                }
              }
            }
          }
        } catch { /* tables may not exist yet */ }
      }
      // If area is disabled, block the order
      if (finalDeliveryCharge === -1) {
        return res.status(400).json({ message: 'Delivery is not available for the selected area. Please choose a different delivery address.' });
      }
      if (finalDeliveryCharge == null) finalDeliveryCharge = deliveryCharge != null ? Number(deliveryCharge) : (shippingCost || 0);

      const [result] = await conn.query(
        `INSERT INTO orders
         (order_number, customer_id, subtotal, shipping, delivery_charge, tax, discount, total,
          payment_method, status, payment_status,
          shipping_name, shipping_phone, shipping_street, shipping_city,
          shipping_state, shipping_zip_code, shipping_country,
          shipping_division, delivery_area, delivery_landmark, delivery_instructions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderNumber, req.customer.id, subtotal || 0, shippingCost || 0, finalDeliveryCharge, 0, discount || 0, total || 0,
          mappedPayment,
          shippingAddress.name || '', shippingAddress.phone || '', shippingAddress.street || '',
          shippingAddress.city || '', shippingAddress.state || '', shippingAddress.zipCode || '',
          shippingAddress.country || '',
          (shippingAddress.division || '').toString().trim(),
          (shippingAddress.areaName || shippingAddress.area || '').toString().trim(),
          (shippingAddress.landmark || '').toString().trim().slice(0, 255) || null,
          (shippingAddress.deliveryInstructions || '').toString().trim().slice(0, 2000) || null,
        ]
      );

      const orderId = result.insertId;
      await conn.query('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)', [orderId, 'pending', 'Order placed']);

      for (const item of items) {
        // Resolve vendor_id from product table so multi-vendor orders are correctly attributed
        const [[prod]] = await conn.query('SELECT regular_price, sale_price FROM products WHERE id = ? LIMIT 1', [item.productId]).catch(() => [[null]]);
        const vendorId = null;
        const vendorName = null;

        // Determine effective price: check for active flash sale first
        let effectivePrice = Number(item.price);
        try {
          const [[flashItem]] = await conn.query(
            `SELECT fsp.discount_type, fsp.discount_value, fs.start_time, fs.end_time
             FROM flash_sale_products fsp
             JOIN flash_sales fs ON fsp.flash_sale_id = fs.id
             WHERE fsp.product_id = ? AND fs.is_active = 1
               AND fs.start_time <= NOW() AND fs.end_time >= NOW()
             LIMIT 1`,
            [item.productId]
          );
          if (flashItem) {
            const basePrice = Number(prod?.sale_price || prod?.regular_price || item.price);
            const flashPrice = flashItem.discount_type === 'percentage'
              ? basePrice * (1 - Number(flashItem.discount_value) / 100)
              : basePrice - Number(flashItem.discount_value);
            effectivePrice = Math.min(effectivePrice, Math.max(0, flashPrice));
          }
        } catch { /* if flash tables don't exist, use sent price */ }

        await conn.query(
          'INSERT INTO order_items (order_id, product_id, product_name, product_image, quantity, price, total, vendor_id, vendor_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [orderId, item.productId, item.productName || item.name || '', item.image || '', item.quantity, effectivePrice, effectivePrice * item.quantity, vendorId, vendorName]
        );

        // Credit vendor wallet (pending settlement)
        if (vendorId) {
          const itemTotal = item.total || item.price * item.quantity;
          await conn.query(
            'UPDATE vendor_wallets SET pending_settlement = pending_settlement + ? WHERE vendor_id = ?',
            [itemTotal, vendorId]
          ).catch(() => {});
          await conn.query(
            "INSERT INTO vendor_notifications (vendor_id, title, message, type) VALUES (?, ?, ?, 'order')",
            [vendorId, 'New Order Received', `Order #${orderNumber} contains your product: ${item.productName || item.name}`]
          ).catch(() => {});
        }
      }

      // Increment coupon usage
      if (couponCode) {
        await conn.query('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [couponCode.toUpperCase()]).catch(() => {});
      }

      // Update customer stats
      await conn.query(
        'UPDATE customers SET total_orders = total_orders + 1, total_spent = total_spent + ? WHERE id = ?',
        [total || 0, req.customer.id]
      );

      // Auto-create shipment record so it appears in Admin > Shipments
      try {
        const [[{ scnt }]] = await conn.query('SELECT COUNT(*) AS scnt FROM shipments');
        const shipmentNumber = `SHP-${String(scnt + 1).padStart(5, '0')}`;
        const [shipResult] = await conn.query(
          `INSERT INTO shipments
           (shipment_number, order_id, source_type, source_id, source_label,
            delivery_charge, total_weight_kg, status, notes, created_at, updated_at)
           VALUES (?, ?, 'order', ?, ?, ?, ?, 'pending', ?, NOW(), NOW())`,
          [
            shipmentNumber, orderId, orderId, orderNumber,
            finalDeliveryCharge || 0, 0,
            shippingAddress.areaName
              ? `${shippingAddress.areaName}, ${shippingAddress.city || ''}`
              : (shippingAddress.city || ''),
          ]
        );
        const shipmentId = shipResult.insertId;
        for (const item of items) {
          await conn.query(
            `INSERT INTO shipment_items (shipment_id, product_id, product_name, quantity, weight_kg)
             VALUES (?, ?, ?, ?, ?)`,
            [shipmentId, item.productId, item.productName || item.name || '', item.quantity, 0.5]
          ).catch(() => {});
        }
      } catch (shipErr) {
        console.error('[order] shipment auto-create failed (non-fatal):', shipErr.message);
      }

      await conn.commit();

      const [[savedOrder]] = await pool.query('SELECT * FROM orders WHERE id = ?', [orderId]);
      const [savedItems] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);

      const response = fmtOrder(savedOrder, savedItems.map(it => ({
        _id: it.id, productId: it.product_id, productName: it.product_name,
        quantity: it.quantity, price: it.price, total: it.total,
      })));

      // Fire-and-forget confirmation email
      if (sendMail && renderOrderConfirmationHtml) {
        (async () => {
          try {
            const [[cust]] = await pool.query('SELECT name, email FROM customers WHERE id = ?', [req.customer.id]);
            if (cust?.email) {
              await sendMail({
                to: cust.email,
                subject: `Order Confirmation - ${orderNumber}`,
                html: renderOrderConfirmationHtml({ customerName: cust.name, order: response }),
              });
            }
          } catch (mailErr) {
            console.error('[orders] confirmation email failed:', mailErr.message);
          }
        })();
      }

      res.status(201).json(response);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Order creation error:', error);
    res.status(400).json({ message: error.message });
  }
});

// PUT /customer-auth/orders/:id/cancel
router.put('/orders/:id/cancel', customerAuthMiddleware, async (req, res) => {
  try {
    const [[order]] = await pool.query(
      'SELECT * FROM orders WHERE id = ? AND customer_id = ? LIMIT 1',
      [req.params.id, req.customer.id]
    );
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.status === 'delivered' || order.status === 'cancelled') {
      return res.status(400).json({ message: 'This order cannot be cancelled' });
    }

    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const item of items) {
        await conn.query('UPDATE products SET stock = stock + ? WHERE id = ?', [item.quantity, item.product_id]);
      }
      await conn.query("UPDATE orders SET status = 'cancelled', cancelled_at = NOW() WHERE id = ?", [order.id]);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    const [[updated]] = await pool.query('SELECT * FROM orders WHERE id = ?', [order.id]);
    res.json(fmtOrder(updated, items));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────

router.get('/notifications', customerAuthMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id AS _id, title, message, type, is_read AS `read`, created_at AS createdAt FROM customer_notifications WHERE customer_id = ? ORDER BY created_at DESC',
      [req.customer.id]
    );
    res.json(rows.map(r => ({ ...r, read: !!r.read })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.patch('/notifications/read-all', customerAuthMiddleware, async (req, res) => {
  try {
    await pool.query('UPDATE customer_notifications SET is_read = 1 WHERE customer_id = ?', [req.customer.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.patch('/notifications/:notifId/read', customerAuthMiddleware, async (req, res) => {
  try {
    await pool.query(
      'UPDATE customer_notifications SET is_read = 1 WHERE id = ? AND customer_id = ?',
      [req.params.notifId, req.customer.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── PROFILE / PASSWORD ───────────────────────────────────────────────────────

router.put('/address', customerAuthMiddleware, async (req, res) => {
  try {
    const { street, city, state, zipCode, country } = req.body;
    // Store as the first default address
    const [existing] = await pool.query(
      'SELECT id FROM customer_addresses WHERE customer_id = ? AND is_default = 1 LIMIT 1',
      [req.customer.id]
    );
    if (existing.length) {
      await pool.query(
        'UPDATE customer_addresses SET street = ?, city = ?, state = ?, zip_code = ?, country = ? WHERE id = ?',
        [street, city, state, zipCode, country, existing[0].id]
      );
    } else {
      await pool.query(
        'INSERT INTO customer_addresses (customer_id, street, city, state, zip_code, country, is_default) VALUES (?, ?, ?, ?, ?, ?, 1)',
        [req.customer.id, street, city, state, zipCode, country]
      );
    }
    const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [req.customer.id]);
    res.json(fmtCustomer(rows[0]));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/change-password', customerAuthMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Both current and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }
    const [[customer]] = await pool.query('SELECT * FROM customers WHERE id = ? LIMIT 1', [req.customer.id]);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const isMatch = await bcrypt.compare(currentPassword, customer.password);
    if (!isMatch) return res.status(400).json({ message: 'Current password is incorrect' });
    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE customers SET password = ? WHERE id = ?', [hashed, customer.id]);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── ADDRESS BOOK ─────────────────────────────────────────────────────────────

function fmtAddr(row) {
  return {
    _id: row.id, label: row.label, name: row.name, phone: row.phone,
    street: row.street, city: row.city, state: row.state,
    zipCode: row.zip_code, country: row.country,
    type: row.type, isDefault: !!row.is_default,
  };
}

router.get('/addresses', customerAuthMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC',
      [req.customer.id]
    );
    res.json(rows.map(fmtAddr));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/addresses', customerAuthMiddleware, async (req, res) => {
  try {
    const { label, name, phone, street, city, state, zipCode, country, type, isDefault } = req.body;
    if (isDefault) {
      await pool.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?', [req.customer.id]);
    }
    const [[{ cnt }]] = await pool.query('SELECT COUNT(*) AS cnt FROM customer_addresses WHERE customer_id = ?', [req.customer.id]);
    const makeDefault = isDefault || cnt === 0 ? 1 : 0;
    await pool.query(
      'INSERT INTO customer_addresses (customer_id, label, name, phone, street, city, state, zip_code, country, type, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.customer.id, label || 'Home', name || '', phone || '', street || '', city || '', state || '', zipCode || '', country || '', type || 'both', makeDefault]
    );
    const [rows] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC', [req.customer.id]);
    res.json(rows.map(fmtAddr));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.put('/addresses/:addrId', customerAuthMiddleware, async (req, res) => {
  try {
    const { label, name, phone, street, city, state, zipCode, country, type, isDefault } = req.body;
    if (isDefault) {
      await pool.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?', [req.customer.id]);
    }
    await pool.query(
      'UPDATE customer_addresses SET label = ?, name = ?, phone = ?, street = ?, city = ?, state = ?, zip_code = ?, country = ?, type = ?, is_default = ? WHERE id = ? AND customer_id = ?',
      [label || 'Home', name || '', phone || '', street || '', city || '', state || '', zipCode || '', country || '', type || 'both', isDefault ? 1 : 0, req.params.addrId, req.customer.id]
    );
    const [rows] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC', [req.customer.id]);
    res.json(rows.map(fmtAddr));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.delete('/addresses/:addrId', customerAuthMiddleware, async (req, res) => {
  try {
    const [[addr]] = await pool.query('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?', [req.params.addrId, req.customer.id]);
    if (!addr) return res.status(404).json({ message: 'Address not found' });
    await pool.query('DELETE FROM customer_addresses WHERE id = ?', [req.params.addrId]);
    // Ensure at least one default remains
    const [remaining] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY id ASC', [req.customer.id]);
    if (remaining.length && addr.is_default) {
      await pool.query('UPDATE customer_addresses SET is_default = 1 WHERE id = ?', [remaining[0].id]);
    }
    const [rows] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC', [req.customer.id]);
    res.json(rows.map(fmtAddr));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

router.patch('/addresses/:addrId/set-default', customerAuthMiddleware, async (req, res) => {
  try {
    await pool.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?', [req.customer.id]);
    await pool.query('UPDATE customer_addresses SET is_default = 1 WHERE id = ? AND customer_id = ?', [req.params.addrId, req.customer.id]);
    const [rows] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id ASC', [req.customer.id]);
    res.json(rows.map(fmtAddr));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── REWARDS ─────────────────────────────────────────────────────────────────

router.get('/rewards', customerAuthMiddleware, async (req, res) => {
  try {
    const [[customer]] = await pool.query(
      'SELECT reward_points, total_points_earned, total_points_redeemed, customer_group, group_discount FROM customers WHERE id = ? LIMIT 1',
      [req.customer.id]
    );
    if (!customer) return res.status(404).json({ message: 'Customer not found' });

    const [pointsHistory] = await pool.query(
      'SELECT id AS _id, type, points, description, created_at AS date FROM customer_reward_history WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50',
      [req.customer.id]
    );

    res.json({
      rewardPoints:         customer.reward_points || 0,
      totalPointsEarned:    customer.total_points_earned || 0,
      totalPointsRedeemed:  customer.total_points_redeemed || 0,
      pointsHistory,
      group:         customer.customer_group,
      groupDiscount: customer.group_discount,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

const REGISTER_SECRET = process.env.REGISTER_SECRET || 'sholok_register_secret_2024';

// ── Gmail SMTP email sender via nodemailer ────────────────────────────────────
let _transporter = null;
function getTransporter() {
  if (_transporter) return _transporter;
  const nodemailer = require('nodemailer');
  _transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASS,
    },
  });
  return _transporter;
}

async function sendOtpEmail({ to, name, otp, subject }) {
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#fff">
    <div style="text-align:center;margin-bottom:16px">
      <h1 style="color:#D31710;margin:0;font-size:28px;letter-spacing:1px">SHOLOK</h1>
    </div>
    <h2 style="color:#111;font-size:18px;margin-bottom:4px">${subject || 'Email Verification'}</h2>
    <p style="color:#444;margin:0 0 16px">Hi <strong>${name}</strong>,</p>
    <p style="color:#444;margin:0 0 8px">Your one-time verification code is:</p>
    <div style="font-size:42px;font-weight:bold;letter-spacing:14px;text-align:center;padding:20px 0;background:#f9f9f9;border-radius:10px;margin:16px 0;color:#111;border:1px solid #eee">${otp}</div>
    <p style="color:#666;font-size:13px;margin:0 0 4px">&#x23F0; This code expires in <strong>5 minutes</strong>.</p>
    <p style="color:#666;font-size:13px;margin:0 0 20px">&#x1F512; Never share this code with anyone.</p>
    <hr style="border:none;border-top:1px solid #eee;margin:20px 0">
    <p style="color:#aaa;font-size:12px;text-align:center;margin:0">&#169; ${new Date().getFullYear()} Sholok Shopping. All rights reserved.</p>
  </div>`;

  const transporter = getTransporter();
  await transporter.sendMail({
    from: `"Sholok Shopping" <${process.env.GMAIL_USER}>`,
    to,
    subject: subject || 'Sholok - Verify Your Email',
    html,
  });
  console.log(`[email] Gmail SMTP → ${to}`);
}

// ── Email Registration: step 1 — validate + send OTP ─────────────────────────
router.post('/register/init', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'All fields are required' });
    if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });

    const [existing] = await pool.query('SELECT id, email_verified FROM customers WHERE email = ? LIMIT 1', [email]);
    if (existing.length) return res.status(400).json({ message: 'An account with this email already exists' });

    const [recent] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM customer_otps WHERE email = ? AND purpose = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
      [email, 'email_registration']
    );
    if (recent[0].cnt >= 5) return res.status(429).json({ message: 'Too many requests. Please wait 10 minutes.' });

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'email_registration']);
    await pool.query('INSERT INTO customer_otps (email, otp_hash, purpose, expires_at) VALUES (?, ?, ?, ?)',
      [email, otpHash, 'email_registration', expiresAt]);

    try {
      await sendOtpEmail({ to: email, name: name.trim(), otp, subject: 'Sholok - Verify Your Email Address' });
    } catch (emailErr) {
      console.error('[register/init] email failed:', emailErr.message);
      await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'email_registration']);
      return res.status(503).json({ message: 'Could not send verification email. Please try again later.' });
    }

    const verificationToken = jwt.sign(
      { name: name.trim(), email: email.trim().toLowerCase(), purpose: 'email_registration' },
      REGISTER_SECRET,
      { expiresIn: '10m' }
    );

    const maskedEmail = email.replace(/^(.{2})(.+)(@.+)$/, (_, a, b, c) => a + b.replace(/./g, '*') + c);
    res.json({ success: true, maskedEmail, verificationToken });
  } catch (err) {
    console.error('[register/init]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ── Email Registration: step 2 — verify OTP + create account ─────────────────
router.post('/register/verify', async (req, res) => {
  try {
    const { verificationToken, otp, password } = req.body;
    if (!verificationToken || !otp || !password) return res.status(400).json({ message: 'Missing required fields' });

    let tp;
    try {
      tp = jwt.verify(verificationToken, REGISTER_SECRET);
      if (tp.purpose !== 'email_registration') throw new Error('bad purpose');
    } catch {
      return res.status(401).json({ message: 'Session expired. Please sign up again.' });
    }

    const { name, email } = tp;

    const [[otpRow]] = await pool.query(
      'SELECT * FROM customer_otps WHERE email = ? AND purpose = ? AND expires_at > NOW() LIMIT 1',
      [email, 'email_registration']
    );
    if (!otpRow) return res.status(400).json({ message: 'OTP expired. Please request a new code.' });

    if (otpRow.attempts >= 5) {
      await pool.query('DELETE FROM customer_otps WHERE id = ?', [otpRow.id]);
      return res.status(429).json({ message: 'Too many wrong attempts. Please sign up again.' });
    }

    const match = await bcrypt.compare(String(otp).trim(), otpRow.otp_hash);
    if (!match) {
      await pool.query('UPDATE customer_otps SET attempts = attempts + 1 WHERE id = ?', [otpRow.id]);
      const left = 4 - otpRow.attempts;
      return res.status(400).json({ message: `Incorrect code.${left > 0 ? ` ${left} attempt${left !== 1 ? 's' : ''} left.` : ' Please sign up again.'}` });
    }

    await pool.query('DELETE FROM customer_otps WHERE id = ?', [otpRow.id]);

    const [dup] = await pool.query('SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
    if (dup.length) return res.status(400).json({ message: 'An account with this email already exists.' });

    if (password.length < 6) return res.status(400).json({ message: 'Password too short' });
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO customers (name, email, password, status, email_verified) VALUES (?, ?, ?, ?, ?)',
      [name, email, hashedPassword, 'active', 1]
    );

    res.json({ success: true, message: 'Your account has been created successfully! Your email address is verified. Please sign in to continue.' });
  } catch (err) {
    console.error('[register/verify]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ── Email Registration: resend OTP (60-second cooldown) ──────────────────────
router.post('/register/resend', async (req, res) => {
  try {
    const { verificationToken } = req.body;
    if (!verificationToken) return res.status(400).json({ message: 'Missing token' });

    let tp;
    try {
      tp = jwt.verify(verificationToken, REGISTER_SECRET);
      if (tp.purpose !== 'email_registration') throw new Error('bad purpose');
    } catch {
      return res.status(401).json({ message: 'Session expired. Please sign up again.' });
    }

    const { name, email } = tp;

    const [recent] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM customer_otps WHERE email = ? AND purpose = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
      [email, 'email_registration']
    );
    if (recent[0].cnt >= 5) return res.status(429).json({ message: 'Too many requests. Please wait 10 minutes.' });

    const [[last]] = await pool.query(
      'SELECT created_at FROM customer_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
      [email, 'email_registration']
    );
    if (last) {
      const secs = (Date.now() - new Date(last.created_at).getTime()) / 1000;
      if (secs < 60) return res.status(429).json({ message: `Please wait ${Math.ceil(60 - secs)} seconds before resending.` });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'email_registration']);
    await pool.query('INSERT INTO customer_otps (email, otp_hash, purpose, expires_at) VALUES (?, ?, ?, ?)',
      [email, otpHash, 'email_registration', expiresAt]);

    try {
      await sendOtpEmail({ to: email, name, otp, subject: 'Sholok - New Verification Code' });
    } catch (emailErr) {
      console.error('[register/resend] email failed:', emailErr.message);
      await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'email_registration']);
      return res.status(503).json({ message: 'Could not send verification email. Please try again later.' });
    }

    res.json({ success: true, message: 'New verification code sent' });
  } catch (err) {
    console.error('[register/resend]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ── Google Sign-In: verify ID token → send OTP ───────────────────────────────
router.post('/google/verify', async (req, res) => {
  try {
    if (!GOOGLE_CLIENT_ID) return res.status(503).json({ message: 'Google Sign-In is not configured on this server.' });
    if (!OAuth2Client) return res.status(503).json({ message: 'google-auth-library not installed. Run: npm install google-auth-library' });

    const { credential } = req.body;
    if (!credential) return res.status(400).json({ message: 'Missing Google credential' });

    const client = new OAuth2Client(GOOGLE_CLIENT_ID);
    let payload;
    try {
      const ticket = await client.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ message: 'Invalid or expired Google token. Please try again.' });
    }

    const { email, name, sub: googleId } = payload;
    if (!email) return res.status(400).json({ message: 'Google account has no email address.' });

    // Rate limit: max 5 OTP requests per email in 10 min
    const [recent] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM customer_otps WHERE email = ? AND purpose = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
      [email, 'google_login']
    );
    if (recent[0].cnt >= 5) return res.status(429).json({ message: 'Too many OTP requests. Please wait 10 minutes.' });

    // Generate 6-digit OTP, hash it
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'google_login']);
    await pool.query(
      'INSERT INTO customer_otps (email, otp_hash, purpose, expires_at) VALUES (?, ?, ?, ?)',
      [email, otpHash, 'google_login', expiresAt]
    );

    // Send OTP via email
    const maskedEmail = email.replace(/^(.{2})(.+)(@.+)$/, (_, a, b, c) => a + b.replace(/./g, '*') + c);
    if (sendMail) {
      await sendMail({
        to: email,
        subject: 'Sholok - Your Verification Code',
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">
          <h2 style="color:#E31E24">Sholok Verification</h2>
          <p>Hi${name ? ' ' + name : ''},</p>
          <p>Your Sholok verification code is:</p>
          <div style="font-size:40px;font-weight:bold;letter-spacing:10px;text-align:center;padding:20px;background:#f7f7f7;border-radius:8px;margin:20px 0;color:#222">${otp}</div>
          <p style="color:#666;font-size:13px">This code expires in <strong>5 minutes</strong>. Never share it with anyone.</p>
          <p style="color:#888;font-size:12px">— The Sholok Team</p>
        </div>`,
      });
    }

    // Short-lived verification token (10 min) — contains identity, never OTP
    const verificationToken = jwt.sign(
      { email, googleId, googleName: name || '', purpose: 'google_otp' },
      GOOGLE_VERIFY_SECRET,
      { expiresIn: '10m' }
    );

    res.json({ success: true, maskedEmail, verificationToken });
  } catch (err) {
    console.error('[google/verify]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ── Google Sign-In: verify OTP → issue customer JWT ──────────────────────────
router.post('/google/otp-verify', async (req, res) => {
  try {
    const { verificationToken, otp } = req.body;
    if (!verificationToken || !otp) return res.status(400).json({ message: 'Missing fields' });

    let tp;
    try {
      tp = jwt.verify(verificationToken, GOOGLE_VERIFY_SECRET);
      if (tp.purpose !== 'google_otp') throw new Error('bad purpose');
    } catch {
      return res.status(401).json({ message: 'Session expired. Please sign in with Google again.' });
    }

    const { email, googleId, googleName } = tp;

    const [[otpRow]] = await pool.query(
      'SELECT * FROM customer_otps WHERE email = ? AND purpose = ? AND expires_at > NOW() LIMIT 1',
      [email, 'google_login']
    );
    if (!otpRow) return res.status(400).json({ message: 'OTP expired. Please request a new one.' });

    if (otpRow.attempts >= 5) {
      await pool.query('DELETE FROM customer_otps WHERE id = ?', [otpRow.id]);
      return res.status(429).json({ message: 'Too many wrong attempts. Please request a new OTP.' });
    }

    const match = await bcrypt.compare(String(otp).trim(), otpRow.otp_hash);
    if (!match) {
      await pool.query('UPDATE customer_otps SET attempts = attempts + 1 WHERE id = ?', [otpRow.id]);
      const left = 4 - otpRow.attempts;
      return res.status(400).json({ message: `Incorrect OTP.${left > 0 ? ` ${left} attempt${left !== 1 ? 's' : ''} left.` : ' Please request a new OTP.'}` });
    }

    // Single-use: delete OTP
    await pool.query('DELETE FROM customer_otps WHERE id = ?', [otpRow.id]);

    // Find or create customer
    const [rows] = await pool.query('SELECT * FROM customers WHERE email = ? LIMIT 1', [email]);
    let customer;
    if (rows.length) {
      customer = rows[0];
      // Link google_id if first Google login
      if (!customer.google_id) {
        await pool.query('UPDATE customers SET google_id = ?, last_login_date = NOW() WHERE id = ?', [googleId, customer.id]);
      } else {
        await pool.query('UPDATE customers SET last_login_date = NOW() WHERE id = ?', [customer.id]);
      }
    } else {
      const dispName = googleName || email.split('@')[0];
      const [ins] = await pool.query(
        'INSERT INTO customers (name, email, google_id, google_email, status) VALUES (?, ?, ?, ?, ?)',
        [dispName, email, googleId, email, 'active']
      );
      [[customer]] = await pool.query('SELECT * FROM customers WHERE id = ?', [ins.insertId]);
    }

    if (customer.status === 'blocked') return res.status(403).json({ message: 'Your account has been blocked.' });

    const token = jwt.sign(
      { id: customer.id, email: customer.email, type: 'customer' },
      CUSTOMER_JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token, customer: { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone || '' } });
  } catch (err) {
    console.error('[google/otp-verify]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ── Resend OTP (60-second cooldown) ──────────────────────────────────────────
router.post('/google/resend-otp', async (req, res) => {
  try {
    const { verificationToken } = req.body;
    if (!verificationToken) return res.status(400).json({ message: 'Missing token' });

    let tp;
    try {
      tp = jwt.verify(verificationToken, GOOGLE_VERIFY_SECRET);
      if (tp.purpose !== 'google_otp') throw new Error('bad purpose');
    } catch {
      return res.status(401).json({ message: 'Session expired. Please sign in with Google again.' });
    }

    const { email, googleName } = tp;

    // Rate limit: max 5 in 10 min
    const [recent] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM customer_otps WHERE email = ? AND purpose = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
      [email, 'google_login']
    );
    if (recent[0].cnt >= 5) return res.status(429).json({ message: 'Too many OTP requests. Please wait 10 minutes.' });

    // 60-second cooldown
    const [[last]] = await pool.query(
      'SELECT created_at FROM customer_otps WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
      [email, 'google_login']
    );
    if (last) {
      const secs = (Date.now() - new Date(last.created_at).getTime()) / 1000;
      if (secs < 60) return res.status(429).json({ message: `Please wait ${Math.ceil(60 - secs)} seconds.` });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await pool.query('DELETE FROM customer_otps WHERE email = ? AND purpose = ?', [email, 'google_login']);
    await pool.query(
      'INSERT INTO customer_otps (email, otp_hash, purpose, expires_at) VALUES (?, ?, ?, ?)',
      [email, otpHash, 'google_login', expiresAt]
    );

    if (sendMail) {
      await sendMail({
        to: email,
        subject: 'Sholok - New Verification Code',
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">
          <h2 style="color:#E31E24">Sholok Verification</h2>
          <p>Hi${googleName ? ' ' + googleName : ''},</p>
          <p>Your new verification code is:</p>
          <div style="font-size:40px;font-weight:bold;letter-spacing:10px;text-align:center;padding:20px;background:#f7f7f7;border-radius:8px;margin:20px 0;color:#222">${otp}</div>
          <p style="color:#666;font-size:13px">This code expires in <strong>5 minutes</strong>.</p>
          <p style="color:#888;font-size:12px">— The Sholok Team</p>
        </div>`,
      });
    }

    res.json({ success: true, message: 'New OTP sent' });
  } catch (err) {
    console.error('[google/resend-otp]', err.message);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

module.exports = router;

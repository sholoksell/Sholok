const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const AB = require('../lib/addressBook');
const { buildQuote } = require('../lib/checkoutQuote');
const { recordUsage, syncUsageWithOrder, DiscountUnavailable } = require('../lib/discountEngine');
const { OTHER_AREA } = AB;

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

AB.ensureAddressSchema().catch((e) => console.error('[customerAuth] address schema migration:', e.message));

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
    deliveryCharge: row.delivery_charge,
    couponCode: row.coupon_code || null,
    shippingAddressId: row.shipping_address_id || null,
    shippingAddress: {
      division: row.shipping_division,
      area: row.delivery_area,
      landmark: row.delivery_landmark,
      deliveryInstructions: row.delivery_instructions,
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

const { orderPricing, usagesFor } = require('../lib/orderPricing');
const { linkToken } = require('../lib/invoiceAccess');

// GET /customer-auth/orders/:id/invoice-link — short-lived link to the customer's own invoice
router.get('/orders/:id/invoice-link', customerAuthMiddleware, async (req, res) => {
  try {
    const [[order]] = await pool.query('SELECT order_number FROM orders WHERE id = ? AND customer_id = ? LIMIT 1', [req.params.id, req.customer.id]);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.set('Cache-Control', 'no-store');
    res.json({ url: `/api/invoice/${order.order_number}?token=${linkToken(order.order_number)}` });
  } catch (error) {
    console.error('invoice link:', error);
    res.status(500).json({ message: 'Could not open the invoice.' });
  }
});

// GET /customer-auth/orders
router.get('/orders', customerAuthMiddleware, async (req, res) => {
  try {
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC',
      [req.customer.id]
    );

    const usages = await usagesFor(orders.map(o => o.id));
    const result = [];
    for (const o of orders) {
      const [items] = await pool.query(
        'SELECT oi.*, p.thumbnail AS product_thumbnail FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?',
        [o.id]
      );
      const pricing = orderPricing(o, items, usages.get(o.id));
      result.push({ ...fmtOrder(o, items.map((it, i) => ({
        regularPrice: pricing.items[i].regularPrice,
        _id: it.id,
        productId: { _id: it.product_id, name: it.product_name, thumbnail: it.product_image || it.product_thumbnail, images: it.product_image ? [it.product_image] : [] },
        productName: it.product_name,
        quantity: it.quantity,
        price: it.price,
        total: it.total,
      }))), pricing: { regularSubtotal: pricing.regularSubtotal, discountAmount: pricing.discountAmount, discountLabel: pricing.discountLabel } });
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /customer-auth/orders — place a new order
// Everything that affects money is recomputed here from the database (see lib/checkoutQuote.js):
// product prices, stock, weight-based delivery charge from Admin Shipping, coupon and bundle discounts.
// The browser only says WHAT it wants (product ids, quantities, address id, coupon code) and the total it was shown.
router.post('/orders', customerAuthMiddleware, async (req, res) => {
  const body = req.body || {};
  let conn;
  try {
    const quote = await buildQuote(pool, req.customer.id, {
      items: body.items, addressId: body.addressId, shippingAddress: body.shippingAddress, couponCode: body.couponCode,
    });
    if (!quote.ok) {
      const first = quote.problems[0];
      const status = ['OUT_OF_STOCK', 'PRODUCT_UNAVAILABLE', 'COUPON_INVALID'].includes(first.code) ? 409 : (first.code === 'ADDRESS_NOT_FOUND' ? 404 : 400);
      return res.status(status).json({ message: first.message, code: first.code, problems: quote.problems, quote: publicQuote(quote) });
    }
    const shown = body.expectedTotal != null ? Number(body.expectedTotal) : (body.total != null ? Number(body.total) : null);
    if (shown != null && Number.isFinite(shown) && Math.abs(shown - quote.total) > 0.009) {
      return res.status(409).json({ code: 'QUOTE_CHANGED', message: 'Prices or the delivery charge changed. Please review the updated total and place the order again.', quote: publicQuote(quote) });
    }

    const paymentMap = { cod: 'cash_on_delivery', online: 'credit_card' };
    const mappedPayment = paymentMap[body.paymentMethod] || 'cash_on_delivery';
    const snap = quote.address;
    const areaText = snap.area === OTHER_AREA ? (snap.otherArea || OTHER_AREA) : (snap.area || '');

    conn = await pool.getConnection();
    await conn.beginTransaction();

    // Reserve stock atomically — never oversell
    for (const it of quote.items) {
      const [r] = await conn.query('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?', [it.quantity, it.productId, it.quantity]);
      if (!r.affectedRows) {
        await conn.rollback();
        return res.status(409).json({ code: 'OUT_OF_STOCK', message: `"${it.name}" is no longer available in the requested quantity.` });
      }
    }

    // Generate order number (retry on the rare concurrent collision)
    let orderId, orderNumber;
    for (let attempt = 0; attempt < 5; attempt++) {
      const [[{ cnt }]] = await conn.query('SELECT COUNT(*) AS cnt FROM orders');
      orderNumber = `ORD-${String(cnt + 1 + attempt).padStart(5, '0')}`;
      try {
        const [result] = await conn.query(
          `INSERT INTO orders
           (order_number, customer_id, subtotal, shipping, delivery_charge, tax, discount, coupon_code, total,
            payment_method, status, payment_status,
            shipping_name, shipping_phone, shipping_street, shipping_city,
            shipping_state, shipping_zip_code, shipping_country,
            shipping_division, delivery_area, delivery_landmark, delivery_instructions, shipping_address_id)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', 'pending', ?, ?, ?, ?, ?, '', 'Bangladesh', ?, ?, ?, ?, ?)`,
          [
            orderNumber, req.customer.id, quote.subtotal, quote.deliveryCharge, quote.deliveryCharge, quote.discount,
            quote.coupon ? quote.coupon.code : null, quote.total, mappedPayment,
            snap.name, snap.phone, snap.street, snap.district, areaText || snap.district,
            snap.division, areaText, snap.landmark || null, (snap.instructions || '').slice(0, 2000) || null, quote.addressId,
          ]
        );
        orderId = result.insertId;
        break;
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' || attempt === 4) throw e;
      }
    }
    await conn.query('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)', [orderId, 'pending', 'Order placed']);

    for (const it of quote.items) {
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, product_name, product_image, quantity, price, total, vendor_id, vendor_name) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)',
        [orderId, it.productId, it.name, it.image, it.quantity, it.unitPrice, it.total]
      );
    }

    // locks and re-checks each applied discount, so usage limits hold under simultaneous orders
    try {
      await recordUsage(conn, { orderId, customerId: req.customer.id, priced: quote.priced, products: quote.products });
    } catch (err) {
      if (!(err instanceof DiscountUnavailable)) throw err;
      await conn.rollback();
      return res.status(409).json({ code: 'QUOTE_CHANGED', message: err.message });
    }

    if (quote.coupon) {
      await conn.query('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [quote.coupon.code]);
    }

    await conn.query(
      'UPDATE customers SET total_orders = total_orders + 1, total_spent = total_spent + ? WHERE id = ?',
      [quote.total, req.customer.id]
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
          quote.deliveryCharge, quote.weightKg,
          areaText ? `${areaText}, ${snap.district}` : snap.district,
        ]
      );
      const shipmentId = shipResult.insertId;
      for (const it of quote.items) {
        await conn.query(
          `INSERT INTO shipment_items (shipment_id, product_id, product_name, quantity, weight_kg)
           VALUES (?, ?, ?, ?, ?)`,
          [shipmentId, it.productId, it.name, it.quantity, 0.5]
        ).catch(() => {});
      }
    } catch (shipErr) {
      console.error('[order] shipment auto-create failed (non-fatal):', shipErr.message);
    }

    await conn.commit();

    // First successful order of a customer with an empty Address Book: keep the delivery address for next time.
    if (!quote.addressId && snap.division && snap.area) {
      try {
        await withCustomerLock(req.customer.id, async (c) => {
          const [[{ cnt }]] = await c.query('SELECT COUNT(*) AS cnt FROM customer_addresses WHERE customer_id = ?', [req.customer.id]);
          if (cnt) return;
          const [r] = await c.query(
            `INSERT INTO customer_addresses
               (customer_id, label, name, phone, street, city, state, zip_code, country, type, is_default,
                division, area, other_area, landmark, delivery_instructions)
             VALUES (?, ?, ?, ?, ?, ?, ?, '', 'Bangladesh', 'both', 1, ?, ?, ?, ?, ?)`,
            [req.customer.id, snap.label || 'Home', snap.name, snap.phone, snap.street, snap.district, snap.division,
              snap.division, snap.area, snap.otherArea || '', snap.landmark || '', snap.instructions || '']
          );
          await c.query('UPDATE orders SET shipping_address_id = ? WHERE id = ?', [r.insertId, orderId]);
        });
      } catch (addrErr) {
        console.error('[order] first address save failed (non-fatal):', addrErr.message);
      }
    }

    const [[savedOrder]] = await pool.query('SELECT * FROM orders WHERE id = ?', [orderId]);
    const [savedItems] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);

    const response = fmtOrder(savedOrder, savedItems.map(it => ({
      _id: it.id, productId: it.product_id, productName: it.product_name,
      quantity: it.quantity, price: it.price, total: it.total,
    })));
    try {
      const [[sh]] = await pool.query('SELECT shipment_number FROM shipments WHERE order_id = ? ORDER BY id LIMIT 1', [orderId]);
      if (sh) response.shipmentNumber = sh.shipment_number;
    } catch { /* shipment info is optional */ }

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
  } catch (error) {
    if (conn) { try { await conn.rollback(); } catch { /* ignore */ } }
    console.error('Order creation error:', error);
    res.status(400).json({ message: error.message });
  } finally {
    if (conn) conn.release();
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
      await syncUsageWithOrder(conn, order.id, 'cancelled');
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

// ─── ADDRESS BOOK ─────────────────────────────────────────────────────────────
// Same endpoints/response shape as before (always returns the customer's full address list),
// extended with division / district / area / landmark / instructions and validated server-side.
// Every query is scoped by customer_id taken from the verified JWT — never from the request body.

const fmtAddr = AB.fmtAddr;

router.get('/addresses', customerAuthMiddleware, async (req, res) => {
  try {
    res.json(await AB.listAddresses(pool, req.customer.id));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Legacy (free-text) payloads from older cached clients stay accepted; new-style payloads are validated strictly.
const isNewStyle = (b) => b && (b.division != null || b.area != null || b.district != null);

async function withCustomerLock(customerId, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM customers WHERE id = ? FOR UPDATE', [customerId]);
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw e;
  } finally {
    conn.release();
  }
}

router.post('/addresses', customerAuthMiddleware, async (req, res) => {
  try {
    const cid = req.customer.id;
    const body = req.body || {};
    let value = null;
    if (isNewStyle(body)) {
      const v = await AB.validateAddress(body);
      if (!v.value) return res.status(422).json({ message: 'Please correct the highlighted fields.', errors: v.errors });
      value = v.value;
    }
    const createdId = await withCustomerLock(cid, async (conn) => {
      const [[{ cnt }]] = await conn.query('SELECT COUNT(*) AS cnt FROM customer_addresses WHERE customer_id = ?', [cid]);
      if (cnt >= AB.MAX_ADDRESSES) { const e = new Error(`You can save up to ${AB.MAX_ADDRESSES} addresses.`); e.status = 409; throw e; }
      const makeDefault = (value ? value.isDefault : !!body.isDefault) || cnt === 0;
      if (makeDefault) await conn.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?', [cid]);
      let r;
      if (value) {
        [r] = await conn.query(
          `INSERT INTO customer_addresses
             (customer_id, label, name, phone, street, city, state, zip_code, country, type, is_default,
              division, area, other_area, landmark, delivery_instructions)
           VALUES (?, ?, ?, ?, ?, ?, ?, '', 'Bangladesh', 'both', ?, ?, ?, ?, ?, ?)`,
          [cid, value.label, value.name, value.phone, value.street, value.district, value.division, makeDefault ? 1 : 0,
            value.division, value.area, value.otherArea, value.landmark, value.deliveryInstructions]
        );
      } else {
        const { label, name, phone, street, city, state, zipCode, country, type } = body;
        [r] = await conn.query(
          'INSERT INTO customer_addresses (customer_id, label, name, phone, street, city, state, zip_code, country, type, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [cid, label || 'Home', name || '', phone || '', street || '', city || '', state || '', zipCode || '', country || '', type || 'both', makeDefault ? 1 : 0]
        );
      }
      return r.insertId;
    });
    res.set('X-Created-Id', String(createdId));
    res.status(201).json(await AB.listAddresses(pool, cid));
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
});

router.put('/addresses/:addrId', customerAuthMiddleware, async (req, res) => {
  try {
    const cid = req.customer.id;
    const addrId = parseInt(req.params.addrId, 10);
    const body = req.body || {};
    if (!Number.isInteger(addrId) || addrId <= 0) return res.status(404).json({ message: 'Address not found' });
    let value = null;
    if (isNewStyle(body)) {
      const v = await AB.validateAddress(body);
      if (!v.value) return res.status(422).json({ message: 'Please correct the highlighted fields.', errors: v.errors });
      value = v.value;
    }
    await withCustomerLock(cid, async (conn) => {
      const [[cur]] = await conn.query('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?', [addrId, cid]);
      if (!cur) { const e = new Error('Address not found'); e.status = 404; throw e; }
      const wantDefault = !!(value ? value.isDefault : body.isDefault);
      const isDefault = wantDefault || !!cur.is_default;   // the current default can only be replaced by choosing another default
      if (isDefault && !cur.is_default) await conn.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?', [cid]);
      if (value) {
        await conn.query(
          `UPDATE customer_addresses SET label = ?, name = ?, phone = ?, street = ?, city = ?, state = ?, country = 'Bangladesh',
             is_default = ?, division = ?, area = ?, other_area = ?, landmark = ?, delivery_instructions = ?
           WHERE id = ? AND customer_id = ?`,
          [value.label, value.name, value.phone, value.street, value.district, value.division, isDefault ? 1 : 0,
            value.division, value.area, value.otherArea, value.landmark, value.deliveryInstructions, addrId, cid]
        );
      } else {
        const { label, name, phone, street, city, state, zipCode, country, type } = body;
        await conn.query(
          'UPDATE customer_addresses SET label = ?, name = ?, phone = ?, street = ?, city = ?, state = ?, zip_code = ?, country = ?, type = ?, is_default = ? WHERE id = ? AND customer_id = ?',
          [label || 'Home', name || '', phone || '', street || '', city || '', state || '', zipCode || '', country || '', type || 'both', isDefault ? 1 : 0, addrId, cid]
        );
      }
    });
    res.json(await AB.listAddresses(pool, cid));
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
});

router.delete('/addresses/:addrId', customerAuthMiddleware, async (req, res) => {
  try {
    const cid = req.customer.id;
    const addrId = parseInt(req.params.addrId, 10);
    await withCustomerLock(cid, async (conn) => {
      const [[addr]] = await conn.query('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?', [addrId, cid]);
      if (!addr) { const e = new Error('Address not found'); e.status = 404; throw e; }
      await conn.query('DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?', [addrId, cid]);
      if (addr.is_default) {
        const [remaining] = await conn.query('SELECT id FROM customer_addresses WHERE customer_id = ? ORDER BY id ASC LIMIT 1', [cid]);
        if (remaining.length) await conn.query('UPDATE customer_addresses SET is_default = 1 WHERE id = ? AND customer_id = ?', [remaining[0].id, cid]);
      }
    });
    res.json(await AB.listAddresses(pool, cid));
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
});

router.patch('/addresses/:addrId/set-default', customerAuthMiddleware, async (req, res) => {
  try {
    const cid = req.customer.id;
    const addrId = parseInt(req.params.addrId, 10);
    await withCustomerLock(cid, async (conn) => {
      const [[addr]] = await conn.query('SELECT id FROM customer_addresses WHERE id = ? AND customer_id = ?', [addrId, cid]);
      if (!addr) { const e = new Error('Address not found'); e.status = 404; throw e; }
      await conn.query('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ? AND id <> ?', [cid, addrId]);
      await conn.query('UPDATE customer_addresses SET is_default = 1 WHERE id = ? AND customer_id = ?', [addrId, cid]);
    });
    res.json(await AB.listAddresses(pool, cid));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
});

// ─── CHECKOUT QUOTE (authoritative prices + delivery charge) ───────────────────

const publicQuote = (q) => ({
  ok: q.ok, problems: q.problems, items: q.items, subtotal: q.subtotal, weightKg: q.weightKg,
  delivery: q.delivery, deliveryCharge: q.deliveryCharge, bundleSavings: q.bundleSavings, bundles: q.bundles,
  coupon: q.coupon, couponError: q.couponError, couponDiscount: q.couponDiscount, discount: q.discount,
  total: q.total, address: q.address, addressId: q.addressId,
  originalSubtotal: q.originalSubtotal, itemDiscount: q.itemDiscount,
});

router.post('/checkout/quote', customerAuthMiddleware, async (req, res) => {
  try {
    const b = req.body || {};
    const q = await buildQuote(pool, req.customer.id, { items: b.items, addressId: b.addressId, previewAddress: b.previewAddress, couponCode: b.couponCode });
    res.json(publicQuote(q));
  } catch (error) {
    console.error('checkout quote error:', error);
    res.status(500).json({ message: 'Could not calculate your order total. Please try again.' });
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

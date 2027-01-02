/**
 * Who may open an invoice: an admin, or the customer who owns the order.
 * The invoice is a plain page opened in a new tab or an iframe, which cannot send an
 * Authorization header, so there are two stand-ins:
 *  - admins get an HttpOnly cookie while they use the panel;
 *  - customers get a link that works for one order for a few minutes.
 * Both are signed with their own key, so neither can be used as a login token.
 */
const jwt = require('jsonwebtoken');

const key = () => `${process.env.JWT_SECRET}:invoice`;
const CUSTOMER_JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || 'sholok_customer_secret_key_2024';
const COOKIE = 'sl_inv';

const linkToken = orderNumber => jwt.sign({ order: orderNumber }, key(), { expiresIn: '10m' });

function rememberAdmin(req, res, adminId) {
  if (req.method !== 'GET' || readCookie(req)) return;
  res.cookie(COOKIE, jwt.sign({ admin: adminId || true }, key(), { expiresIn: '2h' }), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 2 * 3600 * 1000,
  });
}

const readCookie = req => new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.cookie || '')?.[1];
const verify = (token, secret) => { try { return jwt.verify(token, secret); } catch { return null; } };

/** { admin: true } | { orderNumber } | { customerId } | null */
function viewerOf(req) {
  const bearer = req.headers.authorization?.split(' ')[1];
  if (bearer) {
    const admin = verify(bearer, process.env.JWT_SECRET);
    if (admin && admin.type !== 'vendor') return { admin: true };
    const customer = verify(bearer, CUSTOMER_JWT_SECRET);
    if (customer?.id) return { customerId: customer.id };
  }
  const link = req.query.token && verify(String(req.query.token), key());
  if (link?.order) return { orderNumber: link.order };
  const cookie = readCookie(req);
  if (cookie && verify(cookie, key())?.admin) return { admin: true };
  return null;
}

const mayView = (viewer, order) => !!viewer && !!order
  && (viewer.admin === true || viewer.orderNumber === order.order_number || (viewer.customerId != null && String(viewer.customerId) === String(order.customer_id)));

module.exports = { linkToken, rememberAdmin, viewerOf, mayView };

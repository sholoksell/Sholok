const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../db');

// A DIFFERENT signing secret from the admin JWT so a vendor token can never pass the admin `auth` middleware (and vice-versa).
const BASE = process.env.JWT_SECRET || 'sholok_news_jwt_2024';
const VENDOR_SECRET = process.env.VENDOR_JWT_SECRET || crypto.createHmac('sha256', BASE).update('sholok-vendor-portal-v1').digest('hex');

function signVendorToken(v) {
  return jwt.sign({ vid: v.id, tv: v.token_version, typ: 'vendor' }, VENDOR_SECRET, { expiresIn: '12h' });
}

const STATUS_MSG = {
  pending: 'Your vendor application is pending admin approval.',
  rejected: 'Your vendor application was rejected.',
  suspended: 'Your vendor account is suspended.',
};

// Loads the vendor from the DB on EVERY request: ownership comes from the token, never from client-supplied ids,
// and a suspension / password change takes effect immediately.
async function vendorAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    let p;
    try { p = jwt.verify(token, VENDOR_SECRET); } catch { return res.status(401).json({ message: 'Session expired. Please log in again.' }); }
    if (p.typ !== 'vendor' || !p.vid) return res.status(401).json({ message: 'Invalid token' });
    const [[v]] = await pool.query('SELECT * FROM vendors WHERE id=?', [p.vid]);
    if (!v || v.token_version !== p.tv) return res.status(401).json({ message: 'Session expired. Please log in again.' });
    if (v.status !== 'approved') {
      return res.status(403).json({
        code: 'VENDOR_' + v.status.toUpperCase(),
        message: STATUS_MSG[v.status] || 'Account not active',
        reason: v.status === 'rejected' ? v.rejection_reason : v.status === 'suspended' ? v.suspension_reason : null,
      });
    }
    req.vendor = v;
    next();
  } catch (e) { next(e); }
}

module.exports = { vendorAuth, signVendorToken, STATUS_MSG };

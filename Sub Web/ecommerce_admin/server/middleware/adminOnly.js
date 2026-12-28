const auth = require('./auth');

// Vendor tokens are signed with the same JWT_SECRET as admin tokens, so auth alone lets them through.
module.exports = (req, res, next) => auth(req, res, () => {
  if (req.admin?.type === 'vendor') return res.status(403).json({ message: 'Admin access required' });
  next();
});

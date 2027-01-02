const jwt = require('jsonwebtoken');
const { rememberAdmin } = require('../lib/invoiceAccess');

const authMiddleware = (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ message: 'No authentication token, access denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Vendor tokens are signed with the same JWT_SECRET, so a valid signature alone is not enough.
    if (decoded.type === 'vendor') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    req.admin = decoded;
    rememberAdmin(req, res, decoded.id);
    next();
  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

module.exports = authMiddleware;

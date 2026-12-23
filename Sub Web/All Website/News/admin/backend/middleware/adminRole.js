// Role guard for the existing admin JWT (req.admin is set by middleware/auth.js).
// Roles in news_admin_users: super_admin, editor, news_manager, author, moderator
module.exports = function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) return res.status(403).json({ message: 'You do not have permission for this action' });
    next();
  };
};

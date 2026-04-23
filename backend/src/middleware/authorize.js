/**
 * Role-based authorization middleware factory.
 * Usage: router.get('/route', authenticateToken, authorizeRoles('super_admin', 'hr_manager'), handler)
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access forbidden. Required role(s): ${allowedRoles.join(', ')}.`,
      });
    }
    next();
  };
}

module.exports = authorizeRoles;

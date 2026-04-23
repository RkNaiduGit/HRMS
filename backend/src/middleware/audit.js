const pool = require('../db/connection');

/**
 * Audit log middleware factory.
 * Usage: router.post('/route', auth, auditLog('CREATE', 'employee'), handler)
 *
 * Writes to audit_logs table after the response is finished.
 * Non-blocking: errors are silently logged to console, never thrown to client.
 */
function auditLog(action, entity) {
  return (req, res, next) => {
    // Capture the original json method to intercept response
    const originalJson = res.json.bind(res);
    let entityId = null;

    res.json = function (body) {
      // Try to capture the ID of the created/updated entity from the response
      if (body && (body.id || body.insertId)) {
        entityId = body.id || body.insertId;
      }
      // Fall back to URL param
      if (!entityId && req.params?.id) {
        entityId = req.params.id;
      }
      return originalJson(body);
    };

    res.on('finish', async () => {
      // Only log successful mutations (2xx)
      if (res.statusCode < 200 || res.statusCode >= 300) return;

      try {
        const userId = req.user?.id || null;
        const userRole = req.user?.role || 'anonymous';
        const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
        const details = JSON.stringify({
          method: req.method,
          path: req.originalUrl,
          body: sanitizeBody(req.body),
        });

        await pool.query(
          `INSERT INTO audit_logs (user_id, user_role, action, entity, entity_id, details, ip)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [userId, userRole, action, entity, entityId, details, ip]
        );
      } catch (err) {
        // Never let audit failures break the app
        console.error('[AUDIT ERROR]', err.message);
      }
    });

    next();
  };
}

/** Strip sensitive fields from audit body snapshot */
function sanitizeBody(body) {
  if (!body || typeof body !== 'object') return body;
  const safe = { ...body };
  ['password', 'password_hash', 'national_id', 'phone', 'basic', 'allowances', 'deductions'].forEach(
    (k) => { if (k in safe) safe[k] = '[REDACTED]'; }
  );
  return safe;
}

module.exports = auditLog;

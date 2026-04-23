// Uses Node.js built-in crypto (v14.17+) — no external dependency needed
const { randomUUID } = require('crypto');

/**
 * Attaches a unique X-Request-ID to every request for end-to-end traceability.
 * Prefers client-supplied header if present (e.g., from API gateway).
 */
function requestIdMiddleware(req, res, next) {
  const id = req.headers['x-request-id'] || randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-ID', id);
  next();
}

module.exports = requestIdMiddleware;

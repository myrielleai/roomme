const jwt = require('jsonwebtoken');
const db = require('../database');

const SUSPENDED = 'This account has been suspended. If you think this is a mistake, contact RoomMe support.';

module.exports = function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = header.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
    if (!user || user.deactivated) return res.status(401).json({ error: 'This account no longer exists' });
    if (user.banned) return res.status(403).json({ error: SUSPENDED, banned: true });
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Attaches req.user when a valid token is sent, but never blocks (for public pages)
module.exports.optionalAuth = function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
      req.user = u && !u.deactivated && !u.banned ? u : null;
    } catch (e) { /* treat as a guest */ }
  }
  next();
};

module.exports.SUSPENDED = SUSPENDED;

module.exports.requireRole = (role) => (req, res, next) => {
  if (req.user && req.user.role === role) return next();
  return res.status(403).json({ error: 'Forbidden' });
};

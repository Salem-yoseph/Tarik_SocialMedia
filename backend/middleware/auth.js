const jwt = require('jsonwebtoken');
const db = require('../db');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config');
const { formatUser } = require('../utils/validation');

function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1].trim() || null;
}

function loadUserFromToken(token) {
  if (!token) return null;
  const payload = jwt.verify(token, JWT_SECRET);
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) return null;
  const row = db
    .prepare(
      'SELECT id, username, email, full_name, bio, avatar_url, email_verified, created_at FROM users WHERE id = ?'
    )
    .get(userId);
  return row ? formatUser(row) : null;
}

function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    const user = loadUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token. Please sign in again.' });
  }
}

function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = loadUserFromToken(token);
  } catch {
    req.user = null;
  }
  return next();
}

module.exports = {
  signToken,
  requireAuth,
  optionalAuth,
};

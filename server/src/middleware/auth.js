import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  return jwt.sign({ user }, config.jwtSecret, { expiresIn: '30d' });
}

export function requireAdmin(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : (req.query.token || '');
  try {
    req.admin = jwt.verify(token, config.jwtSecret);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
}

/** Tiny in-memory rate limiter (public chat). */
export function rateLimit({ windowMs = 60000, max = 30 } = {}) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const k = req.ip;
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    if (n > max) return res.status(429).json({ error: 'Too many messages, please wait a minute' });
    next();
  };
}

/** Wrap async route handlers so errors become JSON responses. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => {
  console.error(e);
  res.status(e.status || 500).json({ error: e.message || 'Server error' });
});

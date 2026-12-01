import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { signToken, requireAdmin } from '../middleware/auth.js';

const r = Router();
const same = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

r.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!same(username || '', config.adminUser) || !same(password || '', config.adminPassword)) {
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  res.json({ token: signToken(config.adminUser), user: config.adminUser });
});

r.get('/me', requireAdmin, (req, res) => res.json({ user: req.admin.user }));

export default r;

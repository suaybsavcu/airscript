const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, is_admin: !!user.is_admin },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

router.post('/register', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !EMAIL_RE.test(email) || password.length < 6) {
    return res.status(400).json({ error: 'Geçerli bir e-posta ve en az 6 karakterli şifre gerekli.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'Bu e-posta zaten kayıtlı.' });
  }
  const hash = bcrypt.hashSync(password, 10);
  // First registered user becomes admin automatically (bootstrap the tower panel).
  const isFirstUser = db.prepare('SELECT COUNT(*) AS c FROM users').get().c === 0;
  const info = db.prepare(
    'INSERT INTO users (email, password_hash, is_admin) VALUES (?, ?, ?)'
  ).run(email.toLowerCase(), hash, isFirstUser ? 1 : 0);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  const token = signToken(user);
  res.json({ token, user: { id: user.id, email: user.email, is_admin: !!user.is_admin } });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'E-posta ve şifre gerekli.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
  }
  const token = signToken(user);
  res.json({ token, user: { id: user.id, email: user.email, is_admin: !!user.is_admin } });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, email, is_admin FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Oturum geçersiz veya süresi dolmuş.' });
  res.json({ user: { ...user, is_admin: !!user.is_admin } });
});

module.exports = router;

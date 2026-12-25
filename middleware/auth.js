const jwt = require('jsonwebtoken');
const db = require('../db');

const ORNEK_ANAHTARLAR = ['dev-secret-change-me', 'change-this-to-a-long-random-string'];
const JWT_SECRET = process.env.JWT_SECRET || ORNEK_ANAHTARLAR[0];

// Örnek anahtar herkese açık repoda duruyor; onunla herkes yönetici token'ı üretebilir.
if (process.env.NODE_ENV === 'production' && ORNEK_ANAHTARLAR.includes(JWT_SECRET)) {
  throw new Error('Üretimde JWT_SECRET tanımlanmalı (uzun ve rastgele bir değer).');
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Giriş gerekli.' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload; // { id, email, is_admin }
    next();
  } catch {
    return res.status(401).json({ error: 'Oturum geçersiz veya süresi dolmuş.' });
  }
}

// Attaches req.user if a valid token is present, but does not block the request otherwise.
function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.slice(7), JWT_SECRET);
    } catch {
      /* ignore invalid token, treat as anonymous */
    }
  }
  next();
}

function requireAdmin(req, res, next) {
  // Yetki token'dan değil veritabanından okunur: token 30 gün geçerli, yetki bu sürede alınabilir.
  const row = req.user && db.prepare('SELECT is_admin FROM users WHERE id = ?').get(req.user.id);
  if (!row || !row.is_admin) {
    return res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gerekli.' });
  }
  next();
}

module.exports = { requireAuth, optionalAuth, requireAdmin, JWT_SECRET };

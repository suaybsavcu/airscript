// Her test dosyası ayrı süreçte çalışır; bellekteki veritabanı dosyalar arasında paylaşılmaz.
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const { after } = require('node:test');
const { server, io } = require('../server');
const db = require('../db');

// Test dosyalarındaki before() kancalarından önce hazır olması için söz (promise) olarak tutulur.
const hazir = new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)).then(
  () => `http://127.0.0.1:${server.address().port}`
);

after(() => io.close());

async function istek(method, path, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch((await hazir) + path, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* JSON olmayan yanıt: text alanına bak */
  }
  return { status: res.status, data, text, headers: res.headers };
}

async function kayit(email, password = 'sifre123') {
  const res = await istek('POST', '/api/auth/register', { email, password });
  return res.data;
}

module.exports = { istek, kayit, db, adres: hazir };

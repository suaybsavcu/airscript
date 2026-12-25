const test = require('node:test');
const assert = require('node:assert/strict');
const { istek, kayit, db } = require('./yardimci');

const FIRSAT = {
  title: 'İST → Batı Avrupa',
  description: 'Gidiş-dönüş',
  real_link: 'https://havayolu.example/rez/1',
  start_bid: 100,
  access_fee: 49,
  duration_seconds: 600,
};

let admin, ali, veli;
const firsatAc = async (degisiklik = {}) =>
  (await istek('POST', '/api/deals', { ...FIRSAT, ...degisiklik }, admin.token)).data.deal;
const teklif = (id, amount, kisi) => istek('POST', `/api/deals/${id}/bid`, { amount }, kisi.token);
const suresiniBitir = (id) =>
  db.prepare('UPDATE deals SET ends_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), id);
const listeden = async (id, kisi) =>
  (await istek('GET', '/api/deals', undefined, kisi && kisi.token)).data.deals.find((d) => d.id === id);

test.before(async () => {
  admin = await kayit('admin@ornek.com');
  ali = await kayit('ali@ornek.com');
  veli = await kayit('veli@ornek.com');
});

test('yalnızca yönetici fırsat açabilir', async () => {
  assert.equal((await istek('POST', '/api/deals', FIRSAT)).status, 401);
  assert.equal((await istek('POST', '/api/deals', FIRSAT, ali.token)).status, 403);
  assert.equal((await istek('POST', '/api/deals', FIRSAT, admin.token)).status, 200);
});

test('yetkisi alınan yönetici eski token ile fırsat açamaz', async () => {
  db.prepare('UPDATE users SET is_admin = 0 WHERE id = ?').run(admin.user.id);
  const res = await istek('POST', '/api/deals', FIRSAT, admin.token);
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(admin.user.id);
  assert.equal(res.status, 403);
});

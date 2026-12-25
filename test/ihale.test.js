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

test('teklif güncel tekliften yüksek olmalı, kapanan ihale teklif almaz', async () => {
  const { id } = await firsatAc();
  assert.equal((await teklif(id, 100, ali)).status, 400);
  assert.equal((await teklif(id, 110, ali)).data.deal.current_bid, 110);
  assert.equal((await teklif(id, 105, veli)).status, 400);
  suresiniBitir(id);
  assert.equal((await teklif(id, 200, veli)).status, 400);
  assert.equal((await teklif(99999, 200, veli)).status, 404);
});

test('gizli link ödeme yapmayan kimseye gösterilmez', async () => {
  const { id } = await firsatAc();
  await teklif(id, 150, ali);
  suresiniBitir(id);
  assert.equal((await listeden(id)).real_link, null);
  assert.equal((await listeden(id, veli)).is_winner, false);
  const kazanan = await listeden(id, ali);
  assert.equal(kazanan.is_winner, true);
  assert.equal(kazanan.real_link, null);
  db.prepare('UPDATE deals SET winner_paid = 1 WHERE id = ?').run(id);
  assert.equal((await listeden(id, ali)).real_link, FIRSAT.real_link);
  assert.equal((await listeden(id, veli)).real_link, null);
});

test('geçersiz tutar ya da süreyle fırsat açılamaz', async () => {
  const gecersizler = [
    { start_bid: -5 },
    { start_bid: 10.5 },
    { start_bid: 'abc' },
    { access_fee: -1 },
    { duration_seconds: -60 },
    { duration_seconds: 'abc' },
    { duration_seconds: 1e15 },
  ];
  for (const d of gecersizler) {
    const res = await istek('POST', '/api/deals', { ...FIRSAT, ...d }, admin.token);
    assert.equal(res.status, 400, JSON.stringify(d));
  }
  assert.equal((await istek('POST', '/api/deals', undefined, admin.token)).status, 400);
});

test('gizli link yalnızca http(s) adresi olabilir', async () => {
  for (const real_link of ['javascript:alert(1)', 'havayolu', 'data:text/html,x']) {
    const res = await istek('POST', '/api/deals', { ...FIRSAT, real_link }, admin.token);
    assert.equal(res.status, 400, real_link);
  }
});

test('kesirli, sonsuz ya da eksik teklif reddedilir', async () => {
  const { id } = await firsatAc();
  for (const amount of [150.5, '1e999', 'abc', null, undefined]) {
    assert.equal((await teklif(id, amount, ali)).status, 400, String(amount));
  }
  assert.equal((await istek('POST', `/api/deals/${id}/bid`, undefined, ali.token)).status, 400);
  assert.equal((await listeden(id)).current_bid, FIRSAT.start_bid);
});

test('teklif geçmişe yazılamazsa güncel teklif de değişmez', async (t) => {
  const { id } = await firsatAc();
  t.mock.method(console, 'error', () => {});
  db.exec(`CREATE TRIGGER bozuk BEFORE INSERT ON bids BEGIN SELECT RAISE(ABORT, 'disk'); END`);
  const res = await teklif(id, 200, ali);
  db.exec('DROP TRIGGER bozuk');
  assert.equal(res.status, 500);
  assert.equal((await listeden(id)).current_bid, FIRSAT.start_bid);
});

test('erişim ücreti 0 olan fırsatın linki kazanana doğrudan açılır', async () => {
  const { id } = await firsatAc({ access_fee: 0 });
  await teklif(id, 150, ali);
  assert.equal((await listeden(id, ali)).real_link, null, 'ihale sürerken gizli kalmalı');
  suresiniBitir(id);
  assert.equal((await listeden(id, ali)).real_link, FIRSAT.real_link);
  assert.equal((await listeden(id, veli)).real_link, null);
});

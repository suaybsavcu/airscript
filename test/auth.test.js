const test = require('node:test');
const assert = require('node:assert/strict');
const { istek, kayit, db } = require('./yardimci');

test('sağlık kontrolü ok döner', async () => {
  const res = await istek('GET', '/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, { ok: true });
});

test('ilk kullanıcı yönetici olur, ikincisi olmaz', async () => {
  assert.equal((await kayit('admin@ornek.com')).user.is_admin, true);
  assert.equal((await kayit('uye@ornek.com')).user.is_admin, false);
});

test('aynı e-posta ikinci kez kaydedilemez, giriş büyük/küçük harfe duyarsızdır', async () => {
  const tekrar = await istek('POST', '/api/auth/register', { email: 'UYE@ornek.com', password: 'sifre123' });
  assert.equal(tekrar.status, 409);
  const giris = await istek('POST', '/api/auth/login', { email: 'Uye@Ornek.com', password: 'sifre123' });
  assert.equal(giris.status, 200);
  const yanlis = await istek('POST', '/api/auth/login', { email: 'uye@ornek.com', password: 'yanlis' });
  assert.equal(yanlis.status, 401);
});

test('bozuk JSON gövdesi JSON hata yanıtı alır', async () => {
  const res = await istek('POST', '/api/auth/login', '{bozuk');
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'Geçersiz istek.');
});

test('gövdesiz ya da metin olmayan kimlik bilgileri 400 alır', async () => {
  for (const yol of ['/api/auth/register', '/api/auth/login']) {
    assert.equal((await istek('POST', yol)).status, 400);
    assert.equal((await istek('POST', yol, { email: 5, password: 'sifre123' })).status, 400);
    assert.equal((await istek('POST', yol, { email: 'a@b.co', password: { length: 9 } })).status, 400);
  }
});

test('biçimsiz e-posta kaydedilmez', async () => {
  for (const email of ['', 'abc', 'a@b', 'a b@c.com', '@c.com']) {
    assert.equal((await istek('POST', '/api/auth/register', { email, password: 'sifre123' })).status, 400, email);
  }
});

test('silinen kullanıcının oturumu geçersizdir', async () => {
  const { token, user } = await kayit('silinecek@ornek.com');
  assert.equal((await istek('GET', '/api/auth/me', undefined, token)).data.user.email, 'silinecek@ornek.com');
  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  assert.equal((await istek('GET', '/api/auth/me', undefined, token)).status, 401);
});

test('sayfanın kullandığı socket.io istemcisi sunucudan gelir', async () => {
  const sayfa = await istek('GET', '/');
  assert.match(sayfa.text, /src="\/socket\.io\/socket\.io\.js"/);
  assert.equal((await istek('GET', '/socket.io/socket.io.js')).status, 200);
});

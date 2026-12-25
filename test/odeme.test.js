// Stripe'a ağ isteği atılmaz: imza yerelde üretilir, anahtarlar sahtedir.
process.env.STRIPE_SECRET_KEY = 'sk_test_sahte';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_sahte';

const test = require('node:test');
const assert = require('node:assert/strict');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { istek, kayit, db, adres } = require('./yardimci');

let admin, kazanan;
let sayac = 0;

test.before(async () => {
  admin = await kayit('admin@ornek.com');
  kazanan = await kayit('kazanan@ornek.com');
});

async function kazanilmisFirsat() {
  const { data } = await istek(
    'POST',
    '/api/deals',
    { title: 'Fırsat', real_link: 'https://a.example/1', start_bid: 10, access_fee: 49, duration_seconds: 60 },
    admin.token
  );
  await istek('POST', `/api/deals/${data.deal.id}/bid`, { amount: 20 }, kazanan.token);
  db.prepare(`UPDATE deals SET ends_at = '2020-01-01T00:00:00.000Z' WHERE id = ?`).run(data.deal.id);
  await istek('GET', '/api/deals');
  const oturum = `cs_${++sayac}`;
  db.prepare('INSERT INTO payments (deal_id, user_id, stripe_session_id, amount) VALUES (?, ?, ?, ?)').run(
    data.deal.id, kazanan.user.id, oturum, 49
  );
  return { id: data.deal.id, oturum };
}

async function webhook(session, secret = process.env.STRIPE_WEBHOOK_SECRET) {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'checkout.session.completed', data: { object: session } });
  const imza = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const res = await fetch(`${await adres}/api/deals/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': imza },
    body: payload,
  });
  return res.status;
}

const odendi = (id) => db.prepare('SELECT winner_paid FROM deals WHERE id = ?').get(id).winner_paid;

test('imzası geçerli ödeme linki açar', async () => {
  const { id, oturum } = await kazanilmisFirsat();
  assert.equal(await webhook({ id: oturum, payment_status: 'paid', metadata: { deal_id: String(id) } }), 200);
  assert.equal(odendi(id), 1);
  assert.equal(db.prepare('SELECT status FROM payments WHERE stripe_session_id = ?').get(oturum).status, 'paid');
});

test('imzası yanlış istek reddedilir', async () => {
  const { id, oturum } = await kazanilmisFirsat();
  const durum = await webhook({ id: oturum, payment_status: 'paid', metadata: { deal_id: String(id) } }, 'whsec_baska');
  assert.equal(durum, 400);
  assert.equal(odendi(id), 0);
});

test('ödenmemiş ya da bize ait olmayan oturum linki açmaz', async () => {
  const { id, oturum } = await kazanilmisFirsat();
  assert.equal(await webhook({ id: oturum, payment_status: 'unpaid', metadata: { deal_id: String(id) } }), 200);
  assert.equal(await webhook({ id: 'cs_yabanci', payment_status: 'paid', metadata: { deal_id: String(id) } }), 200);
  assert.equal(await webhook({ id: 'cs_yabanci', payment_status: 'paid', metadata: null }), 200);
  assert.equal(odendi(id), 0);
});

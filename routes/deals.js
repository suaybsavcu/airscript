const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin, optionalAuth } = require('../middleware/auth');

const MAX_SURE_SANIYE = 30 * 24 * 60 * 60;

// Tutarlar tam lira olarak saklanır (INTEGER sütunlar).
const isTutar = (n) => Number.isSafeInteger(n) && n >= 0;

// Link kazananın sayfasında href olarak kullanılır; javascript: gibi şemalar kabul edilmez.
function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

module.exports = function (io) {
  const router = express.Router();
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const stripe = stripeKey ? require('stripe')(stripeKey) : null;

  function publicDeal(d, viewerId) {
    // Never send the real_link unless the viewer is the winner AND has paid.
    const isWinner = viewerId && d.winner_id === viewerId;
    // Erişim ücreti 0 ise ödenecek bir şey yoktur (Stripe da 0 tutarlı oturum açmaz).
    const unlocked = isWinner && (d.winner_paid || d.access_fee === 0);
    return {
      id: d.id,
      title: d.title,
      description: d.description,
      start_bid: d.start_bid,
      current_bid: d.current_bid,
      access_fee: d.access_fee,
      ends_at: d.ends_at,
      status: d.status,
      is_winner: !!isWinner,
      winner_paid: !!d.winner_paid,
      real_link: unlocked ? d.real_link : null,
    };
  }

  function closeExpiredDeals() {
    const now = new Date().toISOString();
    const expired = db.prepare(
      `SELECT * FROM deals WHERE status = 'open' AND ends_at <= ?`
    ).all(now);
    for (const d of expired) {
      db.prepare(
        `UPDATE deals SET status = 'closed', winner_id = ? WHERE id = ?`
      ).run(d.current_bidder_id || null, d.id);
      io.emit('deal:closed', { id: d.id, winner_id: d.current_bidder_id || null });
    }
  }

  // Sweep for expired auctions periodically.
  // unref: zamanlayıcı tek başına süreci ayakta tutmasın (testler kapanabilsin).
  setInterval(closeExpiredDeals, 3000).unref();

  // Güncel teklif ile teklif geçmişi birlikte yazılır; biri başarısız olursa ikisi de geri alınır.
  const saveBid = db.transaction((dealId, userId, amount) => {
    db.prepare('UPDATE deals SET current_bid = ?, current_bidder_id = ? WHERE id = ?').run(amount, userId, dealId);
    db.prepare('INSERT INTO bids (deal_id, user_id, amount) VALUES (?, ?, ?)').run(dealId, userId, amount);
  });

  const markPaid = db.transaction((payment) => {
    db.prepare('UPDATE deals SET winner_paid = 1 WHERE id = ? AND winner_id = ?').run(payment.deal_id, payment.user_id);
    db.prepare(`UPDATE payments SET status = 'paid' WHERE id = ?`).run(payment.id);
  });

  router.get('/', optionalAuth, (req, res) => {
    closeExpiredDeals();
    const rows = db.prepare('SELECT * FROM deals ORDER BY created_at DESC').all();
    res.json({ deals: rows.map((d) => publicDeal(d, req.user && req.user.id)) });
  });

  router.post('/', requireAuth, requireAdmin, (req, res) => {
    const { title, description, real_link, start_bid, access_fee, duration_seconds } = req.body || {};
    if (!title || !real_link || !start_bid || !duration_seconds) {
      return res.status(400).json({ error: 'Başlık, gizli link, başlangıç teklifi ve süre gerekli.' });
    }
    if (!isHttpUrl(real_link)) {
      return res.status(400).json({ error: 'Gizli link http:// veya https:// ile başlayan bir adres olmalı.' });
    }
    const sure = Number(duration_seconds);
    if (!isTutar(Number(start_bid)) || !isTutar(Number(access_fee) || 0)) {
      return res.status(400).json({ error: 'Başlangıç teklifi ve erişim ücreti negatif olmayan tam sayı olmalı.' });
    }
    if (!(sure > 0 && sure <= MAX_SURE_SANIYE)) {
      return res.status(400).json({ error: 'Süre 1 saniye ile 30 gün arasında olmalı.' });
    }
    const endsAt = new Date(Date.now() + sure * 1000).toISOString();
    const info = db.prepare(
      `INSERT INTO deals (title, description, real_link, start_bid, current_bid, access_fee, ends_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      title,
      description || '',
      real_link,
      Number(start_bid),
      Number(start_bid),
      Number(access_fee) || 0,
      endsAt,
      req.user.id
    );
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(info.lastInsertRowid);
    io.emit('deal:new', publicDeal(deal, null));
    res.json({ deal: publicDeal(deal, req.user.id) });
  });

  router.post('/:id/bid', requireAuth, (req, res) => {
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);
    if (!deal) return res.status(404).json({ error: 'Fırsat bulunamadı.' });
    if (deal.status !== 'open' || new Date(deal.ends_at) <= new Date()) {
      return res.status(400).json({ error: 'Bu ihale kapandı.' });
    }
    const amount = Number(req.body && req.body.amount);
    if (!isTutar(amount)) {
      return res.status(400).json({ error: 'Teklif tam sayı (₺) olmalı.' });
    }
    if (amount <= deal.current_bid) {
      return res.status(400).json({ error: `Teklif, güncel tekliften (₺${deal.current_bid}) yüksek olmalı.` });
    }
    saveBid(deal.id, req.user.id, amount);

    const updated = db.prepare('SELECT * FROM deals WHERE id = ?').get(deal.id);
    io.emit('deal:bid', { id: deal.id, current_bid: amount, ends_at: updated.ends_at });
    res.json({ deal: publicDeal(updated, req.user.id) });
  });

  // Winner starts a Stripe Checkout session to pay the access fee and unlock real_link.
  router.post('/:id/checkout', requireAuth, async (req, res) => {
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);
    if (!deal) return res.status(404).json({ error: 'Fırsat bulunamadı.' });
    if (deal.status !== 'closed' || deal.winner_id !== req.user.id) {
      return res.status(403).json({ error: 'Sadece kazanan erişim ücreti ödeyebilir.' });
    }
    if (deal.winner_paid) {
      return res.status(400).json({ error: 'Bu fırsat için erişim ücreti zaten ödendi.' });
    }
    if (!stripe) {
      return res.status(500).json({
        error: 'Ödeme sağlayıcısı yapılandırılmamış. Sunucuda STRIPE_SECRET_KEY tanımlı değil.',
      });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'try',
            product_data: { name: `Erişim ücreti — ${deal.title}` },
            unit_amount: deal.access_fee * 100,
          },
          quantity: 1,
        },
      ],
      success_url: `${process.env.PUBLIC_URL || 'http://localhost:3000'}/?paid=1&deal=${deal.id}`,
      cancel_url: `${process.env.PUBLIC_URL || 'http://localhost:3000'}/?paid=0&deal=${deal.id}`,
      metadata: { deal_id: String(deal.id), user_id: String(req.user.id) },
    });
    db.prepare(
      'INSERT INTO payments (deal_id, user_id, stripe_session_id, amount, status) VALUES (?, ?, ?, ?, ?)'
    ).run(deal.id, req.user.id, session.id, deal.access_fee, 'pending');
    res.json({ url: session.url });
  });

  // Stripe calls this after a successful payment (configure the webhook URL in the Stripe dashboard).
  router.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.sendStatus(200);
    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        req.headers['stripe-signature'],
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      // Oturum tamamlanmış ama para henüz gelmemiş olabilir (gecikmeli ödeme yöntemleri).
      // Fırsat, metadata yerine bizim açtığımız ödeme kaydından bulunur: aynı Stripe hesabındaki
      // başka oturumlar da bu adrese düşer.
      const payment = db.prepare('SELECT * FROM payments WHERE stripe_session_id = ?').get(session.id);
      if (session.payment_status === 'paid' && payment) {
        markPaid(payment);
        io.emit('deal:unlocked', { id: payment.deal_id });
      }
    }
    res.sendStatus(200);
  });

  return router;
};

const API = '/api';
let token = localStorage.getItem('airscript_token') || null;
let me = null;
let deals = [];
let authMode = 'login'; // 'login' | 'register'

const socket = io();

// ---------- helpers ----------
function fmt(n) { return '₺' + Number(n).toLocaleString('tr-TR'); }
function authHeaders() { return token ? { Authorization: 'Bearer ' + token } : {}; }
function secondsLeft(endsAt) { return Math.max(0, Math.floor((new Date(endsAt) - Date.now()) / 1000)); }
function fmtTime(s) {
  if (s <= 0) return 'Kapandı';
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// ---------- auth ----------
async function fetchMe() {
  if (!token) return;
  let res;
  try {
    res = await fetch(`${API}/auth/me`, { headers: authHeaders() });
  } catch {
    return; // sunucuya ulaşılamadı: oturumu silme
  }
  if (res.ok) {
    const data = await res.json();
    me = data.user;
    updateAuthUI();
  } else if (res.status === 401) {
    token = null;
    localStorage.removeItem('airscript_token');
  }
}

function updateAuthUI() {
  const link = document.getElementById('authLink');
  const towerLink = document.getElementById('towerLink');
  if (me) {
    link.textContent = `Çıkış (${me.email.split('@')[0]})`;
    link.onclick = logout;
    towerLink.style.display = me.is_admin ? 'inline' : 'none';
  } else {
    link.textContent = 'Giriş yap';
    link.onclick = openAuth;
    towerLink.style.display = 'none';
    document.getElementById('towerPanel').classList.remove('open');
  }
}

function logout() {
  token = null; me = null;
  localStorage.removeItem('airscript_token');
  updateAuthUI();
  renderDeals();
}

function openAuth() {
  document.getElementById('authBackdrop').classList.add('open');
  document.getElementById('authError').textContent = '';
}
function closeAuth() { document.getElementById('authBackdrop').classList.remove('open'); }

function toggleAuthMode() {
  authMode = authMode === 'login' ? 'register' : 'login';
  document.getElementById('authTitle').textContent = authMode === 'login' ? 'Giriş yap' : 'Kayıt ol';
  document.getElementById('authSubmit').textContent = authMode === 'login' ? 'Giriş yap' : 'Kayıt ol';
  document.getElementById('authSwitchText').textContent = authMode === 'login' ? 'Hesabın yok mu?' : 'Zaten hesabın var mı?';
  document.getElementById('authSwitchLink').textContent = authMode === 'login' ? 'Kayıt ol' : 'Giriş yap';
}

async function submitAuth() {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const errEl = document.getElementById('authError');
  errEl.textContent = '';
  try {
    const res = await fetch(`${API}/auth/${authMode === 'login' ? 'login' : 'register'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) { errEl.textContent = data.error || 'Bir hata oluştu.'; return; }
    token = data.token; me = data.user;
    localStorage.setItem('airscript_token', token);
    updateAuthUI();
    closeAuth();
    loadDeals();
  } catch {
    errEl.textContent = 'Sunucuya ulaşılamadı.';
  }
}

// ---------- deals ----------
async function loadDeals() {
  const res = await fetch(`${API}/deals`, { headers: authHeaders() });
  const data = await res.json();
  deals = data.deals;
  renderDeals();
}

function renderDeals() {
  const grid = document.getElementById('auctionGrid');
  const empty = document.getElementById('emptyState');
  document.getElementById('liveCount').textContent = deals.filter(d => d.status === 'open').length;

  if (!deals.length) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  // Başkasının teklifi listeyi yeniden çizer; yazılmakta olan tutar ve imleç kaybolmasın.
  const drafts = [...grid.querySelectorAll('.bid-form input')].filter((i) => i.value).map((i) => [i.id, i.value]);
  const focusedId = grid.contains(document.activeElement) ? document.activeElement.id : '';

  grid.innerHTML = deals.map(d => {
    const left = secondsLeft(d.ends_at);
    const isOpen = d.status === 'open' && left > 0;
    let badge = '<div class="card-badge badge-live">CANLI</div>';
    if (!isOpen) badge = '<div class="card-badge badge-closed">KAPANDI</div>';
    if (d.is_winner) badge = '<div class="card-badge badge-won">KAZANDIN</div>';

    let revealBlock = '';
    if (!isOpen && d.is_winner) {
      if (d.real_link) {
        revealBlock = `<div class="card-reveal">Rezervasyon: <a href="${escapeHtml(d.real_link)}" target="_blank" rel="noopener noreferrer" style="color:var(--amber)">${escapeHtml(d.real_link)}</a></div>`;
      } else {
        revealBlock = `
          <div class="card-reveal">
            Kazandın! Detayı görmek için erişim ücretini öde: <strong style="color:var(--paper)">${fmt(d.access_fee)}</strong>
            <div style="margin-top:10px;"><button class="btn btn-amber" onclick="payForDeal(${d.id})">Erişim ücretini öde</button></div>
          </div>`;
      }
    } else if (!isOpen && !d.is_winner) {
      revealBlock = `<div class="card-reveal">Bu ihale kapandı. Kazanan ödeme yaptığında detaylar sadece ona görünür.</div>`;
    }

    return `
      <div class="card" id="card-${d.id}">
        <div class="card-top">
          <div class="card-teaser">${escapeHtml(d.title)}</div>
          ${badge}
        </div>
        <div class="card-desc">${escapeHtml(d.description || '')}</div>
        ${revealBlock}
        <div class="card-mid">
          <div class="card-stat">
            <div class="lbl">En yüksek teklif</div>
            <div class="val">${fmt(d.current_bid)}</div>
          </div>
          <div class="card-stat card-timer">
            <div class="lbl">Kalan süre</div>
            <div class="val" ${isOpen ? `data-timer="${d.id}" data-ends="${d.ends_at}"` : ''}>${isOpen ? fmtTime(left) : 'Kapandı'}</div>
          </div>
        </div>
        ${isOpen ? `
          <div class="bid-form">
            <input type="number" id="bid-${d.id}" placeholder="Min. ${fmt(d.current_bid + 1)}" min="${d.current_bid + 1}" step="1">
            <button class="btn btn-amber" onclick="placeBid(${d.id})">Teklif ver</button>
          </div>
          <p class="form-msg error" id="bid-error-${d.id}" role="alert"></p>
        ` : ''}
      </div>
    `;
  }).join('');

  for (const [id, value] of drafts) {
    const input = document.getElementById(id);
    if (input) input.value = value;
  }
  if (focusedId) document.getElementById(focusedId)?.focus();
}

// Tırnaklar da kaçırılır: çıktı öznitelik (href="...") içinde de kullanılıyor.
function escapeHtml(s) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(s).replace(/[&<>"']/g, (ch) => map[ch]);
}

async function placeBid(id) {
  if (!me) { openAuth(); return; }
  const input = document.getElementById('bid-' + id);
  const amount = Number(input.value);
  const res = await fetch(`${API}/deals/${id}/bid`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ amount }),
  });
  const data = await res.json();
  if (!res.ok) {
    input.style.borderColor = 'var(--red)';
    setTimeout(() => (input.style.borderColor = 'var(--seam)'), 800);
    document.getElementById('bid-error-' + id).textContent = data.error || 'Teklif verilemedi.';
    return;
  }
  input.value = '';
  await loadDeals();
  const card = document.getElementById('card-' + id);
  if (card) { card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 650); }
}

async function payForDeal(id) {
  if (!me) { openAuth(); return; }
  const res = await fetch(`${API}/deals/${id}/checkout`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error || 'Ödeme başlatılamadı.'); return; }
  window.location.href = data.url;
}

// ---------- tower panel (admin) ----------
function toggleTower() {
  document.getElementById('towerPanel').classList.toggle('open');
}

async function addDeal() {
  const title = document.getElementById('f-title').value.trim();
  const description = document.getElementById('f-desc').value.trim();
  const start_bid = document.getElementById('f-start').value;
  const duration_seconds = document.getElementById('f-duration').value;
  const access_fee = document.getElementById('f-fee').value;
  const real_link = document.getElementById('f-link').value.trim();
  const msg = document.getElementById('towerMsg');
  msg.className = 'form-msg';
  msg.textContent = '';

  if (!title || !real_link || !start_bid || !duration_seconds) {
    msg.className = 'form-msg error';
    msg.textContent = 'Başlık, gizli link, başlangıç teklifi ve süre zorunlu.';
    return;
  }
  const res = await fetch(`${API}/deals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ title, description, start_bid, duration_seconds, access_fee, real_link }),
  });
  const data = await res.json();
  if (!res.ok) {
    msg.className = 'form-msg error';
    msg.textContent = data.error || 'Fırsat yayınlanamadı.';
    return;
  }
  ['f-title', 'f-desc', 'f-start', 'f-duration', 'f-fee', 'f-link'].forEach(i => (document.getElementById(i).value = ''));
  msg.textContent = 'Yayınlandı.';
  await loadDeals();
}

// ---------- realtime ----------
socket.on('deal:new', () => loadDeals());
socket.on('deal:bid', () => loadDeals());
socket.on('deal:closed', () => loadDeals());
socket.on('deal:unlocked', () => loadDeals());

// tick down the visible countdowns every second without a full re-render
setInterval(() => {
  document.querySelectorAll('[data-timer]').forEach(el => {
    const left = secondsLeft(el.dataset.ends);
    el.textContent = fmtTime(left);
    if (left <= 0) loadDeals();
  });
}, 1000);

function scrollToId(id) {
  document.getElementById(id).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- init ----------
(async function init() {
  await fetchMe();
  updateAuthUI();
  await loadDeals();
  // Handle return from Stripe checkout
  const params = new URLSearchParams(window.location.search);
  if (params.get('paid') === '1') {
    setTimeout(loadDeals, 1500); // give the webhook a moment to land
  }
})();

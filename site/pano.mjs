import { FIRSATLAR, ihaleAc, durum, teklifVer, ucretOde, ilerlet } from './ihale.mjs';

const $ = (id) => document.getElementById(id);
const azHareket = matchMedia('(prefers-reduced-motion: reduce)');
const ALFABE = 'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ0123456789';
const DURUM_METNI = {
  acik: 'Teklife açık', onde: 'Önde sensin', gecildin: 'Geçildin',
  kapandi: 'Kapandı', kazandin: 'Kazandın', odendi: 'Rota açıldı',
};
const SATIR_SAYISI = 5;

const lira = (n) => '₺' + n.toLocaleString('tr-TR');
const sure = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const sureOkunur = (s) => (s >= 60 ? `${Math.floor(s / 60)} dakika ${s % 60} saniye` : `${s} saniye`);

// ---------- dönen harfler ----------
class Harfler {
  constructor(el, uzunluk) {
    this.el = el;
    this.harfler = Array.from({ length: uzunluk }, () => {
      const kutu = document.createElement('span');
      kutu.className = 'harf';
      const [ust, alt, donenUst, donenAlt] = ['u', 'a', 'u d', 'a d'].map((sinif) => {
        const i = document.createElement('i');
        i.className = sinif;
        i.textContent = ' ';
        kutu.append(i);
        return i;
      });
      return { kutu, ust, alt, donenUst, donenAlt, simdi: ' ', hedef: ' ', donuyor: false };
    });
    el.replaceChildren(...this.harfler.map((h) => h.kutu));
  }

  yaz(metin, { karistir = 0, gecikme = 0 } = {}) {
    [...metin.padEnd(this.harfler.length)].slice(0, this.harfler.length).forEach((harf, sira) => {
      const h = this.harfler[sira];
      if (h.hedef === harf) return;
      h.hedef = harf;
      h.ara = karistir ? karistir + Math.floor(Math.random() * 3) : 0;
      if (azHareket.matches || document.hidden) return koy(h, harf);
      if (!h.donuyor) {
        h.donuyor = true;
        setTimeout(() => dondur(h), gecikme + (karistir ? sira * 35 : 0));
      }
    });
  }
}

function koy(h, harf) {
  h.simdi = harf;
  h.ust.textContent = h.alt.textContent = harf;
}

async function dondur(h) {
  while (h.simdi !== h.hedef) {
    const yeni = h.ara-- > 0 ? ALFABE[Math.floor(Math.random() * ALFABE.length)] : h.hedef;
    h.donenUst.textContent = h.simdi;
    h.donenAlt.textContent = yeni;
    h.ust.textContent = yeni;
    await cevir(h.donenUst, 'rotateX(0)', 'rotateX(-90deg)');
    await cevir(h.donenAlt, 'rotateX(90deg)', 'rotateX(0)');
    koy(h, yeni);
  }
  h.donuyor = false;
}

// Tarayıcı kare çizmiyorsa (sekme örtülü) animasyon hiç bitmez; harf yine de ilerlesin.
async function cevir(el, bas, son) {
  el.style.visibility = 'visible';
  const animasyon = el.animate([{ transform: bas }, { transform: son }], { duration: 55, easing: 'linear' });
  await Promise.race([animasyon.finished.catch(() => {}), new Promise((bitti) => setTimeout(bitti, 90))]);
  animasyon.cancel();
  el.style.visibility = 'hidden';
}

// ---------- pano ----------
const kuyruk = [...FIRSATLAR];
function siradaki(ilkSure) {
  const firsat = kuyruk.shift();
  kuyruk.push(firsat);
  return ihaleAc(firsat, ilkSure ?? 60 + Math.floor(Math.random() * 90));
}

let secili = 0;
let duraklatildi = false;

const satirlar = [48, 95, 70, 130, 110].slice(0, SATIR_SAYISI).map((ilkSure, no) => {
  const li = document.createElement('li');
  const dugme = document.createElement('button');
  dugme.type = 'button';
  dugme.className = 'satir';
  const metin = document.createElement('span');
  metin.className = 'gizli-metin';
  const alan = (sinif, uzunluk) => {
    const el = document.createElement('span');
    el.className = 'harfler ' + sinif;
    el.setAttribute('aria-hidden', 'true');
    dugme.append(el);
    return new Harfler(el, uzunluk);
  };
  dugme.append(metin);
  const satir = {
    dugme, metin, ihale: siradaki(ilkSure),
    nereden: alan('nereden', 3), nereye: alan('nereye', 11), indirim: alan('indirim', 3),
    teklif: alan('teklif', 5), kalan: alan('kalan', 4),
  };
  satir.durum = document.createElement('span');
  satir.durum.className = 'durum';
  satir.durum.setAttribute('aria-hidden', 'true');
  dugme.append(satir.durum);
  dugme.addEventListener('click', () => {
    sec(no);
    // Dar ekranda teklif alanı panonun altında, görünmüyor olabilir.
    $('tezgah').scrollIntoView({ block: 'nearest' });
  });
  li.append(dugme);
  $('satirlar').append(li);
  return satir;
});

function satirCiz(satir, no, { ilk = false } = {}) {
  const { ihale } = satir;
  const d = durum(ihale);
  const varis = d === 'odendi' ? ihale.sehir : ihale.bolge;
  const secenek = { gecikme: ilk ? no * 130 : 0, karistir: ilk ? 3 : 0 };
  const varisDegisti = satir.varis !== varis;
  satir.varis = varis;
  satir.nereden.yaz(ihale.nereden, secenek);
  satir.nereye.yaz(varis, { ...secenek, karistir: varisDegisti ? 4 : 0 });
  satir.indirim.yaz('%' + ihale.indirim, secenek);
  satir.teklif.yaz(lira(ihale.teklif).replace('.', '').padStart(5), secenek);
  satir.kalan.yaz(sure(ihale.kalan), secenek);
  satir.durum.textContent = DURUM_METNI[d];
  satir.dugme.dataset.durum = d;
  satir.dugme.setAttribute('aria-pressed', String(no === secili));
  const kalan = ihale.kalan > 0 ? `, ${sureOkunur(ihale.kalan)} kaldı` : '';
  satir.metin.textContent =
    `${ihale.nereden} ile ${varis} arası, yüzde ${ihale.indirim} indirim, en yüksek teklif ${lira(ihale.teklif)}${kalan}, ${DURUM_METNI[d]}`;
}

function mesaj(metin, hata = false) {
  if ($('mesaj').textContent !== metin) $('mesaj').textContent = metin;
  $('mesaj').classList.toggle('hata', hata);
  if (hata) $('tutar').setAttribute('aria-invalid', 'true');
  else $('tutar').removeAttribute('aria-invalid');
}

let sonHal = '';
function tezgahCiz() {
  const { ihale } = satirlar[secili];
  const d = durum(ihale);
  const acik = ihale.kalan > 0;
  const yaz = (id, metin) => { if ($(id).textContent !== metin) $(id).textContent = metin; };

  yaz('secilen', d === 'odendi' ? `${ihale.nereden} – ${ihale.sehir}` : `${ihale.nereden} – ${ihale.bolge}`);
  yaz('aciklama', d === 'odendi'
    ? `Rezervasyon linki: havayolu.example/rezervasyon/${ihale.indirim}${ihale.baslangic}`
    : `${ihale.aciklama}. Erişim ücreti ${lira(ihale.ucret)}.`);
  $('teklifForm').hidden = !acik;
  $('ode').hidden = d !== 'kazandin';
  $('ode').textContent = `${lira(ihale.ucret)} erişim ücretini öde`;
  $('sonraki').hidden = d !== 'kapandi' && d !== 'odendi';
  $('tutar').placeholder = `En az ${ihale.teklif + 1}`;

  // Mesaj yalnızca hal değişince yazılır; ekran okuyucu her saniye konuşmasın.
  const hal = `${secili}/${ihale.nereden}${ihale.sehir}/${d}`;
  if (hal === sonHal) return;
  sonHal = hal;
  mesaj({
    acik: 'En yüksek teklifi ver, süre dolana kadar önde kal.',
    onde: 'Önde sensin. Geçilmezsen kazanırsın.',
    gecildin: 'Teklifin geçildi, daha yükseğini verebilirsin.',
    kapandi: 'Bu ihale kapandı. Rota yalnızca kazanana açılır.',
    kazandin: 'Kazandın. Bu bir demo, düğmeye basınca para çekilmez.',
    odendi: 'Rota yalnızca sana açıldı. Bu link örnektir.',
  }[d]);
}

function sec(no) {
  if (no !== secili) $('tutar').value = '';
  secili = no;
  satirlar.forEach((s, i) => s.dugme.setAttribute('aria-pressed', String(i === no)));
  tezgahCiz();
}

$('teklifForm').addEventListener('submit', (olay) => {
  olay.preventDefault();
  const satir = satirlar[secili];
  const girilen = $('tutar').value.trim();
  const hata = girilen === '' ? 'Önce bir tutar yaz.' : teklifVer(satir.ihale, Number(girilen));
  if (hata) {
    mesaj(hata, true);
    $('tutar').focus();
    return;
  }
  $('tutar').value = '';
  mesaj('');
  sonHal = '';
  satirCiz(satir, secili);
  tezgahCiz();
});
$('tutar').addEventListener('input', () => $('tutar').removeAttribute('aria-invalid'));

$('ode').addEventListener('click', () => {
  const satir = satirlar[secili];
  if (!ucretOde(satir.ihale)) return;
  satirCiz(satir, secili);
  tezgahCiz();
  $('sonraki').focus({ preventScroll: true });
});

$('sonraki').addEventListener('click', () => {
  // En çok süresi kalan ihale: ziyaretçiye teklif verecek zaman kalsın.
  const no = satirlar.reduce((enIyi, s, i) => (s.ihale.kalan > satirlar[enIyi].ihale.kalan ? i : enIyi), 0);
  sec(no);
  if (satirlar[no].ihale.kalan > 0) $('tutar').focus({ preventScroll: true });
});

$('duraklat').addEventListener('click', () => {
  duraklatildi = !duraklatildi;
  $('duraklat').textContent = duraklatildi ? 'Devam ettir' : 'Duraklat';
});

setInterval(() => {
  if (duraklatildi || document.hidden) return;
  satirlar.forEach((satir, no) => {
    if (ilerlet(satir.ihale)) satir.ihale = siradaki();
    satirCiz(satir, no);
  });
  tezgahCiz();
}, 1000);

satirlar.forEach((satir, no) => satirCiz(satir, no, { ilk: true }));
sec(0);

// ---------- alt bölümler ----------
document.querySelectorAll('.yol .harfler').forEach((el) => {
  const harfler = new Harfler(el, 11);
  new IntersectionObserver(([giris], gozlemci) => {
    if (!giris.isIntersecting) return;
    gozlemci.disconnect();
    harfler.yaz(el.dataset.metin, { karistir: 3 });
  }, { threshold: 0.6 }).observe(el);
});

$('kopyala').addEventListener('click', async () => {
  let sonuc = 'Kopyalandı';
  try {
    await navigator.clipboard.writeText($('komutlar').textContent);
  } catch {
    getSelection().selectAllChildren($('komutlar'));
    sonuc = 'Metin seçildi, Ctrl+C ile kopyala';
  }
  $('kopyala').textContent = sonuc;
  setTimeout(() => ($('kopyala').textContent = 'Komutları kopyala'), 2500);
});

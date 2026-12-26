// Tanıtım sayfasındaki demo ihalenin kuralları. DOM'a dokunmaz; teklif kuralları routes/deals.js ile aynıdır.

export const FIRSATLAR = [
  { nereden: 'İST', bolge: 'BATI AVRUPA', sehir: 'LİZBON', indirim: 72, baslangic: 150, ucret: 49, aciklama: 'Ekonomi, gidiş dönüş, kasım ayı' },
  { nereden: 'ESB', bolge: 'UZAK DOĞU', sehir: 'TOKYO', indirim: 64, baslangic: 420, ucret: 99, aciklama: 'Ekonomi, tek aktarma, bahar ayları' },
  { nereden: 'ADB', bolge: 'BALKANLAR', sehir: 'BELGRAD', indirim: 58, baslangic: 80, ucret: 29, aciklama: 'Ekonomi, hafta sonu, el bagajı' },
  { nereden: 'SAW', bolge: 'K. AMERİKA', sehir: 'NEW YORK', indirim: 81, baslangic: 640, ucret: 149, aciklama: 'Business, hata fiyatı, tek yön' },
  { nereden: 'AYT', bolge: 'KAFKASYA', sehir: 'TİFLİS', indirim: 55, baslangic: 60, ucret: 29, aciklama: 'Ekonomi, gidiş dönüş, uzun hafta sonu' },
  { nereden: 'İST', bolge: 'UZAK DOĞU', sehir: 'SEUL', indirim: 69, baslangic: 380, ucret: 99, aciklama: 'Ekonomi, gidiş dönüş, eylül ayı' },
  { nereden: 'ESB', bolge: 'BATI AVRUPA', sehir: 'PORTO', indirim: 61, baslangic: 130, ucret: 49, aciklama: 'Ekonomi, gidiş dönüş, bagaj dahil' },
  { nereden: 'SAW', bolge: 'ORTA ASYA', sehir: 'TAŞKENT', indirim: 66, baslangic: 110, ucret: 39, aciklama: 'Ekonomi, tek yön, ocak ayı' },
];

// Rakip bu saniyeden sonra teklif vermez; ziyaretçi son teklifiyle kazanabilsin.
const RAKIP_SON_SANIYE = 8;
// Panoda teklif için beş kutu var: ₺ ve dört hane.
const EN_YUKSEK = 9999;
const BEKLEME = { kaybedilen: 12, kazanilan: 90 };

export function ihaleAc(firsat, sure) {
  return { ...firsat, teklif: firsat.baslangic, kalan: sure, onde: null, teklifVerdin: false, odendi: false, kapanali: 0 };
}

export function durum(ihale) {
  if (ihale.kalan > 0) {
    if (ihale.onde === 'sen') return 'onde';
    return ihale.teklifVerdin ? 'gecildin' : 'acik';
  }
  if (ihale.onde !== 'sen') return 'kapandi';
  return ihale.odendi ? 'odendi' : 'kazandin';
}

// Hata varsa kullanıcıya gösterilecek metni, yoksa null döner.
export function teklifVer(ihale, tutar) {
  if (ihale.kalan <= 0) return 'Bu ihale kapandı.';
  if (!Number.isSafeInteger(tutar) || tutar < 0) return 'Teklif tam sayı (₺) olmalı.';
  if (tutar <= ihale.teklif) return `Teklif, güncel tekliften (₺${ihale.teklif}) yüksek olmalı.`;
  if (tutar > EN_YUKSEK) return `Demoda en fazla ₺${EN_YUKSEK} teklif verebilirsin.`;
  ihale.teklif = tutar;
  ihale.onde = 'sen';
  ihale.teklifVerdin = true;
  return null;
}

export function ucretOde(ihale) {
  if (durum(ihale) !== 'kazandin') return false;
  ihale.odendi = true;
  return true;
}

// Bir saniye ilerletir. Satır yeni fırsata bırakılacaksa true döner.
export function ilerlet(ihale, rastgele = Math.random) {
  if (ihale.kalan > 0) {
    ihale.kalan -= 1;
    const ihtimal = ihale.onde === 'sen' ? 0.07 : 0.05;
    if (ihale.kalan > RAKIP_SON_SANIYE && rastgele() < ihtimal) {
      const artis = 1 + Math.floor(rastgele() * Math.max(5, ihale.baslangic * 0.08));
      if (ihale.teklif + artis <= EN_YUKSEK) {
        ihale.teklif += artis;
        ihale.onde = 'rakip';
      }
    }
    return false;
  }
  ihale.kapanali += 1;
  return ihale.kapanali >= (ihale.onde === 'sen' ? BEKLEME.kazanilan : BEKLEME.kaybedilen);
}

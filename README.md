# AIRscript

[![test](https://github.com/suaybsavcu/airscript/actions/workflows/test.yml/badge.svg)](https://github.com/suaybsavcu/airscript/actions/workflows/test.yml)

Ucuz ve hata fiyatlı uçak bileti fırsatlarına **erişim hakkını** ihaleyle veren platform. Rota ihale bitene kadar gizli kalır; kazanan rezervasyon linkini görür ve bileti kendi adına kendisi alır. AIRscript bilet satmaz.

### 🌐 Site: [suaybsavcu.github.io/airscript](https://suaybsavcu.github.io/airscript/)

[![Demo pano: kazanılan ihalenin rotası açılmış, diğer ihaleler sürüyor](site/pano.jpg)](https://suaybsavcu.github.io/airscript/)

Sitedeki pano tarayıcıda çalışan bir demodur: fırsatlar ve rakip teklifler örnektir, para çekilmez.

**İçindekiler:** [Nasıl çalışır](#nasıl-çalışır) · [Yerelde çalıştırma](#yerelde-çalıştırma) · [Ayarlar](#ayarlar) · [Stripe kurulumu](#stripe-kurulumu) · [Yayına alma](#yayına-alma) · [Klasör yapısı](#klasör-yapısı) · [Bilinen sınırlamalar](#bilinen-sınırlamalar)

## Nasıl çalışır

1. Yönetici fırsatı **Kule paneli**nden yayınlar. Herkes başlığı ve kısa açıklamayı görür, rezervasyon linki sunucuda kalır.
2. Süre dolana kadar teklif verilir. Yeni teklifler herkesin ekranına anında düşer.
3. En yüksek teklifi veren kazanır, erişim ücretini öder ve linki görür. Erişim ücreti 0 ise link doğrudan açılır.

| Katman | Kullanılan |
|---|---|
| Sunucu | Node.js, Express, Socket.io (canlı teklifler) |
| Veritabanı | SQLite (`better-sqlite3`), tek dosya |
| Oturum | E-posta ve şifre, 30 gün geçerli JWT |
| Ödeme | Stripe Checkout (erişim ücreti) |
| Arayüz | Statik HTML/CSS/JS, `public/` klasöründen sunulur |

## Yerelde çalıştırma

```bash
git clone https://github.com/suaybsavcu/airscript.git
cd airscript
npm install
cp .env.example .env
npm start
```

Ardından `http://localhost:3000` adresini aç. **İlk kayıt olan kullanıcı yönetici olur** ve menüde "Kule paneli" bağlantısını görür.

Windows'ta `npm install` derleme aracı (Visual Studio) isterse `npm install --ignore-scripts` kullan; `better-sqlite3` hazır derlemeyi paketin içinde getirir.

### Testler

```bash
npm test
```

Testler bellekteki bir veritabanıyla çalışır; `airscript.db` dosyana ve Stripe'a dokunmaz.

## Ayarlar

Ayarlar `.env` dosyasından ya da ortam değişkenlerinden okunur.

| Değişken | Açıklama |
|---|---|
| `PORT` | Sunucunun portu, varsayılan 3000 |
| `PUBLIC_URL` | Sitenin dışarıdan görünen adresi; Stripe ödeme sonrası buraya döner |
| `DB_PATH` | SQLite dosyasının yolu; boşsa proje klasöründeki `airscript.db` |
| `JWT_SECRET` | Oturum anahtarı, uzun ve rastgele olmalı. `NODE_ENV=production` iken boş ya da örnek değerdeyse sunucu açılmaz |
| `STRIPE_SECRET_KEY` | Stripe gizli anahtarı |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook imza anahtarı |

Stripe anahtarları olmadan da uygulama çalışır; yalnızca erişim ücreti ödenemez.

## Stripe kurulumu

1. [Stripe panelinde](https://dashboard.stripe.com) test modundaki `sk_test_...` anahtarını kopyala, `STRIPE_SECRET_KEY` olarak ekle.
2. Yerelde denemek için [Stripe CLI](https://stripe.com/docs/stripe-cli) ile webhook'u yönlendir:
   ```bash
   stripe listen --forward-to localhost:3000/api/deals/webhook
   ```
   Komutun verdiği `whsec_...` değerini `STRIPE_WEBHOOK_SECRET` olarak ekle.
3. Yayındaki sitede Stripe panelinden `https://<adresin>/api/deals/webhook` adresine `checkout.session.completed` olayını gönderen bir webhook oluştur ve onun `whsec_...` değerini kullan.
4. Gerçek ödeme için Stripe hesabını doğrula ve test anahtarlarını canlı olanlarla değiştir.

## Yayına alma

### Uygulama

Uygulama, sürekli çalışan bir Node.js sunucusu ve kalıcı disk ister. [Railway](https://railway.app), [Render](https://render.com) ve [Fly.io](https://fly.io) uygundur; kalıcı diskin seçtiğin plana dahil olup olmadığına bak.

1. Repoyu servise bağla, başlatma komutunu `npm start` yap.
2. Kalıcı disk ekle ve `DB_PATH` ile veritabanını o diske yönlendir. Yoksa her yayında veriler silinir.
3. `NODE_ENV=production`, `JWT_SECRET` ve `PUBLIC_URL` değerlerini, ödeme alacaksan Stripe anahtarlarını gir.
4. Site açılır açılmaz ilk hesabı kendin oluştur; yönetici o hesap olur.

### Tanıtım sitesi (GitHub Pages)

[Site](https://suaybsavcu.github.io/airscript/) `site/` klasöründedir. Pages `main` dalının kökünü yayınlar, kökteki `index.html` ziyaretçiyi `site/` klasörüne yönlendirir. `main`'e her push siteyi günceller.

GitHub Pages yalnızca statik dosya sunar; gerçek ihaleler için uygulamanın ayrıca yayında olması gerekir.

## Klasör yapısı

```
airscript/
  server.js              # Express + Socket.io giriş noktası
  db.js                  # SQLite şeması ve bağlantısı
  middleware/auth.js     # JWT doğrulama
  routes/auth.js         # kayıt, giriş, oturum bilgisi
  routes/deals.js        # fırsatlar, teklif, ödeme
  public/                # uygulamanın arayüzü
  site/                  # GitHub Pages tanıtım sitesi (demo pano)
  index.html             # Pages için site/ klasörüne yönlendirme
  test/                  # otomatik testler
```

## Bilinen sınırlamalar

- Kazanandan yalnızca erişim ücreti alınır, verdiği teklif tutarı tahsil edilmez.
- Fırsatlar Kule panelinden elle girilir, otomatik tarama yoktur.
- E-posta doğrulama ve şifre sıfırlama yoktur.
- Tek sunucu ve SQLite için tasarlandı. Birden fazla sunucuda Postgres'e geçiş ve Socket.io için bir adapter (ör. Redis) gerekir.

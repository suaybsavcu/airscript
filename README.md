# AIRscript

Ucuz/hata fiyatlı uçak bileti fırsatlarını ihale usulüyle "erişim bilgisi" olarak satan platform.
AIRscript bilet satmaz — kazanan, rezervasyonu kendi adına kendi yapar.

**[Demoyu tarayıcıda dene](https://suaybsavcu.github.io/airscript/)** (örnek fırsatlar, gerçek ihale değil)

## Mimari

- **Backend:** Node.js + Express + Socket.io (canlı teklif güncellemeleri için)
- **Veritabanı:** SQLite (`better-sqlite3`) — tek dosya, kurulum gerektirmez
- **Kimlik doğrulama:** E-posta/şifre + JWT (30 gün geçerli oturum)
- **Ödeme:** Stripe Checkout (erişim ücreti tahsilatı için)
- **Frontend:** Statik HTML/CSS/JS, backend tarafından `/public` altından servis edilir

İlk kayıt olan kullanıcı otomatik olarak **admin** (Kule paneli yetkisi) olur.

## Yerelde çalıştırma

```bash
npm install
cp .env.example .env    # gerekirse değerleri düzenle
node server.js
```

Sonra `http://localhost:3000` adresini aç. İlk kayıt olduğunda navbar'da "Kule paneli" linki görünür — oradan fırsat ekleyebilirsin.

Windows'ta `npm install` derleme aracı (Visual Studio) isterse `npm install --ignore-scripts` kullan; `better-sqlite3` hazır derlemeyi paketin içinde getirir.

### Testler

```bash
npm test
```

Testler bellekteki bir SQLite veritabanıyla çalışır; `airscript.db` dosyana ve Stripe'a dokunmaz.

Stripe anahtarı girmezsen site tamamen çalışır, sadece "erişim ücretini öde" adımı devreye girmez (hata mesajı döner). Ödeme akışını test etmek için aşağıdaki Stripe kurulumunu yap.

## Stripe kurulumu (gerçek ödeme almak için)

1. [dashboard.stripe.com](https://dashboard.stripe.com) üzerinden ücretsiz bir hesap aç.
2. Test modunda **Developers → API keys** kısmından `sk_test_...` ile başlayan gizli anahtarı kopyala, `.env` dosyasındaki `STRIPE_SECRET_KEY`'e yapıştır.
3. Webhook için [Stripe CLI](https://stripe.com/docs/stripe-cli) kur ve şunu çalıştır:
   ```bash
   stripe listen --forward-to localhost:3000/api/deals/webhook
   ```
   Bu komut sana bir `whsec_...` değeri verir — onu `.env` dosyasındaki `STRIPE_WEBHOOK_SECRET`'e yaz.
4. Gerçek ödeme almaya hazır olduğunda test anahtarlarını canlı (`sk_live_...`) anahtarlarla değiştir ve Stripe hesabını doğrula (banka hesabı, kimlik doğrulama vb. Stripe'ın kendi süreci).

## Canlıya alma (hosting)

Bu proje herhangi bir Node.js barındırma servisine deploy edilebilir. Önerilen, en az efor isteyen seçenekler:

- **Railway** (railway.app) — GitHub reposunu bağla, otomatik build/deploy yapar, ücretsiz katmanı var.
- **Render** (render.com) — benzer şekilde GitHub'dan otomatik deploy, ücretsiz web servis katmanı var.
- **Fly.io** — biraz daha CLI-ağırlıklı ama SQLite dosyasını kalıcı disk (volume) ile saklamana izin veriyor.

Adımlar (genel olarak hepsinde benzer):

1. Bu klasörü bir GitHub reposuna push et.
2. Seçtiğin platformda "New Web Service" oluştur, repoyu bağla.
3. Ortam değişkenlerini (`.env.example`'daki hepsi) platformun "Environment Variables" kısmına gir.
   `NODE_ENV=production` iken `JWT_SECRET` boşsa ya da örnek değerdeyse sunucu açılmaz.
4. `PUBLIC_URL` değerini deploy sonrası verilen gerçek adresle güncelle (Stripe yönlendirmeleri için gerekli).
5. SQLite dosyasının kalıcı olması için platformun "persistent disk / volume" özelliğini `airscript.db` dosyasının bulunduğu klasöre bağla (ya da `DB_PATH` ile dosyayı kalıcı diske taşı) — yoksa her deploy'da veriler sıfırlanır.

Bir alan adı bağlamak istersen, platformun "Custom Domain" ayarından DNS kaydını (genelde bir CNAME) kendi domain sağlayıcında (GoDaddy, Namecheap vb.) tanımlaman yeterli.

## Klasör yapısı

```
airscript/
  server.js              # Express + Socket.io giriş noktası
  db.js                  # SQLite şeması ve bağlantısı
  middleware/auth.js     # JWT doğrulama
  routes/auth.js         # kayıt / giriş / me
  routes/deals.js        # fırsat listeleme, oluşturma, teklif, ödeme
  public/
    index.html
    styles.css
    app.js
  site/                  # GitHub Pages tanıtım sayfası (demo pano)
```

## Tanıtım sayfası (GitHub Pages)

`site/` klasörü [suaybsavcu.github.io/airscript](https://suaybsavcu.github.io/airscript/) adresinde yayınlanır. Pages `main` dalının kökünü yayınlar; kökteki `index.html` ziyaretçiyi `site/` klasörüne yönlendirir. `main`'e her push siteyi günceller.

GitHub Pages yalnızca statik dosya sunar, bu yüzden sayfadaki pano tarayıcıda çalışan bir demodur. Gerçek ihaleler için sunucuyu yukarıdaki gibi yayına al.

## Bilinen sınırlamalar / sıradaki adımlar

- Fırsat bulma tarafı hâlâ manuel (Kule paneli üzerinden elle giriliyor). Otomatik tarama ayrı bir proje.
- E-posta doğrulama / şifre sıfırlama yok.
- Tek sunucu + SQLite; ciddi trafik beklenirse Postgres'e geçiş ve birden fazla sunucu instance'ı arasında Socket.io için bir adapter (ör. Redis) gerekir.

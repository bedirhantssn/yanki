# TopXCosmun'u internete açma

Hedef: `https://alanadiniz.com` adresinden herkes tarayıcısıyla görüşmeye katılabilsin.

## En kolay yol: Vercel + Neon + LiveKit Cloud (ücretsiz, sunucu ve alan adı gerekmez)

Sunucu kiralamadan, alan adı almadan, birkaç tıklamayla. Site `https://yanki-XXXX.vercel.app` gibi bir adreste açılır (HTTPS hazır; kamera/mikrofon için HTTPS şart). İsterseniz sonradan kendi alan adınızı Vercel'e bağlarsınız.

1. **Kod GitHub'da olmalı** (Vercel oradan çeker).
2. **Veritabanı — Neon** (neon.tech, ücretsiz): hesap aç → *New project* (bölge: **AWS Avrupa Merkez 1 (Frankfurt)**; uygulama da `vercel.json` ile Frankfurt'ta çalışır) → *Connection string*'i kopyala (*Pooled connection* seçili olsun). Bu `DATABASE_URL`.
3. **LiveKit Cloud** (cloud.livekit.io): proje aç → *Settings → Keys*: üç değer var:
   - `LIVEKIT_URL` → `wss://projeniz-xxxx.livekit.cloud`
   - `LIVEKIT_API_KEY` → `API` ile başlayan kısa değer
   - `LIVEKIT_API_SECRET` → uzun gizli değer (yalnızca oluştururken bir kez gösterilir)
4. **Vercel** (vercel.com, GitHub ile giriş): *Add New → Project* → `yanki` deposunu seç:
   - **Build Command:** `vercel.json` içinde hazır: `pnpm db:migrate && pnpm build` (her yayında veritabanı tablolarını günceller)
   - **Environment Variables:** `DATABASE_URL` (Neon → *Bağlan* → **havuzlu**, adreste `-pooler` var), `DATABASE_URL_UNPOOLED` (aynı pencerede *Connection pooling* kapalıyken çıkan **doğrudan** adres; tablo güncellemeleri bununla yapılır), `BETTER_AUTH_SECRET` (rastgele uzun bir metin; ör. 1password/bitwarden'ın şifre üreticisi veya `openssl rand -base64 32`), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
   - *Deploy* → çıkan adresi kopyala → **`BETTER_AUTH_URL`** olarak ekle (ör. `https://yanki-xxxx.vercel.app`) → *Redeploy*
5. **(İsteğe bağlı) E-posta — Resend** (resend.com): API anahtarı al → `RESEND_API_KEY`. Kendi alan adınız yoksa yalnızca kendi e-postanıza gönderebilir; herkese göndermek için alan adı doğrulaması gerekir (`MAIL_FROM=TopXCosmun <bildirim@alanadiniz.com>`). Anahtar yokken doğrulama/şifre e-postaları gönderilmez, Vercel kayıtlarına yazılır.

Bu yolda bilinen sınır: mesaj hız sınırı her sunucu örneğinin belleğinde tutulur (Vercel birden çok örnek açabilir), yani sınır gevşek uygulanır. Büyüyünce Redis'e (ör. Upstash) taşınmalı.

---

## LiveKit olmadan (yalnızca Next.js)

`LIVEKIT_*` değişkenleri **tanımlı değilse** TopXCosmun otomatik olarak **sunucusuz moda** geçer: tarayıcılar birbirine doğrudan (WebRTC) bağlanır, ses ve görüntü sunucudan geçmez. Bağlantı kurmak için gereken kısa mesajlar Next.js'teki `/api/rooms/[kod]/sync` uç noktası ve veritabanı üzerinden gider. Ek hesap veya anahtar gerekmez.

- Görüşme, sohbet, el kaldırma, ekran paylaşımı, kilit/bekleme odası, susturma/çıkarma ve sahne çalışır.
- Herkes herkese ayrı görüntü gönderir: **4–6 kişiye kadar** rahattır. Daha kalabalık odalar ve büyük sahneler için LiveKit anahtarlarını ekleyin; uygulama kendiliğinden LiveKit'e geçer.
- Bazı şirket ve mobil ağlarda doğrudan bağlantı kurulamaz. Bunun için bir TURN sunucusu tanımlanabilir: `TURN_URL` (virgülle birden fazla), `TURN_USERNAME`, `TURN_CREDENTIAL`.
- Her katılımcı görüşme süresince birkaç saniyede bir sunucuya küçük bir istek atar (Vercel ve Neon ücretsiz kotalarından harcar).
- Kalabalıkta (3+ kişi) her kişiye giden görüntü otomatik küçültülür; 6+ kişide kullanıcıya uyarı çıkar. Doğrudan bağlantı 20 saniyede kurulamazsa kutucukta "Bağlantı kurulamadı" yazar.

## Vercel'de ek ayarlar

- `CRON_SECRET`: günlük temizlik görevinin (vercel.json → `crons`) anahtarı. Vercel bunu isteğe kendisi ekler; rastgele uzun bir metin olsun.
- `RESEND_API_KEY` ve `MAIL_FROM` (isteğe bağlı): şifre sıfırlama ve e-posta doğrulama için. Tanımlı değilse "Şifremi unuttum" sayfası e-posta gönderilemediğini açıkça söyler.


## Kendi sunucunuzda (VPS + Docker)

## Sizin yapmanız gerekenler (kısa liste)

| # | Ne | Nereden | Tahmini maliyet |
|---|---|---|---|
| 1 | **Alan adı** (ör. `yanki.app`) | Namecheap, Cloudflare, GoDaddy, `.com.tr` için nic.tr bayileri | Yılda ~10–30 € |
| 2 | **Sunucu (VPS)**: Ubuntu 24.04, en az 2 GB RAM | Hetzner, DigitalOcean, Contabo… | Ayda ~5–10 € |
| 3 | **LiveKit Cloud hesabı** (önerilen) | cloud.livekit.io | Ücretsiz katman ile başlanır |
| 4 | DNS kaydı: alan adı → sunucu IP'si (A kaydı) | Alan adını aldığınız yer | — |
| 5 | *(İsteğe bağlı)* Google ile giriş anahtarları | console.cloud.google.com | Ücretsiz |

Bunlar hazır olunca kurulum aşağıdaki gibi ~15 dakika.

## Hangi LiveKit seçeneği?

| | **A) LiveKit Cloud** (önerilen) | **B) Kendi sunucunuzda** |
|---|---|---|
| Kurulum | Anahtarı kopyala-yapıştır | Ek portlar, TURN, Redis |
| Güvenlik duvarı arkasındaki kullanıcılar | Hazır (TURN/TLS 443 dahil) | UDP TURN hazır; kurumsal ağlar için TLS-TURN ayrıca kurulmalı |
| Kalabalık odalar ("sınırsız") | Otomatik ölçeklenir, dünya geneli sunucular | Tek sunucunun kapasitesiyle sınırlı; büyümek için birden çok düğüm |
| Maliyet | Ücretsiz katman, sonra kullanım kadar | Sunucu bedeli (ses/görüntü trafiği yoğun: daha güçlü sunucu gerekir) |

Başlangıç için **A** önerilir; sonradan B'ye geçmek yalnızca `.env` değişikliğidir.

## Kurulum

### 1. Sunucuyu hazırlayın

```bash
ssh root@SUNUCU_IP
curl -fsSL https://get.docker.com | sh
git clone <DEPO_ADRESI> yanki && cd yanki/deploy
cp .env.example .env
```

### 2. `.env` dosyasını doldurun

```bash
openssl rand -base64 24   # POSTGRES_PASSWORD için
openssl rand -base64 32   # BETTER_AUTH_SECRET için
nano .env
```

- `DOMAIN`: alan adınız (DNS kaydı bu sunucuyu göstermeli; Caddy HTTPS sertifikasını kendisi alır)
- **A) LiveKit Cloud:** cloud.livekit.io → yeni proje → *Settings → Keys* → `LIVEKIT_URL` (`wss://…livekit.cloud`), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- **B) Kendi sunucunuz:** `LIVEKIT_DOMAIN=livekit.alanadiniz.com` (bunun için de DNS A kaydı), `LIVEKIT_URL=wss://livekit.alanadiniz.com`, anahtarları kendiniz üretin:
  ```bash
  echo "API$(openssl rand -hex 6)"   # LIVEKIT_API_KEY
  openssl rand -base64 36            # LIVEKIT_API_SECRET
  ```

### 3. Güvenlik duvarı

```bash
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
# Yalnızca B) kendi LiveKit'iniz için:
ufw allow 7881/tcp && ufw allow 3478/udp && ufw allow 50000:60000/udp && ufw allow 30000:40000/udp
ufw enable
```

### 4. Başlatın

```bash
# A) LiveKit Cloud ile
docker compose up -d --build

# B) LiveKit de bu sunucuda
cp caddy.d/livekit.caddy.ornek caddy.d/livekit.caddy
docker compose --profile livekit up -d --build
```

İlk başlatmada `migrate` servisi veritabanı tablolarını oluşturur, sonra `web` açılır.

### 5. Kontrol

```bash
docker compose ps                         # hepsi "running"/"healthy", migrate "exited (0)"
curl https://ALANADINIZ/api/health        # {"ok":true}
docker compose logs -f web                # hata var mı
```

Sonra iki farklı cihazdan (ör. bilgisayar + telefonun mobil verisi) aynı odaya girip birbirinizi görüp duyduğunuzu deneyin. Farklı ağlar önemli: aynı Wi-Fi'deki iki cihaz TURN sorunlarını göstermez.

## Google ile giriş (isteğe bağlı)

console.cloud.google.com → *APIs & Services → Credentials → Create credentials → OAuth client ID* → *Web application*
- Authorized redirect URI: `https://ALANADINIZ/api/auth/callback/google`
- Çıkan kimliği ve gizli anahtarı `.env` içine yazın → `docker compose up -d` (yeniden derleme gerekmez; buton kendiliğinden çıkar)

## Güncelleme

```bash
cd yanki && git pull && cd deploy && docker compose up -d --build
```

## Yedekleme

```bash
docker compose exec postgres pg_dump -U yanki yanki | gzip > yedek-$(date +%F).sql.gz
```

Bunu günlük bir `cron` görevine bağlayıp yedeği sunucu dışına (ör. bir depolama servisine) kopyalayın.

## Bilinen sınırlar

- Mesaj hız sınırı sunucu belleğinde tutulur: tek `web` kopyası için doğru. Birden çok kopya çalıştırırsanız Redis'e taşınmalı.
- Görüşme anahtarı 4 saat geçerli; 4 saatten uzun görüşmelerde sohbet gönderimi durur (ses/görüntü sürer).
- B seçeneğinde kurumsal güvenlik duvarları (yalnızca 443/TCP açık) için TLS-TURN gerekir: ayrı alan adı (`turn.alanadiniz.com`) ve sertifika ile LiveKit `turn.tls_port` ayarı. A seçeneğinde hazırdır.

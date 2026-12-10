# TopXCosmun

Tarayıcıda çalışan, Discord tarzı topluluk ve sesli sohbet uygulaması: Evrenler (yazı/ses kanalları, roller), arkadaşlar, özel mesajlar ve ekran yayını. Ayrıntılı plan: [PLAN.md](PLAN.md)

## İki görüşme modu

- **Sunucusuz (varsayılan):** `LIVEKIT_*` tanımlı değilse tarayıcılar birbirine doğrudan (WebRTC) bağlanır. Ek servis gerekmez; 4–6 kişilik odalar için uygundur. Bağlantı mesajları `/api/rooms/[kod]/sync` ve veritabanı üzerinden gider.
- **LiveKit:** `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` tanımlıysa ses/görüntü LiveKit sunucusundan geçer; kalabalık odalar ve büyük sahneler için.

Arayüz iki modda aynıdır (`src/components/meeting/call-ui.tsx`).

## Çalıştırma

```bash
pnpm install
pnpm infra:up                               # PostgreSQL, Redis, LiveKit (Docker)
# LiveKit isteğe bağlı: .env.local'da LIVEKIT_* yoksa sunucusuz mod kullanılır.
# Docker yoksa LiveKit'i doğrudan çalıştırın (https://docs.livekit.io/home/self-hosting/local/):
#   livekit-server --config infra/livekit.local.yaml
cp .env.example .env.local # sonra BETTER_AUTH_SECRET'i doldurun
pnpm db:migrate                # veritabanı tablolarını oluşturur
pnpm dev                                    # http://localhost:3000
```

Not: `db:migrate` komutu `DATABASE_URL` ortam değişkenini okur; proje kökünde `set -a; . ./.env.local; set +a` ile yükleyebilirsiniz.

### Google ile giriş (isteğe bağlı)
Google Cloud Console → APIs & Services → Credentials → OAuth istemci kimliği (Web).
Yönlendirme adresi: `http://localhost:3000/api/auth/callback/google`.
Kimliği ve gizli anahtarı `.env.local` içindeki `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` alanlarına yazın ve uygulamayı yeniden derleyin; buton kendiliğinden görünür.

## İnternete açma

Sunucuya kurulum için: [DEPLOY.md](DEPLOY.md) (Docker + otomatik HTTPS, LiveKit Cloud veya kendi sunucunuz).

## Yapı

- proje kökü — Next.js + Tailwind arayüzü
  - `src/lib/auth.ts` — Better Auth (e-posta/kullanıcı adı + şifre, Google)
  - `src/db/schema.ts` — Drizzle veritabanı şeması
  - `src/lib/rooms.ts` — oda kodu üretme, oda oluşturma/listeleme
  - `src/app/[code]/page.tsx` — oda sayfası (`/abc-defg-hij`)
  - `src/components/app/voice-host.tsx` — ses bağlantısının evi (tüm ekranları sarar; gezinirken kopmaz)
  - `src/components/home/` — ana ekran: arkadaşlar, DM'ler, "Şimdi Aktif"
  - `src/components/space/` — Evren ekranı, yazı kanalı, Evren ayarları (roller, üyeler), alt panel
  - `src/lib/friends.ts`, `src/lib/roles.ts`, `src/lib/permissions.ts` — arkadaşlık/DM, roller ve yetkiler
  - `src/components/meeting/` — ses kanalına bağlanma (`meeting.tsx`), ortak görüşme arayüzü (`call-ui.tsx`),
    LiveKit adaptörü (`livekit-call.tsx`), sunucusuz adaptör (`p2p-call.tsx`) ve WebRTC motoru (`mesh.ts`)
  - `src/lib/livekit.ts` — LiveKit anahtarı (token) ve rol izinleri (sahip / konuşmacı / dinleyici)
  - `src/lib/p2p.ts` — sunucusuz mod: katılımcı kaydı, sinyal mesajları, moderasyon
  - `src/lib/rate-limit.ts` — veritabanında tutulan hız sınırları
  - `src/app/api/cron/cleanup` — günlük temizlik (Vercel Cron, `CRON_SECRET` ile korunur)
  - `src/app/api/rooms/[code]/token` — odaya katılım anahtarı; `.../speakers` — sahnede söz verme; `.../messages` — sohbet (gönder + geçmiş)
  - `src/proxy.ts` — giriş yapmış kullanıcıyı giriş/kayıt sayfasından uzaklaştırır
  - `e2e/` — tarayıcı testleri (aşağıda)
- `infra/` — geliştirme için Docker Compose ve LiveKit ayarları
- `deploy/` — üretim kurulumu: docker-compose, Caddy (HTTPS), LiveKit, `.env.example`
- `Dockerfile` — üretim imajı (standalone, root olmayan kullanıcı, sağlık kontrolü)
- `docs/` — ekran görüntüleri

## Test

```bash
pnpm build && pnpm start   # ayrı terminalde
node e2e/friends.e2e.cjs                  # arkadaşlar, DM + arama, etiket, roller, yayın düzeni
node e2e/space.e2e.cjs                    # Evren: davet, yazı/ses kanalı, üyelik denetimi
node e2e/social.e2e.cjs                   # profil, durum, ayarlar, sustur/sağırlaştır
node e2e/p2p-extra.e2e.cjs                # 7 kişilik ses kanalı, kurulamayan bağlantı uyarısı
node e2e/pages.e2e.cjs                    # 404, e-posta servisi yokken şifre sıfırlama, paylaşım kartı
node e2e/limits.e2e.cjs                   # hız sınırları, temizlik (NODE_ENV=production, CRON_SECRET=yerel-cron-test)
```

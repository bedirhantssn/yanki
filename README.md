# Yankı

İndirmeden, kurulumsuz: bağlantıyla görüntülü ve sesli görüşme. Kalıcı odalar ve sınırsız dinleyicili sahne. Ayrıntılı plan: [PLAN.md](PLAN.md)

## Çalıştırma

```bash
pnpm install
pnpm infra:up                               # PostgreSQL, Redis, LiveKit (Docker)
# Docker yoksa LiveKit'i doğrudan çalıştırın (https://docs.livekit.io/home/self-hosting/local/):
#   livekit-server --config infra/livekit.local.yaml
cp apps/web/.env.example apps/web/.env.local # sonra BETTER_AUTH_SECRET'i doldurun
pnpm --filter web db:migrate                # veritabanı tablolarını oluşturur
pnpm dev                                    # http://localhost:3000
```

Not: `db:migrate` komutu `DATABASE_URL` ortam değişkenini okur; `apps/web` içinde `set -a; . ./.env.local; set +a` ile yükleyebilirsiniz.

### Google ile giriş (isteğe bağlı)
Google Cloud Console → APIs & Services → Credentials → OAuth istemci kimliği (Web).
Yönlendirme adresi: `http://localhost:3000/api/auth/callback/google`.
Kimliği ve gizli anahtarı `.env.local` içindeki `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` alanlarına yazın ve uygulamayı yeniden derleyin; buton kendiliğinden görünür.

## İnternete açma

Sunucuya kurulum için: [DEPLOY.md](DEPLOY.md) (Docker + otomatik HTTPS, LiveKit Cloud veya kendi sunucunuz).

## Yapı

- `apps/web` — Next.js + Tailwind arayüzü
  - `src/lib/auth.ts` — Better Auth (e-posta/kullanıcı adı + şifre, Google)
  - `src/db/schema.ts` — Drizzle veritabanı şeması
  - `src/lib/rooms.ts` — oda kodu üretme, oda oluşturma/listeleme
  - `src/app/[code]/page.tsx` — oda sayfası (`/abc-defg-hij`)
  - `src/components/meeting/` — katılmadan önce kontrol (`meeting.tsx`) ve LiveKit görüşme ekranı (`call.tsx`)
  - `src/lib/livekit.ts` — giriş anahtarı (token) ve rol izinleri (sahip / konuşmacı / dinleyici)
  - `src/app/api/rooms/[code]/token` — odaya katılım anahtarı; `.../speakers` — sahnede söz verme; `.../messages` — sohbet (gönder + geçmiş)
  - `src/proxy.ts` — giriş yapmış kullanıcıyı giriş/kayıt sayfasından uzaklaştırır
  - `e2e/flow.e2e.cjs` — tek kişilik akış testi; `e2e/call.e2e.cjs` — iki/üç kişilik gerçek görüşme testi
- `infra/` — geliştirme için Docker Compose ve LiveKit ayarları
- `deploy/` — üretim kurulumu: docker-compose, Caddy (HTTPS), LiveKit, `.env.example`
- `apps/web/Dockerfile` — üretim imajı (standalone, root olmayan kullanıcı, sağlık kontrolü)
- `docs/` — ekran görüntüleri

## Test

```bash
cd apps/web && pnpm build && pnpm start   # ayrı terminalde
node e2e/flow.e2e.cjs                     # boş veritabanı bekler
node e2e/call.e2e.cjs                     # LiveKit çalışıyor olmalı; boş veritabanı bekler
YANKI_SERVER_LOG=sunucu.log node e2e/extras.e2e.cjs   # şifre sıfırlama, bekleme odası, moderasyon, telefon
```

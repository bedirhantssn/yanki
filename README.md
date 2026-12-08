# Yankı

Topluluklar, sesli kanallar ve sınırsız görüntülü odalar. Ayrıntılı plan: [PLAN.md](PLAN.md)

## Çalıştırma

```bash
pnpm install
pnpm infra:up                               # PostgreSQL, Redis, LiveKit (Docker)
cp apps/web/.env.example apps/web/.env.local # sonra BETTER_AUTH_SECRET'i doldurun
pnpm --filter web db:migrate                # veritabanı tablolarını oluşturur
pnpm dev                                    # http://localhost:3000
```

Not: `db:migrate` komutu `DATABASE_URL` ortam değişkenini okur; `apps/web` içinde `set -a; . ./.env.local; set +a` ile yükleyebilirsiniz.

### Google ile giriş (isteğe bağlı)
Google Cloud Console → APIs & Services → Credentials → OAuth istemci kimliği (Web).
Yönlendirme adresi: `http://localhost:3000/api/auth/callback/google`.
Kimliği ve gizli anahtarı `.env.local` içindeki `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` alanlarına yazın ve uygulamayı yeniden derleyin; buton kendiliğinden görünür.

## Yapı

- `apps/web` — Next.js + Tailwind arayüzü
  - `src/lib/auth.ts` — Better Auth (e-posta/kullanıcı adı + şifre, Google)
  - `src/db/schema.ts` — Drizzle veritabanı şeması
  - `src/proxy.ts` — girişsiz kullanıcıyı `/giris` sayfasına yönlendirir
  - `e2e/auth.e2e.cjs` — giriş akışı tarayıcı testi
- `infra/` — Docker Compose ve LiveKit ayarları
- `docs/` — ekran görüntüleri

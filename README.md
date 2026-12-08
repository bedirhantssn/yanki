# Yankı

Topluluklar, sesli kanallar ve sınırsız görüntülü odalar. Ayrıntılı plan: [PLAN.md](PLAN.md)

## Çalıştırma

```bash
pnpm install
pnpm infra:up      # PostgreSQL, Redis, LiveKit (Docker)
pnpm dev           # http://localhost:3000
```

## Yapı

- `apps/web` — Next.js + Tailwind arayüzü (şimdilik örnek veriyle)
- `infra/` — Docker Compose ve LiveKit ayarları
- `docs/` — ekran görüntüleri

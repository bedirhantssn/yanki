# Yankı web uygulaması — üretim imajı
# Derleme:  docker build -t yanki-web apps/web
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# 1) Bağımlılıklar
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# 2) Derleme. Gizli anahtarlar imaja girmez; buradaki değer yalnızca derleme uyarısını susturur.
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 BETTER_AUTH_SECRET=yalnizca-derleme-icin-gecici-deger-0000000000
RUN pnpm build

# 3) Veritabanı tablolarını güncelleyen tek seferlik iş (docker compose'daki "migrate" servisi)
FROM base AS migrate
COPY --from=deps /app/node_modules ./node_modules
COPY package.json drizzle.config.ts ./
COPY drizzle ./drizzle
COPY src/db ./src/db
CMD ["pnpm", "db:migrate"]

# 4) Çalışan uygulama: yalnızca standalone çıktı, root olmayan kullanıcı
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S yanki && adduser -S yanki -G yanki
COPY --from=builder --chown=yanki:yanki /app/.next/standalone ./
COPY --from=builder --chown=yanki:yanki /app/.next/static ./.next/static
COPY --from=builder --chown=yanki:yanki /app/public ./public
USER yanki
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]

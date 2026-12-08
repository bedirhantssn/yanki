import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Uygulama trafiği havuzlu (Neon'da "-pooler") adresi kullanır: DATABASE_URL.
// Migrasyonlar doğrudan adresi kullanır: DATABASE_URL_UNPOOLED (drizzle.config.ts).
// Docker imajı derlenirken veritabanı yoktur; bağlantı yalnızca ilk sorguda açılır.
const building = process.env.NEXT_PHASE === "phase-production-build";
const url = process.env.DATABASE_URL ?? (building ? "postgres://derleme:derleme@localhost:5432/derleme" : undefined);
if (!url) throw new Error("DATABASE_URL tanımlı değil (.env.local dosyasına bakın)");

// Geliştirmede sıcak yeniden yüklemede havuzu tekrar kullan
const g = globalThis as unknown as { __pgPool?: Pool };
const pool = g.__pgPool ?? new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 5_000 });
if (process.env.NODE_ENV !== "production") g.__pgPool = pool;

// Vercel'de: işlev uyutulmadan önce boştaki bağlantıların kapanmasını bekler (Vercel dışında etkisiz)
attachDatabasePool(pool);

export const db = drizzle(pool, { schema });
export { schema };

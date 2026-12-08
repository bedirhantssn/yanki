import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Docker imajı derlenirken veritabanı yoktur; bağlantı yalnızca ilk sorguda açılır.
const building = process.env.NEXT_PHASE === "phase-production-build";
const url = process.env.DATABASE_URL ?? (building ? "postgres://derleme:derleme@localhost:5432/derleme" : undefined);
if (!url) throw new Error("DATABASE_URL tanımlı değil (.env.local dosyasına bakın)");

// Geliştirmede sıcak yeniden yüklemede bağlantı havuzunu tekrar kullan
const g = globalThis as unknown as { __pg?: ReturnType<typeof postgres> };
const client = g.__pg ?? postgres(url, { max: 10 });
if (process.env.NODE_ENV !== "production") g.__pg = client;

export const db = drizzle(client, { schema });
export { schema };

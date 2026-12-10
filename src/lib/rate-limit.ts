import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Veritabanında tutulan basit hız sınırı (sabit pencere). Tek sorguda, eşzamanlı isteklerde de doğru sayar.
 * true dönerse istek sınırı aşmıştır.
 */
export async function rateLimited(key: string, max: number, windowSec: number): Promise<boolean> {
  const res = await db.execute<{ count: number }>(sql`
    insert into app_rate_limit (key, count, window_start) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when app_rate_limit.window_start < now() - make_interval(secs => ${windowSec}) then 1 else app_rate_limit.count + 1 end,
      window_start = case when app_rate_limit.window_start < now() - make_interval(secs => ${windowSec}) then now() else app_rate_limit.window_start end
    returning count`);
  return Number(res.rows[0]?.count ?? 0) > max;
}

/** İsteği yapanın IP adresi (Vercel ve Caddy x-forwarded-for yazar). */
export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "bilinmiyor";
}

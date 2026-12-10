import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { lt } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Günlük temizlik (Vercel Cron, vercel.json → "crons"). Süresi geçmiş kayıtları siler; veritabanı şişmesin.
 * Vercel, CRON_SECRET tanımlıysa isteğe "Authorization: Bearer <CRON_SECRET>" ekler; başkası çağıramaz.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

  const ago = (ms: number) => new Date(Date.now() - ms);
  const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const now = new Date();
  const count = async (q: Promise<{ rowCount: number | null }>) => (await q).rowCount ?? 0;

  const deleted = {
    sinyal: await count(db.delete(schema.roomSignal).where(lt(schema.roomSignal.createdAt, ago(10 * MIN)))),
    eskiKatilimci: await count(db.delete(schema.roomPeer).where(lt(schema.roomPeer.lastSeen, ago(HOUR)))),
    katilmaIstegi: await count(db.delete(schema.joinRequest).where(lt(schema.joinRequest.createdAt, ago(DAY)))),
    hizSayaci: await count(db.delete(schema.appRateLimit).where(lt(schema.appRateLimit.windowStart, ago(DAY)))),
    girisSayaci: await count(db.delete(schema.rateLimit).where(lt(schema.rateLimit.lastRequest, Date.now() - DAY))),
    oturum: await count(db.delete(schema.session).where(lt(schema.session.expiresAt, now))),
    dogrulama: await count(db.delete(schema.verification).where(lt(schema.verification.expiresAt, now))),
  };
  return NextResponse.json({ ok: true, deleted });
}

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";
import { deleteMedia, readImage, saveMedia } from "@/lib/media";
import { customKey } from "@/lib/cosmetics";

const COLS = { deco: "avatarDecoration", effect: "profileEffect" } as const;

/** Kendi avatar çerçeveni ya da profil efektini yükle (GIF / hareketli WebP / PNG, ≤ 2 MB). Herkese ücretsiz. */
export async function POST(req: Request, ctx: RouteContext<"/api/me/cosmetic/[kind]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const { kind } = await ctx.params;
  if (kind !== "deco" && kind !== "effect") return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  if (await rateLimited(`media:${session.user.id}`, 20, 3600)) return NextResponse.json({ error: "Çok sık değiştirdin, biraz bekle" }, { status: 429 });
  const img = await readImage(req, 1_000_000);
  if ("error" in img) return img.error;
  const url = await saveMedia(customKey(kind, session.user.id), img.buf, img.mime);
  await db.update(schema.user).set({ [COLS[kind]]: url, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ image: url });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/me/cosmetic/[kind]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const { kind } = await ctx.params;
  if (kind !== "deco" && kind !== "effect") return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  await deleteMedia(customKey(kind, session.user.id));
  const [u] = await db.select({ v: schema.user[COLS[kind]] }).from(schema.user).where(eq(schema.user.id, session.user.id)).limit(1);
  if (u?.v?.startsWith("/api/media/")) await db.update(schema.user).set({ [COLS[kind]]: null, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ ok: true });
}

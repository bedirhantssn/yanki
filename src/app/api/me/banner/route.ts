import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";
import { deleteMedia, readImage, saveMedia } from "@/lib/media";

/** Profil afişi yükle (tarayıcı 960×320'ye küçültür). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  if (await rateLimited(`media:${session.user.id}`, 20, 3600)) return NextResponse.json({ error: "Çok sık değiştirdin, biraz bekle" }, { status: 429 });
  const img = await readImage(req, 500_000);
  if ("error" in img) return img.error;
  const url = await saveMedia(`banner-u-${session.user.id}`, img.buf, img.mime);
  await db.update(schema.user).set({ bannerImage: url, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ image: url });
}

export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  await deleteMedia(`banner-u-${session.user.id}`);
  await db.update(schema.user).set({ bannerImage: null, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ ok: true });
}

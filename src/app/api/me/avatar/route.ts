import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";
import { readImage } from "@/lib/media";

/** Profil resmi yükle (gövde: resmin kendisi; tarayıcı önceden 256×256'ya küçültür; GIF/hareketli resim olduğu gibi gelir). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  if (await rateLimited(`avatar:${session.user.id}`, 10, 3600)) return NextResponse.json({ error: "Çok sık değiştirdin, biraz bekle" }, { status: 429 });
  const img = await readImage(req, 300_000);
  if ("error" in img) return img.error;
  const { buf, mime } = img;

  const now = new Date();
  await db.insert(schema.userAvatar).values({ userId: session.user.id, mime, data: buf.toString("base64"), updatedAt: now })
    .onConflictDoUpdate({ target: schema.userAvatar.userId, set: { mime, data: buf.toString("base64"), updatedAt: now } });
  const image = `/api/avatar/${session.user.id}?v=${now.getTime()}`;
  await db.update(schema.user).set({ image, updatedAt: now }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ image });
}

export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  await db.delete(schema.userAvatar).where(eq(schema.userAvatar.userId, session.user.id));
  await db.update(schema.user).set({ image: null, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ ok: true });
}

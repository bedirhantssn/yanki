import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";

const MAX_BYTES = 300_000;
const TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

/** Profil resmi yükle (gövde: resmin kendisi; tarayıcı önceden 256×256'ya küçültür). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const mime = (req.headers.get("content-type") ?? "").split(";")[0];
  if (!TYPES.has(mime)) return NextResponse.json({ error: "Yalnızca WebP, JPEG ya da PNG" }, { status: 415 });
  if (await rateLimited(`avatar:${session.user.id}`, 10, 3600)) return NextResponse.json({ error: "Çok sık değiştirdin, biraz bekle" }, { status: 429 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX_BYTES) return NextResponse.json({ error: "Resim çok büyük" }, { status: 413 });
  // Dosyanın gerçekten resim olduğunu imzasından kontrol et (uzantıya/başlığa güvenme)
  const sig = buf.subarray(0, 12);
  const isWebp = sig.toString("ascii", 0, 4) === "RIFF" && sig.toString("ascii", 8, 12) === "WEBP";
  const isJpeg = sig[0] === 0xff && sig[1] === 0xd8;
  const isPng = sig.toString("hex", 0, 8) === "89504e470d0a1a0a";
  if (!(isWebp || isJpeg || isPng)) return NextResponse.json({ error: "Geçersiz resim" }, { status: 415 });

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

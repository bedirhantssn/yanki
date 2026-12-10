import "server-only";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";

const TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

/** Yüklenen resmi doğrula: tür başlığı + dosyanın kendi imzası (uzantıya güvenme), boyut sınırı. */
export async function readImage(req: Request, maxBytes: number): Promise<{ buf: Buffer; mime: string } | { error: NextResponse }> {
  const mime = (req.headers.get("content-type") ?? "").split(";")[0];
  if (!TYPES.has(mime)) return { error: NextResponse.json({ error: "Yalnızca WebP, JPEG ya da PNG" }, { status: 415 }) };
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > maxBytes) return { error: NextResponse.json({ error: "Resim çok büyük" }, { status: 413 }) };
  const sig = buf.subarray(0, 12);
  const ok = (sig.toString("ascii", 0, 4) === "RIFF" && sig.toString("ascii", 8, 12) === "WEBP")
    || (sig[0] === 0xff && sig[1] === 0xd8) || sig.toString("hex", 0, 8) === "89504e470d0a1a0a";
  if (!ok) return { error: NextResponse.json({ error: "Geçersiz resim" }, { status: 415 }) };
  return { buf, mime };
}

/** Kaydet ve sürümlü adresini döndür. */
export async function saveMedia(key: string, buf: Buffer, mime: string) {
  const now = new Date();
  const data = buf.toString("base64");
  await db.insert(schema.media).values({ key, mime, data, updatedAt: now })
    .onConflictDoUpdate({ target: schema.media.key, set: { mime, data, updatedAt: now } });
  return `/api/media/${key}?v=${now.getTime()}`;
}

export async function deleteMedia(key: string) {
  await db.delete(schema.media).where(eq(schema.media.key, key));
}

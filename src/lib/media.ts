import "server-only";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";

const TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/gif"]);
/** Hareketli resimler (GIF, hareketli WebP/PNG) küçültülmeden gelir; onlara daha büyük sınır. */
export const ANIMATED_MAX = 2_000_000;

/** Dosyanın imzasından türünü bul (uzantıya/başlığa güvenme). */
export function sniffImage(buf: Buffer): { mime: string; animated: boolean } | null {
  const sig = buf.subarray(0, 12);
  if (sig.toString("ascii", 0, 6) === "GIF89a" || sig.toString("ascii", 0, 6) === "GIF87a") return { mime: "image/gif", animated: true };
  if (sig.toString("ascii", 0, 4) === "RIFF" && sig.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", animated: buf.subarray(0, 64).includes("ANIM") };
  if (sig[0] === 0xff && sig[1] === 0xd8) return { mime: "image/jpeg", animated: false };
  if (sig.toString("hex", 0, 8) === "89504e470d0a1a0a") {
    const idat = buf.indexOf("IDAT");
    return { mime: "image/png", animated: buf.subarray(0, idat > 0 ? idat : 4096).includes("acTL") };
  }
  return null;
}

/** Yüklenen resmi doğrula: tür başlığı + dosyanın kendi imzası, boyut sınırı (hareketliyse ANIMATED_MAX). */
export async function readImage(req: Request, maxBytes: number, animatedMax = ANIMATED_MAX): Promise<{ buf: Buffer; mime: string } | { error: NextResponse }> {
  const mime = (req.headers.get("content-type") ?? "").split(";")[0];
  if (!TYPES.has(mime)) return { error: NextResponse.json({ error: "Yalnızca WebP, JPEG, PNG ya da GIF" }, { status: 415 }) };
  const buf = Buffer.from(await req.arrayBuffer());
  const kind = buf.length ? sniffImage(buf) : null;
  if (!kind || kind.mime !== mime) return { error: NextResponse.json({ error: "Geçersiz resim" }, { status: 415 }) };
  if (buf.length > (kind.animated ? animatedMax : maxBytes)) return { error: NextResponse.json({ error: kind.animated ? "Hareketli resim en fazla 2 MB olabilir" : "Resim çok büyük" }, { status: 413 }) };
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

/** Ses panosu dosyası: MP3, OGG ya da WAV (imzasından), en fazla maxBytes. */
export async function readAudio(req: Request, maxBytes: number): Promise<{ buf: Buffer; mime: string } | { error: NextResponse }> {
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > maxBytes) return { error: NextResponse.json({ error: `Ses en fazla ${Math.round(maxBytes / 1024)} KB olabilir` }, { status: 413 }) };
  const a = buf.toString("ascii", 0, 4);
  const mime = a === "ID3" + a[3] || a.startsWith("ID3") || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) ? "audio/mpeg"
    : a === "OggS" ? "audio/ogg" : a === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE" ? "audio/wav" : null;
  if (!mime) return { error: NextResponse.json({ error: "Yalnızca MP3, OGG ya da WAV" }, { status: 415 }) };
  return { buf, mime };
}

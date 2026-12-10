import "server-only";
import type { Attachment } from "@/db/schema";

/** Vercel Blob bağlıysa dosyalar oraya (25 MB), değilse veritabanına (4 MB — Vercel istek sınırı) gider. */
export const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const BLOB_MAX = 25 * 1024 * 1024;
export const DB_MAX = 4 * 1024 * 1024;

const OK_URL = [
  /^\/api\/media\/(f|sticker)-[A-Za-z0-9-]+(\?v=\d+)?$/,                         // veritabanındaki dosya / çıkartma
  /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+$/,         // Vercel Blob
  /^https:\/\/media[0-9]?\.giphy\.com\/media\/[^\s"'<>]+$/,                        // GIPHY
];

/** İstemciden gelen ekleri doğrula: yalnızca bizim depolardan, en fazla 10 tane. */
export function cleanAttachments(v: unknown): Attachment[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 10) return null;
  const out: Attachment[] = [];
  for (const a of v) {
    if (!a || typeof a !== "object") return null;
    const { url, name, size, mime, w, h, sticker } = a as Record<string, unknown>;
    if (typeof url !== "string" || url.length > 600 || !OK_URL.some((r) => r.test(url))) return null;
    const m = typeof mime === "string" && /^[a-z]+\/[a-z0-9.+-]{1,80}$/i.test(mime) ? mime.toLowerCase() : "application/octet-stream";
    const dim = (x: unknown) => (typeof x === "number" && x > 0 && x < 20000 ? Math.round(x) : undefined);
    out.push({
      url, mime: m,
      name: (typeof name === "string" ? name : "dosya").replace(/[\u0000-\u001f<>]/g, "").slice(0, 120) || "dosya",
      size: typeof size === "number" && size >= 0 ? Math.round(size) : 0,
      w: dim(w), h: dim(h),
      ...(sticker === true && /^\/api\/media\/sticker-/.test(url) ? { sticker: true } : {}),
    });
  }
  return out;
}

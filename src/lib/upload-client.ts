"use client";

import { upload } from "@vercel/blob/client";

export type Attachment = { url: string; name: string; size: number; mime: string; w?: number; h?: number; sticker?: boolean };

let modeP: Promise<{ mode: "blob" | "db"; max: number }> | null = null;
const mode = () => (modeP ??= fetch("/api/upload").then((r) => r.json()));
export const uploadLimit = async () => (await mode()).max;

/** Resim/video boyutu (mesajda yer tutmak için; kaymayı önler). */
async function dims(file: File): Promise<{ w?: number; h?: number }> {
  try {
    if (file.type.startsWith("image/")) { const b = await createImageBitmap(file); const r = { w: b.width, h: b.height }; b.close(); return r; }
  } catch {}
  return {};
}

/** Dosyayı yükle: Vercel Blob bağlıysa doğrudan oraya (25 MB), değilse sunucuya (4 MB). */
export async function uploadFile(file: File, onProgress?: (p: number) => void): Promise<Attachment> {
  const { mode: m, max } = await mode();
  if (file.size > max) throw new Error(`Dosya en fazla ${Math.round(max / 1024 / 1024)} MB olabilir`);
  const mime = file.type || "application/octet-stream";
  const d = await dims(file);
  if (m === "blob") {
    const safe = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(-80) || "dosya";
    const r = await upload(`ekler/${safe}`, file, { access: "public", handleUploadUrl: "/api/upload", multipart: file.size > 8 * 1024 * 1024, onUploadProgress: (e) => onProgress?.(e.percentage) });
    return { url: r.url, name: file.name, size: file.size, mime, ...d };
  }
  const r = await fetch("/api/upload", { method: "POST", headers: { "content-type": mime, "x-file-name": encodeURIComponent(file.name) }, body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Yüklenemedi");
  onProgress?.(100);
  return { ...j, ...d };
}

export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

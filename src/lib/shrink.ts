"use client";

/** Resmi ortadan kırpıp (cover) verilen boyuta küçült, WebP olarak döndür. Gönderilen dosya küçük olur. */
export async function shrinkImage(file: File, w: number, h: number, quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.max(w / bmp.width, h / bmp.height);
  const sw = w / scale, sh = h / scale;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, w, h);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Resim işlenemedi"))), "image/webp", quality));
}

/** GIF ya da hareketli WebP/PNG mi? (Hareketliler küçültülmeden gönderilir, yoksa hareket kaybolur.) */
export async function isAnimated(file: File) {
  if (file.type === "image/gif") return true;
  if (file.type !== "image/webp" && file.type !== "image/png") return false;
  const head = new TextDecoder("latin1").decode(await file.slice(0, 4096).arrayBuffer());
  return file.type === "image/webp" ? head.includes("ANIM") : head.slice(0, Math.max(0, head.indexOf("IDAT")) || 4096).includes("acTL");
}

export const ANIMATED_MAX = 2_000_000;

/** Küçült ve yükle; sunucunun döndürdüğü adresi ver. Hareketli resim (≤ 2 MB) olduğu gibi yüklenir. */
export async function uploadImage(url: string, file: File, w: number, h: number) {
  let blob: Blob;
  if (await isAnimated(file)) {
    if (file.size > ANIMATED_MAX) throw new Error("Hareketli resim en fazla 2 MB olabilir");
    blob = file;
  } else blob = await shrinkImage(file, w, h);
  const r = await fetch(url, { method: "POST", headers: { "content-type": blob.type }, body: blob });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Yüklenemedi");
  return d.image as string;
}

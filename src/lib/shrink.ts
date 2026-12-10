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

/** Küçült ve yükle; sunucunun döndürdüğü adresi ver. */
export async function uploadImage(url: string, file: File, w: number, h: number) {
  const blob = await shrinkImage(file, w, h);
  const r = await fetch(url, { method: "POST", headers: { "content-type": blob.type }, body: blob });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Yüklenemedi");
  return d.image as string;
}

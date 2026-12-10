import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Afiş, logo, emoji, çıkartma ve (Blob yoksa) sohbet dosyaları. Adres sürümlü (?v=) olduğundan uzun süre önbelleğe alınabilir. */
export async function GET(req: Request, ctx: RouteContext<"/api/media/[key]">) {
  const { key } = await ctx.params;
  const [m] = await db.select().from(schema.media).where(eq(schema.media.key, key)).limit(1);
  if (!m) return new Response("Yok", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  // Resim/ses/video tarayıcıda açılır; diğer her şey (HTML, SVG, PDF…) indirilir ve hiçbir şey çalıştırılamaz
  const inline = /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm|ogg)|audio\/(mpeg|ogg|wav|webm|mp4))$/.test(m.mime);
  const name = new URL(req.url).searchParams.get("ad") ?? key;
  return new Response(Buffer.from(m.data, "base64"), {
    headers: {
      "content-type": inline ? m.mime : "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name.slice(0, 120))}`,
      "content-security-policy": "sandbox; default-src 'none'",
      "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff",
    },
  });
}

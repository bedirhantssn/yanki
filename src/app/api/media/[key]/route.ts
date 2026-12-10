import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Afiş / Evren logosu. Adres sürümlü (?v=) olduğundan uzun süre önbelleğe alınabilir. */
export async function GET(_req: Request, ctx: RouteContext<"/api/media/[key]">) {
  const { key } = await ctx.params;
  const [m] = await db.select().from(schema.media).where(eq(schema.media.key, key)).limit(1);
  if (!m) return new Response("Yok", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  return new Response(Buffer.from(m.data, "base64"), {
    headers: { "content-type": m.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}

import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Profil resmi. Adres sürümlü (?v=) olduğundan uzun süre önbelleğe alınabilir. */
export async function GET(_req: Request, ctx: RouteContext<"/api/avatar/[id]">) {
  const { id } = await ctx.params;
  const [a] = await db.select().from(schema.userAvatar).where(eq(schema.userAvatar.userId, id)).limit(1);
  if (!a) return new Response("Yok", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  return new Response(Buffer.from(a.data, "base64"), {
    headers: {
      "content-type": a.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

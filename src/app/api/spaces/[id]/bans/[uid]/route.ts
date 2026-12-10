import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { audit } from "@/lib/audit";

/** Yasağı kaldır. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/bans/[uid]">) {
  const { id, uid } = await ctx.params;
  const a = await requireMember(id, PERM.BAN_MEMBERS);
  if (a.error) return a.error;
  const b = schema.spaceBan;
  const r = await db.delete(b).where(and(eq(b.spaceId, a.space.id), eq(b.userId, uid))).returning();
  if (!r.length) return NextResponse.json({ error: "Yasak bulunamadı" }, { status: 404 });
  const [u] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, uid)).limit(1);
  await audit(a.space.id, a.session.user.id, "unban", { id: uid, name: u?.name });
  return NextResponse.json({ ok: true });
}

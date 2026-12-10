import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";

/** "İlgileniyorum" aç/kapat. */
export async function POST(_req: Request, ctx: RouteContext<"/api/spaces/[id]/events/[eid]/interest">) {
  const { id, eid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return a.error;
  const [ev] = await db.select({ id: schema.spaceEvent.id }).from(schema.spaceEvent).where(and(eq(schema.spaceEvent.id, eid), eq(schema.spaceEvent.spaceId, a.space.id))).limit(1);
  if (!ev) return NextResponse.json({ error: "Etkinlik bulunamadı" }, { status: 404 });
  const i = schema.eventInterest;
  const r = await db.delete(i).where(and(eq(i.eventId, eid), eq(i.userId, a.session.user.id))).returning();
  if (!r.length) await db.insert(i).values({ eventId: eid, userId: a.session.user.id }).onConflictDoNothing();
  return NextResponse.json({ interested: !r.length });
}

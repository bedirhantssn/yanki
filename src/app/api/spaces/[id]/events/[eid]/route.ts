import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM, has } from "@/lib/permissions";
import { audit } from "@/lib/audit";

/** Etkinliği sil: oluşturan ya da "Etkinlikleri yönet". */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/events/[eid]">) {
  const { id, eid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return a.error;
  const e = schema.spaceEvent;
  const [ev] = await db.select().from(e).where(and(eq(e.id, eid), eq(e.spaceId, a.space.id))).limit(1);
  if (!ev) return NextResponse.json({ error: "Etkinlik bulunamadı" }, { status: 404 });
  if (ev.createdBy !== a.session.user.id && !has(a.perms, PERM.MANAGE_EVENTS)) return NextResponse.json({ error: "Bunun için yetkin yok" }, { status: 403 });
  await db.delete(e).where(eq(e.id, eid));
  await audit(a.space.id, a.session.user.id, "event_delete", { id: eid, name: ev.name });
  return NextResponse.json({ ok: true });
}

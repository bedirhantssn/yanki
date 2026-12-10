import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/invites/[code]">) {
  const { id, code } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const i = schema.spaceInvite;
  const r = await db.delete(i).where(and(eq(i.spaceId, a.space.id), eq(i.code, code))).returning();
  if (!r.length) return NextResponse.json({ error: "Davet bulunamadı" }, { status: 404 });
  await audit(a.space.id, a.session.user.id, "invite_delete", { id: code, name: code });
  return NextResponse.json({ ok: true });
}

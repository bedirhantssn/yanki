import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { deleteMedia } from "@/lib/media";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/sounds/[sid]">) {
  const { id, sid } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const s = schema.soundboardSound;
  const r = await db.delete(s).where(and(eq(s.spaceId, a.space.id), eq(s.id, sid))).returning();
  if (!r.length) return NextResponse.json({ error: "Ses bulunamadı" }, { status: 404 });
  await deleteMedia(`sound-${sid}`);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getGroup, removeMember } from "@/lib/groups";

/** Grup sahibi birini gruptan çıkarır. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/groups/[id]/members/[uid]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const { id, uid } = await ctx.params;
  const grp = await getGroup(session.user.id, id);
  if (!grp) return NextResponse.json({ error: "Grup bulunamadı" }, { status: 404 });
  if (grp.ownerId !== session.user.id) return NextResponse.json({ error: "Yalnızca grup sahibi çıkarabilir" }, { status: 403 });
  if (!grp.members.some((m) => m.id === uid)) return NextResponse.json({ error: "Üye bulunamadı" }, { status: 404 });
  await removeMember(grp.id, uid);
  return NextResponse.json({ ok: true });
}

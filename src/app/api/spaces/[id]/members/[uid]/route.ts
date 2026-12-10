import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { getMembership, leaveSpace } from "@/lib/spaces";
import { permsOf, setMemberRoles } from "@/lib/roles";
import { PERM } from "@/lib/permissions";

/** Üyeyi Evren'den çıkar ("Üyeleri at"). Sahip atılamaz; senden yüksek/eşit roldeki de. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/members/[uid]">) {
  const { id, uid } = await ctx.params;
  const a = await requireMember(id, PERM.KICK_MEMBERS);
  if (a.error) return a.error;
  if (uid === a.session.user.id) return NextResponse.json({ error: "Kendini atamazsın; Evren'den ayrılabilirsin" }, { status: 400 });
  if (uid === a.space.ownerId) return NextResponse.json({ error: "Evren sahibi atılamaz" }, { status: 403 });
  if (!(await getMembership(a.space.id, uid))) return NextResponse.json({ error: "Üye bulunamadı" }, { status: 404 });
  if (!a.isOwner && (await permsOf(a.space.id, uid)).top >= a.top) {
    return NextResponse.json({ error: "Senden yüksek ya da eşit roldeki birini atamazsın" }, { status: 403 });
  }
  await setMemberRoles(a.space.id, uid, []);
  await leaveSpace(a.space.id, uid);
  return NextResponse.json({ ok: true });
}

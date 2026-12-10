import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { requireMember } from "@/lib/space-access";
import { getMembership } from "@/lib/spaces";
import { listRoles, memberRoles, setMemberRoles } from "@/lib/roles";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";

/** Üyenin rollerini ayarla ("Rolleri yönet"). Yalnızca kendi en yüksek rolünün altındaki roller eklenip çıkarılabilir. */
export async function PUT(req: Request, ctx: RouteContext<"/api/spaces/[id]/members/[uid]/roles">) {
  const { id, uid } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_ROLES);
  if (a.error) return a.error;
  if (!(await getMembership(a.space.id, uid))) return NextResponse.json({ error: "Üye bulunamadı" }, { status: 404 });
  const { roleIds } = await readJson<{ roleIds: string[] }>(req);
  if (!Array.isArray(roleIds)) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });

  const roles = await listRoles(a.space.id);
  const byId = new Map(roles.map((r) => [r.id, r]));
  const current = (await memberRoles(a.space.id)).get(uid) ?? [];
  const wanted = [...new Set(roleIds.filter((r) => byId.has(r)))];
  const changed = [...wanted.filter((r) => !current.includes(r)), ...current.filter((r) => !wanted.includes(r))];
  if (!a.isOwner && changed.some((r) => byId.get(r)!.position >= a.top)) {
    return NextResponse.json({ error: "Kendi rolünden yüksek ya da eşit bir rolü veremez/alamazsın" }, { status: 403 });
  }
  await setMemberRoles(a.space.id, uid, wanted);
  await audit(a.space.id, a.session.user.id, "member_roles", { id: uid }, `${wanted.length} rol`);
  return NextResponse.json({ ok: true });
}

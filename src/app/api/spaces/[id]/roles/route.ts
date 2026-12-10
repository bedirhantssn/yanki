import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { requireMember } from "@/lib/space-access";
import { createRole, listRoles } from "@/lib/roles";
import { PERM } from "@/lib/permissions";
import { parseRole, type RoleInput } from "@/lib/role-input";
import { readJson } from "@/lib/room-access";

export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/roles">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json({ roles: await listRoles(a.space.id) });
}

/** Rol oluştur ("Rolleri yönet"). Yeni rol en üste eklenir ama sahibi değilsen kendi rolünün altına iner. */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/roles">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_ROLES);
  if (a.error) return a.error;
  const r = parseRole(await readJson<RoleInput>(req), a.perms, a.isOwner);
  if (typeof r === "string") return NextResponse.json({ error: r }, { status: 400 });
  // Yetkili üye (sahip değil) kendi rolünden yüksek rol yaratamasın: yeni rol onun hemen altına
  const id = await createRole(a.space.id, r, a.isOwner ? undefined : Math.max(0, a.top - 1));
  await audit(a.space.id, a.session.user.id, "role_create", { id, name: r.name });
  return NextResponse.json({ id });
}

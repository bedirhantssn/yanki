import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { requireMember } from "@/lib/space-access";
import { deleteRole, getRole, updateRole } from "@/lib/roles";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { parseRole, type RoleInput } from "@/lib/role-input";

async function load(ctx: RouteContext<"/api/spaces/[id]/roles/[rid]">) {
  const { id, rid } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_ROLES);
  if (a.error) return { error: a.error };
  const role = await getRole(a.space.id, rid);
  if (!role) return { error: NextResponse.json({ error: "Rol bulunamadı" }, { status: 404 }) };
  // Hiyerarşi: yalnızca kendi en yüksek rolünün altındakiler
  if (!a.isOwner && role.position >= a.top) return { error: NextResponse.json({ error: "Bu rol seninkinden yüksek ya da eşit" }, { status: 403 }) };
  return { a, role };
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/spaces/[id]/roles/[rid]">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const r = parseRole({ ...l.role, ...(await readJson<RoleInput>(req)) }, l.a.perms, l.a.isOwner);
  if (typeof r === "string") return NextResponse.json({ error: r }, { status: 400 });
  await updateRole(l.role.id, r);
  await audit(l.a.space.id, l.a.session.user.id, "role_update", { id: l.role.id, name: r.name ?? l.role.name });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/roles/[rid]">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  await deleteRole(l.role.id);
  await audit(l.a.space.id, l.a.session.user.id, "role_delete", { id: l.role.id, name: l.role.name });
  return NextResponse.json({ ok: true });
}

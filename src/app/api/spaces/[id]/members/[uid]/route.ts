import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { getMembership, leaveSpace } from "@/lib/spaces";
import { permsOf, setMemberRoles } from "@/lib/roles";
import { PERM, has } from "@/lib/permissions";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { readJson } from "@/lib/room-access";
import { checkTarget } from "@/lib/mod";
import { audit } from "@/lib/audit";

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
  const [u] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, uid)).limit(1);
  await setMemberRoles(a.space.id, uid, []);
  await leaveSpace(a.space.id, uid);
  await audit(a.space.id, a.session.user.id, "kick", { id: uid, name: u?.name });
  return NextResponse.json({ ok: true });
}

/** Takma ad ({ nick }): kendininkini herkes, başkasınınkini "Takma adları yönet" değiştirir. Boş: kaldır. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/spaces/[id]/members/[uid]">) {
  const { id, uid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return a.error;
  const self = uid === a.session.user.id;
  if (!self) {
    if (!has(a.perms, PERM.MANAGE_NICKNAMES)) return NextResponse.json({ error: "Bunun için yetkin yok" }, { status: 403 });
    const bad = await checkTarget(a, uid, { mustBeMember: true, verb: "" });
    if (bad) return bad;
  }
  const { nick } = await readJson<{ nick: string | null }>(req);
  const n = typeof nick === "string" ? nick.replace(/\s+/g, " ").trim().slice(0, 32) || null : null;
  const m = schema.spaceMember;
  await db.update(m).set({ nick: n }).where(and(eq(m.spaceId, a.space.id), eq(m.userId, uid)));
  if (!self) {
    const [u] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, uid)).limit(1);
    await audit(a.space.id, a.session.user.id, "nick", { id: uid, name: u?.name }, n ?? "kaldırıldı");
  }
  return NextResponse.json({ nick: n });
}

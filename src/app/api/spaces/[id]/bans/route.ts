import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { leaveSpace } from "@/lib/spaces";
import { setMemberRoles } from "@/lib/roles";
import { checkTarget } from "@/lib/mod";
import { audit } from "@/lib/audit";

/** Yasaklılar listesi ("Üyeleri yasakla"). */
export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/bans">) {
  const a = await requireMember((await ctx.params).id, PERM.BAN_MEMBERS);
  if (a.error) return a.error;
  const b = schema.spaceBan;
  const rows = await db.select({ id: schema.user.id, name: schema.user.name, image: schema.user.image, reason: b.reason, at: b.createdAt })
    .from(b).innerJoin(schema.user, eq(schema.user.id, b.userId)).where(eq(b.spaceId, a.space.id)).orderBy(desc(b.createdAt));
  return NextResponse.json({ items: rows.map((r) => ({ ...r, at: r.at.getTime() })) });
}

/** Yasakla: Evren'den çıkarır ve davetle geri girmesini engeller. */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/bans">) {
  const a = await requireMember((await ctx.params).id, PERM.BAN_MEMBERS);
  if (a.error) return a.error;
  const { userId, reason } = await readJson<{ userId: string; reason: string }>(req);
  if (typeof userId !== "string") return NextResponse.json({ error: "Kişi gerekli" }, { status: 400 });
  const bad = await checkTarget(a, userId, { verb: "yasak koyamazsın" });
  if (bad) return bad;
  const [u] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, userId)).limit(1);
  if (!u) return NextResponse.json({ error: "Kişi bulunamadı" }, { status: 404 });
  const r = typeof reason === "string" ? reason.trim().slice(0, 300) || null : null;
  await db.insert(schema.spaceBan).values({ spaceId: a.space.id, userId, reason: r, bannedBy: a.session.user.id }).onConflictDoNothing();
  await setMemberRoles(a.space.id, userId, []);
  await leaveSpace(a.space.id, userId);
  await audit(a.space.id, a.session.user.id, "ban", { id: userId, name: u.name }, r ?? undefined);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { rateLimited } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

const CHARS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const HOURS = [0, 1, 6, 12, 24, 168]; // 0: süresiz
const USES = [0, 1, 5, 10, 25, 50, 100]; // 0: sınırsız

/** Süreli/sınırlı davetler: listele ("Evren'i yönet"). */
export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/invites">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const i = schema.spaceInvite;
  const rows = await db.select({ code: i.code, expiresAt: i.expiresAt, maxUses: i.maxUses, uses: i.uses, by: schema.user.name, at: i.createdAt })
    .from(i).leftJoin(schema.user, eq(schema.user.id, i.createdBy)).where(eq(i.spaceId, a.space.id)).orderBy(desc(i.createdAt)).limit(100);
  return NextResponse.json({ items: rows.map((r) => ({ ...r, expiresAt: r.expiresAt?.getTime() ?? null, at: r.at.getTime(), expired: (!!r.expiresAt && r.expiresAt < new Date()) || (!!r.maxUses && r.uses >= r.maxUses) })) });
}

/** Davet oluştur ({ hours, maxUses }): her üye yapabilir (Discord'daki gibi). */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/invites">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  if (await rateLimited(`invite:${a.session.user.id}`, 20, 3600)) return NextResponse.json({ error: "Çok fazla davet oluşturdun" }, { status: 429 });
  const { hours = 24, maxUses = 0 } = await readJson<{ hours: number; maxUses: number }>(req);
  if (!HOURS.includes(hours) || !USES.includes(maxUses)) return NextResponse.json({ error: "Geçersiz ayar" }, { status: 400 });
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.spaceInvite).where(eq(schema.spaceInvite.spaceId, a.space.id));
  if (n >= 500) return NextResponse.json({ error: "Çok fazla davet var; eskileri sil" }, { status: 400 });
  const code = Array.from({ length: 10 }, () => CHARS[randomInt(CHARS.length)]).join("");
  const expiresAt = hours ? new Date(Date.now() + hours * 3600_000) : null;
  await db.insert(schema.spaceInvite).values({ code, spaceId: a.space.id, createdBy: a.session.user.id, expiresAt, maxUses: maxUses || null });
  await audit(a.space.id, a.session.user.id, "invite_create", { id: code, name: code }, `${hours ? `${hours} saat` : "süresiz"} · ${maxUses ? `${maxUses} kullanım` : "sınırsız"}`);
  return NextResponse.json({ code, expiresAt: expiresAt?.getTime() ?? null, maxUses: maxUses || null });
}

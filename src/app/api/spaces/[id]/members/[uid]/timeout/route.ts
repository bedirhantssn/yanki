import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { checkTarget } from "@/lib/mod";
import { audit } from "@/lib/audit";

const ALLOWED = [0, 1, 5, 10, 60, 1440, 10080]; // dakika: kaldır, 1 dk, 5 dk, 10 dk, 1 saat, 1 gün, 1 hafta

/** Zaman aşımı ver ({ minutes }) — 0 kaldırır. Süre boyunca yazamaz, tepki veremez. */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/members/[uid]/timeout">) {
  const { id, uid } = await ctx.params;
  const a = await requireMember(id, PERM.MODERATE_MEMBERS);
  if (a.error) return a.error;
  const { minutes, reason } = await readJson<{ minutes: number; reason: string }>(req);
  if (typeof minutes !== "number" || !ALLOWED.includes(minutes)) return NextResponse.json({ error: "Geçersiz süre" }, { status: 400 });
  const bad = await checkTarget(a, uid, { mustBeMember: true, verb: "zaman aşımı veremezsin" });
  if (bad) return bad;
  const until = minutes ? new Date(Date.now() + minutes * 60_000) : null;
  const m = schema.spaceMember;
  await db.update(m).set({ timeoutUntil: until }).where(and(eq(m.spaceId, a.space.id), eq(m.userId, uid)));
  const [u] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, uid)).limit(1);
  await audit(a.space.id, a.session.user.id, minutes ? "timeout" : "timeout_remove", { id: uid, name: u?.name }, minutes ? `${minutes} dk${typeof reason === "string" && reason.trim() ? ` · ${reason.trim()}` : ""}` : undefined);
  return NextResponse.json({ until: until?.getTime() ?? null });
}

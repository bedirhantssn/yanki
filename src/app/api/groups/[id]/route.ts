import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { getGroup, groupTitle, removeMember } from "@/lib/groups";

async function load(ctx: RouteContext<"/api/groups/[id]">) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const grp = await getGroup(session.user.id, (await ctx.params).id);
  if (!grp) return { error: NextResponse.json({ error: "Grup bulunamadı" }, { status: 404 }) };
  return { session, grp };
}

/** Grup bilgisi: ad, sahip, üyeler, arama odası. */
export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { grp, session } = l;
  return NextResponse.json({ id: grp.id, name: groupTitle(grp.name, grp.members, session.user.id), custom: !!grp.name, ownerId: grp.ownerId, roomCode: grp.roomCode, members: grp.members });
}

/** Grubun adını değiştir (her üye). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/groups/[id]">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { name } = await readJson<{ name: string | null }>(req);
  const n = typeof name === "string" ? name.trim().slice(0, 100) || null : null;
  await db.update(schema.groupDm).set({ name: n }).where(eq(schema.groupDm.id, l.grp.id));
  return NextResponse.json({ name: n });
}

/** Gruptan ayrıl. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/groups/[id]">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  await removeMember(l.grp.id, l.session.user.id);
  return NextResponse.json({ ok: true });
}

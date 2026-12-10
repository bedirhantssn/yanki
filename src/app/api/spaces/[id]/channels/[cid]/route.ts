import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { cleanChannelName, deleteChannel, getChannel } from "@/lib/spaces";
import { readJson } from "@/lib/room-access";
import { audit } from "@/lib/audit";

const SLOWMODES = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600];

/** Kanalı düzenle: ad, konu, yavaş mod (saniye). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  const c = await getChannel(a.space.id, cid);
  if (!c) return NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 });
  const b = await readJson<{ name: string; topic: string | null; slowmode: number }>(req);
  const set: Partial<typeof schema.channel.$inferInsert> = {};
  const changes: string[] = [];
  if (typeof b.name === "string") {
    const n = cleanChannelName(b.name, c.kind);
    if (!n) return NextResponse.json({ error: "Kanal adı gerekli" }, { status: 400 });
    if (n !== c.name) { set.name = n; changes.push(`ad: ${n}`); }
  }
  if (b.topic !== undefined) { set.topic = typeof b.topic === "string" ? b.topic.trim().slice(0, 1024) || null : null; changes.push("konu"); }
  if (b.slowmode !== undefined) {
    if (!SLOWMODES.includes(b.slowmode)) return NextResponse.json({ error: "Geçersiz yavaş mod" }, { status: 400 });
    set.slowmode = b.slowmode; changes.push(`yavaş mod: ${b.slowmode ? `${b.slowmode} sn` : "kapalı"}`);
  }
  if (!Object.keys(set).length) return NextResponse.json({ ok: true });
  await db.update(schema.channel).set(set).where(and(eq(schema.channel.id, cid), eq(schema.channel.spaceId, a.space.id)));
  await audit(a.space.id, a.session.user.id, "channel_update", { id: cid, name: set.name ?? c.name }, changes.join(" · "));
  return NextResponse.json({ ok: true });
}

/** Kanalı sil (yetki gerekir): mesajları da gider. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  const c = await getChannel(a.space.id, cid);
  if (!(await deleteChannel(a.space.id, cid))) return NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 });
  await audit(a.space.id, a.session.user.id, "channel_delete", { id: cid, name: c?.name });
  return NextResponse.json({ ok: true });
}

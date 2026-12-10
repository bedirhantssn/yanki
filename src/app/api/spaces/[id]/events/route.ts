import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { getChannel } from "@/lib/spaces";
import { upcomingEvents } from "@/lib/events";
import { audit } from "@/lib/audit";

export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/events">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json({ items: await upcomingEvents(a.space.id, a.session.user.id) });
}

/** Etkinlik oluştur ("Etkinlikleri yönet"): ad, açıklama, başlangıç/bitiş, ses kanalı ya da yer. */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/events">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_EVENTS);
  if (a.error) return a.error;
  const b = await readJson<{ name: string; description: string; startAt: number; endAt: number | null; channelId: string | null; location: string | null }>(req);
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 100) : "";
  if (!name) return NextResponse.json({ error: "Etkinlik adı gerekli" }, { status: 400 });
  const start = typeof b.startAt === "number" ? new Date(b.startAt) : null;
  if (!start || isNaN(start.getTime()) || start.getTime() < Date.now() - 5 * 60_000) return NextResponse.json({ error: "Başlangıç zamanı gelecekte olmalı" }, { status: 400 });
  const end = typeof b.endAt === "number" ? new Date(b.endAt) : null;
  if (end && end <= start) return NextResponse.json({ error: "Bitiş, başlangıçtan sonra olmalı" }, { status: 400 });
  let channelId: string | null = null, location: string | null = null;
  if (typeof b.channelId === "string" && b.channelId) {
    const c = await getChannel(a.space.id, b.channelId);
    if (!c || (c.kind !== "voice" && c.kind !== "stage")) return NextResponse.json({ error: "Ses ya da sahne kanalı seç" }, { status: 400 });
    channelId = c.id;
  } else {
    location = typeof b.location === "string" ? b.location.trim().slice(0, 100) || null : null;
    if (!location) return NextResponse.json({ error: "Bir ses kanalı ya da yer seç" }, { status: 400 });
  }
  const id = randomUUID();
  await db.insert(schema.spaceEvent).values({ id, spaceId: a.space.id, name, description: typeof b.description === "string" ? b.description.trim().slice(0, 1000) || null : null, startAt: start, endAt: end, channelId, location, createdBy: a.session.user.id });
  await db.insert(schema.eventInterest).values({ eventId: id, userId: a.session.user.id }).onConflictDoNothing();
  await audit(a.space.id, a.session.user.id, "event_create", { id, name });
  return NextResponse.json({ id });
}

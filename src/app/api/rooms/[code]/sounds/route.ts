import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getRoomByCode } from "@/lib/rooms";
import { broadcast, peerFromToken } from "@/lib/p2p";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";
import { BUILTIN_SOUNDS } from "@/lib/sounds";

/** Ses panosu: hazır sesler + (Evren kanalıysa) Evren'in sesleri. Görüşmedeki kişinin anahtarı ile. */
export async function GET(req: Request, ctx: RouteContext<"/api/rooms/[code]/sounds">) {
  const room = await getRoomByCode((await ctx.params).code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  const peer = await peerFromToken(new URL(req.url).searchParams.get("token"), room.id);
  if (!peer) return NextResponse.json({ error: "Görüşmede değilsin" }, { status: 401 });
  const s = schema.soundboardSound;
  const custom = room.spaceId ? await db.select({ id: s.id, name: s.name, emoji: s.emoji }).from(s).where(eq(s.spaceId, room.spaceId)).orderBy(asc(s.createdAt)) : [];
  return NextResponse.json({ builtin: BUILTIN_SOUNDS, custom: custom.map((c) => ({ ...c, url: `/api/media/sound-${c.id}` })) });
}

/** Sesi herkese çal ({ token, sound }). */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/sounds">) {
  const room = await getRoomByCode((await ctx.params).code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  const { token, sound } = await readJson<{ token: string; sound: string }>(req);
  const peer = await peerFromToken(token, room.id);
  if (!peer || peer.kicked) return NextResponse.json({ error: "Görüşmede değilsin" }, { status: 401 });
  if (peer.role === "listener") return NextResponse.json({ error: "Dinleyiciler ses çalamaz" }, { status: 403 });
  if (await rateLimited(`sound:${peer.id}`, 3, 6)) return NextResponse.json({ error: "Biraz yavaş: birkaç saniye bekle" }, { status: 429 });
  const b = BUILTIN_SOUNDS.find((x) => x.id === sound);
  let data: { sound: string; url: string | null; name: string; emoji: string | null; by: string };
  if (b) data = { sound: b.id, url: null, name: b.name, emoji: b.emoji, by: peer.name };
  else {
    if (typeof sound !== "string" || !room.spaceId) return NextResponse.json({ error: "Ses bulunamadı" }, { status: 404 });
    const s = schema.soundboardSound;
    const [c] = await db.select().from(s).where(and(eq(s.id, sound), eq(s.spaceId, room.spaceId))).limit(1);
    if (!c) return NextResponse.json({ error: "Ses bulunamadı" }, { status: 404 });
    data = { sound: c.id, url: `/api/media/sound-${c.id}`, name: c.name, emoji: c.emoji, by: peer.name };
  }
  await broadcast(room.id, "sound", data);
  return NextResponse.json({ ok: true });
}

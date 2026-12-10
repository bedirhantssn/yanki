import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { getRoomByCode } from "@/lib/rooms";
import { broadcastChat, verifyParticipant } from "@/lib/livekit";
import { broadcast, mediaMode, peerFromToken } from "@/lib/p2p";
import type { ChatMessage } from "@/lib/chat-types";


const MAX_LEN = 1000;
const HISTORY = 100;

/** Basit hız sınırı: kimlik başına 10 saniyede en fazla 8 mesaj (tek sunucu için yeterli). */
const recent = new Map<string, number[]>();
function rateLimited(identity: string) {
  const now = Date.now();
  const list = (recent.get(identity) ?? []).filter((t) => now - t < 10_000);
  list.push(now);
  recent.set(identity, list);
  return list.length > 8;
}

function bearer(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}

async function auth(req: Request, code: string) {
  const room = await getRoomByCode(code);
  if (!room) return { error: NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 }) };
  const token = bearer(req);
  let who: { identity: string; name: string } | null;
  if (mediaMode() === "p2p") {
    const p = await peerFromToken(token, room.id);
    who = p && !p.kicked ? { identity: p.identity, name: p.name } : null;
  } else {
    who = await verifyParticipant(token, room.code);
  }
  if (!who) return { error: NextResponse.json({ error: "Bu odanın katılımcısı değilsin" }, { status: 401 }) };
  return { room, who };
}

/** Geçmiş: yalnızca kalıcı odalarda, yalnızca odaya katılan kişiye. ?before=<ts> ile daha eskiler. */
export async function GET(req: Request, ctx: RouteContext<"/api/rooms/[code]/messages">) {
  const a = await auth(req, (await ctx.params).code);
  if (a.error) return a.error;
  if (!a.room.persistent) return NextResponse.json({ messages: [], persistent: false });

  const before = Number(new URL(req.url).searchParams.get("before")) || null;
  const m = schema.roomMessage;
  const rows = await db
    .select()
    .from(m)
    .where(before ? and(eq(m.roomId, a.room.id), lt(m.createdAt, new Date(before))) : eq(m.roomId, a.room.id))
    .orderBy(desc(m.createdAt))
    .limit(HISTORY);
  const messages: ChatMessage[] = rows.reverse().map((r) => ({
    id: r.id, identity: r.authorIdentity, name: r.authorName, text: r.content, ts: r.createdAt.getTime(),
  }));
  return NextResponse.json({ messages, persistent: true, more: rows.length === HISTORY });
}

/** Mesaj gönder: doğrula → (kalıcı odaysa) kaydet → odadaki herkese ilet. */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/messages">) {
  const a = await auth(req, (await ctx.params).code);
  if (a.error) return a.error;

  const body = (await req.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_LEN) : "";
  if (!text) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  if (rateLimited(a.who.identity)) return NextResponse.json({ error: "Çok hızlı mesaj gönderiyorsun" }, { status: 429 });

  const msg: ChatMessage = { id: randomUUID(), identity: a.who.identity, name: a.who.name, text, ts: Date.now() };
  if (a.room.persistent) {
    await db.insert(schema.roomMessage).values({
      id: msg.id,
      roomId: a.room.id,
      authorId: a.who.identity.startsWith("guest_") ? null : a.who.identity,
      authorIdentity: a.who.identity,
      authorName: a.who.name,
      content: text,
      createdAt: new Date(msg.ts),
    });
  }
  if (mediaMode() === "p2p") await broadcast(a.room.id, "chat", msg);
  else await broadcastChat(a.room.code, msg);
  return NextResponse.json({ message: msg });
}

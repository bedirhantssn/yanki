import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { getChannel } from "@/lib/spaces";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";
import type { ChatMessage } from "@/lib/chat-types";

const MAX_LEN = 2000;
const PAGE = 50;

async function load(ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return { error: a.error };
  const c = await getChannel(a.space.id, cid);
  if (!c || c.kind !== "text") return { error: NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 }) };
  return { a, c };
}

const toMsg = (r: typeof schema.roomMessage.$inferSelect): ChatMessage =>
  ({ id: r.id, identity: r.authorIdentity, name: r.authorName, text: r.content, ts: r.createdAt.getTime() });

/** Yazı kanalı mesajları. ?after=<ms>: bundan sonrakiler (canlı akış), ?before=<ms>: daha eskiler. */
export async function GET(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const q = new URL(req.url).searchParams;
  const after = Number(q.get("after")) || null;
  const before = Number(q.get("before")) || null;
  const m = schema.roomMessage;
  const where = after ? and(eq(m.roomId, l.c.roomId), gt(m.createdAt, new Date(after)))
    : before ? and(eq(m.roomId, l.c.roomId), lt(m.createdAt, new Date(before)))
    : eq(m.roomId, l.c.roomId);
  const rows = await db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(after ? 200 : PAGE);
  return NextResponse.json({ messages: rows.reverse().map(toMsg), more: !after && rows.length === PAGE });
}

export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { text } = await readJson<{ text: string }>(req);
  const t = typeof text === "string" ? text.trim().slice(0, MAX_LEN) : "";
  if (!t) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  const u = l.a.session.user;
  if (await rateLimited(`chat:${u.id}`, 8, 10)) return NextResponse.json({ error: "Çok hızlı mesaj gönderiyorsun" }, { status: 429 });
  const row = { id: randomUUID(), roomId: l.c.roomId, authorId: u.id, authorIdentity: u.id, authorName: u.name, content: t, createdAt: new Date() };
  await db.insert(schema.roomMessage).values(row);
  return NextResponse.json({ message: toMsg(row) });
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { getDm } from "@/lib/friends";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";
import type { ChatMessage } from "@/lib/chat-types";

const PAGE = 50;
const toMsg = (r: typeof schema.roomMessage.$inferSelect): ChatMessage =>
  ({ id: r.id, identity: r.authorIdentity, name: r.authorName, text: r.content, ts: r.createdAt.getTime() });

async function load(ctx: RouteContext<"/api/dms/[id]/messages">) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const d = await getDm(session.user.id, (await ctx.params).id);
  if (!d) return { error: NextResponse.json({ error: "Sohbet bulunamadı" }, { status: 404 }) };
  return { session, d };
}

/** DM mesajları. ?after=<ms>: canlı akış, ?before=<ms>: daha eskiler. */
export async function GET(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const q = new URL(req.url).searchParams;
  const after = Number(q.get("after")) || null;
  const before = Number(q.get("before")) || null;
  const m = schema.roomMessage;
  const where = after ? and(eq(m.roomId, l.d.roomId), gt(m.createdAt, new Date(after)))
    : before ? and(eq(m.roomId, l.d.roomId), lt(m.createdAt, new Date(before))) : eq(m.roomId, l.d.roomId);
  const rows = await db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(after ? 200 : PAGE);
  return NextResponse.json({ messages: rows.reverse().map(toMsg), more: !after && rows.length === PAGE });
}

export async function POST(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { text } = await readJson<{ text: string }>(req);
  const t = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!t) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  const u = l.session.user;
  if (await rateLimited(`chat:${u.id}`, 8, 10)) return NextResponse.json({ error: "Çok hızlı mesaj gönderiyorsun" }, { status: 429 });
  const row = { id: randomUUID(), roomId: l.d.roomId, authorId: u.id, authorIdentity: u.id, authorName: u.name, content: t, createdAt: new Date() };
  await db.insert(schema.roomMessage).values(row);
  await db.update(schema.dm).set({ lastMessageAt: row.createdAt }).where(eq(schema.dm.id, l.d.id));
  return NextResponse.json({ message: toMsg(row) });
}

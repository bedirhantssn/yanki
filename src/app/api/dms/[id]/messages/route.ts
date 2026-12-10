import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { getDm } from "@/lib/friends";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";
import { listMessages, postMessage } from "@/lib/messages";

async function load(ctx: RouteContext<"/api/dms/[id]/messages">) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const d = await getDm(session.user.id, (await ctx.params).id);
  if (!d) return { error: NextResponse.json({ error: "Sohbet bulunamadı" }, { status: 404 }) };
  return { session, d };
}

/** DM mesajları. ?since=<ms>: bundan sonra değişenler, ?before=<ms>: daha eskiler. */
export async function GET(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const q = new URL(req.url).searchParams;
  return NextResponse.json(await listMessages(l.d.roomId, l.session.user.id, { since: Number(q.get("since")) || null, before: Number(q.get("before")) || null }));
}

export async function POST(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { text } = await readJson<{ text: string }>(req);
  const t = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!t) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  const u = l.session.user;
  if (await rateLimited(`chat:${u.id}`, 8, 10)) return NextResponse.json({ error: "Çok hızlı mesaj gönderiyorsun" }, { status: 429 });
  const message = await postMessage(l.d.roomId, u, t);
  await db.update(schema.dm).set({ lastMessageAt: new Date() }).where(eq(schema.dm.id, l.d.id));
  return NextResponse.json({ message });
}

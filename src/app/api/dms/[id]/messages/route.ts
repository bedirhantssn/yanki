import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { getDm } from "@/lib/friends";
import { readJson } from "@/lib/room-access";
import { messagesGet, messagesPost } from "@/lib/messages";

async function load(ctx: RouteContext<"/api/dms/[id]/messages">) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const d = await getDm(session.user.id, (await ctx.params).id);
  if (!d) return { error: NextResponse.json({ error: "Sohbet bulunamadı" }, { status: 404 }) };
  return { session, d };
}

/** DM mesajları. ?since=<ms>: değişenler + yazanlar, ?before=<ms>: daha eskiler, ?pinned=1, ?q=arama. */
export async function GET(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  return NextResponse.json(await messagesGet(l.d.roomId, l.session.user.id, req.url));
}

export async function POST(req: Request, ctx: RouteContext<"/api/dms/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const r = await messagesPost(l.d.roomId, l.session.user, await readJson(req));
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  if ("message" in r) await db.update(schema.dm).set({ lastMessageAt: new Date() }).where(eq(schema.dm.id, l.d.id));
  return NextResponse.json(r);
}

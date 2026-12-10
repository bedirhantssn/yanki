import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { getChannel } from "@/lib/spaces";
import { readJson } from "@/lib/room-access";
import { messagesGet, messagesPost } from "@/lib/messages";

async function load(ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return { error: a.error };
  const c = await getChannel(a.space.id, cid);
  if (!c || c.kind !== "text") return { error: NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 }) };
  return { a, c };
}

/** Yazı kanalı mesajları. ?since=<ms>: değişenler + yazanlar, ?before=<ms>: daha eskiler, ?pinned=1, ?q=arama. */
export async function GET(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  return NextResponse.json(await messagesGet(l.c.roomId, l.a.session.user.id, req.url));
}

/** Mesaj gönder ({ text, replyTo }) ya da "yazıyor" bildir ({ typing: true }). */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const r = await messagesPost(l.c.roomId, l.a.session.user, await readJson(req));
  return "error" in r ? NextResponse.json({ error: r.error }, { status: r.status }) : NextResponse.json(r);
}

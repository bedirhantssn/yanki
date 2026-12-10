import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { getChannel } from "@/lib/spaces";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";
import { listMessages, postMessage } from "@/lib/messages";

async function load(ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return { error: a.error };
  const c = await getChannel(a.space.id, cid);
  if (!c || c.kind !== "text") return { error: NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 }) };
  return { a, c };
}

/** Yazı kanalı mesajları. ?since=<ms>: bundan sonra değişenler (canlı akış), ?before=<ms>: daha eskiler. */
export async function GET(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const q = new URL(req.url).searchParams;
  return NextResponse.json(await listMessages(l.c.roomId, l.a.session.user.id, { since: Number(q.get("since")) || null, before: Number(q.get("before")) || null }));
}

export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const { text } = await readJson<{ text: string }>(req);
  const t = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!t) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  const u = l.a.session.user;
  if (await rateLimited(`chat:${u.id}`, 8, 10)) return NextResponse.json({ error: "Çok hızlı mesaj gönderiyorsun" }, { status: 429 });
  return NextResponse.json({ message: await postMessage(l.c.roomId, u, t) });
}

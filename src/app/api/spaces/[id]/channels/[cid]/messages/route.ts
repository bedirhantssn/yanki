import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { getChannel } from "@/lib/spaces";
import { readJson } from "@/lib/room-access";
import { messagesGet, messagesPost } from "@/lib/messages";
import { isTextKind } from "@/lib/channel-kinds";
import { getMembership } from "@/lib/spaces";
import { has, PERM } from "@/lib/permissions";
import { rateLimited } from "@/lib/rate-limit";

async function load(ctx: RouteContext<"/api/spaces/[id]/channels/[cid]/messages">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id);
  if (a.error) return { error: a.error };
  const c = await getChannel(a.space.id, cid);
  if (!c || !isTextKind(c.kind)) return { error: NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 }) };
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
  const body = await readJson<{ typing?: boolean; thread?: string; title?: string }>(req);
  const uid = l.a.session.user.id;
  // Zaman aşımı: yazamaz
  const mem = await getMembership(l.a.space.id, uid);
  if (mem?.timeoutUntil && mem.timeoutUntil > new Date()) {
    return NextResponse.json({ error: `Zaman aşımındasın: ${mem.timeoutUntil.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", day: "numeric", month: "long" })} saatine kadar yazamazsın`, timeoutUntil: mem.timeoutUntil.getTime() }, { status: 403 });
  }
  const mod = has(l.a.perms, PERM.MANAGE_MESSAGES) || has(l.a.perms, PERM.MANAGE_CHANNELS);
  // Duyuru kanalı: yalnızca yetkililer yazar
  if (l.c.kind === "announcement" && !mod && !body.typing) return NextResponse.json({ error: "Duyuru kanalına yalnızca yetkililer yazabilir" }, { status: 403 });
  // Forum: konu dışında yeni gönderi başlık ister
  const forumPost = l.c.kind === "forum" && !body.typing && !body.thread;
  if (forumPost && !(typeof body.title === "string" && body.title.trim())) return NextResponse.json({ error: "Gönderinin bir başlığı olmalı" }, { status: 400 });
  // Yavaş mod (yetkililer takılmaz)
  if (l.c.slowmode && !mod && !body.typing && (await rateLimited(`slow:${l.c.id}:${uid}`, 1, l.c.slowmode))) {
    return NextResponse.json({ error: `Yavaş mod açık: ${l.c.slowmode} saniyede bir mesaj atabilirsin`, slowmode: l.c.slowmode }, { status: 429 });
  }
  const r = await messagesPost(l.c.roomId, l.a.session.user, body, forumPost ? { title: String(body.title) } : undefined);
  return "error" in r ? NextResponse.json({ error: r.error }, { status: r.status }) : NextResponse.json(r);
}

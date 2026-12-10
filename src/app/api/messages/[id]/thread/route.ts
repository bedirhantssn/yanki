import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { messageAccess, setThreadName, threadTitle } from "@/lib/messages";

/** Mesajdan konu aç (ya da konunun adını değiştir: yalnızca açan ya da "Mesajları yönet"). Konu içinden konu açılamaz. */
export async function POST(req: Request, ctx: RouteContext<"/api/messages/[id]/thread">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  if (a.msg.threadId) return NextResponse.json({ error: "Konunun içinde yeni konu açılamaz" }, { status: 400 });
  if (a.msg.threadName && !(a.mine || a.canPin)) return NextResponse.json({ error: "Bu konunun adını değiştiremezsin" }, { status: 403 });
  const { name } = await readJson<{ name: string }>(req);
  const n = (typeof name === "string" ? name.trim().slice(0, 60) : "") || threadTitle(a.msg.content);
  await setThreadName(a.msg.id, n);
  return NextResponse.json({ id: a.msg.id, name: n });
}

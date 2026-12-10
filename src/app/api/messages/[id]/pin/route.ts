import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { messageAccess, togglePin } from "@/lib/messages";

/** Mesajı sabitle / sabitlemeyi kaldır. Kanalda "Mesajları yönet" gerekir; DM'de iki taraf da sabitleyebilir. */
export async function POST(_req: Request, ctx: RouteContext<"/api/messages/[id]/pin">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  if (!a.canPin) return NextResponse.json({ error: "Mesaj sabitleme yetkin yok" }, { status: 403 });
  if (!(await togglePin(a.msg.id, a.msg.roomId, !!a.msg.pinnedAt))) return NextResponse.json({ error: "En fazla 50 mesaj sabitlenebilir" }, { status: 400 });
  return NextResponse.json({ pinned: !a.msg.pinnedAt });
}

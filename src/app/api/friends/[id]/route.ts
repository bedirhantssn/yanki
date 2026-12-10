import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { acceptRequest, removeFriendship } from "@/lib/friends";

/** Gelen isteği kabul et. */
export async function POST(_req: Request, ctx: RouteContext<"/api/friends/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const ok = await acceptRequest(session.user.id, (await ctx.params).id);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "İstek bulunamadı" }, { status: 404 });
}

/** İsteği reddet / geri çek / arkadaşlıktan çıkar. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/friends/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  await removeFriendship(session.user.id, (await ctx.params).id);
  return NextResponse.json({ ok: true });
}

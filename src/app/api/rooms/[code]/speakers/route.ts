import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getRoomByCode } from "@/lib/rooms";
import { setSpeaker } from "@/lib/livekit";
import { mediaMode, p2pSetSpeaker } from "@/lib/p2p";

/** Sahnede oda sahibinin birini konuşmacı yapması / dinleyiciye alması. */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/speakers">) {
  const { code } = await ctx.params;
  const [room, session] = await Promise.all([getRoomByCode(code), getSession()]);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  if (!session || session.user.id !== room.ownerId) {
    return NextResponse.json({ error: "Yalnızca oda sahibi yapabilir" }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as { identity?: unknown; speaker?: unknown };
  if (typeof body.identity !== "string" || typeof body.speaker !== "boolean") {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  try {
    if (mediaMode() === "p2p") {
      await p2pSetSpeaker(room.id, body.identity, body.speaker); // sahibin kaydı değişmez
    } else {
      if (body.identity === room.ownerId) return NextResponse.json({ error: "Oda sahibi her zaman konuşmacıdır" }, { status: 400 });
      await setSpeaker(room.code, body.identity, body.speaker);
    }
  } catch {
    return NextResponse.json({ error: "Katılımcı odada değil" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { requireModerator } from "@/lib/room-access";
import { setSpeaker } from "@/lib/livekit";
import { mediaMode, p2pSetSpeaker } from "@/lib/p2p";

/** Sahnede moderatörün birini konuşmacı yapması / dinleyiciye alması. */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/speakers">) {
  const a = await requireModerator((await ctx.params).code);
  if (a.error) return a.error;
  const room = a.room;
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

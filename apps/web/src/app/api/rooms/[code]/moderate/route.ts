import { NextResponse } from "next/server";
import { readJson, requireOwner } from "@/lib/room-access";
import { moderate } from "@/lib/livekit";

/** Oda sahibi: birini görüşmeden çıkar ("kick") veya mikrofonunu kapat ("mute"). */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/moderate">) {
  const a = await requireOwner((await ctx.params).code);
  if (a.error) return a.error;
  const { identity, action } = await readJson<{ identity: string; action: string }>(req);
  if (typeof identity !== "string" || (action !== "kick" && action !== "mute")) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  if (identity === a.room.ownerId) return NextResponse.json({ error: "Kendine uygulayamazsın" }, { status: 400 });
  try {
    await moderate(a.room.code, identity, action);
  } catch {
    return NextResponse.json({ error: "Katılımcı odada değil" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

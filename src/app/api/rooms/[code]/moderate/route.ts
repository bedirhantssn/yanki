import { NextResponse } from "next/server";
import { readJson, requireModerator } from "@/lib/room-access";
import { moderate } from "@/lib/livekit";
import { mediaMode, p2pModerate } from "@/lib/p2p";

/** Moderatör (Evren sahibi ya da "Üyeleri sustur" yetkisi): birini kanaldan at ("kick") ya da mikrofonunu kapat ("mute"). */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/moderate">) {
  const a = await requireModerator((await ctx.params).code);
  if (a.error) return a.error;
  const { identity, action } = await readJson<{ identity: string; action: string }>(req);
  if (typeof identity !== "string" || (action !== "kick" && action !== "mute")) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  try {
    if (mediaMode() === "p2p") {
      // Sunucusuz modda "identity" kişinin oturum (peer) kimliğidir
      const p = await p2pModerate(a.room.id, identity, action === "kick" ? "kick" : "mute", a.room.ownerId);
      if (!p) return NextResponse.json({ error: "Kendine uygulayamazsın" }, { status: 400 });
    } else {
      if (identity === a.room.ownerId) return NextResponse.json({ error: "Kendine uygulayamazsın" }, { status: 400 });
      await moderate(a.room.code, identity, action);
    }
  } catch {
    return NextResponse.json({ error: "Katılımcı odada değil" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getRoomByCode } from "@/lib/rooms";
import { createToken, livekitUrl, type Role } from "@/lib/livekit";
import { createPeer, iceServers, mediaMode } from "@/lib/p2p";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { roomAccess } from "@/lib/spaces";

/**
 * Sesli kanala / DM aramasına katılım anahtarı. Hesap gerekir.
 * Evren kanalına yalnızca üyeler, DM aramasına yalnızca iki taraf girebilir.
 * Görüşmedeki moderatörlük ("owner" rolü): Evren sahibi ya da "Üyeleri sustur" yetkisi olan.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/token">) {
  const { code } = await ctx.params;
  const room = await getRoomByCode(code);
  if (!room) return NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 });
  if (await rateLimited(`join:${clientIp(req)}`, 120, 60)) {
    return NextResponse.json({ error: "Çok fazla deneme yaptın, biraz bekle" }, { status: 429 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const access = await roomAccess(room, session.user.id);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });

  const identity = session.user.id;
  const name = session.user.name;
  const role: Role = access.moderator ? "owner" : room.kind === "stage" ? "listener" : "speaker";
  if (mediaMode() === "p2p") {
    // Sunucusuz görüşme: tarayıcılar birbirine doğrudan bağlanır, bu sunucu yalnızca tanıştırır.
    const p = await createPeer({ roomId: room.id, identity, name, role });
    return NextResponse.json({ mode: "p2p", token: p.token, peerId: p.peerId, cursor: p.cursor, iceServers: iceServers(), identity, name, role });
  }
  const token = await createToken({ roomName: room.code, identity, name, role, guest: false });
  return NextResponse.json({ mode: "livekit", token, url: livekitUrl(), identity, name, role });
}

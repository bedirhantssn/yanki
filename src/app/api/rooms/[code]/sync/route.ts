import { NextResponse } from "next/server";
import { getRoomByCode } from "@/lib/rooms";
import { leavePeer, peerFromToken, syncPeer } from "@/lib/p2p";

/**
 * Sunucusuz görüşmenin nabzı. Tarayıcı birkaç saniyede bir (bağlantı kurulurken daha sık) çağırır.
 * Gövde JSON: { token, after, state, out } — ayrılırken { token, leave: true } (sendBeacon ile de gelebilir).
 */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/sync">) {
  const room = await getRoomByCode((await ctx.params).code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(await req.text()); } catch { /* boş gövde */ }

  const peer = await peerFromToken(body.token, room.id);
  if (!peer) return NextResponse.json({ error: "Bu odanın katılımcısı değilsin", gone: true }, { status: 401 });
  if (peer.kicked) {
    await leavePeer(peer);
    return NextResponse.json({ kicked: true }, { status: 410 });
  }
  if (body.leave) {
    await leavePeer(peer);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json(await syncPeer(peer, body));
}

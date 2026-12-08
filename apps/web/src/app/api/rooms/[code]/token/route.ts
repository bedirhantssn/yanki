import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getJoinRequest, getRoomByCode } from "@/lib/rooms";
import { createToken, livekitUrl, type Role } from "@/lib/livekit";

/**
 * Odaya katılım anahtarı üretir.
 * Hesabı olan kullanıcı kendi kimliğiyle, misafir yalnızca adıyla katılır.
 * Oda kilitliyse sahibi dışındakiler için içeri alınmış bir bekleme isteği (requestId) gerekir.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/token">) {
  const { code } = await ctx.params;
  const room = await getRoomByCode(code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });

  const session = await getSession();
  const body = (await req.json().catch(() => ({}))) as { name?: unknown; requestId?: unknown };
  const isOwner = session?.user.id === room.ownerId;

  let admittedName: string | null = null;
  if (room.locked && !isOwner) {
    const r = typeof body.requestId === "string" ? await getJoinRequest(room.id, body.requestId) : null;
    if (!r || r.status !== "admitted") {
      return NextResponse.json({ error: "Oda kilitli", locked: true }, { status: 423 });
    }
    admittedName = r.name;
  }

  let identity: string;
  let name: string;
  if (session) {
    identity = session.user.id;
    name = session.user.name;
  } else {
    // İçeri alınan misafir, sahibinin gördüğü adla girer (bekleme ekranında yazdığı ad)
    name = admittedName ?? (typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 40) : "");
    if (!name) return NextResponse.json({ error: "Ad gerekli" }, { status: 400 });
    identity = `guest_${randomUUID()}`;
  }

  const role: Role = isOwner ? "owner" : room.kind === "stage" ? "listener" : "speaker";
  const token = await createToken({ roomName: room.code, identity, name, role, guest: !session });
  return NextResponse.json({ token, url: livekitUrl(), identity, role });
}

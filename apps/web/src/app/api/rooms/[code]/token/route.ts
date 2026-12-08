import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getRoomByCode } from "@/lib/rooms";
import { createToken, livekitUrl, type Role } from "@/lib/livekit";

/**
 * Odaya katılım anahtarı üretir.
 * Hesabı olan kullanıcı kendi kimliğiyle, misafir yalnızca adıyla katılır.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/token">) {
  const { code } = await ctx.params;
  const room = await getRoomByCode(code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });

  const session = await getSession();
  const body = (await req.json().catch(() => ({}))) as { name?: unknown };

  let identity: string;
  let name: string;
  if (session) {
    identity = session.user.id;
    name = session.user.name;
  } else {
    name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
    if (!name) return NextResponse.json({ error: "Ad gerekli" }, { status: 400 });
    identity = `guest_${randomUUID()}`;
  }

  const isOwner = session?.user.id === room.ownerId;
  const role: Role = isOwner ? "owner" : room.kind === "stage" ? "listener" : "speaker";

  const token = await createToken({ roomName: room.code, identity, name, role, guest: !session });
  return NextResponse.json({ token, url: livekitUrl(), identity, role });
}

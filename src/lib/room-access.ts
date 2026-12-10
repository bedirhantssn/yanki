import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./session";
import { getRoomByCode, type Room } from "./rooms";
import { roomAccess } from "./spaces";

type Ok = { room: Room; session: NonNullable<Awaited<ReturnType<typeof getSession>>>; error?: undefined };
type Err = { error: NextResponse };

/** Görüşmede moderatörlük gerektiren işlemler (susturma, atma, sahnede söz verme). */
export async function requireModerator(code: string): Promise<Ok | Err> {
  const [room, session] = await Promise.all([getRoomByCode(code), getSession()]);
  if (!room) return { error: NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 }) };
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const a = await roomAccess(room, session.user.id);
  if (!a.ok || !a.moderator) return { error: NextResponse.json({ error: "Bunun için yetkin yok" }, { status: 403 }) };
  return { room, session };
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  return (await req.json().catch(() => ({}))) as Partial<T>;
}

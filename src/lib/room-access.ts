import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./session";
import { getRoomByCode, type Room } from "./rooms";

type Ok = { room: Room; session: NonNullable<Awaited<ReturnType<typeof getSession>>>; error?: undefined };
type Err = { error: NextResponse };

/** Yalnızca oda sahibinin yapabileceği işlemler için. */
export async function requireOwner(code: string): Promise<Ok | Err> {
  const [room, session] = await Promise.all([getRoomByCode(code), getSession()]);
  if (!room) return { error: NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 }) };
  if (!session || session.user.id !== room.ownerId) {
    return { error: NextResponse.json({ error: "Yalnızca oda sahibi yapabilir" }, { status: 403 }) };
  }
  return { room, session };
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  return (await req.json().catch(() => ({}))) as Partial<T>;
}

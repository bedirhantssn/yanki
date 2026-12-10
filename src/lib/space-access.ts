import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./session";
import { getMembership, getSpace, type Space } from "./spaces";

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
type Ok = { session: Session; space: Space; isOwner: boolean; error?: undefined };
type Err = { error: NextResponse };

/** Evren API'leri için: giriş yapmış ve üye olmalı (ownerOnly ise sahibi). */
export async function requireMember(spaceId: string, ownerOnly = false): Promise<Ok | Err> {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const [space, member] = await Promise.all([getSpace(spaceId), getMembership(spaceId, session.user.id)]);
  if (!space || !member) return { error: NextResponse.json({ error: "Evren bulunamadı" }, { status: 404 }) };
  const isOwner = space.ownerId === session.user.id;
  if (ownerOnly && !isOwner) return { error: NextResponse.json({ error: "Yalnızca Evren sahibi yapabilir" }, { status: 403 }) };
  return { session, space, isOwner };
}

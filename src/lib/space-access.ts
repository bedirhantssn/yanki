import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./session";
import { getMembership, getSpace, type Space } from "./spaces";
import { permsOf } from "./roles";
import { has } from "./permissions";

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
type Ok = { session: Session; space: Space; isOwner: boolean; perms: number; top: number; error?: undefined };
type Err = { error: NextResponse };

/**
 * Evren API'leri için: giriş yapmış ve üye olmalı.
 * need: "owner" → yalnızca sahip; bir yetki biti → o yetki (ya da Yönetici) gerekir.
 */
export async function requireMember(spaceId: string, need?: "owner" | number): Promise<Ok | Err> {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const [space, member] = await Promise.all([getSpace(spaceId), getMembership(spaceId, session.user.id)]);
  if (!space || !member) return { error: NextResponse.json({ error: "Evren bulunamadı" }, { status: 404 }) };
  const isOwner = space.ownerId === session.user.id;
  const p = await permsOf(spaceId, session.user.id);
  if (need === "owner" && !isOwner) return { error: NextResponse.json({ error: "Yalnızca Evren sahibi yapabilir" }, { status: 403 }) };
  if (typeof need === "number" && !has(p.perms, need)) return { error: NextResponse.json({ error: "Bunun için yetkin yok" }, { status: 403 }) };
  return { session, space, isOwner, perms: p.perms, top: p.top };
}

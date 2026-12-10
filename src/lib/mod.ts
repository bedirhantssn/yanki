import "server-only";
import { NextResponse } from "next/server";
import { getMembership } from "./spaces";
import { permsOf } from "./roles";

type Actor = { session: { user: { id: string } }; space: { id: string; ownerId: string }; isOwner: boolean; top: number };

/** Hedef üzerinde işlem yapılabilir mi: kendisi değil, sahip değil, rolü senden düşük. */
export async function checkTarget(a: Actor, uid: string, opts: { mustBeMember?: boolean; verb: string }) {
  if (uid === a.session.user.id) return NextResponse.json({ error: `Kendine ${opts.verb}` }, { status: 400 });
  if (uid === a.space.ownerId) return NextResponse.json({ error: "Evren sahibine bu yapılamaz" }, { status: 403 });
  if (opts.mustBeMember && !(await getMembership(a.space.id, uid))) return NextResponse.json({ error: "Üye bulunamadı" }, { status: 404 });
  if (!a.isOwner && (await permsOf(a.space.id, uid)).top >= a.top) return NextResponse.json({ error: "Senden yüksek ya da eşit roldeki birine bunu yapamazsın" }, { status: 403 });
  return null;
}

import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { openDm } from "@/lib/friends";
import { readJson } from "@/lib/room-access";

/** Biriyle DM aç (yoksa oluştur). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const { userId } = await readJson<{ userId: string }>(req);
  if (typeof userId !== "string") return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const r = await openDm(session.user.id, userId);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 403 });
  return NextResponse.json(r);
}

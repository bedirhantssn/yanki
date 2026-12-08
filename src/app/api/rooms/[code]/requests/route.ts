import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { createJoinRequest, getRoomByCode, listPendingRequests } from "@/lib/rooms";
import { readJson, requireOwner } from "@/lib/room-access";

/** Bekleyenler listesi (yalnızca sahibi). */
export async function GET(_req: Request, ctx: RouteContext<"/api/rooms/[code]/requests">) {
  const a = await requireOwner((await ctx.params).code);
  if (a.error) return a.error;
  const pending = await listPendingRequests(a.room.id);
  return NextResponse.json({ locked: a.room.locked, pending: pending.map((p) => ({ id: p.id, name: p.name })) });
}

/** Kilitli odaya katılma isteği gönder ("Katılmak istiyorum"). */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/requests">) {
  const room = await getRoomByCode((await ctx.params).code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  if (!room.locked) return NextResponse.json({ locked: false }, { status: 409 });
  const session = await getSession();
  const body = await readJson<{ name: string }>(req);
  const name = session?.user.name ?? (typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 40) : "");
  if (!name) return NextResponse.json({ error: "Ad gerekli" }, { status: 400 });
  const id = await createJoinRequest(room.id, name, session?.user.id ?? null);
  return NextResponse.json({ id });
}

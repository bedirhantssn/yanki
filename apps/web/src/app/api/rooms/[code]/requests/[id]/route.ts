import { NextResponse } from "next/server";
import { decideJoinRequest, getJoinRequest, getRoomByCode } from "@/lib/rooms";
import { readJson, requireOwner } from "@/lib/room-access";

/** İsteyen kişi durumunu sorar (istek kimliği tahmin edilemez, anahtar gibi davranır). */
export async function GET(_req: Request, ctx: RouteContext<"/api/rooms/[code]/requests/[id]">) {
  const { code, id } = await ctx.params;
  const room = await getRoomByCode(code);
  if (!room) return NextResponse.json({ error: "Oda bulunamadı" }, { status: 404 });
  const r = await getJoinRequest(room.id, id);
  if (!r) return NextResponse.json({ error: "İstek bulunamadı veya süresi doldu" }, { status: 404 });
  return NextResponse.json({ status: r.status, locked: room.locked });
}

/** Sahibi: içeri al / reddet. */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/requests/[id]">) {
  const { code, id } = await ctx.params;
  const a = await requireOwner(code);
  if (a.error) return a.error;
  const { admit } = await readJson<{ admit: boolean }>(req);
  if (typeof admit !== "boolean") return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const ok = await decideJoinRequest(a.room.id, id, admit);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "İstek bulunamadı" }, { status: 404 });
}

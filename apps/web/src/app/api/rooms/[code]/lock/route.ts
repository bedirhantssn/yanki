import { NextResponse } from "next/server";
import { readJson, requireOwner } from "@/lib/room-access";
import { setLocked } from "@/lib/rooms";

/** Odayı kilitle / kilidi aç (yalnızca sahibi). */
export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]/lock">) {
  const a = await requireOwner((await ctx.params).code);
  if (a.error) return a.error;
  const { locked } = await readJson<{ locked: boolean }>(req);
  if (typeof locked !== "boolean") return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  await setLocked(a.room.id, locked);
  return NextResponse.json({ locked });
}

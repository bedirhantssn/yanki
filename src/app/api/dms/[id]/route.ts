import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getDm } from "@/lib/friends";

/** DM bilgisi: karşı taraf ve arama odasının kodu (yalnızca iki tarafa). */
export async function GET(_req: Request, ctx: RouteContext<"/api/dms/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const d = await getDm(session.user.id, (await ctx.params).id);
  if (!d || !d.other) return NextResponse.json({ error: "Sohbet bulunamadı" }, { status: 404 });
  const o = d.other;
  return NextResponse.json({ id: d.id, roomCode: d.roomCode, other: { id: o.id, name: o.name, username: o.username, image: o.image, tag: o.tag } });
}

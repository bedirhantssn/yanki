import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getSpaceByInvite, joinSpace } from "@/lib/spaces";

/** Davet bağlantısıyla Evren'e katıl. */
export async function POST(_req: Request, ctx: RouteContext<"/api/invite/[code]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const s = await getSpaceByInvite((await ctx.params).code);
  if (!s) return NextResponse.json({ error: "Davet geçersiz veya yenilenmiş" }, { status: 404 });
  await joinSpace(s.id, session.user.id);
  return NextResponse.json({ id: s.id });
}

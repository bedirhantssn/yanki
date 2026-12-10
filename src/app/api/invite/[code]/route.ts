import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getMembership, isBanned, joinSpace, resolveInvite } from "@/lib/spaces";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/** Davet bağlantısıyla Evren'e katıl. */
export async function POST(_req: Request, ctx: RouteContext<"/api/invite/[code]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const s = await resolveInvite((await ctx.params).code);
  if (!s) return NextResponse.json({ error: "Davet geçersiz, süresi dolmuş ya da yenilenmiş" }, { status: 404 });
  if (await isBanned(s.id, session.user.id)) return NextResponse.json({ error: "Bu Evren'den yasaklandın" }, { status: 403 });
  if (!(await getMembership(s.id, session.user.id))) {
    await joinSpace(s.id, session.user.id);
    if (s.invite) await db.update(schema.spaceInvite).set({ uses: sql`${schema.spaceInvite.uses} + 1` }).where(eq(schema.spaceInvite.code, s.invite));
  }
  return NextResponse.json({ id: s.id });
}

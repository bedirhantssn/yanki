import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { leaveSpace } from "@/lib/spaces";

/** Evren'den ayrıl (sahibi ayrılamaz; silebilir). */
export async function POST(_req: Request, ctx: RouteContext<"/api/spaces/[id]/leave">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  if (a.isOwner) return NextResponse.json({ error: "Evren sahibi ayrılamaz; istersen Evreni silebilirsin" }, { status: 400 });
  await leaveSpace(a.space.id, a.session.user.id);
  return NextResponse.json({ ok: true });
}

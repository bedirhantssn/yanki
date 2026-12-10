import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { regenerateInvite } from "@/lib/spaces";

/** Davet bağlantısını göster (üyeler) / yenile (sahibi; eski bağlantı çalışmaz olur). */
export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/invite">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json({ code: a.space.inviteCode });
}

export async function POST(_req: Request, ctx: RouteContext<"/api/spaces/[id]/invite">) {
  const a = await requireMember((await ctx.params).id, true);
  if (a.error) return a.error;
  return NextResponse.json({ code: await regenerateInvite(a.space.id) });
}

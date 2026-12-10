import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { spaceState } from "@/lib/spaces";

/** Kanallar, üyeler (çevrimiçi mi) ve ses kanallarındakiler. Arayüz birkaç saniyede bir çağırır. */
export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/state">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json(await spaceState(a.space.id, a.session.user.id));
}

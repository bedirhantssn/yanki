import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { removeAsset } from "@/lib/space-assets";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/emojis/[eid]">) {
  const p = await ctx.params;
  const a = await requireMember(p.id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  return removeAsset("emoji", a.space.id, p.eid);
}

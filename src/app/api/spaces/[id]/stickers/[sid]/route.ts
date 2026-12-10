import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { removeAsset } from "@/lib/space-assets";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/stickers/[sid]">) {
  const p = await ctx.params;
  const a = await requireMember(p.id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  return removeAsset("sticker", a.space.id, p.sid);
}

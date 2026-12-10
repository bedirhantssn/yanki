import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { deleteSpace } from "@/lib/spaces";

/** Evreni sil (yalnızca sahibi): tüm kanallar ve mesajlar gider. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]">) {
  const a = await requireMember((await ctx.params).id, true);
  if (a.error) return a.error;
  await deleteSpace(a.space.id);
  return NextResponse.json({ ok: true });
}

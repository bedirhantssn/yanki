import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { deleteChannel } from "@/lib/spaces";

/** Kanalı sil (yalnızca sahibi): mesajları da gider. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/channels/[cid]">) {
  const { id, cid } = await ctx.params;
  const a = await requireMember(id, true);
  if (a.error) return a.error;
  if (!(await deleteChannel(a.space.id, cid))) return NextResponse.json({ error: "Kanal bulunamadı" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

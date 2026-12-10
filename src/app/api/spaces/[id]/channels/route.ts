import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { createChannel } from "@/lib/spaces";
import { readJson } from "@/lib/room-access";

/** Kanal oluştur (yetki gerekir). */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  const { name, kind, categoryId } = await readJson<{ name: string; kind: string; categoryId: string | null }>(req);
  if (typeof name !== "string" || (kind !== "text" && kind !== "voice" && kind !== "stage")) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  try {
    const id = await createChannel(a.space.id, a.space.ownerId, name, kind, typeof categoryId === "string" ? categoryId : null);
    return NextResponse.json({ id });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Oluşturulamadı" }, { status: 400 });
  }
}

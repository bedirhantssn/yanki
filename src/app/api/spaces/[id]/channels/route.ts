import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { createChannel } from "@/lib/spaces";
import { readJson } from "@/lib/room-access";
import { audit } from "@/lib/audit";
import { KIND_LABEL, type Kind } from "@/lib/channel-kinds";

/** Kanal oluştur (yetki gerekir). */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/channels">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  const { name, kind, categoryId } = await readJson<{ name: string; kind: string; categoryId: string | null }>(req);
  if (typeof name !== "string" || typeof kind !== "string" || !["text", "voice", "stage", "forum", "announcement"].includes(kind)) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }
  try {
    const id = await createChannel(a.space.id, a.space.ownerId, name, kind as Kind, typeof categoryId === "string" ? categoryId : null);
    await audit(a.space.id, a.session.user.id, "channel_create", { id, name }, KIND_LABEL[kind as Kind]);
    return NextResponse.json({ id });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Oluşturulamadı" }, { status: 400 });
  }
}

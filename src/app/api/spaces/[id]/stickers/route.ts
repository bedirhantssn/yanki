import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { rateLimited } from "@/lib/rate-limit";
import { addAsset, listStickers } from "@/lib/space-assets";

/** Evrenin çıkartmaları (üyeler görür; eklemek "Evren'i yönet" ister). */
export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/stickers">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json({ items: await listStickers(a.space.id) });
}

export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/stickers">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  if (await rateLimited(`media:${a.session.user.id}`, 40, 3600)) return NextResponse.json({ error: "Çok sık yükledin, biraz bekle" }, { status: 429 });
  return addAsset("sticker", a.space.id, a.session.user.id, req);
}

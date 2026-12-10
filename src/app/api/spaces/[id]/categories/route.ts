import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { createCategory } from "@/lib/spaces";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";

/** Kategori oluştur ("Kanalları yönet"). */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/categories">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  const { name } = await readJson<{ name: string }>(req);
  try {
    return NextResponse.json({ id: await createCategory(a.space.id, typeof name === "string" ? name : "") });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Oluşturulamadı" }, { status: 400 });
  }
}

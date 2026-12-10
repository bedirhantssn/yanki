import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { deleteCategory } from "@/lib/spaces";
import { PERM } from "@/lib/permissions";

/** Kategoriyi sil ("Kanalları yönet"); içindeki kanallar kategorisiz kalır. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]/categories/[catId]">) {
  const { id, catId } = await ctx.params;
  const a = await requireMember(id, PERM.MANAGE_CHANNELS);
  if (a.error) return a.error;
  if (!(await deleteCategory(a.space.id, catId))) return NextResponse.json({ error: "Kategori bulunamadı" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

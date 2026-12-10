import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { requireMember } from "@/lib/space-access";
import { deleteSpace } from "@/lib/spaces";
import { PERM } from "@/lib/permissions";
import { readJson } from "@/lib/room-access";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";

/** Evreni sil (yetki gerekir): tüm kanallar ve mesajlar gider. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/spaces/[id]">) {
  const a = await requireMember((await ctx.params).id, "owner");
  if (a.error) return a.error;
  await deleteSpace(a.space.id);
  return NextResponse.json({ ok: true });
}

/** Evren adını değiştir ("Evren'i yönet"). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/spaces/[id]">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const { name } = await readJson<{ name: string }>(req);
  const clean = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 50) : "";
  if (!clean) return NextResponse.json({ error: "Evren adı gerekli" }, { status: 400 });
  await db.update(schema.space).set({ name: clean }).where(eq(schema.space.id, a.space.id));
  await audit(a.space.id, a.session.user.id, "space_update", { id: a.space.id, name: clean });
  return NextResponse.json({ ok: true });
}

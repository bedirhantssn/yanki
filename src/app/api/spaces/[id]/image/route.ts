import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { rateLimited } from "@/lib/rate-limit";
import { deleteMedia, readImage, saveMedia } from "@/lib/media";

/** Evren logosu (?tur=logo) ya da afişi (?tur=afis) ("Evren'i yönet"). */
function kind(req: Request) {
  const t = new URL(req.url).searchParams.get("tur");
  return t === "logo" ? "icon" : t === "afis" ? "banner" : null;
}

export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/image">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const k = kind(req);
  if (!k) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  if (await rateLimited(`media:${a.session.user.id}`, 20, 3600)) return NextResponse.json({ error: "Çok sık değiştirdin, biraz bekle" }, { status: 429 });
  const img = await readImage(req, k === "icon" ? 200_000 : 500_000);
  if ("error" in img) return img.error;
  const url = await saveMedia(`${k}-s-${a.space.id}`, img.buf, img.mime);
  await db.update(schema.space).set(k === "icon" ? { iconImage: url } : { bannerImage: url }).where(eq(schema.space.id, a.space.id));
  return NextResponse.json({ image: url });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/spaces/[id]/image">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  const k = kind(req);
  if (!k) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  await deleteMedia(`${k}-s-${a.space.id}`);
  await db.update(schema.space).set(k === "icon" ? { iconImage: null } : { bannerImage: null }).where(eq(schema.space.id, a.space.id));
  return NextResponse.json({ ok: true });
}

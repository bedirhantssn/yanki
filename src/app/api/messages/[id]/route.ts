import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { deleteMessage, editMessage, messageAccess } from "@/lib/messages";
import { audit } from "@/lib/audit";

/** Mesajı düzenle (yalnızca yazan). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  if (!a.mine) return NextResponse.json({ error: "Yalnızca kendi mesajını düzenleyebilirsin" }, { status: 403 });
  const { text } = await readJson<{ text: string }>(req);
  const t = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!t) return NextResponse.json({ error: "Boş mesaj" }, { status: 400 });
  await editMessage(a.msg.id, t);
  return NextResponse.json({ ok: true });
}

/** Mesajı sil (yazan ya da "Mesajları yönet" yetkisi olan). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  if (!a.canDelete) return NextResponse.json({ error: "Bu mesajı silemezsin" }, { status: 403 });
  await deleteMessage(a.msg.id);
  if (!a.mine && a.spaceId) await audit(a.spaceId, session.user.id, "message_delete", { id: a.msg.authorIdentity, name: a.msg.authorName }, a.msg.content.slice(0, 120));
  return NextResponse.json({ ok: true });
}

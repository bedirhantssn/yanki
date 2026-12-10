import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { messageAccess, toggleReaction } from "@/lib/messages";
import { rateLimited } from "@/lib/rate-limit";

/** Tepki ekle / kaldır. Emoji: 1–8 karakterlik tek bir emoji (harf/rakam değil). */
export async function POST(req: Request, ctx: RouteContext<"/api/messages/[id]/reactions">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  const { emoji } = await readJson<{ emoji: string }>(req);
  if (typeof emoji !== "string" || !emoji || emoji.length > 8 || !/\p{Extended_Pictographic}/u.test(emoji) || /[\p{L}\p{N}]/u.test(emoji)) {
    return NextResponse.json({ error: "Geçersiz emoji" }, { status: 400 });
  }
  if (await rateLimited(`react:${session.user.id}`, 30, 10)) return NextResponse.json({ error: "Çok hızlı" }, { status: 429 });
  if (!(await toggleReaction(a.msg.id, session.user.id, emoji))) return NextResponse.json({ error: "Bu mesajda çok fazla tepki var" }, { status: 400 });
  return NextResponse.json({ ok: true });
}

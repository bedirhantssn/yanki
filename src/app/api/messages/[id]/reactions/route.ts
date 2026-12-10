import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { messageAccess, toggleReaction } from "@/lib/messages";
import { rateLimited } from "@/lib/rate-limit";

/** Tepki ekle / kaldır. Emoji: tek bir Unicode emoji (harf/rakam değil) ya da evren emojisi <:ad:kimlik>. */
export async function POST(req: Request, ctx: RouteContext<"/api/messages/[id]/reactions">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const a = await messageAccess((await ctx.params).id, session.user.id);
  if (!a) return NextResponse.json({ error: "Mesaj bulunamadı" }, { status: 404 });
  if (a.timedOut) return NextResponse.json({ error: "Zaman aşımındasın; şu an tepki veremezsin" }, { status: 403 });
  const { emoji } = await readJson<{ emoji: string }>(req);
  const custom = typeof emoji === "string" && /^<a?:[A-Za-z0-9_]{2,32}:[A-Za-z0-9-]{8,40}>$/.test(emoji);
  if (!custom && (typeof emoji !== "string" || !emoji || emoji.length > 32 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(emoji) || /[\p{L}\p{N}]/u.test(emoji.replace(/[\u{E0061}-\u{E007A}]/gu, "")))) {
    return NextResponse.json({ error: "Geçersiz emoji" }, { status: 400 });
  }
  if (await rateLimited(`react:${session.user.id}`, 30, 10)) return NextResponse.json({ error: "Çok hızlı" }, { status: 429 });
  if (!(await toggleReaction(a.msg.id, session.user.id, emoji))) return NextResponse.json({ error: "Bu mesajda çok fazla tepki var" }, { status: 400 });
  return NextResponse.json({ ok: true });
}

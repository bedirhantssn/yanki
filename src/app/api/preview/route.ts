import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";
import { linkPreview } from "@/lib/link-preview";

/** Bağlantı önizlemesi: ?url=… → { preview } (başlık, açıklama, resim, site). */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const url = new URL(req.url).searchParams.get("url") ?? "";
  if (!url || url.length > 1000) return NextResponse.json({ preview: null });
  if (await rateLimited(`preview:${session.user.id}`, 60, 60)) return NextResponse.json({ preview: null });
  return NextResponse.json({ preview: await linkPreview(url) }, { headers: { "cache-control": "private, max-age=3600" } });
}

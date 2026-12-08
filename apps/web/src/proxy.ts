import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Ana sayfa ve odalar herkese açık (misafirler bağlantıyla katılabilir).
// Burada yalnızca giriş yapmış kullanıcıyı giriş/kayıt sayfasından uzaklaştırıyoruz.
export function proxy(req: NextRequest) {
  if (getSessionCookie(req)) {
    const next = req.nextUrl.searchParams.get("next");
    const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    return NextResponse.redirect(new URL(target, req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/giris", "/kayit"] };

import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Tanıtım sayfası ve davet sayfaları herkese açık; uygulama ekranları kendi içinde girişi kontrol eder.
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

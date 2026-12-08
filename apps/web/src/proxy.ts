import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Hızlı (iyimser) yönlendirme: yalnızca çerezin varlığına bakar.
// Asıl doğrulama sayfada sunucu tarafında yapılır.
export function proxy(req: NextRequest) {
  const hasSession = Boolean(getSessionCookie(req));
  const { pathname } = req.nextUrl;
  const authPage = pathname === "/giris" || pathname === "/kayit";

  if (!hasSession && !authPage) return NextResponse.redirect(new URL("/giris", req.url));
  if (hasSession && authPage) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/giris", "/kayit", "/kanal/:path*", "/ayarlar/:path*"],
};

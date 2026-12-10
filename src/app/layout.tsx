import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { lookScript } from "@/lib/look-script";

// Paylaşım kartlarında (og:image) tam adres gerekir. Vercel'de BETTER_AUTH_URL derleme sırasında da okunabilir.
const siteUrl = process.env.BETTER_AUTH_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "TopXCosmun — Bağlantıyla konuş",
  description: "İndirmeden, kurulumsuz: bağlantıyla görüntülü ve sesli görüşme.",
  openGraph: { siteName: "TopXCosmun", locale: "tr_TR", type: "website" },
  appleWebApp: { capable: true, title: "TopXCosmun", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#05060f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // çentikli telefonlarda tam ekran
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      data-theme="dark"
      data-backdrop="nebula"
      suppressHydrationWarning // tema betiği data-theme'i React'tan önce değiştirir
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: lookScript }} />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}

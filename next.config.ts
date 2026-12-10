import path from "node:path";
import type { NextConfig } from "next";

const securityHeaders = [
  // Kamera, mikrofon ve ekran paylaşımı yalnızca kendi sitemizde
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  output: "standalone", // Docker için: .next/standalone/server.js
  // İzleme kökü proje kökü (Docker bağlamıyla aynı)
  outputFileTracingRoot: path.join(__dirname),
  // Paylaşım görseli (opengraph-image) yazı tipini çalışırken okur; sunucu paketine dahil et
  outputFileTracingIncludes: {
    "/opengraph-image": ["./node_modules/geist/dist/fonts/geist-sans/Geist-Bold.ttf", "./node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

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
  // Uygulama apps/web içinde kendi kilit dosyasıyla bağımsız; izleme kökü burası (Docker bağlamıyla aynı)
  outputFileTracingRoot: path.join(__dirname),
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

import type { MetadataRoute } from "next";

/** PWA: telefonda "Ana ekrana ekle" ile uygulama gibi açılır. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Yankı — Bağlantıyla konuş",
    short_name: "Yankı",
    description: "İndirmeden, kurulumsuz görüntülü ve sesli görüşme.",
    lang: "tr",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#0b0e14",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

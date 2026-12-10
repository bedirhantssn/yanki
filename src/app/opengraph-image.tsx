import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Bağlantı WhatsApp/Telegram/X'te paylaşılınca görünen kart (derlemede bir kez üretilir).
export const alt = "TopXCosmun — İndirmeden, bağlantıyla görüntülü görüşme";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (w: string) => readFile(join(process.cwd(), `node_modules/geist/dist/fonts/geist-sans/Geist-${w}.ttf`));

export default async function Image() {
  const [bold, regular] = await Promise.all([font("Bold"), font("Regular")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#0b0e14", color: "#e8ecf4", fontFamily: "Geist", position: "relative" }}>
        <div style={{ position: "absolute", right: -160, top: -220, width: 720, height: 720, borderRadius: 720, background: "linear-gradient(135deg, #4C8DFF, #9B5CFF)", opacity: 0.25, filter: "blur(80px)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <svg width="96" height="96" viewBox="0 0 32 32">
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4c8dff" /><stop offset="1" stopColor="#9b5cff" /></linearGradient></defs>
            <rect width="32" height="32" rx="7" fill="url(#g)" />
            <circle cx="11" cy="16" r="3" fill="#fff" />
            <path d="M16 10.5a7.5 7.5 0 0 1 0 11" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <path d="M20.5 7a12 12 0 0 1 0 18" stroke="#fff" strokeOpacity=".6" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </svg>
          <div style={{ fontSize: 72, fontWeight: 700 }}>TopXCosmun</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 48, fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>
          <span>İndirmeden, kurulumsuz.</span>
          <span style={{ backgroundImage: "linear-gradient(90deg, #4C8DFF, #9B5CFF)", backgroundClip: "text", color: "transparent" }}>Bağlantıyla konuş.</span>
        </div>
        <div style={{ marginTop: 32, fontSize: 32, color: "#8a93a6" }}>Görüntülü görüşmeye katılmak için bağlantıya dokun.</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: bold, weight: 700, style: "normal" },
        { name: "Geist", data: regular, weight: 400, style: "normal" },
      ],
    },
  );
}

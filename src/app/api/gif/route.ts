import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";

type G = { id: string; title: string; images: Record<string, { url?: string; webp?: string; width?: string; height?: string }> };

/** GIF arama (GIPHY). ?q= boşsa popülerler. GIPHY_API_KEY yoksa { enabled: false }. */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const key = process.env.GIPHY_API_KEY;
  if (!key) return NextResponse.json({ enabled: false, gifs: [] });
  if (await rateLimited(`gif:${session.user.id}`, 60, 60)) return NextResponse.json({ error: "Çok hızlı" }, { status: 429 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 50);
  const u = new URL(q ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending");
  u.searchParams.set("api_key", key); u.searchParams.set("limit", "24"); u.searchParams.set("rating", "pg-13");
  if (q) { u.searchParams.set("q", q); u.searchParams.set("lang", "tr"); }
  const r = await fetch(u, { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!r?.ok) return NextResponse.json({ enabled: true, gifs: [], error: "GIF'ler şu an yüklenemedi" });
  const d = (await r.json()) as { data: G[] };
  return NextResponse.json({
    enabled: true,
    gifs: d.data.flatMap((g) => {
      const full = g.images.fixed_height ?? g.images.original;
      const prev = g.images.fixed_width_small ?? full;
      if (!full?.url) return [];
      return [{ id: g.id, title: g.title, url: full.url.split("?")[0], preview: (prev?.webp ?? prev?.url ?? full.url).split("?")[0], w: Number(full.width) || 0, h: Number(full.height) || 0 }];
    }),
  });
}

"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";

type Preview = { title?: string; description?: string; image?: string; site?: string; color?: string };
const cache = new Map<string, Promise<Preview | null>>();
const load = (url: string) => {
  if (!cache.has(url)) cache.set(url, fetch(`/api/preview?url=${encodeURIComponent(url)}`).then((r) => r.json()).then((d) => d.preview ?? null).catch(() => null));
  return cache.get(url)!;
};

/** Mesajdaki bağlantılar (kod ve spoiler hariç, en fazla 3): YouTube oynatıcı ya da önizleme kartı. */
export function LinkEmbeds({ text }: { text: string }) {
  const clean = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, "").replace(/\|\|[\s\S]+?\|\|/g, "").replace(/<https?:\/\/[^>\s]+>/g, "");
  const urls = [...new Set([...clean.matchAll(/https?:\/\/[^\s<>"]+/g)].map((m) => m[0].replace(/[),.!?]+$/, "")))].slice(0, 3);
  if (!urls.length) return null;
  return <div className="mt-1 flex flex-col gap-1.5">{urls.map((u) => (youtubeId(u) ? <YouTube key={u} id={youtubeId(u)!} url={u} /> : <Card key={u} url={u} />))}</div>;
}

function youtubeId(u: string) {
  try {
    const x = new URL(u);
    if (x.hostname === "youtu.be") return /^[\w-]{11}$/.test(x.pathname.slice(1)) ? x.pathname.slice(1) : null;
    if (/(^|\.)youtube\.com$/.test(x.hostname)) {
      const v = x.searchParams.get("v") ?? /^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(x.pathname)?.[1];
      return v && /^[\w-]{11}$/.test(v) ? v : null;
    }
  } catch {}
  return null;
}

/** YouTube: önce kapak resmi, tıklayınca oynatıcı (çerez yok). */
function YouTube({ id, url }: { id: string; url: string }) {
  const [play, setPlay] = useState(false);
  return (
    <div className="w-full max-w-[440px] overflow-hidden rounded-xl border-l-4 border-[#ff0000] bg-surface-2/70 p-3" data-embed="youtube">
      <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-xs text-muted hover:underline">YouTube</a>
      <div className="relative mt-2 aspect-video overflow-hidden rounded-lg bg-black">
        {play ? (
          <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`} title="YouTube videosu" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="h-full w-full" />
        ) : (
          <button type="button" onClick={() => setPlay(true)} aria-label="Videoyu oynat" className="group h-full w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- YouTube kapak resmi */}
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" />
            <span className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-black/70 text-white transition group-hover:scale-110 group-hover:bg-[#ff0000]"><Play size={26} fill="currentColor" /></span>
          </button>
        )}
      </div>
    </div>
  );
}

function Card({ url }: { url: string }) {
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  useEffect(() => { let off = false; load(url).then((d) => { if (!off) setP(d); }); return () => { off = true; }; }, [url]);
  if (!p?.title) return null;
  return (
    <div className="w-full max-w-[440px] rounded-xl border-l-4 bg-surface-2/70 p-3" style={{ borderColor: p.color ?? "#9b5cff" }} data-embed="link">
      {p.site && <p className="text-xs text-muted">{p.site}</p>}
      <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="mt-0.5 block font-semibold text-cyan hover:underline">{p.title}</a>
      {p.description && <p className="mt-1 line-clamp-3 text-sm text-text/80">{p.description}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- sitenin önizleme resmi */}
      {p.image && <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="mt-2 max-h-[220px] w-full rounded-lg object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    </div>
  );
}

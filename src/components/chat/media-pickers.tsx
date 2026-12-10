"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";

type Gif = { id: string; title: string; url: string; preview: string; w: number; h: number };

function useOutside(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down); window.removeEventListener("keydown", key, true); };
  }, [onClose]);
  return box;
}

/** GIF seçici (GIPHY). Seçilen GIF hemen gönderilir. */
export function GifPicker({ onPick, onClose, className = "" }: { onPick: (g: Gif) => void; onClose: () => void; className?: string }) {
  const box = useOutside(onClose);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ enabled: boolean; gifs: Gif[]; error?: string } | null>(null);
  useEffect(() => {
    let off = false;
    const t = setTimeout(() => {
      fetch(`/api/gif?q=${encodeURIComponent(q.trim())}`).then((r) => r.json()).then((d) => { if (!off) setRes(d); }).catch(() => { if (!off) setRes({ enabled: true, gifs: [], error: "Yüklenemedi" }); });
    }, q ? 350 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [q]);
  return (
    <div ref={box} role="dialog" aria-label="GIF seç" className={`z-50 flex h-[420px] w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-[#11142a] shadow-2xl ${className}`}>
      <div className="border-b border-border p-2">
        <label className="flex items-center gap-2 rounded-xl bg-black/30 px-3">
          <Search size={15} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="GIPHY'de ara" aria-label="GIF ara" className="w-full bg-transparent py-2 text-sm outline-none" />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!res ? <div className="flex h-full items-center justify-center text-muted"><Loader2 className="animate-spin" /></div>
          : !res.enabled ? <p className="p-6 text-center text-sm text-muted">GIF araması henüz açılmadı. Yönetici GIPHY anahtarını eklediğinde burada GIF arayabileceksin. Şimdilik GIF dosyasını ataç düğmesiyle gönderebilirsin.</p>
          : !res.gifs.length ? <p className="p-6 text-center text-sm text-muted">{res.error ?? "GIF bulunamadı"}</p>
          : <div className="columns-2 gap-2">{res.gifs.map((g) => (
              <button key={g.id} type="button" onClick={() => onPick(g)} aria-label={g.title || "GIF"} className="mb-2 block w-full overflow-hidden rounded-lg hover:ring-2 hover:ring-primary">
                {/* eslint-disable-next-line @next/next/no-img-element -- GIPHY önizleme */}
                <img src={g.preview} alt={g.title} loading="lazy" className="w-full" />
              </button>
            ))}</div>}
      </div>
      <p className="border-t border-border px-3 py-1.5 text-right text-[10px] text-muted">GIPHY ile</p>
    </div>
  );
}

/** Çıkartma seçici (bu Evren'in çıkartmaları). */
export function StickerPicker({ items, onPick, onClose, className = "" }: { items: { id: string; name: string; url: string }[]; onPick: (s: { id: string; name: string; url: string }) => void; onClose: () => void; className?: string }) {
  const box = useOutside(onClose);
  const [q, setQ] = useState("");
  const shown = items.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div ref={box} role="dialog" aria-label="Çıkartma seç" className={`z-50 flex h-[380px] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-[#11142a] shadow-2xl ${className}`}>
      <div className="border-b border-border p-2">
        <label className="flex items-center gap-2 rounded-xl bg-black/30 px-3">
          <Search size={15} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Çıkartma ara" aria-label="Çıkartma ara" className="w-full bg-transparent py-2 text-sm outline-none" />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!items.length ? <p className="p-6 text-center text-sm text-muted">Bu Evren&apos;de henüz çıkartma yok. Evren ayarları → Çıkartmalar bölümünden eklenebilir.</p>
          : <div className="grid grid-cols-3 gap-2">{shown.map((s) => (
              <button key={s.id} type="button" onClick={() => onPick(s)} aria-label={`Çıkartma: ${s.name}`} title={s.name} className="flex aspect-square items-center justify-center rounded-xl p-1 hover:bg-surface-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- çıkartma */}
                <img src={s.url} alt={s.name} className="max-h-full max-w-full object-contain" />
              </button>
            ))}</div>}
      </div>
    </div>
  );
}

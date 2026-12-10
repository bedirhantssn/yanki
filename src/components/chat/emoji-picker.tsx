"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { CustomEmoji } from "./markdown";

/** Emoji verisi (Unicode CLDR Türkçe adları, public/emoji-tr.json): [emoji, grup, ad, anahtar kelimeler]. */
type Data = { groups: string[]; emojis: [string, number, string, string][] };
let cache: Promise<Data> | null = null;
const load = () => (cache ??= fetch("/emoji-tr.json").then((r) => r.json()));

const RECENT_KEY = "topx:recentEmoji";
const TABS: { g: number | "recent"; icon: string; label: string }[] = [
  { g: "recent", icon: "🕘", label: "Son kullanılanlar" },
  { g: 0, icon: "😀", label: "Yüzler" }, { g: 1, icon: "👋", label: "İnsanlar" }, { g: 3, icon: "🐶", label: "Doğa" },
  { g: 4, icon: "🍕", label: "Yiyecek" }, { g: 5, icon: "✈️", label: "Seyahat" }, { g: 6, icon: "⚽", label: "Etkinlikler" },
  { g: 7, icon: "💡", label: "Nesneler" }, { g: 8, icon: "❤️", label: "Semboller" }, { g: 9, icon: "🏳️", label: "Bayraklar" },
];

export function rememberEmoji(e: string) {
  try {
    const cur: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...cur.filter((x) => x !== e)].slice(0, 32)));
  } catch {}
}

/** Emoji seçici: arama (Türkçe/İngilizce), kategoriler, son kullanılanlar. Esc ya da dışarı tıklama kapatır. */
export function EmojiPicker({ onPick, onClose, className = "", custom = [] }: {
  onPick: (e: string) => void; onClose: () => void; className?: string; custom?: { id: string; name: string; animated: boolean }[];
}) {
  const [data, setData] = useState<Data | null>(null);
  const [q, setQ] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const [recent] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; } });
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { let off = false; load().then((d) => { if (!off) setData(d); }).catch(() => {}); return () => { off = true; }; }, []);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("mousedown", down); window.removeEventListener("keydown", key, true); };
  }, [onClose]);

  const term = q.trim().toLocaleLowerCase("tr");
  const found = useMemo(() => (data && term ? data.emojis.filter((e) => `${e[2]} ${e[3]}`.toLocaleLowerCase("tr").includes(term)).slice(0, 120) : []), [data, term]);
  const names = useMemo(() => new Map(data?.emojis.map((e) => [e[0], e[2]]) ?? []), [data]);
  const pick = (e: string) => { rememberEmoji(e); onPick(e); };
  const code = (c: { id: string; name: string; animated: boolean }) => `<${c.animated ? "a" : ""}:${c.name}:${c.id}>`;
  const customCell = (c: { id: string; name: string; animated: boolean }) => (
    <button key={c.id} type="button" onClick={() => pick(code(c))} onMouseEnter={() => setHover(code(c))} aria-label={`:${c.name}:`} title={`:${c.name}:`}
      className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- evren emojisi */}
      <img src={`/api/media/emoji-${c.id}`} alt="" className="h-7 w-7 object-contain" />
    </button>
  );
  const customFound = term ? custom.filter((c) => c.name.toLowerCase().includes(term)) : [];
  const show = (e: string) => (e.startsWith("<") ? <CustomEmoji code={e} /> : e);
  const cell = (e: string) => (
    <button key={e} type="button" onClick={() => pick(e)} onMouseEnter={() => setHover(e)} aria-label={names.get(e) ?? e} title={names.get(e) ?? e}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl hover:bg-surface-3">{e}</button>
  );

  return (
    <div ref={box} role="dialog" aria-label="Emoji seç" className={`z-50 flex h-[420px] w-[352px] flex-col overflow-hidden rounded-2xl border border-border bg-[#11142a] shadow-2xl ${className}`}
      onClick={(e) => e.stopPropagation()}>
      <div className="border-b border-border p-2">
        <label className="flex items-center gap-2 rounded-xl bg-black/30 px-3">
          <Search size={15} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Emoji ara (ör. ateş, kalp, gül)" aria-label="Emoji ara" className="w-full bg-transparent py-2 text-sm outline-none" />
        </label>
      </div>
      <div className="flex min-h-0 flex-1">
        {!term && (
          <nav className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border py-2">
            {custom.length > 0 && (
              <button type="button" title="Evren emojileri" aria-label="Evren emojileri" onClick={() => scroller.current?.querySelector('[data-group="custom"]')?.scrollIntoView({ block: "start" })}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-primary hover:bg-surface-3">✦</button>
            )}
            {TABS.filter((t) => t.g !== "recent" || recent.length).map((t) => (
              <button key={String(t.g)} type="button" title={t.label} aria-label={t.label}
                onClick={() => scroller.current?.querySelector(`[data-group="${t.g}"]`)?.scrollIntoView({ block: "start" })}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg grayscale hover:bg-surface-3 hover:grayscale-0">{t.icon}</button>
            ))}
          </nav>
        )}
        <div ref={scroller} className="min-w-0 flex-1 overflow-y-auto p-2">
          {!data ? <div className="flex h-full items-center justify-center text-muted"><Loader2 className="animate-spin" /></div>
            : term ? (found.length || customFound.length ? <div className="grid grid-cols-8">{customFound.map(customCell)}{found.map((e) => cell(e[0]))}</div> : <p className="p-4 text-center text-sm text-muted">Emoji bulunamadı</p>)
            : <>
              {custom.length > 0 && (
                <section data-group="custom">
                  <h4 className="sticky top-0 z-[1] bg-[#11142a] px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Evren emojileri</h4>
                  <div className="grid grid-cols-8">{custom.map(customCell)}</div>
                </section>
              )}
              {TABS.filter((t) => t.g !== "recent" || recent.length).map((t) => (
              <section key={String(t.g)} data-group={t.g}>
                <h4 className="sticky top-0 z-[1] bg-[#11142a] px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{t.label}</h4>
                <div className="grid grid-cols-8">{(t.g === "recent" ? recent.filter((e) => !e.startsWith("<") || custom.some((c) => e.includes(c.id))) : data.emojis.filter((e) => e[1] === t.g).map((e) => e[0])).map((e) => (e.startsWith("<") ? customCell(custom.find((c) => e.includes(c.id))!) : cell(e)))}</div>
              </section>
            ))}
            </>}
        </div>
      </div>
      <div className="flex h-11 items-center gap-2 border-t border-border px-3 text-sm">
        {hover ? <><span className="text-2xl">{show(hover)}</span><span className="truncate text-muted">{hover.startsWith("<") ? `:${hover.split(":")[1]}:` : names.get(hover)}</span></> : <span className="text-muted">Bir emoji seç</span>}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Hash, Radio, Search, Volume2, MessagesSquare, Megaphone } from "lucide-react";
import { Avatar } from "../avatar";
import { Portal } from "../portal";
import { SpaceIcon } from "./space-icon";

type Data = {
  spaces: { id: string; name: string; icon: string | null }[];
  channels: { id: string; name: string; kind: "text" | "voice" | "stage" | "forum" | "announcement"; spaceId: string; spaceName: string }[];
  dms: { id: string; userId: string; name: string; image: string | null }[];
  friends: { id: string; name: string; username: string | null; image: string | null }[];
};
type Item = { key: string; group: string; label: string; sub?: string; icon: React.ReactNode; go: () => void | Promise<void> };

/** Hızlı geçiş penceresini açan olay (başka bileşenler de açabilsin). */
export const openSwitcher = () => window.dispatchEvent(new Event("topx:switcher"));

/**
 * "Nereye gitmek istersin?" — Ctrl+K. Evrenler, kanallar, DM'ler ve arkadaşlar arasında arayıp geçiş.
 * Önek: # kanallar, @ kişiler, * Evrenler.
 */
export function QuickSwitcher() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const show = () => {
      setOpen(true); setQ(""); setSel(0);
      fetch("/api/switcher").then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d)).catch(() => {});
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); show(); }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("topx:switcher", show);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("topx:switcher", show); };
  }, []);

  const items = useMemo<Item[]>(() => {
    if (!data) return [];
    const prefix = /^[#@*]/.test(q) ? q[0] : "";
    const term = (prefix ? q.slice(1) : q).trim().toLocaleLowerCase("tr");
    const hit = (...s: (string | null | undefined)[]) => !term || s.some((x) => x?.toLocaleLowerCase("tr").includes(term));
    const out: Item[] = [];
    if (!prefix || prefix === "@") {
      for (const d of data.dms) if (hit(d.name)) out.push({ key: `dm-${d.id}`, group: "Direkt mesajlar", label: d.name, icon: <Avatar name={d.name} seed={d.userId} src={d.image} size={22} />, go: () => router.push(`/me/${d.id}`) });
      for (const f of data.friends) {
        if (data.dms.some((d) => d.userId === f.id) || !hit(f.name, f.username)) continue;
        out.push({
          key: `fr-${f.id}`, group: "Arkadaşlar", label: f.name, sub: f.username ? `@${f.username}` : undefined,
          icon: <Avatar name={f.name} seed={f.id} src={f.image} size={22} />,
          go: async () => {
            const r = await fetch("/api/dms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: f.id }) });
            const d = await r.json().catch(() => ({}));
            if (r.ok) router.push(`/me/${d.id}`);
          },
        });
      }
    }
    if (!prefix || prefix === "#") {
      for (const c of data.channels) if (hit(c.name, c.spaceName)) out.push({
        key: `ch-${c.id}`, group: "Kanallar", label: c.name, sub: c.spaceName,
        icon: c.kind === "text" ? <Hash size={18} /> : c.kind === "forum" ? <MessagesSquare size={18} /> : c.kind === "announcement" ? <Megaphone size={18} /> : c.kind === "stage" ? <Radio size={18} /> : <Volume2 size={18} />,
        go: () => router.push(`/e/${c.spaceId}/${c.id}`),
      });
    }
    if (!prefix || prefix === "*") {
      for (const s of data.spaces) if (hit(s.name)) out.push({ key: `sp-${s.id}`, group: "Evrenler", label: s.name, icon: <SpaceIcon id={s.id} name={s.name} icon={s.icon} size={22} className="overflow-hidden rounded-md" />, go: () => router.push(`/e/${s.id}`) });
    }
    return out.slice(0, 60);
  }, [data, q, router]);

  useEffect(() => { list.current?.querySelector(`[data-index="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);

  if (!open) return null;
  const choose = async (it?: Item) => { if (!it) return; setOpen(false); await it.go(); };
  let lastGroup = "";
  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label="Nereye gitmek istersin?" className="fixed inset-0 z-[90] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
        <div onClick={(e) => e.stopPropagation()} className="glass-card w-full max-w-xl overflow-hidden rounded-3xl p-5">
          <h2 className="mb-3 text-center text-lg font-bold">Evrenleri, kanalları veya DM&apos;leri ara</h2>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-2/60 px-4 focus-within:border-primary">
            <Search size={20} className="text-muted" />
            <input autoFocus value={q} placeholder="Nereye gitmek istersin?" aria-label="Ara"
              onChange={(e) => { setQ(e.target.value); setSel(0); }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "ArrowDown") { e.preventDefault(); setSel((x) => Math.min(x + 1, items.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setSel((x) => Math.max(x - 1, 0)); }
                if (e.key === "Enter") { e.preventDefault(); void choose(items[sel]); }
              }}
              className="w-full bg-transparent py-4 text-lg outline-none placeholder:text-muted" />
          </div>
          <div ref={list} className="mt-3 max-h-[46vh] overflow-y-auto">
            {!data && <p className="p-4 text-center text-sm text-muted">Yükleniyor…</p>}
            {data && !items.length && <p className="p-4 text-center text-sm text-muted">Sonuç yok.</p>}
            {items.map((it, i) => {
              const header = it.group !== lastGroup ? (lastGroup = it.group) : null;
              return (
                <div key={it.key}>
                  {header && <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{header}</div>}
                  <button data-index={i} data-switch={it.label} onMouseMove={() => setSel(i)} onClick={() => void choose(it)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === sel ? "bg-surface-3" : ""}`}>
                    <span className="flex w-6 justify-center text-muted">{it.icon}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                    {it.sub && <span className="truncate text-xs text-muted">{it.sub}</span>}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted">
            <b className="text-success">İpucu:</b> Aramayı daraltmak için başına{" "}
            <kbd className="rounded bg-surface-3 px-1">#</kbd> kanal, <kbd className="rounded bg-surface-3 px-1">@</kbd> kişi, <kbd className="rounded bg-surface-3 px-1">*</kbd> Evren yaz.
            {" "}↑↓ ile seç, Enter ile git.
          </p>
        </div>
      </div>
    </Portal>
  );
}

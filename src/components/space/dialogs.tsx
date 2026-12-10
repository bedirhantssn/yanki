"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { planetStyle } from "@/lib/planet";

export { planetStyle };
import { X } from "lucide-react";
import { Portal } from "../portal";

export function Modal({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <Portal>
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-md" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="glass-card w-full max-w-md rounded-3xl p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
    </Portal>
  );
}

export function CreateSpaceDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Evrenini oluştur" subtitle="Arkadaşların ya da topluluğun için kalıcı bir yer. İçinde yazı ve ses kanalları olur." onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError(null);
          const r = await fetch("/api/spaces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
          const d = await r.json().catch(() => ({}));
          if (r.ok) { onClose(); router.push(`/e/${d.id}`); router.refresh(); }
          else { setBusy(false); setError(d.error ?? "Oluşturulamadı"); }
        }}
      >
        <div className="flex justify-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-[0_0_60px_rgb(155_92_255/0.4)]" style={planetStyle(name || "x")}>
            {(name.trim().slice(0, 2) || "✦").toLocaleUpperCase("tr")}
          </span>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Evren adı</span>
          <input name="space" value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={50} placeholder="ör. Kod Kulübü"
            className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={busy || !name.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Evren oluştur</button>
        </div>
      </form>
    </Modal>
  );
}

/** Davet bağlantısını ya da kodunu yapıştırıp katıl. */
export function JoinSpaceDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const code = value.trim().split(/[/?#]/).filter(Boolean).pop() ?? "";
  return (
    <Modal title="Bir Evren'e katıl" subtitle="Sana gönderilen davet bağlantısını yapıştır." onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (code) { onClose(); router.push(`/davet/${encodeURIComponent(code)}`); } }}>
        <input value={value} onChange={(e) => setValue(e.target.value)} autoFocus placeholder="https://…/davet/Ab3dEf7h" aria-label="Davet bağlantısı"
          className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={!code} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Devam</button>
        </div>
      </form>
    </Modal>
  );
}

"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { Check, Link2 } from "lucide-react";

export function CircleBtn({ children, label, onClick, off, active, disabled }: {
  children: React.ReactNode; label: string; onClick?: () => void; off?: boolean; active?: boolean; disabled?: boolean;
}) {
  return (
    <button
      title={label} aria-label={label} aria-pressed={active ?? (off === undefined ? undefined : !off)} onClick={onClick} disabled={disabled}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        off ? "bg-danger text-white hover:brightness-110" : active ? "brand-gradient text-white" : "bg-surface-3 hover:bg-surface-2"
      }`}
    >
      {children}
    </button>
  );
}

export function PanelBtn({ children, label, onClick, active, badge = 0 }: { children: React.ReactNode; label: string; onClick: () => void; active: boolean; badge?: number }) {
  return (
    <button title={label} aria-label={label} aria-pressed={active} onClick={onClick}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-primary/15 text-primary" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
      {children}
      {badge > 0 && (
        <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </button>
  );
}

export function CopyLink({ link, onCopied }: { link: string; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); onCopied?.(); setTimeout(() => setCopied(false), 1500); }}
      className="mt-3 flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-left text-sm hover:bg-surface-3"
    >
      <span className="min-w-0 flex-1 truncate font-mono text-xs">{link.replace(/^https?:\/\//, "")}</span>
      {copied ? <Check size={16} className="text-success" /> : <Link2 size={16} className="text-primary" />}
    </button>
  );
}

export function useLink(code: string) {
  return useSyncExternalStore(() => () => {}, () => `${window.location.origin}/${code}`, () => `/${code}`);
}

export function useClock() {
  const subscribe = useCallback((cb: () => void) => { const t = setInterval(cb, 10_000); return () => clearInterval(t); }, []);
  return useSyncExternalStore(
    subscribe,
    () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
    () => "",
  );
}

/** Bugünse yalnızca saat, değilse "8 Ara 16:44". */
export const timeOf = (ts: number) => {
  const d = new Date(ts);
  const today = new Date().toDateString() === d.toDateString();
  return d.toLocaleString("tr-TR", today ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

/** Telefon genişliğinde miyiz? (640px altı) */
export function useIsMobile() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(max-width: 639px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );
}

/** Tarayıcı ekran paylaşımını destekliyor mu? (telefon tarayıcılarının çoğu desteklemez) */
export function useCanShareScreen() {
  return useSyncExternalStore(() => () => {}, () => typeof navigator.mediaDevices?.getDisplayMedia === "function", () => true);
}

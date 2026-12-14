"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Loader2, MessageSquare, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "./avatar";
import { Portal } from "./portal";
import { TagBadge } from "./name";
import { ProfileEffect } from "./profile-effect";
import { THEME_RE } from "@/lib/cosmetics";
import { ACTIVITY_TYPES, elapsed, type Activity } from "@/lib/activity";

export type Presence = "online" | "idle" | "dnd" | "invisible" | "offline";
export const presenceLabel: Record<Presence, string> = {
  online: "Çevrimiçi", idle: "Boşta", dnd: "Rahatsız Etmeyin", invisible: "Görünmez", offline: "Çevrimdışı",
};

/** Avatarın köşesindeki durum noktası. */
export function StatusDot({ presence, size = 12, ring = "#11142a" }: { presence: Presence; size?: number; ring?: string }) {
  const style = { width: size, height: size, borderColor: ring };
  if (presence === "idle") {
    // Boşta: hilal ay
    return <span className="block rounded-full border-2 bg-warning" style={{ ...style, maskImage: "radial-gradient(circle at 30% 30%, transparent 35%, #000 36%)" }} aria-label="Boşta" />;
  }
  if (presence === "dnd") {
    return <span className="relative block rounded-full border-2 bg-danger" style={style} aria-label="Rahatsız Etmeyin"><span className="absolute inset-x-[22%] top-1/2 h-[18%] -translate-y-1/2 rounded bg-[#11142a]" /></span>;
  }
  const color = presence === "online" ? "bg-success" : "bg-muted";
  return <span className={`block rounded-full border-2 ${color}`} style={style} aria-label={presenceLabel[presence]} />;
}

export function AvatarWithStatus({ name, seed, src, size, presence, ring, deco }: { name: string; seed: string; src?: string | null; size: number; presence: Presence; ring?: string; deco?: string | null }) {
  return (
    <span className="relative inline-block shrink-0">
      <Avatar name={name} seed={seed} src={src} size={size} deco={deco} />
      <span className="absolute -bottom-0.5 -right-0.5"><StatusDot presence={presence} size={Math.max(10, Math.round(size * 0.32))} ring={ring} /></span>
    </span>
  );
}

export type Profile = {
  id: string; name: string; username: string | null; image?: string | null; tag?: string | null; bannerImage?: string | null; status: Presence; customStatus: string | null;
  bio: string | null; bannerColor: string | null; createdAt: number;
  deco?: string | null; effect?: string | null; nameStyle?: string | null; theme?: string | null; activity?: Activity | null;
  relation?: "self" | "friend" | "incoming" | "outgoing" | "none";
};

/** Profil kartı (ayarlardaki önizleme ve üyeye tıklayınca açılan pencere aynı kartı kullanır). */
export function ProfileCard({ p, actions }: { p: Profile; actions?: React.ReactNode }) {
  const theme = p.theme && THEME_RE.test(p.theme) ? p.theme.split(",") : null;
  const banner = p.bannerImage
    ? { backgroundImage: `url(${p.bannerImage})`, backgroundSize: "cover", backgroundPosition: "center" }
    : p.bannerColor ? { background: `linear-gradient(135deg, ${p.bannerColor}, color-mix(in srgb, ${p.bannerColor} 55%, #05060f))` }
    : undefined;
  return (
    <div className={`relative w-full overflow-hidden rounded-3xl ${theme ? "border-2 border-white/15 shadow-2xl" : "glass-card"}`} data-profile={p.name} data-theme={p.theme ?? undefined}
      style={theme ? { background: `linear-gradient(180deg, ${theme[0]}, ${theme[1]})` } : undefined}>
      <ProfileEffect effect={p.effect} />
      <div className={`${p.bannerImage ? "h-32" : "h-24"} ${banner || theme ? "" : "brand-gradient"}`} style={banner} data-banner={p.bannerImage ? "image" : "color"} />
      <div className={`relative z-[2] flow-root px-5 pb-5 ${theme ? "bg-black/25" : ""}`}>
        <div className="-mt-11 mb-3">
          <span className="inline-block rounded-full border-[6px]" style={{ borderColor: theme ? `color-mix(in srgb, ${theme[0]} 45%, #0b0d1d)` : "#11142a" }}>
            <AvatarWithStatus name={p.name} seed={p.id} src={p.image} size={80} presence={p.status} deco={p.deco ?? null} />
          </span>
        </div>
        {actions && <div className="-mt-12 mb-4 flex justify-end gap-2">{actions}</div>}
        <h3 className="flex items-center text-xl font-bold tracking-tight"><span className={p.nameStyle ? `ns ns-${p.nameStyle}` : ""} data-name-style={p.nameStyle ?? undefined}>{p.name}</span><TagBadge tag={p.tag} /></h3>
        {p.username && <p className="text-sm text-muted">@{p.username}</p>}
        {p.customStatus && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">{p.customStatus}</p>}
        {p.activity && p.status !== "offline" && <ActivityBox a={p.activity} />}
        <div className="mt-4 space-y-3 rounded-2xl bg-black/20 p-4 text-sm">
          {p.bio && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Hakkımda</div>
              <p className="mt-1 whitespace-pre-wrap break-words">{p.bio}</p>
            </div>
          )}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">TopXCosmun üyeliği</div>
            <p className="mt-1">{new Date(p.createdAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bir kişinin profilini sunucudan alıp pencerede gösterir. */
export function ProfileModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(`/api/users/${encodeURIComponent(userId)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (!off) setP(d); }).catch(() => { if (!off) setError(true); });
    return () => { off = true; };
  }, [userId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <Portal>
    <div role="dialog" aria-modal="true" aria-label="Profil" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-md" onClick={onClose}>
      <div className="relative w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} aria-label="Kapat" className="absolute right-3 top-3 z-10 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"><X size={16} /></button>
        {p ? <ProfileCard p={p} actions={<ProfileActions p={p} onChange={(rel) => setP({ ...p, relation: rel })} onClose={onClose} />} /> : (
          <div className="glass-card flex h-60 items-center justify-center rounded-3xl text-muted">
            {error ? "Profil açılamadı" : <Loader2 className="animate-spin" />}
          </div>
        )}
      </div>
    </div>
    </Portal>
  );
}

/** Profil kartındaki düğmeler: arkadaş değilse "Arkadaş ekle", arkadaşsa "Mesaj gönder" (DM'e gider). */
function ProfileActions({ p, onChange, onClose }: { p: Profile; onChange: (r: Profile["relation"]) => void; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!p.relation || p.relation === "self") return null;
  const btn = "flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";
  const message = async () => {
    setBusy(true); setError(null);
    const r = await fetch("/api/dms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: p.id }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { onClose(); router.push(`/me/${d.id}`); } else setError(d.error ?? "Açılamadı");
  };
  const add = async () => {
    setBusy(true); setError(null);
    const r = await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: p.id }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) onChange(d.accepted ? "friend" : "outgoing"); else setError(d.error ?? "Gönderilemedi");
  };
  const accept = async () => {
    setBusy(true);
    const r = await fetch(`/api/friends/${p.id}`, { method: "POST" });
    setBusy(false);
    if (r.ok) onChange("friend");
  };
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {p.relation === "friend" && <button disabled={busy} onClick={message} className={`${btn} brand-gradient text-white`}><MessageSquare size={15} /> Mesaj gönder</button>}
        {p.relation === "none" && <button disabled={busy} onClick={add} className={`${btn} bg-success text-black`}><UserPlus size={15} /> Arkadaş ekle</button>}
        {p.relation === "incoming" && <button disabled={busy} onClick={accept} className={`${btn} bg-success text-black`}><Check size={15} /> İsteği kabul et</button>}
        {p.relation === "outgoing" && <span className={`${btn} border border-border text-muted`}><Clock size={15} /> İstek gönderildi</span>}
        {p.relation !== "friend" && <button disabled={busy} onClick={message} title="Mesaj gönder" aria-label="Mesaj gönder" className={`${btn} border border-border bg-surface-2 px-3`}><MessageSquare size={15} /></button>}
      </div>
      {error && <p role="alert" className="rounded-lg bg-black/60 px-2 py-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Profil kartında "OYNUYOR" kutusu. */
function ActivityBox({ a }: { a: Activity }) {
  const t = ACTIVITY_TYPES.find((x) => x.id === a.type);
  const [now] = useState(() => Date.now());
  if (!t) return null;
  return (
    <div className="mt-3 rounded-2xl bg-black/25 p-3" data-activity-box={a.name}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t.label}</p>
      <div className="mt-2 flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl brand-gradient text-2xl">{t.emoji}</span>
        <span className="min-w-0">
          <b className="block truncate">{a.name}</b>
          {a.details && <span className="block truncate text-sm text-muted">{a.details}</span>}
          <span className="block text-xs text-success">{elapsed(a.since, now)}</span>
        </span>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Headphones, HeadphoneOff, Mic, MicOff, MonitorUp, MonitorX, PhoneOff, Settings, Video, VideoOff, Signal } from "lucide-react";
import { AvatarWithStatus, presenceLabel, type Presence } from "../profile-card";
import { SettingsModal, type SettingsTab } from "../settings/settings-modal";
import type { Me } from "../profile-dialog";
import { toggleDeafen, toggleMute, useVoice } from "@/lib/voice-store";
import { useVoiceHost } from "../app/voice-host";

const STATUSES: { v: Exclude<Presence, "offline">; d: string }[] = [
  { v: "online", d: "" },
  { v: "idle", d: "" },
  { v: "dnd", d: "Bildirimler sessize alınır" },
  { v: "invisible", d: "Çevrimdışı görünürsün, her şeyi kullanmaya devam edersin" },
];

/** Sol alttaki kullanıcı paneli: avatar + durum, mikrofon, sağırlaştır, ayarlar. */
export function UserPanel({ me }: { me: Me }) {
  const voice = useVoice();
  const [status, setStatus] = useState<Presence>("online");
  const [custom, setCustom] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState<SettingsTab | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let off = false;
    fetch("/api/me").then((r) => r.json()).then((d) => { if (!off) { setStatus(d.status ?? "online"); setCustom(d.customStatus ?? null); } }).catch(() => {});
    return () => { off = true; };
  }, [settings]); // ayarlardan dönünce özel durumu yenile
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const changeStatus = async (s: Presence) => {
    setStatus(s); setMenu(false);
    await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: s }) }).catch(() => {});
  };

  const muted = voice.call ? !voice.call.mic : voice.selfMute;
  const btn = "flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-surface-3";
  return (
    <div ref={ref} className="relative flex items-center gap-1 border-t border-border bg-black/20 px-2 py-2">
      <button onClick={() => setMenu(!menu)} aria-label="Durumunu değiştir" aria-expanded={menu} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1 text-left hover:bg-surface-2">
        <AvatarWithStatus name={me.name} seed={me.id} size={34} presence={status} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold leading-tight">{me.name}</span>
          <span className="block truncate text-xs leading-tight text-muted" data-testid="my-status">{custom || presenceLabel[status]}</span>
        </span>
      </button>
      <button onClick={toggleMute} className={`${btn} ${muted ? "text-danger" : "text-muted hover:text-text"}`} aria-label={muted ? "Mikrofonu aç" : "Mikrofonu kapat"} title={muted ? "Mikrofonu aç" : "Sustur"} aria-pressed={muted}>
        {muted ? <MicOff size={18} /> : <Mic size={18} />}
      </button>
      <button onClick={toggleDeafen} className={`${btn} ${voice.deafened ? "text-danger" : "text-muted hover:text-text"}`} aria-label={voice.deafened ? "Sesi aç" : "Sağırlaştır"} title={voice.deafened ? "Sesi aç" : "Sağırlaştır"} aria-pressed={voice.deafened}>
        {voice.deafened ? <HeadphoneOff size={18} /> : <Headphones size={18} />}
      </button>
      <button onClick={() => setSettings("account")} className={`${btn} text-muted hover:text-text`} aria-label="Kullanıcı ayarları" title="Kullanıcı ayarları">
        <Settings size={18} />
      </button>

      {menu && (
        <div className="glass-card absolute bottom-full left-2 right-2 z-40 mb-2 rounded-2xl p-1.5" role="menu">
          {STATUSES.map((s) => (
            <button key={s.v} role="menuitemradio" aria-checked={status === s.v} onClick={() => changeStatus(s.v)}
              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-surface-3 ${status === s.v ? "bg-surface-2" : ""}`}>
              <span className="mt-1"><AvatarDot presence={s.v} /></span>
              <span><span className="block text-sm font-medium">{presenceLabel[s.v]}</span>{s.d && <span className="block text-xs text-muted">{s.d}</span>}</span>
            </button>
          ))}
          <div className="my-1 h-px bg-border" />
          <button onClick={() => { setMenu(false); setSettings("profile"); }} className="w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-3">Özel durum ve profil…</button>
        </div>
      )}
      {settings && <SettingsModal me={me} initialTab={settings} onClose={() => setSettings(null)} />}
    </div>
  );
}

function AvatarDot({ presence }: { presence: Presence }) {
  const cls = presence === "online" ? "bg-success" : presence === "idle" ? "bg-warning" : presence === "dnd" ? "bg-danger" : "bg-muted";
  return <span className={`block h-2.5 w-2.5 rounded-full ${cls}`} />;
}

/** "Ses bağlantısı kuruldu" paneli: süre, kamera, ekran paylaşımı, ayrıl. Bağlı değilken görünmez. */
export function VoicePanel() {
  const host = useVoiceHost();
  const voice = useVoice();
  const c = voice.call;
  const elapsed = useElapsed(c?.since);
  if (!host.voice || !host.connected) return null;
  const small = "flex h-9 flex-1 items-center justify-center rounded-lg bg-surface-3 transition hover:brightness-125";
  return (
    <div className="mx-2 mb-2 rounded-2xl border border-success/25 bg-success/[0.07] p-2.5" data-testid="voice-bar">
      <div className="flex items-center gap-2">
        <Signal size={18} className="shrink-0 text-success" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold text-success">Ses bağlantısı kuruldu</div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <Link href={host.voice.href} className="min-w-0 truncate hover:text-text hover:underline">{host.voice.title} / {host.voice.subtitle}</Link>
            <span className="ml-auto shrink-0 font-mono tabular-nums" aria-label="Görüşme süresi">{elapsed}</span>
          </div>
        </div>
        <button onClick={host.leave} title="Ses kanalından ayrıl" aria-label="Ses kanalından ayrıl" className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-danger/15 hover:text-danger">
          <PhoneOff size={18} />
        </button>
      </div>
      {c && (
        <div className="mt-2 flex gap-1.5">
          <button onClick={c.toggleCam} className={`${small} ${c.cam ? "text-success" : ""}`} aria-label={c.cam ? "Kamerayı kapat" : "Kamerayı aç"} title={c.cam ? "Kamerayı kapat" : "Kamerayı aç"}>
            {c.cam ? <Video size={17} /> : <VideoOff size={17} />}
          </button>
          <button onClick={c.toggleScreen} className={`${small} ${c.screen ? "text-success" : ""}`} aria-label={c.screen ? "Yayını durdur" : "Ekranını paylaş"} title={c.screen ? "Yayını durdur" : "Ekranını paylaş (yayın aç)"}>
            {c.screen ? <MonitorX size={17} /> : <MonitorUp size={17} />}
          </button>
        </div>
      )}
    </div>
  );
}

function useElapsed(since?: number) {
  const now = useSyncExternalStore(
    (cb) => { const t = setInterval(cb, 1000); return () => clearInterval(t); },
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
  if (!since) return "";
  const s = Math.max(0, now - Math.floor(since / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${hh ? `${hh}:` : ""}${String(mm).padStart(hh ? 2 : 1, "0")}:${String(ss).padStart(2, "0")}`;
}

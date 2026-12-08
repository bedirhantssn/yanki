"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, Hand, PhoneOff, MessageSquare, Users, Info,
  Link2, Check, X, Send, Radio, Headphones, AlertTriangle, Settings2,
} from "lucide-react";
import { Logo } from "../logo";
import { Avatar } from "../avatar";
import { ThemeToggle, UserMenu } from "../user-menu";
import type { Me } from "../profile-dialog";
import { VideoTile } from "./video-tile";
import { useAudioLevel, useLocalMedia, type MediaError } from "./use-local-media";

export type MeetingRoom = { code: string; name: string; kind: "meeting" | "stage"; isOwner: boolean; persistent: boolean };
type Phase = "prejoin" | "call" | "left";
type Msg = { id: string; author: string; text: string; time: string; mine: boolean };

const GUEST_KEY = "yanki:guestName";

export function Meeting({ room, me }: { room: MeetingRoom; me: Me | null }) {
  // Sahnede yalnızca oda sahibi konuşmacı olarak başlar; diğerleri dinleyici.
  const listener = room.kind === "stage" && !room.isOwner;
  const media = useLocalMedia({ wantMic: !listener, wantCam: !listener });
  const [phase, setPhase] = useState<Phase>("prejoin");
  const [guestName, setGuestName] = useState("");
  const storedGuest = useSyncExternalStore(() => () => {}, () => localStorage.getItem(GUEST_KEY) ?? "", () => "");
  const name = me?.name ?? (guestName || storedGuest);

  const join = () => {
    if (!me) localStorage.setItem(GUEST_KEY, name.trim());
    setPhase("call");
  };

  if (phase === "left") {
    return <LeftScreen room={room} onRejoin={() => setPhase("prejoin")} />;
  }
  if (phase === "prejoin") {
    return (
      <PreJoin
        room={room} me={me} media={media} listener={listener}
        name={name} setName={setGuestName} onJoin={join}
      />
    );
  }
  return (
    <Call
      room={room} me={me} media={media} name={name.trim()} listener={listener}
      onLeave={() => { media.stopAll(); setPhase("left"); }}
    />
  );
}

/* ───────────────────────── Katılmadan önce ───────────────────────── */

type Media = ReturnType<typeof useLocalMedia>;

function PreJoin({ room, me, media, listener, name, setName, onJoin }: {
  room: MeetingRoom; me: Me | null; media: Media; listener: boolean;
  name: string; setName: (v: string) => void; onJoin: () => void;
}) {
  const level = useAudioLevel(media.stream, media.micOn);
  const [showDevices, setShowDevices] = useState(false);
  const canJoin = name.trim().length > 0;

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <Link href="/" aria-label="Ana sayfa"><Logo /></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <UserMenu me={me} next={`/${room.code}`} />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <div className="relative aspect-video overflow-hidden rounded-3xl bg-surface shadow-2xl">
            <VideoTile stream={media.stream} name={name || "Sen"} seed={me?.id ?? name} camOn={media.camOn} micOn={media.micOn} mirror label={name || "Sen"} />
            {!media.camOn && !media.error && (
              <div className="pointer-events-none absolute inset-x-0 top-6 text-center text-sm text-muted">Kamera kapalı</div>
            )}
            {media.error && <MediaErrorBanner error={media.error} />}
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
              <CircleBtn label={media.micOn ? "Mikrofonu kapat" : "Mikrofonu aç"} off={!media.micOn} disabled={!media.hasAudio} onClick={media.toggleMic}>
                {media.micOn ? <Mic size={20} /> : <MicOff size={20} />}
              </CircleBtn>
              <CircleBtn label={media.camOn ? "Kamerayı kapat" : "Kamerayı aç"} off={!media.camOn} disabled={!media.hasVideo} onClick={media.toggleCam}>
                {media.camOn ? <Video size={20} /> : <VideoOff size={20} />}
              </CircleBtn>
              <CircleBtn label="Cihaz ayarları" onClick={() => setShowDevices(!showDevices)}><Settings2 size={20} /></CircleBtn>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 px-2">
            <Mic size={16} className="text-muted" />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" aria-label="Mikrofon seviyesi">
              <div className="h-full rounded-full brand-gradient transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <span className="w-28 text-right text-xs text-muted">{media.micOn ? (level > 0.05 ? "Sesin geliyor" : "Bir şey söyle…") : "Mikrofon kapalı"}</span>
          </div>

          {showDevices && <DevicePicker media={media} />}
        </section>

        <section className="text-center lg:text-left">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-xs text-muted">
            {room.kind === "stage" ? <Radio size={14} className="text-accent" /> : <Video size={14} className="text-primary" />}
            {room.kind === "stage" ? "Sahne" : "Görüşme"} · <span className="font-mono">{room.code}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{room.name}</h1>
          <p className="mt-2 text-muted">
            {listener
              ? "Dinleyici olarak katılacaksın. Konuşmak istersen içeride söz isteyebilirsin."
              : "Katılmaya hazır mısın? Kamera ve mikrofonunu buradan kontrol et."}
          </p>

          {!me && (
            <label className="mt-6 block text-left">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Adın</span>
              <input
                value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus
                placeholder="Diğerleri seni bu adla görecek"
                onKeyDown={(e) => e.key === "Enter" && canJoin && onJoin()}
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </label>
          )}

          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
            <button
              onClick={onJoin} disabled={!canJoin}
              className="w-full rounded-full brand-gradient px-8 py-3 font-semibold text-white shadow-lg shadow-primary/20 hover:brightness-110 disabled:opacity-50 sm:w-auto"
            >
              {listener ? "Dinlemeye başla" : "Şimdi katıl"}
            </button>
            {!me && (
              <Link href={`/giris?next=/${room.code}`} className="text-sm text-primary hover:underline">
                veya hesabınla katıl
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function DevicePicker({ media }: { media: Media }) {
  const mics = media.devices.filter((d) => d.kind === "audioinput");
  const cams = media.devices.filter((d) => d.kind === "videoinput");
  const current = (kind: "audio" | "video") => media.stream?.getTracks().find((t) => t.kind === kind)?.getSettings().deviceId;
  return (
    <div className="mt-4 grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2">
      <Select label="Mikrofon" value={media.micId ?? current("audio") ?? ""} onChange={media.setMicId} options={mics} />
      <Select label="Kamera" value={media.camId ?? current("video") ?? ""} onChange={media.setCamId} options={cams} />
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: MediaDeviceInfo[] }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-border bg-bg px-3 py-2 outline-none focus:border-primary">
        {options.length === 0 && <option value="">Cihaz bulunamadı</option>}
        {options.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</option>)}
      </select>
    </label>
  );
}

function MediaErrorBanner({ error }: { error: Exclude<MediaError, null> }) {
  const text = {
    denied: "Kamera ve mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden izin verip sayfayı yenile.",
    notfound: "Kamera veya mikrofon bulunamadı. Yine de katılabilirsin.",
    inuse: "Kamera veya mikrofon başka bir uygulama tarafından kullanılıyor.",
    unknown: "Kamera ve mikrofona erişilemedi. Yine de katılabilirsin.",
  }[error];
  return (
    <div role="alert" className="absolute inset-x-4 top-4 flex items-start gap-2 rounded-xl bg-warning/15 p-3 text-sm text-warning backdrop-blur">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {text}
    </div>
  );
}

/* ───────────────────────── Görüşme ───────────────────────── */

type Panel = "chat" | "people" | "info" | null;

function Call({ room, me, media, name, listener, onLeave }: {
  room: MeetingRoom; me: Me | null; media: Media; name: string; listener: boolean; onLeave: () => void;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [hand, setHand] = useState(false);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(!listener);
  const level = useAudioLevel(media.stream, media.micOn);
  const speaking = media.micOn && level > 0.08;
  const link = useLink(room.code);
  const clock = useClock();

  const flash = useCallback((t: string) => { setToast(t); setTimeout(() => setToast(null), 2200); }, []);

  const stopScreen = useCallback(() => {
    setScreen((s) => { s?.getTracks().forEach((t) => t.stop()); return null; });
  }, []);
  const toggleScreen = async () => {
    if (screen) return stopScreen();
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      s.getVideoTracks()[0].addEventListener("ended", stopScreen);
      setScreen(s);
    } catch { /* kullanıcı vazgeçti */ }
  };
  useEffect(() => () => screen?.getTracks().forEach((t) => t.stop()), [screen]);

  // Meet kısayolları: Ctrl/⌘+D mikrofon, Ctrl/⌘+E kamera
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === "d" && media.hasAudio && !listener) { e.preventDefault(); media.toggleMic(); }
      if (e.key.toLowerCase() === "e" && media.hasVideo && !listener) { e.preventDefault(); media.toggleCam(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [media, listener]);

  const openPanel = (p: Panel) => { setPanel(panel === p ? null : p); if (p === "chat") setUnread(0); };
  const send = (text: string) => {
    const d = new Date();
    setMessages((m) => [...m, { id: crypto.randomUUID(), author: name, text, mine: true, time: d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) }]);
    if (panel !== "chat") setUnread((u) => u + 1);
  };

  return (
    <div className="flex h-screen flex-col bg-bg">
      <div className="flex min-h-0 flex-1 gap-3 p-3">
        {/* Sahne / ızgara */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {room.kind === "stage" && (
            <div className="mb-3 flex items-center justify-center gap-2 text-sm text-muted">
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">CANLI</span>
              <Headphones size={14} /> 1 kişi dinliyor
            </div>
          )}
          <div className="relative min-h-0 flex-1">
            {screen ? (
              <div className="flex h-full gap-3">
                <div className="min-w-0 flex-1">
                  <VideoTile stream={screen} name={name} camOn micOn label={`${name} (sunuyor)`} contain />
                </div>
                <div className="hidden w-64 shrink-0 md:block">
                  <div className="aspect-video">
                    <SelfTile media={media} name={name} me={me} speaking={speaking} hand={hand} listener={listener} size="sm" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto flex h-full max-w-5xl items-center">
                <div className="aspect-video w-full max-h-full">
                  <SelfTile media={media} name={name} me={me} speaking={speaking} hand={hand} listener={listener} />
                </div>
              </div>
            )}
          </div>

          {welcome && (
            <div className="absolute right-4 top-4 w-80 rounded-2xl border border-border bg-surface p-5 shadow-2xl">
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold">Görüşmen hazır</h2>
                <button onClick={() => setWelcome(false)} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={16} /></button>
              </div>
              <p className="mt-1 text-sm text-muted">Bu bağlantıyı katılmasını istediğin kişilerle paylaş. İndirme gerekmez.</p>
              <CopyLink link={link} onCopied={() => flash("Bağlantı kopyalandı")} />
            </div>
          )}

          {toast && (
            <div role="status" className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-surface-3 px-4 py-2 text-sm shadow-lg">{toast}</div>
          )}
        </div>

        {/* Yan panel */}
        {panel && (
          <aside className="flex w-80 shrink-0 flex-col overflow-hidden rounded-2xl bg-surface">
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="text-lg font-semibold">{{ chat: "Görüşme içi mesajlar", people: "Kişiler", info: "Görüşme bilgileri" }[panel]}</h2>
              <button onClick={() => setPanel(null)} aria-label="Paneli kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
            </div>
            {panel === "chat" && <ChatPanel messages={messages} onSend={send} />}
            {panel === "people" && <PeoplePanel name={name} me={me} micOn={media.micOn} hand={hand} owner={room.isOwner} listener={listener} />}
            {panel === "info" && (
              <div className="space-y-3 px-5 text-sm">
                <p className="text-muted">Katılma bilgileri</p>
                <p className="break-all font-mono">{link}</p>
                <CopyLink link={link} onCopied={() => flash("Bağlantı kopyalandı")} />
                <p className="text-muted">{room.persistent ? "Kalıcı oda: bu bağlantı her zaman çalışır." : "Tek seferlik görüşme bağlantısı."}</p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Kontrol çubuğu */}
      <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pb-4">
        <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <span className="tabular-nums">{clock}</span>
          <span className="text-muted">|</span>
          <span className="truncate font-medium">{room.name}</span>
        </div>
        <div className="col-start-2 flex items-center gap-2">
          {listener ? (
            <CircleBtn label={hand ? "Sözü geri çek" : "Söz iste"} active={hand} onClick={() => { setHand(!hand); if (!hand) flash("Söz istedin"); }}><Hand size={20} /></CircleBtn>
          ) : (
            <>
              <CircleBtn label={media.micOn ? "Mikrofonu kapat (Ctrl+D)" : "Mikrofonu aç (Ctrl+D)"} off={!media.micOn} disabled={!media.hasAudio} onClick={media.toggleMic}>
                {media.micOn ? <Mic size={20} /> : <MicOff size={20} />}
              </CircleBtn>
              <CircleBtn label={media.camOn ? "Kamerayı kapat (Ctrl+E)" : "Kamerayı aç (Ctrl+E)"} off={!media.camOn} disabled={!media.hasVideo} onClick={media.toggleCam}>
                {media.camOn ? <Video size={20} /> : <VideoOff size={20} />}
              </CircleBtn>
              <CircleBtn label={screen ? "Sunmayı durdur" : "Ekranını paylaş"} active={!!screen} onClick={toggleScreen}>
                {screen ? <MonitorX size={20} /> : <MonitorUp size={20} />}
              </CircleBtn>
              <CircleBtn label={hand ? "Elini indir" : "El kaldır"} active={hand} onClick={() => setHand(!hand)}><Hand size={20} /></CircleBtn>
            </>
          )}
          <button onClick={onLeave} title="Görüşmeden ayrıl" aria-label="Görüşmeden ayrıl" className="flex h-12 w-16 items-center justify-center rounded-full bg-danger text-white hover:brightness-110">
            <PhoneOff size={20} />
          </button>
        </div>
        <div className="flex items-center justify-end gap-1">
          <PanelBtn label="Görüşme bilgileri" active={panel === "info"} onClick={() => openPanel("info")}><Info size={20} /></PanelBtn>
          <PanelBtn label="Kişiler" active={panel === "people"} onClick={() => openPanel("people")}><Users size={20} /></PanelBtn>
          <PanelBtn label="Mesajlar" active={panel === "chat"} onClick={() => openPanel("chat")} badge={unread}><MessageSquare size={20} /></PanelBtn>
        </div>
      </footer>
    </div>
  );
}

function SelfTile({ media, name, me, speaking, hand, listener, size = "lg" }: {
  media: Media; name: string; me: Me | null; speaking: boolean; hand: boolean; listener: boolean; size?: "lg" | "sm";
}) {
  return (
    <VideoTile
      stream={media.stream} name={name} seed={me?.id ?? name}
      camOn={!listener && media.camOn} micOn={!listener && media.micOn}
      speaking={speaking && !listener} hand={hand} mirror size={size}
      label={`${name} (Sen)`}
    />
  );
}

function ChatPanel({ messages, onSend }: { messages: Msg[]; onSend: (t: string) => void }) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto px-5">
        <p className="rounded-xl bg-surface-2 p-3 text-center text-xs text-muted">
          Mesajlar yalnızca görüşmedeki kişilere görünür.
        </p>
        {messages.map((m) => (
          <div key={m.id}>
            <div className="flex items-baseline gap-2 text-sm">
              <span className="font-medium">{m.mine ? "Sen" : m.author}</span>
              <span className="text-xs text-muted">{m.time}</span>
            </div>
            <p className="break-words text-sm">{m.text}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { onSend(draft.trim()); setDraft(""); } }}
        className="m-3 flex items-center gap-2 rounded-full bg-surface-2 px-4 focus-within:ring-2 focus-within:ring-primary/40"
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Mesaj gönder" aria-label="Mesaj" className="flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted" />
        <button disabled={!draft.trim()} aria-label="Gönder" className="text-primary disabled:text-muted"><Send size={18} /></button>
      </form>
    </>
  );
}

function PeoplePanel({ name, me, micOn, hand, owner, listener }: { name: string; me: Me | null; micOn: boolean; hand: boolean; owner: boolean; listener: boolean }) {
  return (
    <div className="space-y-1 px-3">
      <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">Görüşmede · 1</div>
      <div className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2">
        <Avatar name={name} seed={me?.id ?? name} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{name} (Sen)</div>
          <div className="text-xs text-muted">{owner ? "Oda sahibi" : listener ? "Dinleyici" : me ? "Katılımcı" : "Misafir"}</div>
        </div>
        {hand && <Hand size={16} className="text-warning" />}
        {micOn && !listener ? <Mic size={16} className="text-muted" /> : <MicOff size={16} className="text-muted" />}
      </div>
      <p className="px-2 pt-4 text-xs text-muted">Başkaları katıldığında burada görünecek.</p>
    </div>
  );
}

function CopyLink({ link, onCopied }: { link: string; onCopied: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); onCopied(); setTimeout(() => setCopied(false), 1500); }}
      className="mt-3 flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-left text-sm hover:bg-surface-3"
    >
      <span className="min-w-0 flex-1 truncate font-mono text-xs">{link.replace(/^https?:\/\//, "")}</span>
      {copied ? <Check size={16} className="text-success" /> : <Link2 size={16} className="text-primary" />}
    </button>
  );
}

function CircleBtn({ children, label, onClick, off, active, disabled }: {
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

function PanelBtn({ children, label, onClick, active, badge = 0 }: { children: React.ReactNode; label: string; onClick: () => void; active: boolean; badge?: number }) {
  return (
    <button title={label} aria-label={label} aria-pressed={active} onClick={onClick}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-primary/15 text-primary" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
      {children}
      {badge > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-primary" />}
    </button>
  );
}

/* ───────────────────────── Ayrıldıktan sonra ───────────────────────── */

function LeftScreen({ room, onRejoin }: { room: MeetingRoom; onRejoin: () => void }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold">Görüşmeden ayrıldın</h1>
      <p className="text-muted">{room.name}</p>
      <div className="flex gap-3">
        <button onClick={onRejoin} className="rounded-full border border-border px-6 py-2.5 font-medium hover:bg-surface-2">Tekrar katıl</button>
        <Link href="/" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white hover:brightness-110">Ana sayfaya dön</Link>
      </div>
    </div>
  );
}

/* ───────────────────────── yardımcılar ───────────────────────── */

function useLink(code: string) {
  return useSyncExternalStore(() => () => {}, () => `${window.location.origin}/${code}`, () => `/${code}`);
}

function useClock() {
  const subscribe = useCallback((cb: () => void) => { const t = setInterval(cb, 10_000); return () => clearInterval(t); }, []);
  return useSyncExternalStore(
    subscribe,
    () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
    () => "",
  );
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Mic, MicOff, Video, VideoOff, Radio, Headphones, AlertTriangle, Settings2, Loader2, WifiOff, Lock, UserX } from "lucide-react";
import { Logo } from "../logo";
import { ThemeToggle, UserMenu } from "../user-menu";
import type { Me } from "../profile-dialog";
import { VideoTile } from "./video-tile";
import { CircleBtn } from "./ui";
import { useAudioLevel, useLocalMedia, type MediaError } from "./use-local-media";
import { getVoice } from "@/lib/voice-store";
import type { Join, LeaveReason } from "./call";

// Görüşme ekranı yalnızca "Katıl"a basınca yüklenir; ilk sayfa hafif kalır.
const Call = dynamic(() => import("./call").then((m) => m.Call));

export type MeetingRoom = { code: string; name: string; kind: "meeting" | "stage"; isOwner: boolean; persistent: boolean; locked: boolean };
export type Exit = LeaveReason | "denied";
type Phase = { at: "prejoin" } | { at: "waiting"; requestId: string } | { at: "call"; join: Join } | { at: "left"; reason: Exit };

const GUEST_KEY = "topx:guestName";

/**
 * embedded: bir Evren'in ses kanalında, sayfanın içinde (üst başlık yok, ekranı doldurmaz).
 * onExit: gömülü modda görüşme bitince çağrılır (ayrılma ekranını üst bileşen gösterir).
 * onPhase: üst bileşen "katılmadan önce / görüşmede" durumunu bilsin.
 */
export function Meeting({ room, me, embedded = false, autoJoin = false, onExit, onPhase }: {
  room: MeetingRoom; me: Me | null; embedded?: boolean;
  /** Ön ekran olmadan hemen bağlan (Evren ses kanalları; Discord'daki gibi). Kamera kapalı başlar. */
  autoJoin?: boolean;
  onExit?: (reason: Exit) => void; onPhase?: (at: Phase["at"]) => void;
}) {
  // Sahnede yalnızca oda sahibi konuşmacı olarak başlar; diğerleri dinleyici.
  const listener = room.kind === "stage" && !room.isOwner;
  // Alt panelden "susturulmuş" girildiyse mikrofon kapalı başlar
  const media = useLocalMedia({ enabled: !listener && !autoJoin, wantMic: !getVoice().selfMute });
  const [phase, setPhase] = useState<Phase>({ at: "prejoin" });
  const [guestName, setGuestName] = useState<string | null>(null);
  const storedGuest = useSyncExternalStore(() => () => {}, () => localStorage.getItem(GUEST_KEY) ?? "", () => "");
  const name = me?.name ?? guestName ?? storedGuest;
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  /** Anahtar al ve görüşmeye geç. Oda kilitliyse bekleme odasına düş. */
  async function enter(requestId?: string) {
    const res = await fetch(`/api/rooms/${room.code}/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), requestId }),
    });
    const data = await res.json();
    if (res.status === 423 && !requestId) {
      const rq = await fetch(`/api/rooms/${room.code}/requests`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim() }),
      });
      if (rq.status === 409) return enter(); // bu arada kilit açıldı
      const d = await rq.json();
      if (!rq.ok) throw new Error(d.error ?? "Katılınamadı");
      setPhase({ at: "waiting", requestId: d.id });
      return;
    }
    if (!res.ok) throw new Error(data.error ?? "Katılınamadı");
    if (!me) localStorage.setItem(GUEST_KEY, name.trim());
    const v = getVoice();
    const j: Join = autoJoin
      // Doğrudan katılım: cihazlar Ayarlar'daki seçim, mikrofon alt paneldeki susturmaya göre, kamera kapalı
      ? { ...data, mic: !listener && !v.selfMute && !v.deafened, cam: false }
      : {
        ...data,
        mic: !listener && media.micOn && media.hasAudio && !v.deafened,
        cam: !listener && media.camOn && media.hasVideo,
        micId: media.stream?.getAudioTracks()[0]?.getSettings().deviceId,
        camId: media.stream?.getVideoTracks()[0]?.getSettings().deviceId,
      };
    media.stopAll(); // önizleme kamerasını bırak; görüşme kendi parçalarını açacak
    setPhase({ at: "call", join: j });
  }

  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      await enter();
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : "Katılınamadı");
    } finally {
      setJoining(false);
    }
  }

  useEffect(() => { onPhase?.(phase.at); }, [phase.at, onPhase]);

  // Doğrudan katılım: açılır açılmaz bağlan (React geliştirme modundaki çift çalışmaya karşı bir kez)
  const autoStarted = useRef(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const autoEnter = useRef(enter);
  useEffect(() => { autoEnter.current = enter; });
  useEffect(() => {
    if (!autoJoin || autoStarted.current) return;
    autoStarted.current = true;
    autoEnter.current().catch((e) => setAutoError(e instanceof Error ? e.message : "Bağlanılamadı"));
  }, [autoJoin]);
  const leave = (reason: Exit) => (embedded && onExit ? onExit(reason) : setPhase({ at: "left", reason }));

  if (phase.at === "left") {
    return <LeftScreen room={room} reason={phase.reason} onRejoin={() => window.location.reload()} />;
  }
  if (phase.at === "waiting") {
    return (
      <Waiting
        room={room} requestId={phase.requestId}
        onAdmitted={(id) => enter(id).catch((e) => { setJoinError(e instanceof Error ? e.message : "Katılınamadı"); setPhase({ at: "prejoin" }); })}
        onDenied={() => { media.stopAll(); leave("denied"); }}
        onCancel={() => setPhase({ at: "prejoin" })}
      />
    );
  }
  if (phase.at === "call") {
    return (
      <div className={embedded ? "h-full" : "h-screen"}>
        <Call room={room} join={phase.join} onLeave={leave} />
      </div>
    );
  }
  if (autoJoin) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        {autoError ? (
          <>
            <AlertTriangle size={30} className="text-warning" />
            <p className="max-w-sm">{autoError}</p>
            <button onClick={() => { setAutoError(null); enter().catch((e) => setAutoError(e instanceof Error ? e.message : "Bağlanılamadı")); }}
              className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Tekrar dene</button>
          </>
        ) : (
          <><Loader2 size={30} className="animate-spin text-primary" /><p className="text-muted">{room.name} kanalına bağlanılıyor…</p></>
        )}
      </div>
    );
  }
  return (
    <PreJoin
      room={room} me={me} media={media} listener={listener}
      name={name} setName={setGuestName} onJoin={join} joining={joining} error={joinError} embedded={embedded}
    />
  );
}

/* ───────────────────────── Katılmadan önce ───────────────────────── */

type Media = ReturnType<typeof useLocalMedia>;

function PreJoin({ room, me, media, listener, name, setName, onJoin, joining, error, embedded }: {
  room: MeetingRoom; me: Me | null; media: Media; listener: boolean;
  name: string; setName: (v: string) => void; onJoin: () => void; joining: boolean; error: string | null; embedded: boolean;
}) {
  const level = useAudioLevel(media.stream, media.micOn);
  const [showDevices, setShowDevices] = useState(false);
  const canJoin = name.trim().length > 0 && !joining;

  return (
    <div className="flex min-h-full flex-col">
      {!embedded && <header className="flex items-center justify-between px-6 py-4">
        <Link href="/" aria-label="Ana sayfa"><Logo /></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <UserMenu me={me} next={`/${room.code}`} />
        </div>
      </header>}

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 pb-10 lg:grid-cols-[1.4fr_1fr]">
        <section>
          {listener ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-4 rounded-3xl bg-surface p-6 text-center shadow-2xl">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-accent/15 text-accent"><Headphones size={36} /></span>
              <p className="max-w-sm text-muted">Dinleyici olarak katılıyorsun; kamera ve mikrofonun kapalı kalır. Söz verilirse açabilirsin.</p>
            </div>
          ) : (
            <>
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
            </>
          )}
        </section>

        <section className="text-center lg:text-left">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-xs text-muted">
            {room.kind === "stage" ? <Radio size={14} className="text-accent" /> : <Video size={14} className="text-primary" />}
            {room.kind === "stage" ? "Sahne" : "Görüşme"} · <span className="font-mono">{room.code}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{room.name}</h1>
          <p className="mt-2 text-muted">
            {listener ? "Konuşmak istersen içeride söz isteyebilirsin." : "Katılmaya hazır mısın? Kamera ve mikrofonunu buradan kontrol et."}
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

          {error && <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger">{error}</p>}
          {!me && (
            <p className="mt-3 text-left text-xs text-muted">
              Katılarak <Link href="/gizlilik" target="_blank" className="text-primary hover:underline">Gizlilik ve KVKK Aydınlatma Metni</Link>&apos;ni okuduğunu kabul edersin.
            </p>
          )}

          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
            <button
              onClick={onJoin} disabled={!canJoin}
              className="flex w-full items-center justify-center gap-2 rounded-full brand-gradient px-8 py-3 font-semibold text-white shadow-lg shadow-primary/20 hover:brightness-110 disabled:opacity-50 sm:w-auto"
            >
              {joining && <Loader2 size={18} className="animate-spin" />}
              {listener ? "Dinlemeye başla" : "Şimdi katıl"}
            </button>
            {!me && (
              <Link href={`/giris?next=/${room.code}`} className="text-sm text-primary hover:underline">veya hesabınla katıl</Link>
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
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2 outline-none focus:border-primary">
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

/* ───────────────────────── Ayrıldıktan sonra ───────────────────────── */

function LeftScreen({ room, reason, onRejoin }: { room: MeetingRoom; reason: Exit; onRejoin: () => void }) {
  const title = { left: "Görüşmeden ayrıldın", lost: "Bağlantı kesildi", kicked: "Oda sahibi seni görüşmeden çıkardı", denied: "Oda sahibi katılma isteğini reddetti" }[reason];
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      {reason === "lost" && <WifiOff size={36} className="text-warning" />}
      {(reason === "kicked" || reason === "denied") && <UserX size={36} className="text-danger" />}
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted">{room.name}</p>
      <div className="flex gap-3">
        <button onClick={onRejoin} className="rounded-full border border-border px-6 py-2.5 font-medium hover:bg-surface-2">Tekrar katıl</button>
        <Link href="/" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white hover:brightness-110">Ana sayfaya dön</Link>
      </div>
    </div>
  );
}

/* ───────────────────────── Bekleme odası ───────────────────────── */

function Waiting({ room, requestId, onAdmitted, onDenied, onCancel }: {
  room: MeetingRoom; requestId: string; onAdmitted: (id: string) => void; onDenied: () => void; onCancel: () => void;
}) {
  useEffect(() => {
    let done = false;
    const tick = async () => {
      const r = await fetch(`/api/rooms/${room.code}/requests/${requestId}`).catch(() => null);
      if (done || !r) return;
      if (!r.ok) { done = true; onDenied(); return; }
      const d: { status: string; locked: boolean } = await r.json();
      if (d.status === "admitted" || !d.locked) { done = true; onAdmitted(requestId); }
      else if (d.status === "denied") { done = true; onDenied(); }
    };
    const t = setInterval(tick, 2000);
    tick();
    return () => { done = true; clearInterval(t); };
  }, [room.code, requestId, onAdmitted, onDenied]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-warning/15 text-warning"><Lock size={34} /></span>
      <h1 className="text-3xl font-bold">Katılma isteğin gönderildi</h1>
      <p className="max-w-md text-muted">
        <span className="font-medium text-text">{room.name}</span> kilitli. Oda sahibi seni içeri aldığında otomatik olarak katılacaksın.
      </p>
      <Loader2 size={28} className="animate-spin text-primary" />
      <button onClick={onCancel} className="rounded-full border border-border px-6 py-2.5 font-medium hover:bg-surface-2">Vazgeç</button>
    </div>
  );
}

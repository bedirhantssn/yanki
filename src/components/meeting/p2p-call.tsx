"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, Hand, MicOff, WifiOff } from "lucide-react";
import { Avatar } from "../avatar";
import { CallUI, StreamPlaceholder, useToast, type CallModel, type Join, type LeaveReason, type Person, type TileItem } from "./call-ui";
import { Mesh, type RemotePeer } from "./mesh";
import type { MeetingRoom } from "./meeting";
import type { ChatMessage } from "@/lib/chat-types";
import { registerCall, unregisterCall, useVoice } from "@/lib/voice-store";
import { usePrefs } from "@/lib/prefs";
import { playSound } from "@/lib/sound-player";
import { ProfileTrigger } from "../profile-host";
import { takePendingWatch } from "@/lib/watch-intent";

type P2PJoin = Extract<Join, { mode: "p2p" }>;

/** Sunucusuz görüşme: tarayıcılar birbirine doğrudan bağlanır (LiveKit gerekmez). */
export function P2PCall({ room, join, onLeave }: { room: MeetingRoom; join: P2PJoin; onLeave: (reason: LeaveReason) => void }) {
  const [mesh] = useState(() => new Mesh({
    code: room.code, token: join.token, peerId: join.peerId, role: join.role, cursor: join.cursor,
    iceServers: join.iceServers, mic: join.mic, cam: join.cam, micId: join.micId, camId: join.camId,
  }));
  const snap = useSyncExternalStore(mesh.subscribe, mesh.getSnapshot, mesh.getSnapshot);
  const { toast, flash } = useToast();
  const chatSubs = useRef(new Set<(m: ChatMessage) => void>());
  const onLeaveRef = useRef(onLeave);
  const deafRef = useRef(false);
  useEffect(() => { onLeaveRef.current = onLeave; });

  useEffect(() => {
    const off = mesh.onEvent((e) => {
      if (e.type === "chat") chatSubs.current.forEach((cb) => cb(e.message));
      else if (e.type === "sound") {
        if (!deafRef.current) playSound(e.sound);
        flash(`${e.sound.by ?? "Biri"}: ${e.sound.emoji ?? "🔊"} ${e.sound.name}`);
      }
      else if (e.type === "muted") flash("Oda sahibi mikrofonunu kapattı");
      else if (e.type === "error") flash(e.text);
      else onLeaveRef.current(e.type === "kicked" ? "kicked" : "lost");
    });
    void mesh.start();
    return () => { off(); mesh.leaveSoon(); };
  }, [mesh, flash]);

  // Alt paneldeki düğmeler bu görüşmeyi kontrol edebilsin
  useEffect(() => {
    registerCall({
      mic: snap.mic, cam: snap.cam, screen: snap.screen,
      toggleMic: () => void mesh.toggleMic(), toggleCam: () => void mesh.toggleCam(), toggleScreen: () => void mesh.toggleScreen(),
      leave: () => { mesh.leave(); onLeaveRef.current("left"); },
    });
  }, [mesh, snap.mic, snap.cam, snap.screen]);
  useEffect(() => () => unregisterCall(), []);
  const { deafened } = useVoice();
  useEffect(() => { deafRef.current = deafened; }, [deafened]);
  // Kanal listesindeki CANLI rozeti: o kişinin yayınını izle (katılırken istendiyse yayın görününce)
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const p = mesh.getSnapshot().peers.find((x) => x.identity === id && x.state.screen);
      if (p) { mesh.watch(p.id, true); takePendingWatch(id); }
    };
    window.addEventListener("topx:watch", on);
    return () => window.removeEventListener("topx:watch", on);
  }, [mesh]);
  useEffect(() => {
    for (const p of snap.peers) if (p.state.screen && takePendingWatch(p.identity)) mesh.watch(p.id, true);
  }, [snap.peers, mesh]);
  const { speakerId } = usePrefs();

  const subscribeChat = useCallback((cb: (m: ChatMessage) => void) => {
    chatSubs.current.add(cb);
    return () => { chatSubs.current.delete(cb); };
  }, []);

  const me: Person = useMemo(() => ({
    id: join.peerId, name: join.name, seed: join.identity.startsWith("guest_") ? join.name : join.identity,
    guest: join.identity.startsWith("guest_"), isLocal: true, role: snap.role, hand: snap.hand, mic: snap.mic,
  }), [join, snap.role, snap.hand, snap.mic]);
  const people: Person[] = useMemo(() => [me, ...snap.peers.map(toPerson)], [me, snap.peers]);

  // Kutucuklar ve ses elemanları için akışlar
  const streams = new Map<string, { stream: MediaStream | null; cam: boolean; mirror: boolean; failed?: boolean }>();
  const cameraTiles: TileItem[] = [];
  const screenTiles: TileItem[] = [];
  cameraTiles.push({ key: `${me.id}:cam`, person: me, screen: false, speaking: snap.localSpeaking });
  streams.set(`${me.id}:cam`, { stream: snap.localCam, cam: snap.cam, mirror: true });
  if (snap.localScreen) {
    screenTiles.push({ key: `${me.id}:screen`, person: me, screen: true, speaking: false, watched: true });
    streams.set(`${me.id}:screen`, { stream: snap.localScreen, cam: true, mirror: false });
  }
  for (const p of snap.peers) {
    const person = toPerson(p);
    cameraTiles.push({ key: `${p.id}:cam`, person, screen: false, speaking: p.speaking });
    streams.set(`${p.id}:cam`, { stream: p.camStream, cam: !!p.state.cam, mirror: false, failed: p.link === "failed" });
    // Yayın: izliyorsam görüntüsü gelir; izlemiyorsam yalnızca "Yayını izle" kutucuğu
    if (p.state.screen) {
      const watched = snap.watching.includes(p.id);
      screenTiles.push({ key: `${p.id}:screen`, person, screen: true, speaking: false, watched });
      streams.set(`${p.id}:screen`, { stream: watched ? p.screenStream : null, cam: true, mirror: false });
    }
  }

  const model: CallModel = {
    status: snap.status,
    token: join.token,
    myIdentity: join.identity,
    canSpeak: snap.role !== "listener",
    mic: snap.mic, cam: snap.cam, screen: snap.screen, hand: snap.hand,
    people, cameraTiles, screenTiles,
    renderTile: (t, size) => {
      if (t.screen && !t.watched) return <StreamPlaceholder name={t.person.name} onWatch={() => mesh.watch(t.person.id, true)} />;
      const s = streams.get(t.key);
      return <StreamTile item={t} stream={s?.stream ?? null} camOn={!!s?.cam} mirror={!!s?.mirror} failed={!!s?.failed} size={size} />;
    },
    toggleMic: () => void mesh.toggleMic(),
    toggleCam: () => void mesh.toggleCam(),
    toggleScreen: () => void mesh.toggleScreen(),
    setHand: (v) => mesh.setHand(v),
    watchScreen: (id, on) => mesh.watch(id, on),
    leave: () => { mesh.leave(); onLeave("left"); },
    subscribeChat,
    myViewers: snap.screen ? snap.peers.filter((p) => p.state.watching?.includes(join.peerId)).map((p) => p.name) : [],
    soundboard: {
      list: () => fetch(`/api/rooms/${room.code}/sounds?token=${encodeURIComponent(join.token)}`).then((r) => r.json()),
      play: async (sound) => {
        const r = await fetch(`/api/rooms/${room.code}/sounds`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: join.token, sound }) });
        return r.ok ? null : ((await r.json().catch(() => ({}))).error ?? "Çalınamadı");
      },
    },
  };

  // Doğrudan bağlantıda herkes herkese ayrı görüntü gönderir; kalabalıkta uyar
  const crowded = snap.peers.filter((p) => p.link !== "none").length >= CROWDED;
  const [crowdClosed, setCrowdClosed] = useState(false);

  return (
    <div className="relative h-full">
      {crowded && !crowdClosed && (
        <div role="status" className="absolute bottom-24 left-1/2 z-30 flex w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 items-start gap-2 rounded-2xl border border-warning/40 bg-surface p-3 text-sm shadow-2xl">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
          <p className="flex-1">Odada çok kişi var. Görüntü takılırsa kameranı kapatmak sesi rahatlatır.</p>
          <button onClick={() => setCrowdClosed(true)} className="text-xs text-muted hover:text-text">Tamam</button>
        </div>
      )}
      <CallUI room={room} role={join.role} model={model} toast={toast} flash={flash} />
      {/* Karşı tarafların sesi (görüntü kutucukları sessiz; ses buradan çalar) */}
      {snap.peers.map((p) => <RemoteAudio key={p.id} stream={p.camStream} muted={deafened} sinkId={speakerId} />)}
      {snap.peers.filter((p) => p.screenStream?.getAudioTracks().length).map((p) => <RemoteAudio key={`${p.id}:screen`} stream={p.screenStream} muted={deafened} sinkId={speakerId} />)}
    </div>
  );
}

const CROWDED = 6;

function toPerson(p: RemotePeer): Person {
  const guest = p.identity.startsWith("guest_");
  return { id: p.id, name: p.name, seed: guest ? p.name : p.identity, guest, isLocal: false, role: p.role, hand: !!p.state.hand, mic: !!p.state.mic };
}

function RemoteAudio({ stream, muted, sinkId }: { stream: MediaStream | null; muted: boolean; sinkId?: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  // Seçilen hoparlör (destekleyen tarayıcılarda)
  useEffect(() => {
    const el = ref.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (el?.setSinkId && sinkId) void el.setSinkId(sinkId).catch(() => {});
  }, [sinkId]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) void el.play().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay muted={muted} />;
}

/** Kutucuk: görüntü varsa görüntü, yoksa baş harfler; konuşurken ışıltı halkası. */
function StreamTile({ item, stream, camOn, mirror, failed, size }: {
  item: TileItem; stream: MediaStream | null; camOn: boolean; mirror: boolean; failed: boolean; size: "lg" | "sm";
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const { person: p, screen, speaking } = item;
  // İlk kare gelene kadar baş harfleri göster (yoksa kutucuk bir an beyaz/siyah kalır)
  const [frame, setFrame] = useState(false);
  const hasVideo = camOn && frame && !!stream?.getVideoTracks().some((t) => t.readyState === "live");
  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) el.srcObject = stream;
  }, [stream]);
  const name = p.name || "Katılımcı";
  const label = screen ? `${name} sunuyor` : p.isLocal ? `${name} (Sen)` : name;

  return (
    <div
      data-participant={p.id}
      data-speaking={speaking && !screen ? "true" : undefined}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface-2 ${speaking && !screen ? "speaking" : ""}`}
    >
      <video
        ref={ref} autoPlay playsInline muted
        onLoadedData={() => setFrame(true)} onResize={() => setFrame(true)} onEmptied={() => setFrame(false)}
        className={`absolute inset-0 h-full w-full ${screen ? "bg-black object-contain" : "object-cover"} ${mirror ? "-scale-x-100" : ""} ${hasVideo ? "" : "invisible"}`}
      />
      {!hasVideo && <Avatar name={name} seed={p.seed} size={size === "lg" ? 88 : 44} />}
      <div className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-xs text-white backdrop-blur">
        {!screen && !p.mic && <MicOff size={12} className="shrink-0 text-danger" aria-label="Mikrofonu kapalı" />}
        {!p.guest && !screen ? <ProfileTrigger id={p.seed} className="truncate hover:underline">{label}</ProfileTrigger> : <span className="truncate">{label}</span>}
      </div>
      {failed && !screen && (
        <div data-link="failed" className="absolute inset-x-2 top-2 flex items-center justify-center gap-1.5 rounded-lg bg-black/70 px-2 py-1.5 text-center text-xs text-white">
          <WifiOff size={12} className="shrink-0 text-warning" /> Bağlantı kurulamadı (ağınız doğrudan bağlantıya izin vermiyor olabilir)
        </div>
      )}
      {p.hand && !screen && !failed && (
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-warning px-2 py-1 text-xs font-medium text-black">
          <Hand size={12} /> Söz istiyor
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  LiveKitRoom, RoomAudioRenderer, useConnectionState, useDataChannel, useLocalParticipant, useLocalParticipantPermissions,
  useParticipantAttributes, useParticipants, useRoomContext, useTracks, type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent, Track, type Participant } from "livekit-client";
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, Hand, PhoneOff, MessageSquare, Users, Info, X, Send,
  Headphones, Loader2, ChevronLeft, ChevronRight, ArrowUpCircle, ArrowDownCircle, WifiOff,
} from "lucide-react";
import { Avatar } from "../avatar";
import { ParticipantTile } from "./participant-tile";
import { CircleBtn, CopyLink, PanelBtn, timeOf, useClock, useLink } from "./ui";
import type { MeetingRoom } from "./meeting";
import { CHAT_TOPIC, type ChatMessage } from "@/lib/chat-types";

export type Join = {
  token: string; url: string; identity: string; role: "owner" | "speaker" | "listener";
  mic: boolean; cam: boolean; micId?: string; camId?: string;
};

export function Call({ room, join, onLeave }: { room: MeetingRoom; join: Join; onLeave: (reason: "left" | "lost") => void }) {
  const left = useRef(false);
  return (
    <LiveKitRoom
      serverUrl={join.url}
      token={join.token}
      connect
      audio={join.mic ? { deviceId: join.micId, echoCancellation: true, noiseSuppression: true } : false}
      video={join.cam ? { deviceId: join.camId, resolution: { width: 1280, height: 720 } } : false}
      // adaptiveStream: ekranda görünmeyen/küçük kutucukların görüntüsü alınmaz veya düşük çözünürlükte alınır
      // dynacast: kimsenin izlemediği katmanlar gönderilmez. Kalabalık odaların anahtarı bu ikisi.
      options={{ adaptiveStream: true, dynacast: true, publishDefaults: { simulcast: true } }}
      onDisconnected={() => onLeave(left.current ? "left" : "lost")}
      className="h-screen"
    >
      <CallUI room={room} join={join} onLeaveClick={() => { left.current = true; }} />
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}

type Panel = "chat" | "people" | "info" | null;
const PAGE = 16;

const roleOf = (p: Participant): "owner" | "speaker" | "listener" => {
  try { return JSON.parse(p.metadata || "{}").role ?? "speaker"; } catch { return "speaker"; }
};

function CallUI({ room, join, onLeaveClick }: { room: MeetingRoom; join: Join; onLeaveClick: () => void }) {
  const lkRoom = useRoomContext();
  const state = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const perms = useLocalParticipantPermissions();
  const canSpeak = !!perms?.canPublish;
  const participants = useParticipants();
  const { attributes } = useParticipantAttributes({ participant: localParticipant });
  const hand = attributes?.hand === "1";
  const chat = useRoomChat(room.code, join.token);

  const [panel, setPanel] = useState<Panel>(null);
  const [page, setPage] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [welcomeClosed, setWelcomeClosed] = useState(false);
  const link = useLink(room.code);
  const clock = useClock();
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = (t: string) => { setToast(t); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(null), 2500); };

  // Giriş/çıkış bildirimleri
  useEffect(() => {
    const onJoin = (p: Participant) => flash(`${p.name || "Biri"} katıldı`);
    const onLeft = (p: Participant) => flash(`${p.name || "Biri"} ayrıldı`);
    lkRoom.on(RoomEvent.ParticipantConnected, onJoin).on(RoomEvent.ParticipantDisconnected, onLeft);
    return () => { lkRoom.off(RoomEvent.ParticipantConnected, onJoin).off(RoomEvent.ParticipantDisconnected, onLeft); };
  }, [lkRoom]);

  // Sahnede söz verilince / geri alınınca (oda sahibi izinleri değiştirdiğinde)
  useEffect(() => {
    const onPerm = (_prev: unknown, p: Participant) => {
      if (!p.isLocal) return;
      if (p.permissions?.canPublish) {
        flash("Söz verildi: artık konuşabilirsin");
        localParticipant.setAttributes({ hand: "" });
      } else {
        flash("Dinleyicilere alındın");
      }
    };
    lkRoom.on(RoomEvent.ParticipantPermissionsChanged, onPerm);
    return () => { lkRoom.off(RoomEvent.ParticipantPermissionsChanged, onPerm); };
  }, [lkRoom, localParticipant]);

  const toggleHand = () => localParticipant.setAttributes({ hand: hand ? "" : "1" });
  const toggleMic = () => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => flash("Mikrofona erişilemedi"));
  const toggleCam = () => localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => flash("Kameraya erişilemedi"));
  const toggleScreen = () => localParticipant.setScreenShareEnabled(!isScreenShareEnabled, { audio: true }).catch(() => {});

  // Meet kısayolları
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !canSpeak) return;
      const k = e.key.toLowerCase();
      if (k === "d") { e.preventDefault(); toggleMic(); }
      if (k === "e") { e.preventDefault(); toggleCam(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Görüntüler: sahnede yalnızca konuşmacılar kutucuk alır, dinleyiciler sayılır.
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const screenTracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
  // Karşı tarafın izinleri istemciye gelmez; rolü sunucunun yazdığı metadata'dan okuruz
  // (söz verilince /speakers metadata'yı da günceller).
  const isSpeakerP = (p: Participant) => (p.isLocal ? canSpeak : roleOf(p) !== "listener");
  const tiles = useMemo(() => {
    const list = room.kind === "stage" ? cameraTracks.filter((t) => isSpeakerP(t.participant)) : cameraTracks;
    // Konuşanlar ve kendin öne
    return [...list].sort((a, b) =>
      Number(b.participant.isSpeaking) - Number(a.participant.isSpeaking) || Number(b.participant.isLocal) - Number(a.participant.isLocal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraTracks, room.kind, canSpeak]);
  const listeners = room.kind === "stage" ? participants.filter((p) => !isSpeakerP(p)).length : 0;

  const pages = Math.max(1, Math.ceil(tiles.length / PAGE));
  const curPage = Math.min(page, pages - 1);
  const visible = tiles.slice(curPage * PAGE, curPage * PAGE + PAGE);

  const unread = panel === "chat" ? 0 : chat.messages.filter((m) => m.identity !== localParticipant.identity && m.ts > chat.seenTs).length;
  // Sohbet paneli açılırken ve kapanırken "okundu" işaretini güncelle
  const changePanel = (next: Panel) => {
    if (panel === "chat" || next === "chat") chat.markSeen();
    setPanel(next);
  };
  const openPanel = (p: Panel) => changePanel(panel === p ? null : p);

  const alone = participants.length === 1;
  const showWelcome = !welcomeClosed && alone && join.role !== "listener";

  const leave = async () => { onLeaveClick(); await lkRoom.disconnect(); };

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex min-h-0 flex-1 gap-3 p-3">
        <div className="relative flex min-w-0 flex-1 flex-col">
          {room.kind === "stage" && (
            <div className="mb-3 flex items-center justify-center gap-2 text-sm text-muted">
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">CANLI</span>
              <Headphones size={14} /> <span data-testid="listener-count">{listeners.toLocaleString("tr-TR")}</span> kişi dinliyor
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            {screenTracks.length > 0 ? (
              <div className="flex h-full gap-3">
                <div className="min-w-0 flex-1"><ParticipantTile trackRef={screenTracks[0]} /></div>
                <div className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto md:flex">
                  {visible.map((t) => (
                    <div key={key(t)} className="aspect-video shrink-0"><ParticipantTile trackRef={t} size="sm" /></div>
                  ))}
                </div>
              </div>
            ) : visible.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
                <Headphones size={40} />
                <p>Henüz konuşan yok. Konuşmacılar sahneye çıkınca burada görünecek.</p>
              </div>
            ) : (
              <Grid tiles={visible} />
            )}
            {pages > 1 && !screenTracks.length && (
              <>
                <PageBtn side="left" disabled={curPage === 0} onClick={() => setPage(curPage - 1)} />
                <PageBtn side="right" disabled={curPage >= pages - 1} onClick={() => setPage(curPage + 1)} />
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-surface px-3 py-1 text-xs text-muted">{curPage + 1} / {pages}</div>
              </>
            )}
          </div>

          {showWelcome && (
            <div className="absolute right-4 top-4 w-80 rounded-2xl border border-border bg-surface p-5 shadow-2xl">
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold">Görüşmen hazır</h2>
                <button onClick={() => setWelcomeClosed(true)} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={16} /></button>
              </div>
              <p className="mt-1 text-sm text-muted">Bu bağlantıyı katılmasını istediğin kişilerle paylaş. İndirme gerekmez.</p>
              <CopyLink link={link} onCopied={() => flash("Bağlantı kopyalandı")} />
            </div>
          )}

          {state !== ConnectionState.Connected && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-bg/80 backdrop-blur">
              {state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting
                ? <><WifiOff size={28} className="text-warning" /><p>Bağlantı koptu, yeniden bağlanılıyor…</p></>
                : <><Loader2 size={28} className="animate-spin text-primary" /><p>Bağlanılıyor…</p></>}
            </div>
          )}

          {toast && (
            <div role="status" className="absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full bg-surface-3 px-4 py-2 text-sm shadow-lg">{toast}</div>
          )}
        </div>

        {panel && (
          <aside className="flex w-80 shrink-0 flex-col overflow-hidden rounded-2xl bg-surface">
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="text-lg font-semibold">{{ chat: "Görüşme içi mesajlar", people: "Kişiler", info: "Görüşme bilgileri" }[panel]}</h2>
              <button onClick={() => changePanel(null)} aria-label="Paneli kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
            </div>
            {panel === "chat" && (
              <ChatPanel
                messages={chat.messages.map((m) => ({
                  id: m.id, text: m.text, time: timeOf(m.ts), mine: m.identity === localParticipant.identity, author: m.name,
                }))}
                persistent={room.persistent}
                loading={chat.loading}
                more={chat.more}
                onLoadMore={chat.loadMore}
                onSend={async (t) => { const err = await chat.send(t); if (err) flash(err); return !err; }}
              />
            )}
            {panel === "people" && (
              <PeoplePanel
                participants={participants} stage={room.kind === "stage"} amOwner={join.role === "owner"}
                isSpeaker={isSpeakerP}
                onSetSpeaker={async (p, speaker) => {
                  const r = await fetch(`/api/rooms/${room.code}/speakers`, {
                    method: "POST", headers: { "content-type": "application/json" },
                    body: JSON.stringify({ identity: p.identity, speaker }),
                  });
                  flash(r.ok ? (speaker ? `${p.name} artık konuşmacı` : `${p.name} dinleyicilere alındı`) : "Yapılamadı");
                }}
              />
            )}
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

      <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pb-4">
        <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <span className="tabular-nums">{clock}</span>
          <span className="text-muted">|</span>
          <span className="truncate font-medium">{room.name}</span>
        </div>
        <div className="col-start-2 flex items-center gap-2">
          {canSpeak && (
            <>
              <CircleBtn label={isMicrophoneEnabled ? "Mikrofonu kapat (Ctrl+D)" : "Mikrofonu aç (Ctrl+D)"} off={!isMicrophoneEnabled} onClick={toggleMic}>
                {isMicrophoneEnabled ? <Mic size={20} /> : <MicOff size={20} />}
              </CircleBtn>
              <CircleBtn label={isCameraEnabled ? "Kamerayı kapat (Ctrl+E)" : "Kamerayı aç (Ctrl+E)"} off={!isCameraEnabled} onClick={toggleCam}>
                {isCameraEnabled ? <Video size={20} /> : <VideoOff size={20} />}
              </CircleBtn>
              <CircleBtn label={isScreenShareEnabled ? "Sunmayı durdur" : "Ekranını paylaş"} active={isScreenShareEnabled} onClick={toggleScreen}>
                {isScreenShareEnabled ? <MonitorX size={20} /> : <MonitorUp size={20} />}
              </CircleBtn>
            </>
          )}
          <CircleBtn
            label={canSpeak ? (hand ? "Elini indir" : "El kaldır") : (hand ? "Sözü geri çek" : "Söz iste")}
            active={hand}
            onClick={() => { toggleHand(); if (!hand && !canSpeak) flash("Söz istedin"); }}
          >
            <Hand size={20} />
          </CircleBtn>
          <button onClick={leave} title="Görüşmeden ayrıl" aria-label="Görüşmeden ayrıl" className="flex h-12 w-16 items-center justify-center rounded-full bg-danger text-white hover:brightness-110">
            <PhoneOff size={20} />
          </button>
        </div>
        <div className="flex items-center justify-end gap-1">
          <PanelBtn label="Görüşme bilgileri" active={panel === "info"} onClick={() => openPanel("info")}><Info size={20} /></PanelBtn>
          <PanelBtn label="Kişiler" active={panel === "people"} onClick={() => openPanel("people")} badge={participants.filter((p) => p.attributes?.hand === "1").length}>
            <Users size={20} />
          </PanelBtn>
          <PanelBtn label="Mesajlar" active={panel === "chat"} onClick={() => openPanel("chat")} badge={unread}><MessageSquare size={20} /></PanelBtn>
        </div>
      </footer>
    </div>
  );
}

const key = (t: TrackReferenceOrPlaceholder) => `${t.participant.identity}:${t.source}`;

/** Kutucuk sayısına göre sütun düzeni (Meet gibi). Her kutucuk hücresine sığan en büyük 16:9 boyutta. */
function Grid({ tiles }: { tiles: TrackReferenceOrPlaceholder[] }) {
  const n = tiles.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  return (
    <div
      className="grid h-full w-full gap-3"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {tiles.map((t) => (
        // container-type: size → içerideki kutucuk hücrenin hem genişliğine hem yüksekliğine göre boyutlanır
        <div key={key(t)} className="flex min-h-0 min-w-0 items-center justify-center" style={{ containerType: "size" }}>
          <div className="aspect-video" style={{ width: "min(100cqw, calc(100cqh * 16 / 9))" }}>
            <ParticipantTile trackRef={t} />
          </div>
        </div>
      ))}
    </div>
  );
}

function PageBtn({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={side === "left" ? "Önceki sayfa" : "Sonraki sayfa"}
      className={`absolute top-1/2 -translate-y-1/2 ${side === "left" ? "left-1" : "right-1"} rounded-full bg-surface p-2 shadow-lg disabled:opacity-30`}>
      {side === "left" ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
    </button>
  );
}

type Msg = { id: string; author: string; text: string; time: string; mine: boolean };

function ChatPanel({ messages, onSend, persistent, loading, more, onLoadMore }: {
  messages: Msg[]; onSend: (t: string) => Promise<boolean>; persistent: boolean; loading: boolean; more: boolean; onLoadMore: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [lastId]);
  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto px-5">
        <p className="rounded-xl bg-surface-2 p-3 text-center text-xs text-muted">
          {persistent
            ? "Bu kalıcı bir oda: mesajlar saklanır, odaya sonradan katılanlar da görür."
            : "Mesajlar yalnızca görüşmedeki kişilere görünür ve görüşme bitince silinir."}
        </p>
        {loading && <p className="flex items-center justify-center gap-2 text-xs text-muted"><Loader2 size={14} className="animate-spin" /> Geçmiş yükleniyor…</p>}
        {more && !loading && (
          <button onClick={onLoadMore} className="w-full rounded-lg py-1.5 text-xs text-primary hover:bg-primary/10">Daha eski mesajlar</button>
        )}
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
        onSubmit={async (e) => {
          e.preventDefault();
          const t = draft.trim();
          if (!t || sending) return;
          setSending(true);
          setDraft("");
          if (!(await onSend(t))) setDraft(t); // gönderilemezse yazılanı geri koy
          setSending(false);
        }}
        className="m-3 flex items-center gap-2 rounded-full bg-surface-2 px-4 focus-within:ring-2 focus-within:ring-primary/40"
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Mesaj gönder" aria-label="Mesaj" className="flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted" />
        <button disabled={!draft.trim() || sending} aria-label="Gönder" className="text-primary disabled:text-muted"><Send size={18} /></button>
      </form>
    </>
  );
}

function PeoplePanel({ participants, stage, amOwner, isSpeaker, onSetSpeaker }: {
  participants: Participant[]; stage: boolean; amOwner: boolean;
  isSpeaker: (p: Participant) => boolean; onSetSpeaker: (p: Participant, speaker: boolean) => void;
}) {
  const speakers = participants.filter(isSpeaker);
  const listeners = participants.filter((p) => !isSpeaker(p))
    .sort((a, b) => Number(b.attributes?.hand === "1") - Number(a.attributes?.hand === "1"));
  const Row = ({ p }: { p: Participant }) => {
    const role = roleOf(p);
    const handUp = p.attributes?.hand === "1";
    return (
      <div className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2" data-person={p.identity}>
        <Avatar name={p.name || "?"} seed={p.identity.startsWith("guest_") ? p.name : p.identity} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{p.name}{p.isLocal ? " (Sen)" : ""}</div>
          <div className="text-xs text-muted">
            {role === "owner" ? "Oda sahibi" : stage ? (isSpeaker(p) ? "Konuşmacı" : "Dinleyici") : p.identity.startsWith("guest_") ? "Misafir" : "Katılımcı"}
          </div>
        </div>
        {handUp && <Hand size={16} className="text-warning" aria-label="Söz istiyor" />}
        {stage && amOwner && !p.isLocal && role !== "owner" && (
          isSpeaker(p) ? (
            <button onClick={() => onSetSpeaker(p, false)} title="Dinleyicilere al" aria-label={`${p.name} dinleyicilere al`} className="rounded-lg p-1 text-muted hover:bg-surface-3 hover:text-text">
              <ArrowDownCircle size={18} />
            </button>
          ) : (
            <button onClick={() => onSetSpeaker(p, true)} title="Konuşmacı yap" aria-label={`${p.name} konuşmacı yap`} className="rounded-lg p-1 text-primary hover:bg-primary/10">
              <ArrowUpCircle size={18} />
            </button>
          )
        )}
        {(!stage || isSpeaker(p)) && (p.isMicrophoneEnabled ? <Mic size={16} className="text-muted" /> : <MicOff size={16} className="text-muted" />)}
      </div>
    );
  };
  return (
    <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
      <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {stage ? `Konuşmacılar · ${speakers.length}` : `Görüşmede · ${participants.length}`}
      </div>
      {(stage ? speakers : participants).map((p) => <Row key={p.identity} p={p} />)}
      {stage && (
        <>
          <div className="px-2 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">Dinleyiciler · {listeners.length}</div>
          {listeners.map((p) => <Row key={p.identity} p={p} />)}
        </>
      )}
    </div>
  );
}

/**
 * Oda sohbeti: geçmişi sunucudan yükler, yeni mesajları sunucu üzerinden gönderir
 * (sunucu kimliği LiveKit anahtarıyla doğrular, kalıcı odada kaydeder) ve LiveKit veri kanalından dinler.
 */
function useRoomChat(code: string, token: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [seenTs, setSeenTs] = useState(0);
  const auth = useMemo(() => ({ authorization: `Bearer ${token}` }), [token]);

  const merge = (incoming: ChatMessage[]) =>
    setMessages((cur) => {
      const ids = new Set(cur.map((m) => m.id));
      const add = incoming.filter((m) => !ids.has(m.id));
      return add.length ? [...cur, ...add].sort((a, b) => a.ts - b.ts) : cur;
    });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/rooms/${code}/messages`, { headers: auth })
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((d: { messages: ChatMessage[]; more?: boolean }) => {
        if (cancelled) return;
        merge(d.messages);
        setMore(!!d.more);
        // Geçmiş "okunmamış" sayılmaz
        setSeenTs(d.messages.at(-1)?.ts ?? 0);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [code, auth]);

  useDataChannel(CHAT_TOPIC, (msg) => {
    try { merge([JSON.parse(new TextDecoder().decode(msg.payload)) as ChatMessage]); } catch { /* bozuk paket */ }
  });

  const loadMore = async () => {
    const oldest = messages[0]?.ts;
    if (!oldest) return;
    const r = await fetch(`/api/rooms/${code}/messages?before=${oldest}`, { headers: auth });
    if (!r.ok) return;
    const d: { messages: ChatMessage[]; more?: boolean } = await r.json();
    merge(d.messages);
    setMore(!!d.more);
  };

  const send = async (text: string): Promise<string | null> => {
    const r = await fetch(`/api/rooms/${code}/messages`, {
      method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ text }),
    }).catch(() => null);
    if (!r) return "Mesaj gönderilemedi";
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return d.error ?? "Mesaj gönderilemedi";
    merge([d.message]);
    return null;
  };

  const markSeen = () => setSeenTs(messages.at(-1)?.ts ?? Date.now());

  return { messages, loading, more, loadMore, send, seenTs, markSeen };
}

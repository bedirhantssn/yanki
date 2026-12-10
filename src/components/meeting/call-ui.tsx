"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, Hand, PhoneOff, MessageSquare, Users, Info, X, Send,
  Headphones, Loader2, ChevronLeft, ChevronRight, ArrowUpCircle, ArrowDownCircle, WifiOff, Lock, LockOpen, UserX, UserCheck,
} from "lucide-react";
import { Avatar } from "../avatar";
import { CircleBtn, CopyLink, PanelBtn, timeOf, useCanShareScreen, useClock, useIsMobile, useLink } from "./ui";
import type { MeetingRoom } from "./meeting";
import type { ChatMessage } from "@/lib/chat-types";

export type Role = "owner" | "speaker" | "listener";

/** Katılım bilgisi: sunucunun /token cevabı + ön ekrandaki kamera/mikrofon seçimi. */
export type Join = {
  token: string; identity: string; name: string; role: Role;
  mic: boolean; cam: boolean; micId?: string; camId?: string;
} & (
  | { mode: "livekit"; url: string }
  | { mode: "p2p"; peerId: string; cursor: number; iceServers: RTCIceServer[] }
);

export type LeaveReason = "left" | "lost" | "kicked";

/** Görüşmedeki bir kişi (LiveKit katılımcısı ya da doğrudan bağlantıdaki eş). */
export type Person = { id: string; name: string; seed: string; guest: boolean; isLocal: boolean; role: Role; hand: boolean; mic: boolean };
export type TileItem = { key: string; person: Person; screen: boolean; speaking: boolean };

/** Arayüzün görüşme altyapısından beklediği her şey. */
export type CallModel = {
  status: "connecting" | "connected" | "reconnecting";
  token: string;
  myIdentity: string;
  canSpeak: boolean; mic: boolean; cam: boolean; screen: boolean; hand: boolean;
  people: Person[];
  cameraTiles: TileItem[];
  screenTiles: TileItem[];
  renderTile: (t: TileItem, size: "lg" | "sm") => ReactNode;
  toggleMic: () => void; toggleCam: () => void; toggleScreen: () => void; setHand: (v: boolean) => void;
  leave: () => void;
  subscribeChat: (cb: (m: ChatMessage) => void) => () => void;
};

/** Kısa bildirimler ("Ayşe katıldı"). Adaptörler de kullanabilsin diye dışarıda. */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = useCallback((t: string) => {
    setToast(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2500);
  }, []);
  return { toast, flash };
}

type Panel = "chat" | "people" | "info" | null;
const PAGE = 16;
const PAGE_MOBILE = 6;

export function CallUI({ room, role, model, toast, flash }: {
  room: MeetingRoom; role: Role; model: CallModel; toast: string | null; flash: (t: string) => void;
}) {
  const { people, canSpeak, hand } = model;
  const chat = useRoomChat(room.code, model.token, model.subscribeChat);

  const [panel, setPanel] = useState<Panel>(null);
  const [page, setPage] = useState(0);
  const [welcomeClosed, setWelcomeClosed] = useState(false);
  const link = useLink(room.code);
  const clock = useClock();

  // Giriş/çıkış bildirimleri: kişi listesindeki değişiklikten
  const known = useRef<Map<string, string> | null>(null);
  const connected = model.status === "connected";
  useEffect(() => {
    if (!connected) return; // bağlanırken içeride olanlar "katıldı" sayılmasın
    const now = new Map(people.filter((p) => !p.isLocal).map((p) => [p.id, p.name]));
    if (known.current) {
      for (const [id, n] of now) if (!known.current.has(id)) flash(`${n || "Biri"} katıldı`);
      for (const [id, n] of known.current) if (!now.has(id)) flash(`${n || "Biri"} ayrıldı`);
    }
    known.current = now;
  }, [people, flash, connected]);

  // Sahnede söz verilince / geri alınınca
  const prevSpeak = useRef(canSpeak);
  const { setHand } = model;
  useEffect(() => {
    if (!connected) { prevSpeak.current = canSpeak; return; }
    if (prevSpeak.current === canSpeak) return;
    prevSpeak.current = canSpeak;
    if (canSpeak) { flash("Söz verildi: artık konuşabilirsin"); setHand(false); }
    else flash("Dinleyicilere alındın");
  }, [canSpeak, flash, setHand, connected]);

  // ── Oda sahibi: kilit, bekleme odası, moderasyon
  const amOwner = role === "owner";
  const [locked, setLockedState] = useState(room.locked);
  const [pending, setPending] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!amOwner) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/rooms/${room.code}/requests`).catch(() => null);
      if (!stop && r?.ok) {
        const d: { locked: boolean; pending: { id: string; name: string }[] } = await r.json();
        setPending(d.pending);
      }
    };
    tick();
    const t = setInterval(tick, 2500);
    return () => { stop = true; clearInterval(t); };
  }, [amOwner, room.code]);
  const post = (path: string, body: unknown) =>
    fetch(`/api/rooms/${room.code}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const toggleLock = async () => {
    const r = await post("lock", { locked: !locked });
    if (r.ok) { setLockedState(!locked); flash(!locked ? "Oda kilitlendi: yeni gelenler senin onayını bekleyecek" : "Odanın kilidi açıldı"); }
  };
  const decide = async (id: string, name: string, admit: boolean) => {
    setPending((list) => list.filter((x) => x.id !== id));
    const r = await post(`requests/${id}`, { admit });
    flash(r.ok ? (admit ? `${name} içeri alındı` : `${name} reddedildi`) : "Yapılamadı");
  };
  const moderateP = async (p: Person, action: "kick" | "mute") => {
    if (action === "kick" && !confirm(`${p.name} görüşmeden çıkarılsın mı?`)) return;
    const r = await post("moderate", { identity: p.id, action });
    flash(r.ok ? (action === "kick" ? `${p.name} çıkarıldı` : `${p.name} susturuldu`) : "Yapılamadı");
  };

  const { toggleMic, toggleCam } = model;
  const toggleHand = () => model.setHand(!hand);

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

  // Kutucuklar: sahnede yalnızca konuşmacılar. Sıra SABİT: kendin başta, diğerleri geliş sırasıyla.
  // (Konuşana göre sıralamak, iki kişi sırayla konuşunca kutucukları sürekli yer değiştirtiyordu.)
  const [order] = useState(() => new Map<string, number>());
  const tiles = useMemo(() => {
    const list = room.kind === "stage" ? model.cameraTiles.filter((t) => t.person.role !== "listener") : model.cameraTiles;
    for (const t of list) if (!order.has(t.key)) order.set(t.key, order.size);
    return [...list].sort((a, b) => Number(b.person.isLocal) - Number(a.person.isLocal) || order.get(a.key)! - order.get(b.key)!);
  }, [model.cameraTiles, room.kind, order]);
  const screenTracks = model.screenTiles;
  const listeners = room.kind === "stage" ? people.filter((p) => p.role === "listener").length : 0;

  const mobile = useIsMobile();
  const canShare = useCanShareScreen();
  const perPage = mobile ? PAGE_MOBILE : PAGE;
  const pages = Math.max(1, Math.ceil(tiles.length / perPage));
  const curPage = Math.min(page, pages - 1);
  const visible = tiles.slice(curPage * perPage, curPage * perPage + perPage);

  const unread = panel === "chat" ? 0 : chat.messages.filter((m) => m.identity !== model.myIdentity && m.ts > chat.seenTs).length;
  // Sohbet paneli açılırken ve kapanırken "okundu" işaretini güncelle
  const changePanel = (next: Panel) => {
    if (panel === "chat" || next === "chat") chat.markSeen();
    setPanel(next);
  };
  const openPanel = (p: Panel) => changePanel(panel === p ? null : p);

  const alone = people.length === 1;
  const showWelcome = !welcomeClosed && alone && role !== "listener";
  const leave = model.leave;

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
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
                <div className="min-w-0 flex-1">{model.renderTile(screenTracks[0], "lg")}</div>
                <div className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto md:flex">
                  {visible.map((t) => (
                    <div key={t.key} className="aspect-video shrink-0">{model.renderTile(t, "sm")}</div>
                  ))}
                </div>
              </div>
            ) : visible.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
                <Headphones size={40} />
                <p>Henüz konuşan yok. Konuşmacılar sahneye çıkınca burada görünecek.</p>
              </div>
            ) : (
              <Grid tiles={visible} mobile={mobile} render={model.renderTile} />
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
            <div className="absolute right-4 top-4 z-10 w-80 max-w-[calc(100%-2rem)] glass-card rounded-3xl p-5">
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold">Görüşmen hazır</h2>
                <button onClick={() => setWelcomeClosed(true)} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={16} /></button>
              </div>
              <p className="mt-1 text-sm text-muted">Bu bağlantıyı katılmasını istediğin kişilerle paylaş. İndirme gerekmez.</p>
              <CopyLink link={link} onCopied={() => flash("Bağlantı kopyalandı")} />
            </div>
          )}

          {model.status !== "connected" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-bg/80 backdrop-blur">
              {model.status === "reconnecting"
                ? <><WifiOff size={28} className="text-warning" /><p>Bağlantı koptu, yeniden bağlanılıyor…</p></>
                : <><Loader2 size={28} className="animate-spin text-primary" /><p>Bağlanılıyor…</p></>}
            </div>
          )}

          {amOwner && pending.length > 0 && (
            <div className="absolute left-4 top-4 z-20 w-80 max-w-[calc(100%-2rem)] space-y-2" aria-live="polite">
              {pending.map((r) => (
                <div key={r.id} data-request={r.name} className="glass-card rounded-2xl p-4">
                  <p className="text-sm"><span className="font-semibold">{r.name}</span> katılmak istiyor</p>
                  <div className="mt-3 flex justify-end gap-2">
                    <button onClick={() => decide(r.id, r.name, false)} className="rounded-full px-4 py-1.5 text-sm hover:bg-surface-2">Reddet</button>
                    <button onClick={() => decide(r.id, r.name, true)} className="rounded-full brand-gradient px-4 py-1.5 text-sm font-semibold text-white">İçeri al</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {toast && (
            <div role="status" className="absolute left-1/2 top-4 z-10 -translate-x-1/2 glass-card rounded-full px-4 py-2 text-sm">{toast}</div>
          )}
        </div>

        {panel && (
          <aside className={`glass-card flex flex-col overflow-hidden ${mobile ? "fixed inset-0 z-40 pt-[env(safe-area-inset-top)]" : "w-80 shrink-0 rounded-2xl"}`}>
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="text-lg font-semibold">{{ chat: "Görüşme içi mesajlar", people: "Kişiler", info: "Görüşme bilgileri" }[panel]}</h2>
              <button onClick={() => changePanel(null)} aria-label="Paneli kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
            </div>
            {panel === "chat" && (
              <ChatPanel
                messages={chat.messages.map((m) => ({
                  id: m.id, text: m.text, time: timeOf(m.ts), mine: m.identity === model.myIdentity, author: m.name,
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
                participants={people} stage={room.kind === "stage"} amOwner={amOwner}
                locked={locked} onToggleLock={toggleLock} onModerate={moderateP}
                onSetSpeaker={async (p, speaker) => {
                  const r = await fetch(`/api/rooms/${room.code}/speakers`, {
                    method: "POST", headers: { "content-type": "application/json" },
                    body: JSON.stringify({ identity: p.id, speaker }),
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
                {locked && <p className="flex items-center gap-2 text-warning"><Lock size={14} /> Oda kilitli: yeni gelenler oda sahibinin onayını bekler.</p>}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Telefonda iki satır (üstte paneller, altta kontroller), geniş ekranda tek satır */}
      <footer className="flex flex-col-reverse items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-3 sm:px-4 sm:pb-4">
        <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <span className="tabular-nums">{clock}</span>
          <span className="text-muted">|</span>
          <span className="truncate font-medium">{room.name}</span>
        </div>
        <div className="glass-card flex items-center gap-2 rounded-full p-2 sm:col-start-2">
          {canSpeak && (
            <>
              <CircleBtn label={model.mic ? "Mikrofonu kapat (Ctrl+D)" : "Mikrofonu aç (Ctrl+D)"} off={!model.mic} onClick={toggleMic}>
                {model.mic ? <Mic size={20} /> : <MicOff size={20} />}
              </CircleBtn>
              <CircleBtn label={model.cam ? "Kamerayı kapat (Ctrl+E)" : "Kamerayı aç (Ctrl+E)"} off={!model.cam} onClick={toggleCam}>
                {model.cam ? <Video size={20} /> : <VideoOff size={20} />}
              </CircleBtn>
              {canShare && (
                <CircleBtn label={model.screen ? "Sunmayı durdur" : "Ekranını paylaş"} active={model.screen} onClick={model.toggleScreen}>
                  {model.screen ? <MonitorX size={20} /> : <MonitorUp size={20} />}
                </CircleBtn>
              )}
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
        <div className="flex items-center justify-end gap-1"><div className="glass-card flex items-center gap-1 rounded-full p-1">
          <PanelBtn label="Görüşme bilgileri" active={panel === "info"} onClick={() => openPanel("info")}><Info size={20} /></PanelBtn>
          <PanelBtn label="Kişiler" active={panel === "people"} onClick={() => openPanel("people")} badge={people.filter((p) => p.hand).length}>
            <Users size={20} />
          </PanelBtn>
          <PanelBtn label="Mesajlar" active={panel === "chat"} onClick={() => openPanel("chat")} badge={unread}><MessageSquare size={20} /></PanelBtn>
        </div></div>
      </footer>
    </div>
  );
}

/** Kutucuk sayısına göre sütun düzeni (Meet gibi). Her kutucuk hücresine sığan en büyük 16:9 boyutta. */
function Grid({ tiles, mobile, render }: { tiles: TileItem[]; mobile: boolean; render: CallModel["renderTile"] }) {
  const n = tiles.length;
  // Telefonda (dikey ekran) 2 kişiye kadar alt alta, sonra 2 sütun
  const cols = mobile ? (n <= 2 ? 1 : 2) : n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  return (
    <div
      className="grid h-full w-full gap-3"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {tiles.map((t) => (
        // container-type: size → içerideki kutucuk hücrenin hem genişliğine hem yüksekliğine göre boyutlanır
        <div key={t.key} className="flex min-h-0 min-w-0 items-center justify-center" style={{ containerType: "size" }}>
          <div className="aspect-video" style={{ width: "min(100cqw, calc(100cqh * 16 / 9))" }}>
            {render(t, "lg")}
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

function PeoplePanel({ participants, stage, amOwner, onSetSpeaker, locked, onToggleLock, onModerate }: {
  participants: Person[]; stage: boolean; amOwner: boolean; onSetSpeaker: (p: Person, speaker: boolean) => void;
  locked: boolean; onToggleLock: () => void; onModerate: (p: Person, action: "kick" | "mute") => void;
}) {
  const isSpeaker = (p: Person) => p.role !== "listener";
  const speakers = participants.filter(isSpeaker);
  const listeners = participants.filter((p) => !isSpeaker(p))
    .sort((a, b) => Number(b.hand) - Number(a.hand));
  const Row = ({ p }: { p: Person }) => {
    const role = p.role;
    const handUp = p.hand;
    return (
      <div className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2" data-person={p.id}>
        <Avatar name={p.name || "?"} seed={p.seed} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{p.name}{p.isLocal ? " (Sen)" : ""}</div>
          <div className="text-xs text-muted">
            {role === "owner" ? "Oda sahibi" : stage ? (isSpeaker(p) ? "Konuşmacı" : "Dinleyici") : p.guest ? "Misafir" : "Katılımcı"}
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
        {(!stage || isSpeaker(p)) && (
          amOwner && !p.isLocal && p.mic ? (
            <button onClick={() => onModerate(p, "mute")} title="Mikrofonunu kapat" aria-label={`${p.name} sustur`} className="rounded-lg p-1 text-muted hover:bg-surface-3 hover:text-text"><Mic size={16} /></button>
          ) : p.mic ? <Mic size={16} className="text-muted" /> : <MicOff size={16} className="text-muted" />
        )}
        {amOwner && !p.isLocal && role !== "owner" && (
          <button onClick={() => onModerate(p, "kick")} title="Görüşmeden çıkar" aria-label={`${p.name} çıkar`} className="rounded-lg p-1 text-muted hover:bg-danger/10 hover:text-danger"><UserX size={16} /></button>
        )}
      </div>
    );
  };
  return (
    <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
      {amOwner && (
        <button onClick={onToggleLock} aria-pressed={locked} className={`mb-3 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm ${locked ? "border-warning/50 bg-warning/10" : "border-border hover:bg-surface-2"}`}>
          {locked ? <Lock size={18} className="text-warning" /> : <LockOpen size={18} className="text-muted" />}
          <span className="flex-1">
            <span className="block font-medium">{locked ? "Oda kilitli" : "Odayı kilitle"}</span>
            <span className="block text-xs text-muted">{locked ? "Yeni gelenler senin onayını bekliyor" : "Yeni gelenler önce senin onayını beklesin"}</span>
          </span>
          {locked ? <UserCheck size={16} className="text-warning" /> : null}
        </button>
      )}
      <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {stage ? `Konuşmacılar · ${speakers.length}` : `Görüşmede · ${participants.length}`}
      </div>
      {(stage ? speakers : participants).map((p) => <Row key={p.id} p={p} />)}
      {stage && (
        <>
          <div className="px-2 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">Dinleyiciler · {listeners.length}</div>
          {listeners.map((p) => <Row key={p.id} p={p} />)}
        </>
      )}
    </div>
  );
}

/**
 * Oda sohbeti: geçmişi sunucudan yükler, yeni mesajları sunucu üzerinden gönderir
 * (sunucu kimliği katılım anahtarıyla doğrular, kalıcı odada kaydeder); yenileri altyapıdan gelir.
 */
function useRoomChat(code: string, token: string, subscribe: CallModel["subscribeChat"]) {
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

  useEffect(() => subscribe((m) => merge([m])), [subscribe]);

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

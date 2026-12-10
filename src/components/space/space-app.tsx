"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Hash, Volume2, Radio, Plus, ChevronDown, UserPlus, Trash2, LogOut, Users, Menu, X, MicOff, MonitorUp, Video,
  Compass, Check, Link2, RefreshCw, Settings2,
} from "lucide-react";
import { LogoMark } from "../logo";
import { Avatar, AvatarImages } from "../avatar";
import type { Me } from "../profile-dialog";
import { Meeting, type MeetingRoom } from "../meeting/meeting";
import { TextChannel } from "./text-channel";
import { UserPanel, VoicePanel } from "./user-panel";
import { AvatarWithStatus, ProfileModal, type Presence } from "../profile-card";
import { CreateSpaceDialog, JoinSpaceDialog, Modal, planetStyle } from "./dialogs";

export type ChannelItem = { id: string; name: string; kind: "text" | "voice" | "stage"; roomCode: string };
export type MemberItem = { id: string; name: string; image: string | null; role: string; online: boolean; presence: Presence; customStatus: string | null };
export type Occupant = { id: string; name: string; seed: string; mic: boolean; cam: boolean; screen: boolean };
export type SpaceSummary = { id: string; name: string; ownerId: string };

type State = { channels: ChannelItem[]; members: MemberItem[]; voice: Record<string, Occupant[]> };

const icon = (k: ChannelItem["kind"], size = 18) =>
  k === "text" ? <Hash size={size} /> : k === "stage" ? <Radio size={size} /> : <Volume2 size={size} />;

/**
 * Evren ekranı: solda Evren şeridi ve kanal listesi, ortada seçili kanal, sağda üyeler.
 * Ses bağlantısı bu bileşende yaşar: kanallar arasında gezinirken kopmaz.
 */
export function SpaceApp({ space, spaces, initial, me }: {
  space: SpaceSummary; spaces: SpaceSummary[]; initial: State; me: Me;
}) {
  const router = useRouter();
  const params = useParams<{ channelId?: string }>();
  const channelId = params.channelId;
  const [state, setState] = useState<State>(initial);
  const isOwner = space.ownerId === me.id;

  // Anlık durum: kanallar, kim çevrimiçi, ses kanallarında kimler var
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/spaces/${space.id}/state`).catch(() => null);
    if (r?.status === 404) { router.push("/"); router.refresh(); return; } // Evren silindi ya da çıkarıldık
    if (r?.ok) setState(await r.json());
  }, [space.id, router]);
  useEffect(() => {
    const t = setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(t); window.removeEventListener("focus", refresh); };
  }, [refresh]);

  const current = state.channels.find((c) => c.id === channelId);
  // Kanal seçili değilse (ya da silindiyse) ilk yazı kanalına git
  useEffect(() => {
    if (!current) {
      const first = state.channels.find((c) => c.kind === "text") ?? state.channels[0];
      if (first) router.replace(`/e/${space.id}/${first.id}`);
    }
  }, [current, state.channels, space.id, router]);

  // ── Ses: hangi kanala bağlıyız
  const [voice, setVoice] = useState<ChannelItem | null>(null);
  const [voicePhase, setVoicePhase] = useState<string>("prejoin");
  const [notice, setNotice] = useState<string | null>(null);
  const connected = !!voice && voicePhase === "call";
  // Katılmadan önceki ekrandayken başka kanala geçilirse görüşme bileşeni kapanır (kamera açık kalmasın);
  // görüşmedeyken ise gizlenir ama bağlantı sürer.
  const liveVoice = voice && (channelId === voice.id || connected) ? voice : null;
  const exitVoice = useCallback((reason?: string) => {
    setVoice(null);
    setVoicePhase("prejoin");
    if (reason === "kicked") setNotice("Evren sahibi seni ses kanalından çıkardı");
    else if (reason === "lost") setNotice("Ses bağlantısı koptu");
    void refresh();
  }, [refresh, setVoice, setVoicePhase, setNotice]);
  const joinVoice = useCallback((c: ChannelItem) => { setNotice(null); setVoicePhase("prejoin"); setVoice(c); }, [setNotice, setVoicePhase, setVoice]);
  const onPhase = useCallback((at: string) => { setVoicePhase(at); if (at === "call") void refresh(); }, [refresh, setVoicePhase]);

  const [navOpen, setNavOpen] = useState(false);
  // Üye listesi: kullanıcı seçmediyse geniş ekranda açık, telefonda kapalı (CSS ile; sunucu/istemci aynı çizer)
  const [membersPref, setMembersPref] = useState<boolean | null>(null);
  const toggleMembers = () => setMembersPref((p) => (p === null ? !window.matchMedia("(min-width: 1024px)").matches : !p));
  const [dialog, setDialog] = useState<null | "space" | "join" | "channel" | "invite">(null);

  const meetingRoom: MeetingRoom | null = liveVoice
    ? { code: liveVoice.roomCode, name: liveVoice.name, kind: liveVoice.kind === "stage" ? "stage" : "meeting", isOwner, persistent: true, locked: false }
    : null;

  // Üyelerin profil resimleri (kendi resmim dahil; ayarlardan değişince hemen görünsün)
  const images = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of state.members) if (x.image) m.set(x.id, x.image);
    if (me.image) m.set(me.id, me.image);
    return m;
  }, [state.members, me.image, me.id]);

  return (
    <AvatarImages.Provider value={images}>
    <div className="flex h-dvh overflow-hidden">
      {/* Telefon: soldan açılan menü */}
      {navOpen && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden" onClick={() => setNavOpen(false)} />}
      <div className={`fixed inset-y-0 left-0 z-50 flex transition-transform md:static md:translate-x-0 ${navOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Rail spaces={spaces} activeId={space.id} onCreate={() => setDialog("space")} onJoin={() => setDialog("join")} />
        <aside className="glass-card flex w-64 flex-col rounded-none border-y-0 border-l-0">
          <SpaceHeader
            name={space.name} isOwner={isOwner}
            onInvite={() => setDialog("invite")} onChannel={() => setDialog("channel")}
            onLeave={async () => {
              if (!confirm(`"${space.name}" Evren'inden ayrılmak istiyor musun?`)) return;
              const r = await fetch(`/api/spaces/${space.id}/leave`, { method: "POST" });
              if (r.ok) { router.push("/"); router.refresh(); }
            }}
            onDelete={async () => {
              if (!confirm(`"${space.name}" ve tüm kanalları, mesajları kalıcı olarak silinsin mi?`)) return;
              const r = await fetch(`/api/spaces/${space.id}`, { method: "DELETE" });
              if (r.ok) { router.push("/"); router.refresh(); }
            }}
          />
          <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-3" aria-label="Kanallar" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setNavOpen(false); }}>
            <ChannelGroup
              title="Yazı kanalları" channels={state.channels.filter((c) => c.kind === "text")}
              spaceId={space.id} activeId={channelId} isOwner={isOwner} voice={state.voice}
              onAdd={() => setDialog("channel")} onDeleted={refresh}
            />
            <ChannelGroup
              title="Ses kanalları" channels={state.channels.filter((c) => c.kind !== "text")}
              spaceId={space.id} activeId={channelId} isOwner={isOwner} voice={state.voice} connectedId={connected ? voice?.id : undefined}
              onAdd={() => setDialog("channel")} onDeleted={refresh} onJoinVoice={joinVoice}
            />
          </nav>
          {connected && voice && (
            <VoicePanel channelName={voice.name} spaceName={space.name} href={`/e/${space.id}/${voice.id}`} onLeave={() => exitVoice()} />
          )}
          <UserPanel me={me} />
        </aside>
      </div>

      {/* Orta alan */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
          <button onClick={() => setNavOpen(true)} aria-label="Kanalları aç" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 md:hidden"><Menu size={20} /></button>
          {current && <span className="text-muted">{icon(current.kind, 20)}</span>}
          <h1 className="truncate font-semibold">{current?.name ?? ""}</h1>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setDialog("invite")} title="Davet et" aria-label="Davet et" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-text"><UserPlus size={18} /></button>
            <button onClick={toggleMembers} title="Üyeler" aria-label="Üyeler" className={`rounded-lg p-2 hover:bg-surface-2 ${membersPref === false ? "text-muted" : "text-text"}`}><Users size={18} /></button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            {/* Ses kanalı görüşmesi hep burada yaşar; başka kanala geçince gizlenir ama kopmaz */}
            {liveVoice && meetingRoom && (
              <div className={`absolute inset-0 overflow-y-auto ${current?.id === liveVoice.id ? "" : "invisible"}`} aria-hidden={current?.id !== liveVoice.id}>
                <Meeting key={liveVoice.id} room={meetingRoom} me={me} embedded autoJoin onExit={exitVoice} onPhase={onPhase} />
              </div>
            )}
            {current?.kind === "text" && <TextChannel key={current.id} spaceId={space.id} channel={current} me={me} />}
            {current && current.kind !== "text" && current.id !== liveVoice?.id && (
              <VoiceLobby
                channel={current} occupants={state.voice[current.roomCode] ?? []}
                onJoin={() => joinVoice(current)}
                switching={connected}
              />
            )}
            {notice && (
              <div role="status" className="glass-card absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 text-sm">
                {notice}<button onClick={() => setNotice(null)} aria-label="Kapat" className="text-muted"><X size={14} /></button>
              </div>
            )}
          </div>
          {membersPref !== false && (
            <MemberList members={state.members} ownerId={space.ownerId} onClose={() => setMembersPref(false)} autoHide={membersPref === null} />
          )}
        </div>
      </main>

      {dialog === "space" && <CreateSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "join" && <JoinSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "channel" && (
        <CreateChannelDialog spaceId={space.id} onClose={() => setDialog(null)}
          onCreated={async (id) => { setDialog(null); await refresh(); router.push(`/e/${space.id}/${id}`); }} />
      )}
      {dialog === "invite" && <InviteDialog spaceId={space.id} name={space.name} isOwner={isOwner} onClose={() => setDialog(null)} />}
    </div>
    </AvatarImages.Provider>
  );
}

/* ───────── Sol şerit: Evrenler ───────── */

function Rail({ spaces, activeId, onCreate, onJoin }: { spaces: SpaceSummary[]; activeId: string; onCreate: () => void; onJoin: () => void }) {
  return (
    <div className="flex w-[72px] flex-col items-center gap-2 overflow-y-auto bg-black/30 py-3" aria-label="Evrenler">
      <Link href="/" title="Ana sayfa" aria-label="Ana sayfa" className="group relative flex h-12 w-12 items-center justify-center rounded-2xl transition hover:scale-105">
        <LogoMark size={44} />
      </Link>
      <div className="my-1 h-px w-8 bg-border" />
      {spaces.map((s) => {
        const active = s.id === activeId;
        return (
          <Link key={s.id} href={`/e/${s.id}`} title={s.name} aria-label={s.name} aria-current={active ? "page" : undefined} className="group relative flex items-center">
            <span className={`absolute -left-3 w-1 rounded-r-full bg-text transition-all ${active ? "h-9" : "h-0 group-hover:h-4"}`} />
            <span
              className={`flex h-12 w-12 items-center justify-center font-bold text-white transition-all ${active ? "rounded-2xl" : "rounded-[24px] group-hover:rounded-2xl"}`}
              style={planetStyle(s.id)}
            >
              {s.name.trim().slice(0, 2).toLocaleUpperCase("tr")}
            </span>
          </Link>
        );
      })}
      <button onClick={onCreate} title="Evren oluştur" aria-label="Evren oluştur" className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-surface-2 text-success transition-all hover:rounded-2xl hover:bg-success hover:text-white">
        <Plus size={22} />
      </button>
      <button onClick={onJoin} title="Davetle katıl" aria-label="Davetle katıl" className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-surface-2 text-cyan transition-all hover:rounded-2xl hover:bg-cyan hover:text-black">
        <Compass size={22} />
      </button>
    </div>
  );
}

/* ───────── Evren başlığı ve menüsü ───────── */

function SpaceHeader({ name, isOwner, onInvite, onChannel, onLeave, onDelete }: {
  name: string; isOwner: boolean; onInvite: () => void; onChannel: () => void; onLeave: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const item = "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-3";
  return (
    <div ref={ref} className="relative border-b border-border">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex h-14 w-full items-center justify-between px-4 font-semibold hover:bg-surface-2">
        <span className="truncate">{name}</span>
        {open ? <X size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div className="glass-card absolute inset-x-2 top-14 z-30 space-y-0.5 rounded-xl p-1.5" onClick={() => setOpen(false)}>
          <button onClick={onInvite} className={`${item} text-primary`}>Davet et <UserPlus size={16} /></button>
          {isOwner && <button onClick={onChannel} className={item}>Kanal oluştur <Plus size={16} /></button>}
          <div className="my-1 h-px bg-border" />
          {isOwner
            ? <button onClick={onDelete} className={`${item} text-danger`}>Evreni sil <Trash2 size={16} /></button>
            : <button onClick={onLeave} className={`${item} text-danger`}>Evren&apos;den ayrıl <LogOut size={16} /></button>}
        </div>
      )}
    </div>
  );
}

/* ───────── Kanal listesi ───────── */

function ChannelGroup({ title, channels, spaceId, activeId, connectedId, isOwner, voice, onAdd, onDeleted, onJoinVoice }: {
  title: string; channels: ChannelItem[]; spaceId: string; activeId?: string; connectedId?: string; isOwner: boolean;
  voice: Record<string, Occupant[]>; onAdd: () => void; onDeleted: () => void; onJoinVoice?: (c: ChannelItem) => void;
}) {
  return (
    <div>
      <div className="group flex items-center justify-between px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
        {title}
        {isOwner && <button onClick={onAdd} title="Kanal oluştur" aria-label={`${title}: kanal oluştur`} className="rounded p-0.5 hover:text-text"><Plus size={14} /></button>}
      </div>
      <ul className="space-y-0.5">
        {channels.map((c) => {
          const active = c.id === activeId;
          const people = voice[c.roomCode] ?? [];
          return (
            <li key={c.id}>
              <Link
                href={`/e/${spaceId}/${c.id}`} data-channel={c.name}
                // Ses kanalına tıklamak doğrudan katılır (Discord'daki gibi)
                onClick={() => { if (c.kind !== "text" && c.id !== connectedId) onJoinVoice?.(c); }}
                className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] transition ${active ? "bg-surface-3 text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
              >
                <span className={c.id === connectedId ? "text-success" : ""}>{icon(c.kind)}</span>
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {isOwner && (
                  <button
                    onClick={async (e) => {
                      e.preventDefault();
                      if (!confirm(`"${c.name}" kanalı ve içindeki mesajlar silinsin mi?`)) return;
                      const r = await fetch(`/api/spaces/${spaceId}/channels/${c.id}`, { method: "DELETE" });
                      if (r.ok) onDeleted();
                    }}
                    title="Kanalı sil" aria-label={`${c.name} kanalını sil`}
                    className="rounded p-0.5 text-muted opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"
                  ><Trash2 size={14} /></button>
                )}
              </Link>
              {people.length > 0 && (
                <ul className="mb-1 ml-7 mt-0.5 space-y-0.5" aria-label={`${c.name} kanalındakiler`}>
                  {people.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm text-muted" data-occupant={p.name}>
                      <Avatar name={p.name} seed={p.seed} size={22} />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.screen && <MonitorUp size={13} className="text-primary" aria-label="Ekran paylaşıyor" />}
                      {p.cam && <Video size={13} aria-label="Kamerası açık" />}
                      {!p.mic && <MicOff size={13} className="text-danger" aria-label="Mikrofonu kapalı" />}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── Ses kanalı girişi ───────── */

function VoiceLobby({ channel, occupants, onJoin, switching }: { channel: ChannelItem; occupants: Occupant[]; onJoin: () => void; switching: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="relative flex h-36 w-36 items-center justify-center">
        <span className="absolute inset-0 animate-orbit-slow rounded-full border border-dashed border-border" />
        <span className="absolute inset-5 rounded-full brand-gradient opacity-90 shadow-[0_0_80px_10px_rgb(155_92_255/0.35)]" />
        <span className="relative text-white">{icon(channel.kind, 40)}</span>
      </div>
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{channel.name}</h2>
        <p className="mt-1 text-muted">
          {occupants.length ? `${occupants.length} kişi şu an burada` : channel.kind === "stage" ? "Sahne şu an boş" : "Şu an kimse yok. İlk sen gir!"}
        </p>
      </div>
      {occupants.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3">
          {occupants.slice(0, 12).map((p) => (
            <div key={p.id} className="flex flex-col items-center gap-1">
              <Avatar name={p.name} seed={p.seed} size={48} />
              <span className="max-w-20 truncate text-xs text-muted">{p.name}</span>
            </div>
          ))}
        </div>
      )}
      <button onClick={onJoin} className="rounded-full brand-gradient glow px-8 py-3 font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
        {switching ? "Bu kanala geç" : channel.kind === "stage" ? "Sahneye gir" : "Ses kanalına katıl"}
      </button>
    </div>
  );
}

/* ───────── Üyeler ───────── */

function MemberList({ members, ownerId, onClose, autoHide }: { members: MemberItem[]; ownerId: string; onClose: () => void; autoHide: boolean }) {
  const [profile, setProfile] = useState<string | null>(null);
  const online = members.filter((m) => m.online);
  const offline = members.filter((m) => !m.online);
  const Row = ({ m }: { m: MemberItem }) => (
    <li>
      <button onClick={() => setProfile(m.id)} className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2 ${m.online ? "" : "opacity-45"}`} data-member={m.name}>
        <AvatarWithStatus name={m.name} seed={m.id} size={32} presence={m.presence} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 truncate text-sm">{m.name}{m.id === ownerId && <span title="Evren sahibi" className="text-xs text-warning">★</span>}</span>
          {m.customStatus && m.online && <span className="block truncate text-xs text-muted">{m.customStatus}</span>}
        </span>
      </button>
    </li>
  );
  return (
    <aside className={`glass-card absolute inset-y-0 right-0 z-30 w-64 flex-col rounded-none border-y-0 border-r-0 lg:static ${autoHide ? "hidden lg:flex" : "flex"}`} aria-label="Üyeler">
      <div className="flex items-center justify-between px-4 py-3 lg:hidden">
        <span className="font-semibold">Üyeler</span>
        <button onClick={onClose} aria-label="Kapat" className="text-muted"><X size={18} /></button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Çevrimiçi — {online.length}</div>
        <ul>{online.map((m) => <Row key={m.id} m={m} />)}</ul>
        {offline.length > 0 && (
          <>
            <div className="px-2 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Çevrimdışı — {offline.length}</div>
            <ul>{offline.map((m) => <Row key={m.id} m={m} />)}</ul>
          </>
        )}
      </div>
      {profile && <ProfileModal userId={profile} onClose={() => setProfile(null)} />}
    </aside>
  );
}

/* ───────── Pencereler ───────── */

function CreateChannelDialog({ spaceId, onClose, onCreated }: { spaceId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<ChannelItem["kind"]>("text");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kinds = useMemo(() => [
    { k: "text" as const, t: "Yazı", d: "Mesajlar, bağlantılar", i: <Hash size={18} /> },
    { k: "voice" as const, t: "Ses", d: "Sesli/görüntülü sohbet", i: <Volume2 size={18} /> },
    { k: "stage" as const, t: "Sahne", d: "Konuşmacılar + dinleyiciler", i: <Radio size={18} /> },
  ], []);
  return (
    <Modal title="Kanal oluştur" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError(null);
          const r = await fetch(`/api/spaces/${spaceId}/channels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, kind }) });
          const d = await r.json().catch(() => ({}));
          setBusy(false);
          if (r.ok) onCreated(d.id); else setError(d.error ?? "Oluşturulamadı");
        }}
      >
        <div className="grid grid-cols-3 gap-2">
          {kinds.map((o) => (
            <button key={o.k} type="button" onClick={() => setKind(o.k)} aria-pressed={kind === o.k}
              className={`rounded-2xl border p-3 text-left transition ${kind === o.k ? "border-primary bg-primary/10" : "border-border hover:bg-surface-2"}`}>
              <span className={kind === o.k ? "text-primary" : "text-muted"}>{o.i}</span>
              <span className="mt-1.5 block text-sm font-medium">{o.t}</span>
              <span className="block text-[11px] leading-tight text-muted">{o.d}</span>
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Kanal adı</span>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-primary">
            <span className="text-muted">{icon(kind, 16)}</span>
            <input name="channel" value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={40}
              placeholder={kind === "text" ? "yeni-kanal" : "Oyun Odası"} className="w-full bg-transparent py-2.5 outline-none" />
          </div>
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={busy || !name.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Kanal oluştur</button>
        </div>
      </form>
    </Modal>
  );
}

function InviteDialog({ spaceId, name, isOwner, onClose }: { spaceId: string; name: string; isOwner: boolean; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(`/api/spaces/${spaceId}/invite`).then((r) => r.json()).then((d) => { if (!off) setCode(d.code); }).catch(() => {});
    return () => { off = true; };
  }, [spaceId]);
  const link = code ? `${window.location.origin}/davet/${code}` : "";
  return (
    <Modal title={`${name} Evren'ine davet et`} subtitle="Bu bağlantıyı alan herkes hesabıyla Evren'e katılabilir." onClose={onClose}>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-2/60 p-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate font-mono text-sm" data-testid="invite-link">{link || "…"}</span>
        <button disabled={!code} onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="flex items-center gap-1.5 rounded-lg brand-gradient px-3 py-2 text-sm font-semibold text-white">
          {copied ? <Check size={14} /> : <Link2 size={14} />} {copied ? "Kopyalandı" : "Kopyala"}
        </button>
      </div>
      {isOwner && (
        <button
          onClick={async () => {
            if (!confirm("Eski davet bağlantısı çalışmaz olacak. Yenilensin mi?")) return;
            const r = await fetch(`/api/spaces/${spaceId}/invite`, { method: "POST" });
            if (r.ok) setCode((await r.json()).code);
          }}
          className="mt-3 flex items-center gap-1.5 text-xs text-muted hover:text-text"
        ><RefreshCw size={12} /> Bağlantıyı yenile</button>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-muted"><Settings2 size={14} className="mt-0.5 shrink-0" /> Hesabı olmayan biriyle hızlıca konuşmak için ana sayfadaki &quot;Yeni görüşme&quot; bağlantısını kullanabilirsin.</p>
    </Modal>
  );
}


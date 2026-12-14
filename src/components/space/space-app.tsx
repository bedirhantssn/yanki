"use client";

import { isTextKind, type Kind } from "@/lib/channel-kinds";
import { ACTIVITY_TYPES, activityText, type Activity } from "@/lib/activity";
import { ChannelSettingsDialog, InviteCreator } from "./moderation";
import { openProfile } from "../profile-host";
import { requestWatch } from "@/lib/watch-intent";
import { ForumChannel } from "./forum";
import { EventsButton, type SpaceEvent } from "./events";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Hash, Volume2, Radio, Plus, ChevronDown, UserPlus, Trash2, LogOut, Users, Menu, X, MicOff, Video,
  Check, Link2, RefreshCw, Settings2, Settings, Search, PlusCircle, FolderPlus, MessagesSquare, Megaphone, Cog,
} from "lucide-react";
import { Avatar, PeopleMeta, type PersonMeta } from "../avatar";
import { Name } from "../name";
import type { Me } from "../profile-dialog";
import { TextChannel } from "./text-channel";
import { UserPanel, VoicePanel } from "./user-panel";
import { AvatarWithStatus, ProfileModal, type Presence } from "../profile-card";
import { CreateSpaceDialog, JoinSpaceDialog, Modal } from "./dialogs";
import { SpaceSettings } from "./space-settings";
import { UserMenuProvider, useUserMenu } from "../user-context-menu";
import { openSwitcher } from "../app/quick-switcher";
import { Rail, type SpaceSummary } from "../app/rail";
import { useVoiceHost } from "../app/voice-host";
import { has, PERM } from "@/lib/permissions";

export type ChannelItem = { id: string; name: string; kind: Kind; slowmode?: number; topic?: string | null; roomCode: string; unread?: boolean; categoryId?: string | null };
export type CategoryItem = { id: string; name: string; position: number };
export type MemberItem = {
  id: string; name: string; image: string | null; tag: string | null; deco?: string | null; nameStyle?: string | null; role: string; roleIds: string[];
  online: boolean; presence: Presence; customStatus: string | null;
  nick?: string | null; timeoutUntil?: number | null; activity?: Activity | null;
};
export type RoleItem = { id: string; name: string; color: string | null; position: number; permissions: number; hoist: boolean };
export type Occupant = { id: string; name: string; seed: string; mic: boolean; cam: boolean; screen: boolean };
export type { SpaceSummary };

export type SpaceState = {
  channels: ChannelItem[]; members: MemberItem[]; voice: Record<string, Occupant[]>;
  roles: RoleItem[]; me: { perms: number; top: number; owner: boolean };
  categories: CategoryItem[];
  unreadSpaces: string[];
  emojis: SpaceEmoji[];
  stickers: SpaceSticker[];
  events: SpaceEvent[];
};
export type SpaceEmoji = { id: string; name: string; animated: boolean };
export type SpaceSticker = { id: string; name: string; url: string };

const icon = (k: ChannelItem["kind"], size = 18) =>
  k === "text" ? <Hash size={size} /> : k === "forum" ? <MessagesSquare size={size} /> : k === "announcement" ? <Megaphone size={size} /> : k === "stage" ? <Radio size={size} /> : <Volume2 size={size} />;

/** Üyenin en yüksek rengi olan rolü (adının rengi) ve en yüksek "ayrı göster" rolü (listedeki grubu). */
function roleInfo(m: MemberItem, roles: RoleItem[]) {
  const mine = roles.filter((r) => m.roleIds.includes(r.id)).sort((a, b) => b.position - a.position);
  return { color: mine.find((r) => r.color)?.color ?? null, group: mine.find((r) => r.hoist) ?? null };
}

/** Evren ekranı: solda şerit ve kanallar, ortada seçili kanal, sağda rollere göre üyeler. */
export function SpaceApp({ space, spaces, initial, me }: {
  space: SpaceSummary; spaces: SpaceSummary[]; initial: SpaceState; me: Me;
}) {
  const router = useRouter();
  const params = useParams<{ channelId?: string }>();
  const channelId = params.channelId;
  const [state, setState] = useState<SpaceState>(initial);
  const isOwner = space.ownerId === me.id;
  const can = (bit: number) => has(state.me.perms, bit);
  const host = useVoiceHost();

  // Anlık durum: kanallar, kim çevrimiçi, ses kanallarında kimler var, roller
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/spaces/${space.id}/state`).catch(() => null);
    if (r?.status === 404) { router.push("/me"); router.refresh(); return; } // Evren silindi ya da çıkarıldık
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
      const first = state.channels.find((c) => isTextKind(c.kind)) ?? state.channels[0];
      if (first) router.replace(`/e/${space.id}/${first.id}`);
    }
  }, [current, state.channels, space.id, router]);

  // Ses: tıklanan kanala doğrudan bağlan (bağlantı uygulama genelinde yaşar)
  const joinVoice = useCallback((c: ChannelItem) => host.join({
    key: c.id,
    room: { code: c.roomCode, name: c.name, kind: c.kind === "stage" ? "stage" : "meeting", isOwner: has(state.me.perms, PERM.MUTE_MEMBERS), persistent: true },
    title: c.name, subtitle: space.name, href: `/e/${space.id}/${c.id}`,
  }), [host, space.id, space.name, state.me.perms]);
  const inVoiceHere = host.voice && state.channels.some((c) => c.id === host.voice!.key) ? host.voice.key : undefined;

  const [navOpen, setNavOpen] = useState(false);
  // Üye listesi: kullanıcı seçmediyse geniş ekranda açık, telefonda kapalı (CSS ile; sunucu/istemci aynı çizer)
  const [membersPref, setMembersPref] = useState<boolean | null>(null);
  const toggleMembers = () => setMembersPref((p) => (p === null ? !window.matchMedia("(min-width: 1024px)").matches : !p));
  const [dialog, setDialog] = useState<null | "space" | "join" | "channel" | "invite" | "settings" | "category">(null);
  const [editChannel, setEditChannel] = useState<ChannelItem | null>(null);
  const meMember = state.members.find((x) => x.id === me.id);
  const memberInfo = useCallback((id: string) => {
    const x = state.members.find((y) => y.id === id);
    return x ? { nick: x.nick ?? null, timeoutUntil: x.timeoutUntil ?? null, member: true } : { nick: null, timeoutUntil: null, member: false };
  }, [state.members]);
  const [newChannelCat, setNewChannelCat] = useState<string | null>(null);
  const addChannel = (cat: string | null) => { setNewChannelCat(cat); setDialog("channel"); };

  // Kişi bilgileri (resim, etiket, rol rengi): mesajlar, ses listesi ve kutucuklar kullanır
  const meta = useMemo(() => {
    const m = new Map<string, PersonMeta>();
    for (const x of state.members) m.set(x.id, { image: x.image, tag: x.tag, deco: x.deco, nameStyle: x.nameStyle, nick: x.nick, color: roleInfo(x, state.roles).color });
    if (me.image) m.set(me.id, { ...m.get(me.id), image: me.image });
    return m;
  }, [state.members, state.roles, me.image, me.id]);

  return (
    <PeopleMeta.Provider value={meta}>
    <UserMenuProvider meId={me.id} space={{
      id: space.id, ownerId: space.ownerId, canKick: can(PERM.KICK_MEMBERS), onKicked: refresh,
      canBan: can(PERM.BAN_MEMBERS), canTimeout: can(PERM.MODERATE_MEMBERS), canNick: can(PERM.MANAGE_NICKNAMES), info: memberInfo,
    }}>
    <div className="flex h-dvh overflow-hidden">
      {/* Telefon: soldan açılan menü */}
      {navOpen && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden" onClick={() => setNavOpen(false)} />}
      <div className={`fixed inset-y-0 left-0 z-50 flex max-md:transition-transform md:static md:translate-x-0 ${navOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Rail spaces={spaces} activeId={space.id} unread={state.unreadSpaces} onCreate={() => setDialog("space")} onJoin={() => setDialog("join")} />
        <aside className="glass-card flex w-64 flex-col rounded-none border-y-0 border-l-0">
          <SpaceHeader
            name={space.name} banner={space.bannerImage} isOwner={isOwner}
            canChannels={can(PERM.MANAGE_CHANNELS)} canSettings={can(PERM.MANAGE_ROLES) || can(PERM.KICK_MEMBERS) || can(PERM.MANAGE_SPACE) || can(PERM.BAN_MEMBERS) || can(PERM.VIEW_AUDIT_LOG)}
            onInvite={() => setDialog("invite")} onChannel={() => addChannel(null)} onCategory={() => setDialog("category")} onSettings={() => setDialog("settings")}
            onLeave={async () => {
              if (!confirm(`"${space.name}" Evren'inden ayrılmak istiyor musun?`)) return;
              const r = await fetch(`/api/spaces/${space.id}/leave`, { method: "POST" });
              if (r.ok) { if (inVoiceHere) host.leave(); router.push("/me"); router.refresh(); }
            }}
            onDelete={async () => {
              if (!confirm(`"${space.name}" ve tüm kanalları, mesajları kalıcı olarak silinsin mi?`)) return;
              const r = await fetch(`/api/spaces/${space.id}`, { method: "DELETE" });
              if (r.ok) { if (inVoiceHere) host.leave(); router.push("/me"); router.refresh(); }
            }}
          />
          <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-3" aria-label="Kanallar" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setNavOpen(false); }}>
            <EventsButton spaceId={space.id} events={state.events} channels={state.channels} canManage={can(PERM.MANAGE_EVENTS)} meId={me.id} onChanged={refresh}
              onJoinChannel={(id) => { const c = state.channels.find((x) => x.id === id); if (c) { router.push(`/e/${space.id}/${c.id}`); joinVoice(c); } }} />
            {/* Kategorisiz kanallar (yazı / ses), sonra kategoriler */}
            {[
              { key: "text", title: "Yazı kanalları", list: state.channels.filter((c) => !c.categoryId && isTextKind(c.kind)) },
              { key: "voice", title: "Ses kanalları", list: state.channels.filter((c) => !c.categoryId && !isTextKind(c.kind)) },
            ].filter((g) => g.list.length || !state.categories.length).map((g) => (
              <ChannelGroup key={g.key} title={g.title} channels={g.list}
                spaceId={space.id} activeId={channelId} canManage={can(PERM.MANAGE_CHANNELS)} voice={state.voice}
                connectedId={host.connected ? inVoiceHere : undefined}
                onAdd={() => addChannel(null)} onDeleted={refresh} onJoinVoice={joinVoice} onEdit={setEditChannel} />
            ))}
            {state.categories.map((cat) => (
              <ChannelGroup key={cat.id} title={cat.name} categoryId={cat.id} channels={state.channels.filter((c) => c.categoryId === cat.id)}
                spaceId={space.id} activeId={channelId} canManage={can(PERM.MANAGE_CHANNELS)} voice={state.voice}
                connectedId={host.connected ? inVoiceHere : undefined}
                onAdd={() => addChannel(cat.id)} onDeleted={refresh} onJoinVoice={joinVoice} onEdit={setEditChannel} />
            ))}
          </nav>
          <VoicePanel />
          <UserPanel me={me} />
        </aside>
      </div>

      {/* Orta alan */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
          <button onClick={() => setNavOpen(true)} aria-label="Kanalları aç" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 md:hidden"><Menu size={20} /></button>
          {current && <span className="text-muted">{icon(current.kind, 20)}</span>}
          <h1 className="shrink-0 truncate font-semibold">{current?.name ?? ""}</h1>
          {current?.topic && <><span className="hidden h-5 w-px bg-border sm:block" /><p className="hidden min-w-0 truncate text-sm text-muted sm:block" title={current.topic} data-topic>{current.topic}</p></>}
          <div className="ml-auto flex items-center gap-1">
            <button onClick={openSwitcher} title="Ara (Ctrl+K)" aria-label="Ara" className="hidden items-center gap-2 rounded-lg bg-black/30 px-3 py-1.5 text-sm text-muted hover:text-text sm:flex"><Search size={15} /> Ara <kbd className="rounded bg-surface-3 px-1 text-[10px]">Ctrl K</kbd></button>
            <button onClick={() => setDialog("invite")} title="Davet et" aria-label="Davet et" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-text"><UserPlus size={18} /></button>
            <button onClick={toggleMembers} title="Üyeler" aria-label="Üyeler" className={`rounded-lg p-2 hover:bg-surface-2 ${membersPref === false ? "text-muted" : "text-text"}`}><Users size={18} /></button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            {current && (current.kind === "text" || current.kind === "announcement") && (
              <TextChannel key={current.id} base={`/api/spaces/${space.id}/channels/${current.id}/messages`}
                title={`#${current.name}`} welcome={`#${current.name} kanalına hoş geldin!`}
                sub={current.kind === "announcement" ? `Duyurular burada. Yalnızca yetkililer yazabilir.` : `Burası #${current.name} kanalının başlangıcı.`} me={me}
                icon={current.kind === "announcement" ? <span className="flex h-16 w-16 items-center justify-center rounded-full brand-gradient text-white"><Megaphone size={30} /></span> : undefined}
                canModerate={can(PERM.MANAGE_MESSAGES)} emojis={state.emojis} stickers={state.stickers}
                readOnly={current.kind === "announcement" && !can(PERM.MANAGE_MESSAGES) && !can(PERM.MANAGE_CHANNELS) ? "Bu bir duyuru kanalı. Yalnızca yetkililer yazabilir; tepki verebilir ve konu açabilirsin." : undefined}
                lockedUntil={meMember?.timeoutUntil ?? null} slowmode={can(PERM.MANAGE_MESSAGES) ? 0 : current.slowmode ?? 0} />
            )}
            {current?.kind === "forum" && (
              <ForumChannel key={current.id} base={`/api/spaces/${space.id}/channels/${current.id}/messages`} name={current.name} topic={current.topic ?? null} me={me}
                canModerate={can(PERM.MANAGE_MESSAGES)} emojis={state.emojis} stickers={state.stickers} lockedUntil={meMember?.timeoutUntil ?? null} />
            )}
            {current && !isTextKind(current.kind) && (
              host.voice?.key === current.id
                // Görüşme uygulama katmanında; burası onun yerleşeceği sahne
                ? <div className="absolute inset-0" data-voice-stage={current.id} />
                : <VoiceLobby channel={current} occupants={state.voice[current.roomCode] ?? []} onJoin={() => joinVoice(current)} switching={!!host.voice} />
            )}
          </div>
          {membersPref !== false && (
            <MemberList members={state.members} roles={state.roles} ownerId={space.ownerId} onClose={() => setMembersPref(false)} autoHide={membersPref === null} />
          )}
        </div>
      </main>

      {dialog === "space" && <CreateSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "join" && <JoinSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "category" && (
        <CreateCategoryDialog spaceId={space.id} onClose={() => setDialog(null)} onCreated={async () => { setDialog(null); await refresh(); }} />
      )}
      {dialog === "channel" && (
        <CreateChannelDialog spaceId={space.id} categoryId={newChannelCat} categories={state.categories} onClose={() => setDialog(null)}
          onCreated={async (id) => { setDialog(null); await refresh(); router.push(`/e/${space.id}/${id}`); }} />
      )}
      {editChannel && <ChannelSettingsDialog spaceId={space.id} channel={editChannel} onClose={() => setEditChannel(null)} onDone={refresh} />}
      {dialog === "invite" && <InviteDialog spaceId={space.id} name={space.name} canRenew={can(PERM.MANAGE_SPACE)} onClose={() => setDialog(null)} />}
      {dialog === "settings" && (
        <SpaceSettings space={space} state={state} meId={me.id} onClose={() => setDialog(null)} onChanged={refresh} />
      )}
    </div>
    </UserMenuProvider>
    </PeopleMeta.Provider>
  );
}

/* ───────── Evren başlığı ve menüsü ───────── */

function SpaceHeader({ name, banner, isOwner, canChannels, canSettings, onInvite, onChannel, onCategory, onSettings, onLeave, onDelete }: {
  name: string; banner?: string | null; isOwner: boolean; canChannels: boolean; canSettings: boolean;
  onInvite: () => void; onChannel: () => void; onCategory: () => void; onSettings: () => void; onLeave: () => void; onDelete: () => void;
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
      <button onClick={() => setOpen(!open)} aria-expanded={open}
        className={`relative flex w-full items-center justify-between px-4 font-semibold ${banner ? "h-32 items-start bg-cover bg-center pt-3 text-white" : "h-14 hover:bg-surface-2"}`}
        style={banner ? { backgroundImage: `linear-gradient(to bottom, rgb(0 0 0 / 0.55), transparent 60%), url(${banner})` } : undefined}
        data-space-banner={banner ? "image" : undefined}>
        <span className="truncate">{name}</span>
        {open ? <X size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div className="glass-card absolute inset-x-2 top-full z-30 mt-1 space-y-0.5 rounded-xl p-1.5" onClick={() => setOpen(false)}>
          <button onClick={onInvite} className={`${item} text-primary`}><span className="flex items-center gap-2.5"><UserPlus size={16} /> Evren&apos;e davet et</span></button>
          {canSettings && <button onClick={onSettings} className={item}><span className="flex items-center gap-2.5"><Settings size={16} /> Evren ayarları</span></button>}
          {canChannels && <button onClick={onChannel} className={item}><span className="flex items-center gap-2.5"><PlusCircle size={16} /> Kanal oluştur</span></button>}
          {canChannels && <button onClick={onCategory} className={item}><span className="flex items-center gap-2.5"><FolderPlus size={16} /> Kategori oluştur</span></button>}
          <div className="my-1 h-px bg-border" />
          {isOwner
            ? <button onClick={onDelete} className={`${item} text-danger`}><span className="flex items-center gap-2.5"><Trash2 size={16} /> Evreni sil</span></button>
            : <button onClick={onLeave} className={`${item} text-danger`}><span className="flex items-center gap-2.5"><LogOut size={16} /> Evren&apos;den ayrıl</span></button>}
        </div>
      )}
    </div>
  );
}

/* ───────── Kanal listesi ───────── */

function ChannelGroup({ title, categoryId, channels, spaceId, activeId, connectedId, canManage, voice, onAdd, onDeleted, onJoinVoice, onEdit }: {
  title: string; categoryId?: string; channels: ChannelItem[]; spaceId: string; activeId?: string; connectedId?: string; canManage: boolean;
  voice: Record<string, Occupant[]>; onAdd: () => void; onDeleted: () => void; onJoinVoice?: (c: ChannelItem) => void; onEdit?: (c: ChannelItem) => void;
}) {
  const openMenu = useUserMenu();
  const router = useRouter();
  // Kategori daraltılınca yalnızca etkin/bağlı/okunmamış kanallar görünür (tercih tarayıcıda saklanır)
  const storeKey = categoryId ? `topx:cat:${categoryId}` : null;
  const collapsed = useSyncExternalStore(
    (cb) => { window.addEventListener("topx:cat", cb); return () => window.removeEventListener("topx:cat", cb); },
    () => (storeKey ? localStorage.getItem(storeKey) === "1" : false),
    () => false,
  );
  const toggle = () => { if (!storeKey) return; localStorage.setItem(storeKey, collapsed ? "0" : "1"); window.dispatchEvent(new Event("topx:cat")); };
  const visible = collapsed ? channels.filter((c) => c.id === activeId || c.id === connectedId || c.unread) : channels;
  return (
    <div data-category={categoryId ? title : undefined}>
      <div className="group flex items-center justify-between px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
        {categoryId ? (
          <button onClick={toggle} aria-expanded={!collapsed} className="flex min-w-0 items-center gap-0.5 hover:text-text">
            <ChevronDown size={12} className={collapsed ? "-rotate-90" : ""} /><span className="truncate">{title}</span>
          </button>
        ) : <span className="px-1">{title}</span>}
        <span className="flex items-center gap-0.5">
          {canManage && categoryId && (
            <button onClick={async () => { if (!confirm(`"${title}" kategorisi silinsin mi? İçindeki kanallar silinmez.`)) return; const r = await fetch(`/api/spaces/${spaceId}/categories/${categoryId}`, { method: "DELETE" }); if (r.ok) onDeleted(); }}
              title="Kategoriyi sil" aria-label={`${title} kategorisini sil`} className="rounded p-0.5 opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 size={12} /></button>
          )}
          {canManage && <button onClick={onAdd} title="Kanal oluştur" aria-label={`${title}: kanal oluştur`} className="rounded p-0.5 hover:text-text"><Plus size={14} /></button>}
        </span>
      </div>
      <ul className="space-y-0.5">
        {visible.map((c) => {
          const active = c.id === activeId;
          const people = voice[c.roomCode] ?? [];
          return (
            <li key={c.id}>
              <Link
                href={`/e/${spaceId}/${c.id}`} data-channel={c.name}
                // Ses kanalına tıklamak doğrudan katılır (Discord'daki gibi)
                onClick={() => { if (!isTextKind(c.kind) && c.id !== connectedId) onJoinVoice?.(c); }}
                data-unread={c.unread && !active ? "true" : undefined}
                className={`group relative flex items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] transition ${active ? "bg-surface-3 text-text" : c.unread ? "font-semibold text-text hover:bg-surface-2" : "text-muted hover:bg-surface-2 hover:text-text"}`}
              >
                {c.unread && !active && <span className="absolute -left-2 h-2 w-1 rounded-r-full bg-text" aria-label="Okunmamış mesaj var" />}
                <span className={c.id === connectedId ? "text-success" : ""}>{icon(c.kind)}</span>
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {canManage && (
                  <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEdit?.(c); }} title="Kanalı düzenle" aria-label={`${c.name} kanalını düzenle`}
                    className="rounded p-0.5 text-muted opacity-0 hover:text-text group-hover:opacity-100 focus:opacity-100"><Cog size={14} /></button>
                )}
                {canManage && (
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
                    <li key={p.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm text-muted hover:bg-surface-2" data-occupant={p.name}
                      onContextMenu={(e) => openMenu(e, p.seed, p.name)} onClick={() => openProfile(p.seed)}>
                      <Avatar name={p.name} seed={p.seed} size={22} />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.screen && (
                        <button type="button" title="Yayını izle" aria-label={`${p.name} yayınını izle`} data-watch-live={p.name}
                          onClick={(e) => { e.stopPropagation(); requestWatch(p.seed); if (c.id !== connectedId) onJoinVoice?.(c); router.push(`/e/${spaceId}/${c.id}`); }}
                          className="rounded bg-danger px-1 text-[9px] font-bold tracking-wider text-white hover:brightness-125">CANLI</button>
                      )}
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

/* ───────── Üyeler (rollere göre gruplu) ───────── */

function MemberList({ members, roles, ownerId, onClose, autoHide }: {
  members: MemberItem[]; roles: RoleItem[]; ownerId: string; onClose: () => void; autoHide: boolean;
}) {
  const [profile, setProfile] = useState<string | null>(null);
  const openMenu = useUserMenu();
  // Çevrimiçi üyeler en yüksek "ayrı göster" rolüne göre gruplanır; kalanlar "Çevrimiçi", sonra "Çevrimdışı"
  const groups = useMemo(() => {
    const byRole = new Map<string, MemberItem[]>();
    const plain: MemberItem[] = [];
    const offline: MemberItem[] = [];
    for (const m of members) {
      if (!m.online) { offline.push(m); continue; }
      const g = roleInfo(m, roles).group;
      if (g) byRole.set(g.id, [...(byRole.get(g.id) ?? []), m]); else plain.push(m);
    }
    const out: { key: string; title: string; color?: string | null; list: MemberItem[] }[] = [];
    for (const r of [...roles].sort((a, b) => b.position - a.position)) {
      const l = byRole.get(r.id);
      if (l?.length) out.push({ key: r.id, title: r.name, color: r.color, list: l });
    }
    if (plain.length) out.push({ key: "online", title: "Çevrimiçi", list: plain });
    if (offline.length) out.push({ key: "offline", title: "Çevrimdışı", list: offline });
    return out;
  }, [members, roles]);

  return (
    <aside className={`glass-card absolute inset-y-0 right-0 z-30 w-64 flex-col rounded-none border-y-0 border-r-0 lg:static ${autoHide ? "hidden lg:flex" : "flex"}`} aria-label="Üyeler">
      <div className="flex items-center justify-between px-4 py-3 lg:hidden">
        <span className="font-semibold">Üyeler</span>
        <button onClick={onClose} aria-label="Kapat" className="text-muted"><X size={18} /></button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {groups.map((g) => (
          <div key={g.key} data-group={g.title}>
            <div className="flex items-center gap-2 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {g.color && <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />}
              {g.title} — {g.list.length}
            </div>
            <ul>
              {g.list.map((m) => (
                <li key={m.id}>
                  <button onClick={() => setProfile(m.id)} onContextMenu={(e) => openMenu(e, m.id, m.name)} className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2 ${m.online ? "" : "opacity-45"}`} data-member={m.name}>
                    <AvatarWithStatus name={m.name} seed={m.id} size={32} presence={m.presence} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-sm">
                        <Name id={m.id} name={m.name} />
                        {m.id === ownerId && <span title="Evren sahibi" className="text-xs text-warning">★</span>}
                      </span>
                      {m.online && (m.activity || m.customStatus) && <span className="block truncate text-xs text-muted" data-activity={m.activity ? activityText(m.activity)! : undefined}>{m.activity ? <><b className="font-semibold">{ACTIVITY_TYPES.find((t) => t.id === m.activity!.type)?.label}</b> {m.activity.name}</> : m.customStatus}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {profile && <ProfileModal userId={profile} onClose={() => setProfile(null)} />}
    </aside>
  );
}

/* ───────── Pencereler ───────── */

function CreateChannelDialog({ spaceId, categoryId, categories, onClose, onCreated }: {
  spaceId: string; categoryId: string | null; categories: CategoryItem[]; onClose: () => void; onCreated: (id: string) => void;
}) {
  const [kind, setKind] = useState<ChannelItem["kind"]>("text");
  const [cat, setCat] = useState<string>(categoryId ?? "");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kinds = useMemo(() => [
    { k: "text" as const, t: "Yazı", d: "Mesajlar, bağlantılar", i: <Hash size={18} /> },
    { k: "announcement" as const, t: "Duyuru", d: "Yalnızca yetkililer yazar", i: <Megaphone size={18} /> },
    { k: "forum" as const, t: "Forum", d: "Başlıklı gönderiler ve konular", i: <MessagesSquare size={18} /> },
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
          const r = await fetch(`/api/spaces/${spaceId}/channels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, kind, categoryId: cat || null }) });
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
              placeholder={isTextKind(kind) ? "yeni-kanal" : "Oyun Odası"} className="w-full bg-transparent py-2.5 outline-none" />
          </div>
        </label>
        {categories.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Kategori</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategori" className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none">
              <option value="">Kategorisiz</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={busy || !name.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Kanal oluştur</button>
        </div>
      </form>
    </Modal>
  );
}

function InviteDialog({ spaceId, name, canRenew, onClose }: { spaceId: string; name: string; canRenew: boolean; onClose: () => void }) {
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
      {canRenew && (
        <button
          onClick={async () => {
            if (!confirm("Eski davet bağlantısı çalışmaz olacak. Yenilensin mi?")) return;
            const r = await fetch(`/api/spaces/${spaceId}/invite`, { method: "POST" });
            if (r.ok) setCode((await r.json()).code);
          }}
          className="mt-3 flex items-center gap-1.5 text-xs text-muted hover:text-text"
        ><RefreshCw size={12} /> Bağlantıyı yenile</button>
      )}
      <InviteCreator spaceId={spaceId} />
      <p className="mt-4 flex items-start gap-2 text-xs text-muted"><Settings2 size={14} className="mt-0.5 shrink-0" /> Davet edilen kişinin bir TopXCosmun hesabı olmalı; yoksa bağlantıdan kayıt olabilir.</p>
    </Modal>
  );
}


function CreateCategoryDialog({ spaceId, onClose, onCreated }: { spaceId: string; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Kategori oluştur" subtitle="Kanalları başlıklar altında topla (ör. Genel, Oyun, Müzik)." onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const r = await fetch(`/api/spaces/${spaceId}/categories`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) onCreated(); else setError(d.error ?? "Oluşturulamadı");
      }}>
        <input name="category" value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={40} placeholder="Yeni kategori" aria-label="Kategori adı"
          className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary" />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={!name.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Kategori oluştur</button>
        </div>
      </form>
    </Modal>
  );
}

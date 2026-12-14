"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AtSign, Check, Plus, Menu, MessageSquare, Phone, PhoneCall, UserMinus, UserPlus, Users, X } from "lucide-react";
import { Avatar, PeopleMeta, type PersonMeta } from "../avatar";
import { Name } from "../name";
import { AvatarWithStatus, ProfileModal, presenceLabel, type Presence } from "../profile-card";
import type { Me } from "../profile-dialog";
import { Rail, type SpaceSummary } from "../app/rail";
import { useVoiceHost } from "../app/voice-host";
import { UserPanel, VoicePanel } from "../space/user-panel";
import { CreateSpaceDialog, JoinSpaceDialog } from "../space/dialogs";
import { TextChannel } from "../space/text-channel";
import { UserMenuProvider, useUserMenu } from "../user-context-menu";
import { openSwitcher } from "../app/quick-switcher";
import { activityText, type Activity } from "@/lib/activity";
import { CreateGroupDialog, GroupLink, GroupView, type GroupItem } from "./groups";

type Friend = { id: string; name: string; username: string | null; image: string | null; tag: string | null; deco?: string | null; nameStyle?: string | null; activity?: Activity | null; status: string; customStatus: string | null; online?: boolean };
type HomeState = {
  friends: Friend[]; incoming: Friend[]; outgoing: Friend[];
  dms: { id: string; unread?: boolean; user: { id: string; name: string; image: string | null; tag: string | null; deco?: string | null; nameStyle?: string | null } }[];
  unreadSpaces?: string[];
  active: { userId: string; place: string }[];
  calls: { dmId: string; userId: string; name: string }[];
  groups: (GroupItem & { last: number })[];
  groupCalls: { groupId: string; userId: string; name: string; group: string | null }[];
};
const EMPTY: HomeState = { friends: [], incoming: [], outgoing: [], dms: [], active: [], calls: [], groups: [], groupCalls: [] };

/** Ana ekran: arkadaşlar, DM'ler ve "Şimdi Aktif". Ses bağlantısı uygulama katmanında yaşar. */
export function HomeApp({ spaces, me }: { spaces: SpaceSummary[]; me: Me }) {
  const router = useRouter();
  const { dmId, groupId } = useParams<{ dmId?: string; groupId?: string }>();
  const [state, setState] = useState<HomeState>(EMPTY);
  const [navOpen, setNavOpen] = useState(false);
  const [dialog, setDialog] = useState<null | "space" | "join" | "group">(null);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/home").catch(() => null);
    if (r?.ok) setState(await r.json());
  }, []);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(first); clearInterval(t); window.removeEventListener("focus", refresh); };
  }, [refresh]);

  const openDm = useCallback(async (userId: string) => {
    const r = await fetch("/api/dms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { await refresh(); router.push(`/me/${d.id}`); }
  }, [refresh, router]);

  const meta = useMemo(() => {
    const m = new Map<string, PersonMeta>();
    for (const f of [...state.friends, ...state.incoming, ...state.outgoing]) m.set(f.id, { image: f.image, tag: f.tag, deco: f.deco, nameStyle: f.nameStyle });
    for (const d of state.dms) m.set(d.user.id, { image: d.user.image, tag: d.user.tag, deco: d.user.deco, nameStyle: d.user.nameStyle });
    m.set(me.id, { ...m.get(me.id), image: me.image, deco: me.deco, nameStyle: me.nameStyle });
    return m;
  }, [state, me.id, me.image, me.deco, me.nameStyle]);

  return (
    <PeopleMeta.Provider value={meta}>
    <UserMenuProvider meId={me.id}>
      <div className="flex h-dvh overflow-hidden">
        {navOpen && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden" onClick={() => setNavOpen(false)} />}
        <div className={`fixed inset-y-0 left-0 z-50 flex max-md:transition-transform md:static md:translate-x-0 ${navOpen ? "translate-x-0" : "-translate-x-full"}`}>
          <Rail spaces={spaces} activeId={null} unread={state.unreadSpaces} onCreate={() => setDialog("space")} onJoin={() => setDialog("join")} />
          <aside className="glass-card flex w-64 flex-col rounded-none border-y-0 border-l-0">
            <div className="border-b border-border p-2.5">
              <button onClick={openSwitcher} className="w-full rounded-lg bg-black/30 px-3 py-1.5 text-left text-sm text-muted hover:text-text">Sohbet bul ya da başlat</button>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 py-3" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setNavOpen(false); }}>
              <Link href="/me" className={`flex items-center gap-3 rounded-lg px-3 py-2 ${!dmId && !groupId ? "bg-surface-3" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
                <Users size={20} /> <span className="flex-1 font-medium">Arkadaşlar</span>
                {state.incoming.length > 0 && <span className="rounded-full bg-danger px-1.5 text-xs font-bold text-white" aria-label="Bekleyen istek">{state.incoming.length}</span>}
              </Link>
              <div className="flex items-center justify-between px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Direkt mesajlar
                <button onClick={() => setDialog("group")} aria-label="Grup DM oluştur" title="Grup DM oluştur" className="rounded p-0.5 hover:text-text"><Plus size={14} /></button>
              </div>
              <ul className="space-y-0.5">
                {state.groups.map((g) => <GroupLink key={g.id} g={g} active={groupId === g.id} ringing={state.groupCalls.some((c) => c.groupId === g.id)} meId={me.id} />)}
                {state.dms.map((d) => {
                  const f = state.friends.find((x) => x.id === d.user.id);
                  const ringing = state.calls.some((c) => c.dmId === d.id);
                  return <DmLink key={d.id} d={d} active={dmId === d.id} presence={(f?.online ? f.status : "offline") as Presence} ringing={ringing} />;
                })}
                {!state.dms.length && !state.groups.length && <li className="px-3 py-2 text-xs text-muted">Bir arkadaşına mesaj gönderince burada görünür.</li>}
              </ul>
            </nav>
            <VoicePanel />
            <UserPanel me={me} />
          </aside>
        </div>

        <main className="flex min-w-0 flex-1 flex-col">
          {state.calls.filter((c) => c.dmId !== dmId).map((c) => (
            <div key={c.dmId} role="alert" className="flex items-center gap-3 border-b border-success/30 bg-success/10 px-4 py-2 text-sm">
              <PhoneCall size={16} className="animate-pulse text-success" /> <b>{c.name}</b> seni arıyor
              <Link href={`/me/${c.dmId}`} className="ml-auto rounded-full bg-success px-3 py-1 text-xs font-semibold text-black">Aç</Link>
            </div>
          ))}
          {state.groupCalls.filter((c) => c.groupId !== groupId).map((c) => (
            <div key={c.groupId} role="alert" className="flex items-center gap-3 border-b border-success/30 bg-success/10 px-4 py-2 text-sm">
              <PhoneCall size={16} className="animate-pulse text-success" /> <b>{c.name}</b> grup aramasında{c.group ? <> ({c.group})</> : null}
              <Link href={`/me/g/${c.groupId}`} className="ml-auto rounded-full bg-success px-3 py-1 text-xs font-semibold text-black">Aç</Link>
            </div>
          ))}
          {groupId
            ? <GroupView key={groupId} groupId={groupId} me={me} friends={state.friends} ringing={state.groupCalls.some((c) => c.groupId === groupId)} onMenu={() => setNavOpen(true)} onChanged={refresh} />
            : dmId
            ? <DmView key={dmId} dmId={dmId} me={me} onMenu={() => setNavOpen(true)} ringing={state.calls.some((c) => c.dmId === dmId)} onChanged={refresh} />
            : <FriendsView state={state} onMenu={() => setNavOpen(true)} onChanged={refresh} openDm={openDm} />}
        </main>
      </div>
      {dialog === "space" && <CreateSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "join" && <JoinSpaceDialog onClose={() => setDialog(null)} />}
      {dialog === "group" && <CreateGroupDialog friends={state.friends} onClose={() => setDialog(null)} />}
    </UserMenuProvider>
    </PeopleMeta.Provider>
  );
}

/* ───────── Arkadaşlar ───────── */

type Tab = "online" | "all" | "pending" | "add";

function FriendsView({ state, onMenu, onChanged, openDm }: { state: HomeState; onMenu: () => void; onChanged: () => Promise<void>; openDm: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>("online");
  const [profile, setProfile] = useState<string | null>(null);
  const list = tab === "online" ? state.friends.filter((f) => f.online) : state.friends;
  const tabBtn = (t: Tab, label: string, badge = 0) => (
    <button onClick={() => setTab(t)} aria-pressed={tab === t}
      className={`relative rounded-lg px-3 py-1 text-sm font-medium ${t === "add" ? (tab === t ? "text-success" : "bg-success text-black") : tab === t ? "bg-surface-3" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
      {label}{badge > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-xs text-white">{badge}</span>}
    </button>
  );
  const remove = async (f: Friend, ask: string) => {
    if (ask && !confirm(ask)) return;
    await fetch(`/api/friends/${f.id}`, { method: "DELETE" });
    await onChanged();
  };

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 overflow-x-auto border-b border-border px-3 sm:px-4">
          <button onClick={onMenu} aria-label="Menüyü aç" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 md:hidden"><Menu size={20} /></button>
          <Users size={20} className="shrink-0 text-muted" /><h1 className="mr-2 shrink-0 font-semibold">Arkadaşlar</h1>
          <span className="mr-1 hidden h-5 w-px bg-border sm:block" />
          {tabBtn("online", "Çevrimiçi")}{tabBtn("all", "Tümü")}{tabBtn("pending", "Bekleyen", state.incoming.length)}{tabBtn("add", "Arkadaş Ekle")}
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {tab === "add" ? <AddFriend onChanged={onChanged} /> : tab === "pending" ? (
            <>
              <Section title={`Gelen — ${state.incoming.length}`}>
                {state.incoming.map((f) => (
                  <Row key={f.id} f={f} sub="Gelen arkadaşlık isteği" onClick={() => setProfile(f.id)}>
                    <IconBtn label={`${f.name} isteğini kabul et`} onClick={async () => { await fetch(`/api/friends/${f.id}`, { method: "POST" }); await onChanged(); }} className="hover:text-success"><Check size={18} /></IconBtn>
                    <IconBtn label={`${f.name} isteğini reddet`} onClick={() => remove(f, "")} className="hover:text-danger"><X size={18} /></IconBtn>
                  </Row>
                ))}
              </Section>
              <Section title={`Giden — ${state.outgoing.length}`}>
                {state.outgoing.map((f) => (
                  <Row key={f.id} f={f} sub="Giden arkadaşlık isteği" onClick={() => setProfile(f.id)}>
                    <IconBtn label={`${f.name} isteğini geri çek`} onClick={() => remove(f, "")} className="hover:text-danger"><X size={18} /></IconBtn>
                  </Row>
                ))}
              </Section>
              {!state.incoming.length && !state.outgoing.length && <Empty text="Bekleyen arkadaşlık isteği yok." />}
            </>
          ) : (
            <Section title={`${tab === "online" ? "Çevrimiçi" : "Tüm arkadaşlar"} — ${list.length}`}>
              {list.map((f) => (
                <Row key={f.id} f={f} sub={f.online ? (activityText(f.activity) || f.customStatus || presenceLabel[f.status as Presence] || "Çevrimiçi") : "Çevrimdışı"} presence={(f.online ? f.status : "offline") as Presence} onClick={() => setProfile(f.id)}>
                  <IconBtn label={`${f.name} ile mesajlaş`} onClick={() => openDm(f.id)}><MessageSquare size={18} /></IconBtn>
                  <IconBtn label={`${f.name} arkadaşlıktan çıkar`} onClick={() => remove(f, `${f.name} arkadaşlarından çıkarılsın mı?`)} className="hover:text-danger"><UserMinus size={18} /></IconBtn>
                </Row>
              ))}
              {!list.length && <Empty text={tab === "online" ? "Şu an çevrimiçi arkadaşın yok." : "Henüz arkadaşın yok. \"Arkadaş Ekle\"den kullanıcı adıyla ekleyebilirsin."} />}
            </Section>
          )}
        </div>
      </div>
      <aside className="hidden w-80 shrink-0 border-l border-border p-4 xl:block" aria-label="Şimdi aktif">
        <h2 className="mb-3 text-lg font-bold">Şimdi Aktif</h2>
        {state.active.length ? (
          <ul className="space-y-2">
            {state.active.map((a) => {
              const f = state.friends.find((x) => x.id === a.userId);
              return f ? (
                <li key={a.userId} className="glass-card flex items-center gap-3 rounded-2xl p-3">
                  <Avatar name={f.name} seed={f.id} size={36} />
                  <div className="min-w-0"><Name id={f.id} name={f.name} className="text-sm font-semibold" /><p className="truncate text-xs text-muted">🔊 {a.place}</p></div>
                </li>
              ) : null;
            })}
          </ul>
        ) : (
          <div className="glass-card rounded-2xl p-4 text-center text-sm text-muted">
            <p className="font-semibold text-text">Şimdilik sessiz…</p>
            <p className="mt-1">Bir arkadaşın ses kanalına girince burada görünür.</p>
          </div>
        )}
      </aside>
      {profile && <ProfileModal userId={profile} onClose={() => setProfile(null)} />}
    </div>
  );
}

function AddFriend({ onChanged }: { onChanged: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-bold uppercase tracking-wide">Arkadaş ekle</h2>
      <p className="mt-1 text-sm text-muted">Arkadaşını TopXCosmun kullanıcı adıyla ekleyebilirsin.</p>
      <form className="mt-4" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setMsg(null);
        const r = await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: name }) });
        const d = await r.json().catch(() => ({}));
        setBusy(false);
        if (r.ok) { setMsg({ ok: true, text: d.accepted ? `Artık @${name.replace(/^@/, "")} ile arkadaşsınız!` : `@${name.replace(/^@/, "")} kullanıcısına arkadaşlık isteği gönderildi.` }); setName(""); await onChanged(); }
        else setMsg({ ok: false, text: d.error ?? "Gönderilemedi" });
      }}>
        <div className={`flex items-center gap-2 rounded-2xl border bg-surface-2/60 p-2 pl-4 ${msg ? (msg.ok ? "border-success" : "border-danger") : "border-border focus-within:border-primary"}`}>
          <AtSign size={18} className="text-muted" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="kullanici_adi" aria-label="Kullanıcı adı" autoComplete="off"
            className="min-w-0 flex-1 bg-transparent py-1.5 outline-none" />
          <button disabled={!name.trim() || busy} className="shrink-0 rounded-xl brand-gradient px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            <span className="hidden sm:inline">Arkadaşlık isteği gönder</span><span className="sm:hidden"><UserPlus size={16} /></span>
          </button>
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p>}
      </form>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</h2>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

function Row({ f, sub, presence, onClick, children }: { f: Friend; sub: string; presence?: Presence; onClick: () => void; children: React.ReactNode }) {
  const openMenu = useUserMenu();
  return (
    <li className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2" data-friend={f.name} onContextMenu={(e) => openMenu(e, f.id, f.name)}>
      <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        {presence ? <AvatarWithStatus name={f.name} seed={f.id} src={f.image} size={36} presence={presence} /> : <Avatar name={f.name} seed={f.id} src={f.image} size={36} />}
        <span className="min-w-0">
          <span className="flex items-center gap-1.5"><Name id={f.id} name={f.name} className="font-semibold" />{f.username && <span className="hidden text-sm text-muted group-hover:inline">@{f.username}</span>}</span>
          <span className="block truncate text-xs text-muted">{sub}</span>
        </span>
      </button>
      <div className="flex gap-1.5">{children}</div>
    </li>
  );
}

function IconBtn({ label, onClick, className = "", children }: { label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className={`flex h-9 w-9 items-center justify-center rounded-full bg-surface-3 text-muted transition hover:brightness-125 ${className}`}>
      {children}
    </button>
  );
}

const Empty = ({ text }: { text: string }) => <p className="px-2 py-10 text-center text-sm text-muted">{text}</p>;

/* ───────── DM ───────── */

type DmInfo = { id: string; roomCode: string; other: { id: string; name: string; username: string | null; image: string | null; tag: string | null } };

function DmView({ dmId, me, onMenu, ringing, onChanged }: { dmId: string; me: Me; onMenu: () => void; ringing: boolean; onChanged: () => Promise<void> }) {
  const host = useVoiceHost();
  const [info, setInfo] = useState<DmInfo | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(`/api/dms/${dmId}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (!off) setInfo(d); }).catch(() => { if (!off) setError(true); });
    return () => { off = true; };
  }, [dmId]);
  if (error) return <div className="flex flex-1 items-center justify-center text-muted">Bu sohbet bulunamadı.</div>;
  if (!info) return <div className="flex-1" />;
  const o = info.other;
  const inCall = host.voice?.key === dmId;
  const call = () => { host.join({ key: dmId, room: { code: info.roomCode, name: o.name, kind: "meeting", isOwner: false, persistent: true }, title: o.name, subtitle: "Özel arama", href: `/me/${dmId}` }); void onChanged(); };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
        <button onClick={onMenu} aria-label="Menüyü aç" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 md:hidden"><Menu size={20} /></button>
        <Avatar name={o.name} seed={o.id} src={o.image} size={28} />
        <h1 className="flex min-w-0 items-center font-semibold"><Name id={o.id} name={o.name} /></h1>
        <div className="ml-auto flex items-center gap-1">
          {!inCall && (
            <button onClick={call} title={ringing ? "Aramaya katıl" : "Sesli arama başlat"} aria-label={ringing ? "Aramaya katıl" : "Sesli arama başlat"}
              className={`rounded-lg p-2 hover:bg-surface-2 ${ringing ? "animate-pulse text-success" : "text-muted hover:text-text"}`}><Phone size={18} /></button>
          )}
        </div>
      </header>
      {inCall && <div className="relative h-[48%] min-h-64 shrink-0 border-b border-border" data-voice-stage={dmId} />}
      <div className="min-h-0 flex-1">
        <TextChannel canPin base={`/api/dms/${dmId}/messages`} title={`@${o.name}`} placeholder={`@${o.name} kişisine mesaj gönder`} me={me}
          welcome={o.name} sub={`@${o.username ?? o.name} ile özel mesajlarının başlangıcı.`}
          icon={<Avatar name={o.name} seed={o.id} src={o.image} size={72} />} />
      </div>
    </div>
  );
}

/** DM listesindeki satır (sağ tık menüsü için menü sağlayıcısının içinde). */
function DmLink({ d, active, presence, ringing }: { d: HomeState["dms"][number]; active: boolean; presence: Presence; ringing: boolean }) {
  const openMenu = useUserMenu();
  return (
    <li>
      <Link href={`/me/${d.id}`} data-dm={d.user.name} onContextMenu={(e) => openMenu(e, d.user.id, d.user.name)} data-unread={d.unread && !active ? "true" : undefined}
        className={`relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${active ? "bg-surface-3" : d.unread ? "font-semibold text-text hover:bg-surface-2" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
        {d.unread && !active && <span className="absolute -left-2 h-2 w-1 rounded-r-full bg-text" aria-label="Okunmamış mesaj var" />}
        <AvatarWithStatus name={d.user.name} seed={d.user.id} size={32} presence={presence} />
        <Name id={d.user.id} name={d.user.name} className="flex-1 text-sm" profile={false} />
        {ringing && <PhoneCall size={15} className="animate-pulse text-success" aria-label="Arıyor" />}
      </Link>
    </li>
  );
}

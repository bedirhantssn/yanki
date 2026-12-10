"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Crown, LogOut, Pencil, Phone, PhoneCall, Search, UserMinus, UserPlus, Users } from "lucide-react";
import { Avatar } from "../avatar";
import { Name } from "../name";
import type { Me } from "../profile-dialog";
import { TextChannel } from "../space/text-channel";
import { Modal } from "../space/dialogs";
import { useVoiceHost } from "../app/voice-host";
import { useUserMenu } from "../user-context-menu";

export type GroupItem = { id: string; name: string; custom: boolean; unread: boolean; count: number; members: { id: string; name: string; image: string | null }[] };
type Friend = { id: string; name: string; username: string | null; image: string | null };
type GroupInfo = { id: string; name: string; custom: boolean; ownerId: string | null; roomCode: string; members: { id: string; name: string; username: string | null; image: string | null }[] };

/** Grup simgesi: ilk iki üyenin avatarı üst üste. */
export function GroupIcon({ members, size = 32 }: { members: { id: string; name: string; image: string | null }[]; size?: number }) {
  const two = members.slice(0, 2);
  if (two.length < 2) return <span className="flex items-center justify-center rounded-full brand-gradient text-white" style={{ width: size, height: size }}><Users size={size * 0.5} /></span>;
  const s = Math.round(size * 0.68);
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} aria-hidden>
      <span className="absolute left-0 top-0"><Avatar name={two[0].name} seed={two[0].id} src={two[0].image} size={s} deco={null} /></span>
      <span className="absolute bottom-0 right-0 rounded-full ring-2 ring-[#11142a]"><Avatar name={two[1].name} seed={two[1].id} src={two[1].image} size={s} deco={null} /></span>
    </span>
  );
}

export function GroupLink({ g, active, ringing, meId }: { g: GroupItem; active: boolean; ringing: boolean; meId: string }) {
  return (
    <li>
      <Link href={`/me/g/${g.id}`} data-group={g.name} data-unread={g.unread && !active ? "true" : undefined}
        className={`relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${active ? "bg-surface-3" : g.unread ? "font-semibold text-text hover:bg-surface-2" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
        {g.unread && !active && <span className="absolute -left-2 h-2 w-1 rounded-r-full bg-text" aria-label="Okunmamış mesaj var" />}
        <GroupIcon members={g.members.filter((m) => m.id !== meId)} />
        <span className="min-w-0 flex-1"><span className="block truncate text-sm">{g.name}</span><span className="block text-[11px] text-muted">{g.count} üye</span></span>
        {ringing && <PhoneCall size={15} className="animate-pulse text-success" aria-label="Arıyor" />}
      </Link>
    </li>
  );
}

/** Arkadaş seçici (grup oluştur / gruba ekle). */
function FriendPicker({ friends, exclude = [], max, onSubmit, submitLabel, withName }: {
  friends: Friend[]; exclude?: string[]; max: number; onSubmit: (ids: string[], name: string) => Promise<string | null>; submitLabel: string; withName?: boolean;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const list = friends.filter((f) => !exclude.includes(f.id) && `${f.name} ${f.username ?? ""}`.toLocaleLowerCase("tr").includes(q.trim().toLocaleLowerCase("tr")));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{sel.length}/{max} kişi seçildi</p>
      <label className="flex items-center gap-2 rounded-xl bg-black/30 px-3">
        <Search size={15} className="text-muted" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Arkadaşlarında ara" aria-label="Arkadaşlarında ara" className="w-full bg-transparent py-2 text-sm outline-none" />
      </label>
      <ul className="max-h-64 space-y-0.5 overflow-y-auto">
        {list.map((f) => {
          const on = sel.includes(f.id);
          return (
            <li key={f.id}>
              <button type="button" aria-pressed={on} data-pick={f.name} disabled={!on && sel.length >= max}
                onClick={() => setSel(on ? sel.filter((x) => x !== f.id) : [...sel, f.id])}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-surface-2 disabled:opacity-40">
                <Avatar name={f.name} seed={f.id} src={f.image} size={32} />
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{f.name}</b>{f.username && <span className="text-xs text-muted">@{f.username}</span>}</span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${on ? "border-primary bg-primary text-white" : "border-border"}`}>{on && <Check size={14} />}</span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="p-4 text-center text-sm text-muted">Eklenebilecek arkadaş yok.</li>}
      </ul>
      {withName && <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Grup adı (isteğe bağlı)" aria-label="Grup adı" className="w-full rounded-xl border border-border bg-black/20 px-3 py-2.5 outline-none focus:border-primary" />}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="button" disabled={!sel.length} onClick={async () => { setError(await onSubmit(sel, name)); }}
        className="w-full rounded-full brand-gradient py-2.5 text-sm font-semibold text-white disabled:opacity-50">{submitLabel}</button>
    </div>
  );
}

export function CreateGroupDialog({ friends, onClose }: { friends: Friend[]; onClose: () => void }) {
  const router = useRouter();
  return (
    <Modal title="Grup DM oluştur" subtitle="En fazla 9 arkadaşını seç (seninle 10 kişi)." onClose={onClose}>
      <FriendPicker friends={friends} max={9} withName submitLabel="Grup oluştur" onSubmit={async (ids, name) => {
        const r = await fetch("/api/groups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userIds: ids, name }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return d.error ?? "Oluşturulamadı";
        onClose(); router.push(`/me/g/${d.id}`);
        return null;
      }} />
    </Modal>
  );
}

/** Grup sohbeti: başlık (ad düzenle, üye ekle, ara), mesajlar, sağda üyeler. */
export function GroupView({ groupId, me, friends, ringing, onMenu, onChanged }: {
  groupId: string; me: Me; friends: Friend[]; ringing: boolean; onMenu: () => void; onChanged: () => Promise<void>;
}) {
  const router = useRouter();
  const host = useVoiceHost();
  const openMenu = useUserMenu();
  const [info, setInfo] = useState<GroupInfo | null>(null);
  const [error, setError] = useState(false);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const load = () => fetch(`/api/groups/${groupId}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setInfo).catch(() => setError(true));
  useEffect(() => {
    let off = false;
    fetch(`/api/groups/${groupId}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (!off) setInfo(d); }).catch(() => { if (!off) setError(true); });
    return () => { off = true; };
  }, [groupId]);
  if (error) return <div className="flex flex-1 items-center justify-center text-muted">Bu grup bulunamadı ya da gruptan çıktın.</div>;
  if (!info) return <div className="flex-1" />;
  const inCall = host.voice?.key === groupId;
  const call = () => { host.join({ key: groupId, room: { code: info.roomCode, name: info.name, kind: "meeting", isOwner: false, persistent: true }, title: info.name, subtitle: "Grup araması", href: `/me/g/${groupId}` }); void onChanged(); };
  const owner = info.ownerId === me.id;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
          <button onClick={onMenu} aria-label="Menüyü aç" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 md:hidden"><Users size={20} /></button>
          <GroupIcon members={info.members.filter((m) => m.id !== me.id)} size={28} />
          {renaming !== null ? (
            <form className="flex-1" onSubmit={async (e) => {
              e.preventDefault();
              await fetch(`/api/groups/${groupId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: renaming }) });
              setRenaming(null); await load(); await onChanged();
            }}>
              <input autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} onBlur={() => setRenaming(null)} maxLength={100} aria-label="Grup adı" className="w-full max-w-sm rounded-lg border border-primary/50 bg-black/30 px-2 py-1 outline-none" />
            </form>
          ) : (
            <button onClick={() => setRenaming(info.custom ? info.name : "")} title="Grubun adını değiştir" className="group flex min-w-0 items-center gap-1.5 font-semibold" data-group-title>
              <span className="truncate">{info.name}</span><Pencil size={13} className="shrink-0 text-muted opacity-0 group-hover:opacity-100" />
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            {!inCall && <button onClick={call} aria-label={ringing ? "Aramaya katıl" : "Grup araması başlat"} title={ringing ? "Aramaya katıl" : "Grup araması başlat"}
              className={`rounded-lg p-2 hover:bg-surface-2 ${ringing ? "animate-pulse text-success" : "text-muted hover:text-text"}`}><Phone size={18} /></button>}
            <button onClick={() => setAdding(true)} aria-label="Gruba arkadaş ekle" title="Gruba arkadaş ekle" disabled={info.members.length >= 10} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40"><UserPlus size={18} /></button>
          </div>
        </header>
        {inCall && <div className="relative h-[48%] min-h-64 shrink-0 border-b border-border" data-voice-stage={groupId} />}
        <div className="min-h-0 flex-1">
          <TextChannel canPin base={`/api/groups/${groupId}/messages`} title={info.name} placeholder={`${info.name} grubuna mesaj gönder`} me={me}
            welcome={info.name} sub={`${info.members.length} kişilik grubun başlangıcı.`} icon={<GroupIcon members={info.members.filter((m) => m.id !== me.id)} size={72} />} />
        </div>
      </div>
      <aside className="hidden w-60 shrink-0 flex-col border-l border-border p-3 lg:flex" aria-label="Grup üyeleri">
        <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Üyeler — {info.members.length}</p>
        <ul className="flex-1 space-y-0.5 overflow-y-auto">
          {info.members.map((m) => (
            <li key={m.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-2" data-group-member={m.name} onContextMenu={(e) => openMenu(e, m.id, m.name)}>
              <Avatar name={m.name} seed={m.id} src={m.image} size={30} />
              <Name id={m.id} name={m.name} className="min-w-0 flex-1 text-sm" />
              {m.id === info.ownerId && <Crown size={14} className="text-warning" aria-label="Grup sahibi" />}
              {owner && m.id !== me.id && (
                <button aria-label={`${m.name} gruptan çıkar`} onClick={async () => { if (!confirm(`${m.name} gruptan çıkarılsın mı?`)) return; await fetch(`/api/groups/${groupId}/members/${m.id}`, { method: "DELETE" }); await load(); }}
                  className="rounded p-1 text-muted opacity-0 hover:text-danger group-hover:opacity-100"><UserMinus size={14} /></button>
              )}
            </li>
          ))}
        </ul>
        <button onClick={async () => {
          if (!confirm(`"${info.name}" grubundan ayrılmak istiyor musun?`)) return;
          if (inCall) host.leave();
          await fetch(`/api/groups/${groupId}`, { method: "DELETE" }); await onChanged(); router.push("/me");
        }} className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-border py-2 text-sm text-danger hover:border-danger"><LogOut size={15} /> Gruptan ayrıl</button>
      </aside>
      {adding && (
        <Modal title="Gruba arkadaş ekle" subtitle={`Grupta ${info.members.length}/10 kişi var.`} onClose={() => setAdding(false)}>
          <FriendPicker friends={friends} exclude={info.members.map((m) => m.id)} max={10 - info.members.length} submitLabel="Ekle" onSubmit={async (ids) => {
            const r = await fetch(`/api/groups/${groupId}/members`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userIds: ids }) });
            const d = await r.json().catch(() => ({}));
            if (!r.ok) return d.error ?? "Eklenemedi";
            setAdding(false); await load(); await onChanged();
            return null;
          }} />
        </Modal>
      )}
    </div>
  );
}

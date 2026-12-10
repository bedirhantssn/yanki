"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, Shield, Trash2, UserX, X } from "lucide-react";
import { Avatar } from "../avatar";
import { Name } from "../name";
import { Portal } from "../portal";
import { useRouter } from "next/navigation";
import { SpaceIcon } from "../app/space-icon";
import { ImagePick } from "../settings/settings-modal";
import { AuditTab, BansTab, InvitesTab } from "./moderation";
import { has, PERM, PERM_INFO } from "@/lib/permissions";
import type { RoleItem, SpaceState, SpaceSummary } from "./space-app";

type Tab = "general" | "roles" | "members" | "emoji" | "stickers" | "invites" | "bans" | "audit" | "sounds";
const COLORS = ["#4c8dff", "#9b5cff", "#e45cff", "#22b8d6", "#2bc48a", "#ffb547", "#ff7a59", "#ff5a7a", "#9aa1c7"];

/** Evren ayarları: Genel (ad), Roller (oluştur/düzenle/yetkiler), Üyeler (rol ver, at). Yetkiye göre bölümler. */
export function SpaceSettings({ space, state, meId, onClose, onChanged }: {
  space: SpaceSummary; state: SpaceState; meId: string; onClose: () => void; onChanged: () => Promise<void> | void;
}) {
  const can = (b: number) => has(state.me.perms, b);
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "general", label: "Genel", show: can(PERM.MANAGE_SPACE) },
    { id: "roles", label: "Roller", show: can(PERM.MANAGE_ROLES) },
    { id: "members", label: "Üyeler", show: can(PERM.MANAGE_ROLES) || can(PERM.KICK_MEMBERS) },
    { id: "emoji", label: "Emoji", show: can(PERM.MANAGE_SPACE) },
    { id: "stickers", label: "Çıkartmalar", show: can(PERM.MANAGE_SPACE) },
    { id: "sounds", label: "Ses panosu", show: can(PERM.MANAGE_SPACE) },
    { id: "invites", label: "Davetler", show: can(PERM.MANAGE_SPACE) },
    { id: "bans", label: "Yasaklar", show: can(PERM.BAN_MEMBERS) },
    { id: "audit", label: "Denetim kaydı", show: can(PERM.VIEW_AUDIT_LOG) },
  ];
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t.show)?.id ?? "members");
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label="Evren ayarları" className="fixed inset-0 z-[80] flex bg-[#05060f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-full w-full max-w-5xl flex-col sm:flex-row">
          <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-3 sm:w-56 sm:flex-col sm:border-b-0 sm:border-r sm:py-12">
            <div className="hidden truncate px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted sm:block">{space.name}</div>
            {tabs.filter((t) => t.show).map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
                className={`shrink-0 rounded-xl px-3 py-2 text-left text-sm ${tab === t.id ? "bg-surface-3" : "text-muted hover:bg-surface-2 hover:text-text"}`}>{t.label}</button>
            ))}
          </aside>
          <section className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-12">
            <button onClick={onClose} aria-label="Evren ayarlarını kapat" className="absolute right-4 top-4 flex flex-col items-center gap-1 text-xs text-muted hover:text-text sm:right-8 sm:top-10">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border"><X size={18} /></span>ESC
            </button>
            {tab === "general" && <General space={space} onChanged={onChanged} />}
            {tab === "roles" && <Roles space={space} state={state} onChanged={onChanged} />}
            {tab === "members" && <Members space={space} state={state} meId={meId} onChanged={onChanged} />}
            {tab === "emoji" && <Assets kind="emoji" space={space} items={state.emojis.map((e) => ({ id: e.id, name: e.name, url: `/api/media/emoji-${e.id}` }))} onChanged={onChanged} />}
            {tab === "stickers" && <Assets kind="sticker" space={space} items={state.stickers} onChanged={onChanged} />}
            {tab === "invites" && <InvitesTab spaceId={space.id} />}
            {tab === "sounds" && <SoundsTab spaceId={space.id} />}
            {tab === "bans" && <BansTab spaceId={space.id} />}
            {tab === "audit" && <AuditTab spaceId={space.id} />}
          </section>
        </div>
      </div>
    </Portal>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-6 text-2xl font-bold tracking-tight">{children}</h2>;
const Label = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</span>;
const inputCls = "w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";

async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  return r.ok ? null : (d.error as string) ?? "Yapılamadı";
}

function General({ space, onChanged }: { space: SpaceSummary; onChanged: () => Promise<void> | void }) {
  const router = useRouter();
  const [name, setName] = useState(space.name);
  const [msg, setMsg] = useState<string | null>(null);
  const [icon, setIcon] = useState(space.iconImage ?? null);
  const [banner, setBanner] = useState(space.bannerImage ?? null);
  const img = (tur: "logo" | "afis") => `/api/spaces/${space.id}/image?tur=${tur}`;
  const remove = async (tur: "logo" | "afis") => {
    const r = await fetch(img(tur), { method: "DELETE" });
    if (r.ok) { if (tur === "logo") setIcon(null); else setBanner(null); router.refresh(); }
  };
  return (
    <div className="max-w-lg space-y-8">
    <div className="space-y-5">
      <H>Genel</H>
      <div>
        <Label>Evren logosu</Label>
        <div className="flex items-center gap-4">
          <SpaceIcon id={space.id} name={name} icon={icon} size={80} className="overflow-hidden rounded-3xl" />
          <ImagePick label="Logo yükle" url={img("logo")} w={256} h={256} current={icon}
            onDone={(u) => { setIcon(u); router.refresh(); }} onRemove={() => remove("logo")} />
        </div>
      </div>
      <div>
        <Label>Evren afişi</Label>
        <div className="mb-3 h-28 overflow-hidden rounded-2xl border border-border bg-cover bg-center brand-gradient" style={banner ? { backgroundImage: `url(${banner})` } : undefined} data-space-banner-preview />
        <ImagePick label="Afiş yükle" url={img("afis")} w={960} h={400} current={banner}
          onDone={(u) => { setBanner(u); router.refresh(); }} onRemove={() => remove("afis")} />
        <p className="mt-1 text-xs text-muted">Kanal listesinin üstünde, Evren adının arkasında görünür.</p>
      </div>
    </div>
    <form className="space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      const err = await call(`/api/spaces/${space.id}`, "PATCH", { name });
      setMsg(err ?? "Kaydedildi");
      if (!err) { await onChanged(); router.refresh(); }
    }}>
      <label className="block"><Label>Evren adı</Label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} required className={inputCls} /></label>
      {msg && <p className="text-sm text-muted">{msg}</p>}
      <button className="rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white">Adı kaydet</button>
    </form>
    </div>
  );
}

/* ───────── Roller ───────── */

function Roles({ space, state, onChanged }: { space: SpaceSummary; state: SpaceState; onChanged: () => Promise<void> | void }) {
  const roles = [...state.roles].sort((a, b) => b.position - a.position);
  const [sel, setSel] = useState<string | null>(roles[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const role = roles.find((r) => r.id === sel) ?? null;
  const editable = (r: RoleItem) => state.me.owner || r.position < state.me.top;

  return (
    <div>
      <H>Roller</H>
      <p className="-mt-4 mb-6 max-w-xl text-sm text-muted">
        Roller üyelere yetki ve renk verir. Üstteki rol daha güçlüdür; sahibi değilsen yalnızca kendi rolünün altındakileri düzenleyebilirsin.
      </p>
      <div className="grid gap-6 md:grid-cols-[220px_1fr]">
        <div className="space-y-1">
          <button
            onClick={async () => {
              setError(null);
              const r = await fetch(`/api/spaces/${space.id}/roles`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Yeni rol", color: COLORS[roles.length % COLORS.length], permissions: 0, hoist: true }) });
              const d = await r.json().catch(() => ({}));
              if (!r.ok) { setError(d.error ?? "Oluşturulamadı"); return; }
              await onChanged(); setSel(d.id);
            }}
            className="mb-2 flex w-full items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted hover:border-primary/50 hover:text-text"
          ><Plus size={16} /> Rol oluştur</button>
          {roles.map((r) => (
            <button key={r.id} onClick={() => setSel(r.id)} data-role={r.name}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ${sel === r.id ? "bg-surface-3" : "hover:bg-surface-2"}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color ?? "var(--muted)" }} />
              <span className="truncate">{r.name}</span>
              {!editable(r) && <Shield size={12} className="ml-auto text-muted" aria-label="Düzenleyemezsin" />}
            </button>
          ))}
          {!roles.length && <p className="px-3 text-sm text-muted">Henüz rol yok.</p>}
          {error && <p role="alert" className="px-1 text-sm text-danger">{error}</p>}
        </div>
        {role && <RoleEditor key={role.id} space={space} role={role} myPerms={state.me.perms} owner={state.me.owner} editable={editable(role)} onChanged={onChanged} onDeleted={() => setSel(null)} />}
      </div>
    </div>
  );
}

function RoleEditor({ space, role, myPerms, owner, editable, onChanged, onDeleted }: {
  space: SpaceSummary; role: RoleItem; myPerms: number; owner: boolean; editable: boolean;
  onChanged: () => Promise<void> | void; onDeleted: () => void;
}) {
  const [name, setName] = useState(role.name);
  const [color, setColor] = useState<string | null>(role.color);
  const [perms, setPerms] = useState(role.permissions);
  const [hoist, setHoist] = useState(role.hoist);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const grantable = (bit: number) => owner || has(myPerms, PERM.ADMIN) || (myPerms & bit) !== 0;

  return (
    <form className="space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      setState("saving"); setError(null);
      const err = await call(`/api/spaces/${space.id}/roles/${role.id}`, "PATCH", { name, color, permissions: perms, hoist });
      if (err) { setError(err); setState("idle"); return; }
      await onChanged(); setState("saved");
    }}>
      <fieldset disabled={!editable} className="space-y-5 disabled:opacity-60">
        <label className="block"><Label>Rol adı</Label><input name="role-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} required className={inputCls} /></label>
        <div>
          <Label>Renk</Label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setColor(null)} aria-pressed={color === null} title="Renksiz"
              className={`flex h-8 w-8 items-center justify-center rounded-lg border border-border text-xs text-muted ${color === null ? "ring-2 ring-text" : ""}`}>—</button>
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c} style={{ background: c }}
                className={`h-8 w-8 rounded-lg ${color === c ? "ring-2 ring-text ring-offset-2 ring-offset-[#11142a]" : ""}`} />
            ))}
            <input type="color" value={color ?? "#9b5cff"} onChange={(e) => setColor(e.target.value)} aria-label="Özel renk" className="h-8 w-10 cursor-pointer rounded-lg bg-transparent" />
          </div>
        </div>
        <Switch label="Üye listesinde ayrı göster" desc="Bu roldeki çevrimiçi üyeler listede kendi başlığı altında görünür." on={hoist} onChange={setHoist} />
        <div>
          <Label>Yetkiler</Label>
          <div className="space-y-2">
            {PERM_INFO.map((p) => (
              <Switch key={p.bit} label={p.name} desc={grantable(p.bit) ? p.desc : `${p.desc} (Sende olmayan yetkiyi veremezsin.)`}
                on={(perms & p.bit) !== 0} disabled={!grantable(p.bit)}
                onChange={(v) => setPerms((x) => (v ? x | p.bit : x & ~p.bit))} />
            ))}
          </div>
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {editable && (
        <div className="flex items-center gap-3">
          <button disabled={state === "saving"} className="flex items-center gap-2 rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white">
            {state === "saving" ? <Loader2 size={14} className="animate-spin" /> : state === "saved" ? <Check size={14} /> : null}
            {state === "saved" ? "Kaydedildi" : "Rolü kaydet"}
          </button>
          <button type="button" onClick={async () => {
            if (!confirm(`"${role.name}" rolü silinsin mi? Bu role sahip üyelerden de kalkar.`)) return;
            const err = await call(`/api/spaces/${space.id}/roles/${role.id}`, "DELETE");
            if (err) setError(err); else { await onChanged(); onDeleted(); }
          }} className="flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-danger hover:bg-danger/10"><Trash2 size={14} /> Rolü sil</button>
        </div>
      )}
    </form>
  );
}

function Switch({ label, desc, on, onChange, disabled }: { label: string; desc?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center justify-between gap-4 rounded-2xl border border-border p-3 ${disabled ? "opacity-50" : ""}`}>
      <span><span className="block font-medium">{label}</span>{desc && <span className="text-sm text-muted">{desc}</span>}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-success" : "bg-surface-3"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

/* ───────── Üyeler ───────── */

function Members({ space, state, meId, onChanged }: { space: SpaceSummary; state: SpaceState; meId: string; onChanged: () => Promise<void> | void }) {
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const roles = [...state.roles].sort((a, b) => b.position - a.position);
  const canRoles = has(state.me.perms, PERM.MANAGE_ROLES);
  const canKick = has(state.me.perms, PERM.KICK_MEMBERS);
  const assignable = (r: RoleItem) => state.me.owner || r.position < state.me.top;
  const list = state.members.filter((m) => m.name.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr")));

  const setRoles = async (uid: string, roleIds: string[]) => {
    setError(null);
    const err = await call(`/api/spaces/${space.id}/members/${uid}/roles`, "PUT", { roleIds });
    if (err) setError(err); else await onChanged();
  };

  return (
    <div>
      <H>Üyeler</H>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Üye ara" aria-label="Üye ara" className={`${inputCls} mb-4 max-w-sm`} />
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <ul className="space-y-1">
        {list.map((m) => {
          const mine = roles.filter((r) => m.roleIds.includes(r.id));
          const isOwner = m.id === space.ownerId;
          return (
            <li key={m.id} className="rounded-2xl border border-border p-3" data-manage={m.name}>
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={m.name} seed={m.id} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 font-medium"><Name id={m.id} name={m.name} />{isOwner && <span className="text-xs text-warning">★ sahip</span>}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {mine.map((r) => (
                      <span key={r.id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
                        <span className="h-2 w-2 rounded-full" style={{ background: r.color ?? "var(--muted)" }} />{r.name}
                        {canRoles && assignable(r) && (
                          <button onClick={() => setRoles(m.id, m.roleIds.filter((x) => x !== r.id))} aria-label={`${m.name}: ${r.name} rolünü kaldır`} className="text-muted hover:text-danger"><X size={11} /></button>
                        )}
                      </span>
                    ))}
                    {canRoles && (
                      <button onClick={() => setOpen(open === m.id ? null : m.id)} aria-label={`${m.name}: rol ekle`} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-muted hover:text-text">
                        <Plus size={11} /> Rol
                      </button>
                    )}
                  </div>
                </div>
                {canKick && !isOwner && m.id !== meId && (
                  <button onClick={async () => {
                    if (!confirm(`${m.name} Evren'den atılsın mı?`)) return;
                    const err = await call(`/api/spaces/${space.id}/members/${m.id}`, "DELETE");
                    if (err) setError(err); else await onChanged();
                  }} aria-label={`${m.name} Evren'den at`} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-danger hover:bg-danger/10"><UserX size={14} /> At</button>
                )}
              </div>
              {open === m.id && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  {roles.filter((r) => !m.roleIds.includes(r.id)).map((r) => (
                    <button key={r.id} disabled={!assignable(r)} onClick={() => { setOpen(null); void setRoles(m.id, [...m.roleIds, r.id]); }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm hover:bg-surface-2 disabled:opacity-40">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color ?? "var(--muted)" }} />{r.name}
                    </button>
                  ))}
                  {!roles.some((r) => !m.roleIds.includes(r.id)) && <span className="text-sm text-muted">Verilecek başka rol yok. &quot;Roller&quot;den yeni rol oluştur.</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Evren emojileri / çıkartmaları: yükle (ad + resim), listele, sil. */
function Assets({ kind, space, items, onChanged }: { kind: "emoji" | "sticker"; space: SpaceSummary; items: { id: string; name: string; url: string }[]; onChanged: () => Promise<void> | void }) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = kind === "emoji" ? "emojis" : "stickers";
  const limit = kind === "emoji" ? 50 : 30;
  const upload = async (f: File) => {
    const n = (name || f.name.replace(/\.[^.]+$/, "")).replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
    setBusy(true); setError(null);
    const r = await fetch(`/api/spaces/${space.id}/${path}`, { method: "POST", headers: { "content-type": f.type, "x-name": encodeURIComponent(n) }, body: f });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(d.error ?? "Yüklenemedi"); return; }
    setName(""); await onChanged();
  };
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xl font-bold">{kind === "emoji" ? "Emoji" : "Çıkartmalar"}</h3>
        <p className="mt-1 text-sm text-muted">
          {kind === "emoji"
            ? "Bu Evren'in üyeleri mesajlarda ve tepkilerde kullanabilir. PNG, WebP ya da hareketli GIF; kare ve en fazla 256 KB (hareketli 512 KB) olsun."
            : "Üyeler sohbette çıkartma gönderebilir. PNG, WebP ya da hareketli GIF; en fazla 512 KB (hareketli 1 MB)."} Herkese ücretsiz, en fazla {limit} tane.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 32))} placeholder="ad (ör. kedi_selam)" aria-label={kind === "emoji" ? "Emoji adı" : "Çıkartma adı"}
          className="w-52 rounded-xl border border-border bg-black/20 px-3 py-2 text-sm outline-none focus:border-primary" />
        <button type="button" disabled={busy || items.length >= limit} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-full brand-gradient px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {kind === "emoji" ? "Emoji yükle" : "Çıkartma yükle"}
        </button>
        <span className="text-xs text-muted">{items.length}/{limit}</span>
        <input ref={input} type="file" accept="image/png,image/webp,image/gif" className="hidden" aria-label={kind === "emoji" ? "Emoji dosyası" : "Çıkartma dosyası"}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className={`grid gap-2 ${kind === "emoji" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
        {items.map((it) => (
          <div key={it.id} className="group flex items-center gap-3 rounded-xl border border-border bg-surface-2/50 p-2" data-asset={it.name}>
            {/* eslint-disable-next-line @next/next/no-img-element -- evrenin kendi emojisi */}
            <img src={it.url} alt={it.name} className={kind === "emoji" ? "h-8 w-8 object-contain" : "h-16 w-16 object-contain"} />
            <span className="min-w-0 flex-1 truncate font-mono text-sm">{kind === "emoji" ? `:${it.name}:` : it.name}</span>
            <button type="button" aria-label={`${it.name} sil`} onClick={async () => { if (!confirm(`"${it.name}" silinsin mi?`)) return; await fetch(`/api/spaces/${space.id}/${path}/${it.id}`, { method: "DELETE" }); await onChanged(); }}
              className="rounded-lg p-1.5 text-muted opacity-0 hover:bg-danger/15 hover:text-danger group-hover:opacity-100 focus:opacity-100"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Ses panosu: Evren'e özel kısa sesler (MP3/OGG/WAV, ≤ 512 KB). */
function SoundsTab({ spaceId }: { spaceId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<{ id: string; name: string; emoji: string | null; url: string }[] | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () => fetch(`/api/spaces/${spaceId}/sounds`).then((r) => r.json()).then((d) => setItems(d.items ?? [])).catch(() => setItems([]));
  useEffect(() => { void load(); }, [spaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  const upload = async (f: File) => {
    setBusy(true); setError(null);
    const r = await fetch(`/api/spaces/${spaceId}/sounds`, { method: "POST", headers: { "x-name": encodeURIComponent(name || f.name.replace(/\.[^.]+$/, "").slice(0, 32)), "x-emoji": encodeURIComponent(emoji) }, body: f });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(d.error ?? "Yüklenemedi"); return; }
    setName(""); setEmoji(""); void load();
  };
  return (
    <div className="space-y-5">
      <div><h3 className="text-xl font-bold">Ses panosu</h3><p className="mt-1 text-sm text-muted">Ses kanallarında herkesin duyacağı kısa sesler. Hazır seslere ek olarak buradan en fazla 24 ses ekleyebilirsin (MP3, OGG ya da WAV; en fazla 512 KB).</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={emoji} onChange={(e) => setEmoji(e.target.value.slice(0, 8))} placeholder="🔊" aria-label="Ses emojisi" className="w-14 rounded-xl border border-border bg-black/20 px-3 py-2 text-center outline-none focus:border-primary" />
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 32))} placeholder="ses adı" aria-label="Ses adı" className="w-48 rounded-xl border border-border bg-black/20 px-3 py-2 text-sm outline-none focus:border-primary" />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-full brand-gradient px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Ses yükle
        </button>
        <input ref={input} type="file" accept="audio/mpeg,audio/ogg,audio/wav,.mp3,.ogg,.wav" className="hidden" aria-label="Ses dosyası" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(items ?? []).map((s) => (
          <div key={s.id} className="group flex items-center gap-2 rounded-xl border border-border bg-surface-2/50 p-2" data-sound={s.name}>
            <button type="button" aria-label={`${s.name} dinle`} onClick={() => { const a = new Audio(s.url); void a.play().catch(() => {}); }} className="text-xl">{s.emoji ?? "🔊"}</button>
            <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
            <button type="button" aria-label={`${s.name} sil`} onClick={async () => { if (!confirm(`"${s.name}" silinsin mi?`)) return; await fetch(`/api/spaces/${spaceId}/sounds/${s.id}`, { method: "DELETE" }); void load(); }}
              className="rounded-lg p-1.5 text-muted opacity-0 hover:text-danger group-hover:opacity-100"><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

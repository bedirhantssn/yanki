"use client";

import { useEffect, useRef, useState } from "react";
import { Accessibility, Bell, Check, Loader2, LogOut, Mic, Monitor, Moon, Palette, Pencil, Search, Smartphone, Sun, UserRound, Video, X } from "lucide-react";
import { authClient, signOut } from "@/lib/auth-client";
import { blurSupported, setPrefs, usePrefs, audioConstraints, videoConstraints, getPrefs, type Prefs } from "@/lib/prefs";
import { useAudioLevel } from "../meeting/audio-level";
import { ProfileCard, type Presence } from "../profile-card";
import type { Me } from "../profile-dialog";
import { Avatar } from "../avatar";
import { useRouter } from "next/navigation";
import { uploadImage } from "@/lib/shrink";
import { Portal } from "../portal";
import { ACTIVITY_TYPES, activityText, type Activity } from "@/lib/activity";
import { DECORATIONS, EFFECTS, NAME_STYLES, THEMES, isCustom } from "@/lib/cosmetics";
import { ProfileEffect } from "../profile-effect";

const BANNERS = ["#4c8dff", "#9b5cff", "#e45cff", "#22b8d6", "#2bc48a", "#ff9f5c", "#ff5a7a", "#1f2440"];

export type SettingsTab = "account" | "profile" | "notify" | "av" | "look" | "a11y";

/** Kullanıcı ayarları (Discord düzeni): solda profil kartı, arama ve gruplu menü; sağda içerik. */
export function SettingsModal({ me, initialTab = "account", onClose, onSaved }: {
  me: Me; initialTab?: SettingsTab; onClose: () => void; onSaved?: (m: Me) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [q, setQ] = useState("");
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const nav: { id: SettingsTab; label: string; icon: React.ReactNode; group: string; keys: string }[] = [
    { id: "account", label: "Hesabım", icon: <UserRound size={18} />, group: "Kullanıcı ayarları", keys: "hesap kullanıcı adı e-posta şifre güvenlik cihaz oturum" },
    { id: "profile", label: "Profiller", icon: <Palette size={18} />, group: "Kullanıcı ayarları", keys: "profil resim afiş etiket hakkımda durum süs efekt çerçeve alev nitro" },
    { id: "notify", label: "Bildirimler", icon: <Bell size={18} />, group: "Kullanıcı ayarları", keys: "bildirim ses masaüstü" },
    { id: "av", label: "Ses ve Görüntü", icon: <Mic size={18} />, group: "Uygulama ayarları", keys: "mikrofon hoparlör kamera ses görüntü bulanık" },
    { id: "look", label: "Görünüm", icon: <Monitor size={18} />, group: "Uygulama ayarları", keys: "tema koyu açık arka plan" },
    { id: "a11y", label: "Erişilebilirlik", icon: <Accessibility size={18} />, group: "Uygulama ayarları", keys: "erişilebilirlik animasyon hareket yazı boyutu" },
  ];
  const term = q.trim().toLocaleLowerCase("tr");
  const shown = nav.filter((n) => !term || `${n.label} ${n.keys}`.toLocaleLowerCase("tr").includes(term));

  return (
    <Portal>
    <div role="dialog" aria-modal="true" aria-label="Ayarlar" className="fixed inset-0 z-[80] flex bg-[#05060f]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-full w-full max-w-6xl flex-col sm:flex-row">
        <aside className="flex shrink-0 flex-col gap-1 overflow-y-auto border-b border-border p-3 sm:w-72 sm:border-b-0 sm:border-r sm:px-4 sm:py-8">
          {/* Profil kartı */}
          <button onClick={() => setTab("profile")} className="mb-2 flex items-center gap-3 rounded-2xl bg-surface-2/60 p-3 text-left hover:bg-surface-3">
            <Avatar name={me.name} seed={me.id} src={me.image} size={42} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{me.name}</span>
              <span className="flex items-center gap-1 text-xs text-muted">Profilleri düzenle <Pencil size={11} /></span>
            </span>
          </button>
          <label className="mb-2 flex items-center gap-2 rounded-xl border border-border bg-black/20 px-3 focus-within:border-primary">
            <Search size={15} className="text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ara" aria-label="Ayarlarda ara" className="w-full bg-transparent py-2 text-sm outline-none" />
          </label>
          <div className="flex gap-1 overflow-x-auto sm:flex-col sm:overflow-visible">
            {shown.map((n, i) => (
              <div key={n.id} className="contents">
                {(i === 0 || shown[i - 1].group !== n.group) && (
                  <div className="hidden px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted sm:block">{n.group}</div>
                )}
                <button onClick={() => setTab(n.id)} aria-current={tab === n.id ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] ${tab === n.id ? "bg-surface-3 text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
                  {n.icon} {n.label}
                </button>
              </div>
            ))}
            {!shown.length && <p className="px-3 py-2 text-sm text-muted">Sonuç yok.</p>}
          </div>
          <div className="my-3 hidden h-px bg-border sm:block" />
          <button
            onClick={async () => { await signOut(); window.location.replace("/"); }}
            className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] text-danger hover:bg-danger/10"
          ><LogOut size={18} /> Çıkış yap</button>
          <p className="mt-auto hidden px-3 pt-6 text-[11px] text-muted sm:block">TopXCosmun · <a href="/gizlilik" target="_blank" className="hover:underline">Gizlilik ve KVKK</a></p>
        </aside>
        <section className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-12 sm:py-10">
          <button onClick={onClose} aria-label="Ayarları kapat" className="absolute right-4 top-4 flex flex-col items-center gap-1 text-xs text-muted hover:text-text sm:right-8 sm:top-8">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border"><X size={18} /></span>ESC
          </button>
          <div className="mx-auto max-w-3xl">
            {tab === "account" && <AccountTab me={me} onSaved={onSaved} onProfile={() => setTab("profile")} />}
            {tab === "profile" && <ProfileTab me={me} />}
            {tab === "notify" && <NotifyTab />}
            {tab === "av" && <AvTab />}
            {tab === "look" && <LookTab />}
            {tab === "a11y" && <A11yTab />}
          </div>
        </section>
      </div>
    </div>
    </Portal>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-6 text-2xl font-bold tracking-tight">{children}</h2>;
const Label = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</span>;
const inputCls = "w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";

/* ───────── Hesabım ───────── */

function AccountTab({ me, onSaved, onProfile }: { me: Me; onSaved?: (m: Me) => void; onProfile: () => void }) {
  const [cur, setCur] = useState(me);
  const [edit, setEdit] = useState<null | "name" | "username">(null);
  const [showEmail, setShowEmail] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`/api/users/${me.id}`).then((r) => r.json()).then((d) => { if (!off) setBanner(d.bannerImage ?? null); }).catch(() => {});
    return () => { off = true; };
  }, [me.id]);
  const masked = cur.email.replace(/^(.)(.*)(@.*)$/, (_m, a: string, b: string, c: string) => a + "*".repeat(Math.max(3, b.length)) + c);
  const row = (label: string, value: React.ReactNode, action?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div><div className="truncate">{value}</div></div>
      {action}
    </div>
  );
  const btn = "shrink-0 rounded-lg bg-surface-3 px-4 py-1.5 text-sm font-medium hover:brightness-125";
  return (
    <div className="space-y-10">
      <section>
        <H>Hesabım</H>
        <div className="glass-card overflow-hidden rounded-3xl">
          <div className={`h-24 bg-cover bg-center ${banner ? "" : "brand-gradient"}`} style={banner ? { backgroundImage: `url(${banner})` } : undefined} />
          <div className="flex items-end justify-between gap-3 px-5">
            <div className="-mt-9 flex items-end gap-3">
              <span className="rounded-full border-[5px] border-[#11142a]"><Avatar name={cur.name} seed={cur.id} src={cur.image} size={72} /></span>
              <div className="pb-1"><div className="text-lg font-bold">{cur.name}</div>{cur.username && <div className="text-sm text-muted">@{cur.username}</div>}</div>
            </div>
            <button onClick={onProfile} className="mb-1 rounded-lg brand-gradient px-4 py-1.5 text-sm font-semibold text-white">Profili düzenle</button>
          </div>
          <div className="m-4 divide-y divide-border rounded-2xl bg-black/20 px-4">
            {row("Görünen ad", cur.name, <button className={btn} aria-label="Görünen adı düzenle" onClick={() => setEdit("name")}>Düzenle</button>)}
            {row("Kullanıcı adı", cur.username ? `@${cur.username}` : "—", <button className={btn} aria-label="Kullanıcı adını düzenle" onClick={() => setEdit("username")}>Düzenle</button>)}
            {row("E-posta", <span>{showEmail ? cur.email : masked} <button onClick={() => setShowEmail(!showEmail)} className="ml-1 text-sm text-primary hover:underline">{showEmail ? "Gizle" : "Göster"}</button></span>)}
          </div>
        </div>
      </section>

      <PasswordSection />
      <SessionsSection />

      {edit && (
        <EditField
          title={edit === "name" ? "Görünen adını değiştir" : "Kullanıcı adını değiştir"}
          label={edit === "name" ? "Görünen ad" : "Kullanıcı adı"}
          initial={edit === "name" ? cur.name : cur.username ?? ""}
          prefix={edit === "username" ? "@" : undefined}
          pattern={edit === "username" ? "[A-Za-z0-9_.]{3,32}" : undefined}
          onClose={() => setEdit(null)}
          onSave={async (v) => {
            const res = await authClient.updateUser(edit === "name" ? { name: v } : { username: v });
            if (res.error) return res.error.code === "USERNAME_IS_ALREADY_TAKEN" ? "Bu kullanıcı adı alınmış." : res.error.message ?? "Kaydedilemedi.";
            const next = edit === "name" ? { ...cur, name: v } : { ...cur, username: v };
            setCur(next); onSaved?.(next); setEdit(null);
            return null;
          }}
        />
      )}
    </div>
  );
}

function EditField({ title, label, initial, prefix, pattern, onSave, onClose }: {
  title: string; label: string; initial: string; prefix?: string; pattern?: string;
  onSave: (v: string) => Promise<string | null>; onClose: () => void;
}) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} className="glass-card w-full max-w-md space-y-4 rounded-3xl p-6"
        onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(await onSave(v.trim())); setBusy(false); }}>
        <h3 className="text-xl font-bold">{title}</h3>
        <label className="block">
          <Label>{label}</Label>
          <div className="flex items-center rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-primary">
            {prefix && <span className="text-muted">{prefix}</span>}
            <input autoFocus value={v} onChange={(e) => setV(e.target.value)} required maxLength={64} pattern={pattern} className="w-full bg-transparent px-1 py-2.5 outline-none" />
          </div>
        </label>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button disabled={busy} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">Kaydet</button>
        </div>
      </form>
    </div>
  );
}

function PasswordSection() {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">Şifre ve güvenlik</h2>
      <div className="glass-card rounded-2xl p-4">
        {!open ? (
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Şifre</div><div className="text-sm text-muted">Hesabını korumak için güçlü ve başka yerde kullanmadığın bir şifre seç.</div></div>
            <button onClick={() => { setOpen(true); setMsg(null); }} className="shrink-0 rounded-lg bg-surface-3 px-4 py-1.5 text-sm font-medium hover:brightness-125">Şifreyi değiştir</button>
          </div>
        ) : (
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const next = String(f.get("new"));
            if (next !== String(f.get("again"))) { setMsg({ ok: false, text: "Yeni şifreler aynı değil." }); return; }
            const r = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword: next, revokeOtherSessions: f.get("others") === "on" });
            if (r.error) setMsg({ ok: false, text: r.error.code === "INVALID_PASSWORD" ? "Şu anki şifre yanlış." : r.error.code === "PASSWORD_TOO_SHORT" ? "Yeni şifre en az 8 karakter olmalı." : r.error.message ?? "Değiştirilemedi." });
            else { setMsg({ ok: true, text: "Şifren değişti." }); setOpen(false); }
          }}>
            <label className="block"><Label>Şu anki şifre</Label><input name="current" type="password" required autoComplete="current-password" className={inputCls} /></label>
            <label className="block"><Label>Yeni şifre</Label><input name="new" type="password" required minLength={8} autoComplete="new-password" className={inputCls} /></label>
            <label className="block"><Label>Yeni şifre (tekrar)</Label><input name="again" type="password" required minLength={8} autoComplete="new-password" className={inputCls} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="others" defaultChecked className="accent-[var(--primary)]" /> Diğer cihazlardaki oturumları kapat</label>
            {msg && !msg.ok && <p role="alert" className="text-sm text-danger">{msg.text}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
              <button className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white">Şifreyi değiştir</button>
            </div>
          </form>
        )}
        {msg?.ok && <p role="status" className="mt-2 text-sm text-success">{msg.text}</p>}
      </div>
    </section>
  );
}

type Sess = { id: string; token: string; userAgent?: string | null; ipAddress?: string | null; createdAt: string | Date; updatedAt: string | Date };

/** Tarayıcı ve sistem adını kullanıcı aracısından kabaca çıkar. */
function device(ua?: string | null) {
  const u = ua ?? "";
  const browser = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Tarayıcı";
  const os = /Windows/.test(u) ? "Windows" : /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Mac OS X/.test(u) ? "macOS" : /Linux/.test(u) ? "Linux" : "Bilinmeyen sistem";
  return { browser, os, mobile: /Android|iPhone|iPad|Mobile/.test(u) };
}

function SessionsSection() {
  const [list, setList] = useState<Sess[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const load = async () => {
    const [s, c] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    setList((s.data as Sess[] | null) ?? []);
    setCurrent((c.data?.session as { token?: string } | undefined)?.token ?? null);
  };
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, []);
  const others = (list ?? []).filter((s) => s.token !== current);
  return (
    <section>
      <h2 className="mb-1 text-lg font-bold">Giriş yapılan cihazlar</h2>
      <p className="mb-3 text-sm text-muted">Tanımadığın bir cihaz görürsen oradan çıkış yap ve şifreni değiştir.</p>
      {!list ? <Loader2 className="animate-spin text-muted" /> : (
        <div className="space-y-2" data-testid="sessions">
          {[...list].sort((a, b) => Number(b.token === current) - Number(a.token === current)).map((s) => {
            const d = device(s.userAgent);
            const me = s.token === current;
            return (
              <div key={s.id} className="glass-card flex items-center gap-4 rounded-2xl p-4" data-session={me ? "current" : "other"}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-3">{d.mobile ? <Smartphone size={20} /> : <Monitor size={20} />}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{d.os} · {d.browser} {me && <span className="ml-1 rounded bg-success/20 px-1.5 py-0.5 text-[10px] font-bold text-success">BU CİHAZ</span>}</div>
                  <div className="truncate text-xs text-muted">{s.ipAddress || "IP bilinmiyor"} · {new Date(s.updatedAt).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</div>
                </div>
                {!me && (
                  <button onClick={async () => { await authClient.revokeSession({ token: s.token }); await load(); }} aria-label="Bu cihazdan çıkış yap"
                    className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-danger hover:bg-danger/10">Çıkış yap</button>
                )}
              </div>
            );
          })}
          {others.length > 0 && (
            <button onClick={async () => { if (!confirm("Bu cihaz dışındaki tüm oturumlar kapatılsın mı?")) return; await authClient.revokeOtherSessions(); await load(); }}
              className="mt-2 rounded-full border border-danger/50 px-4 py-2 text-sm text-danger hover:bg-danger/10">Diğer tüm cihazlardan çıkış yap</button>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────── Bildirimler ve erişilebilirlik ───────── */

function NotifyTab() {
  const prefs = usePrefs();
  const [perm, setPerm] = useState<string>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  return (
    <div className="space-y-6">
      <H>Bildirimler</H>
      <SettingRow title="Masaüstü bildirimleri" desc="Sekme arka plandayken yeni özel mesaj, gelen arama ve arkadaşlık isteği için bildirim göster.">
        <Toggle label="Masaüstü bildirimleri" on={prefs.notify && perm === "granted"} onChange={async (v) => {
          if (v && typeof Notification !== "undefined" && Notification.permission !== "granted") {
            const p = await Notification.requestPermission(); setPerm(p);
            if (p !== "granted") return;
          }
          setPrefs({ notify: v });
        }} />
      </SettingRow>
      {perm === "denied" && <p className="text-sm text-warning">Tarayıcı bildirim iznini engellemiş. Adres çubuğundaki kilit simgesinden izin verebilirsin.</p>}
      {perm === "unsupported" && <p className="text-sm text-muted">Bu tarayıcı bildirimleri desteklemiyor.</p>}
      <SettingRow title="Bildirim sesi" desc="Yeni mesaj gelince kısa bir ses çal.">
        <Toggle label="Bildirim sesi" on={prefs.notifySound} onChange={(v) => setPrefs({ notifySound: v })} />
      </SettingRow>
    </div>
  );
}

function A11yTab() {
  const prefs = usePrefs();
  return (
    <div className="space-y-6">
      <H>Erişilebilirlik</H>
      <SettingRow title="Animasyonları azalt" desc="Yörünge, ışıltı ve geçiş animasyonlarını kapatır.">
        <Toggle label="Animasyonları azalt" on={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
      </SettingRow>
      <div>
        <Label>Yazı boyutu</Label>
        <div className="flex gap-2">
          {([["sm", "Küçük"], ["md", "Normal"], ["lg", "Büyük"]] as const).map(([v, t]) => (
            <button key={v} onClick={() => setPrefs({ fontScale: v })} aria-pressed={prefs.fontScale === v}
              className={`rounded-xl border px-4 py-2 text-sm ${prefs.fontScale === v ? "border-primary bg-primary/10" : "border-border hover:bg-surface-2"}`}>{t}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingRow({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="glass-card flex items-center justify-between gap-4 rounded-2xl p-4">
      <div><div className="font-medium">{title}</div><div className="text-sm text-muted">{desc}</div></div>
      {children}
    </div>
  );
}

function SaveBtn({ state }: { state: "idle" | "saving" | "saved" }) {
  return (
    <button disabled={state === "saving"} className="flex items-center gap-2 rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
      {state === "saving" ? <Loader2 size={14} className="animate-spin" /> : state === "saved" ? <Check size={14} /> : null}
      {state === "saved" ? "Kaydedildi" : "Değişiklikleri kaydet"}
    </button>
  );
}

/* ───────── Profil ───────── */

/** Resim seçme düğmesi: seçileni küçültüp yükler. */
export function ImagePick({ label, url, w, h, onDone, onRemove, current }: {
  label: string; url: string; w: number; h: number; current: string | null;
  onDone: (img: string) => void; onRemove: () => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-full brand-gradient px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy && <Loader2 size={14} className="animate-spin" />} {label}
        </button>
        {current && <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onRemove(); setBusy(false); }} className="rounded-full border border-border px-4 py-2 text-sm hover:bg-surface-2">Kaldır</button>}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" aria-label={`${label} dosyası`}
        onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          setBusy(true); setError(null);
          try { onDone(await uploadImage(url, f, w, h)); } catch (er) { setError(er instanceof Error ? er.message : "Yüklenemedi"); }
          setBusy(false);
        }} />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function AvatarUpload({ me, image, onChange }: { me: Me; image: string | null; onChange: (img: string | null) => void }) {
  return (
    <div>
      <Label>Profil resmi</Label>
      <div className="flex items-center gap-4">
        <Avatar name={me.name} seed={me.id} src={image} size={72} />
        <ImagePick label="Resim yükle" url="/api/me/avatar" w={256} h={256} current={image} onDone={onChange}
          onRemove={async () => { const r = await fetch("/api/me/avatar", { method: "DELETE" }); if (r.ok) onChange(null); }} />
      </div>
    </div>
  );
}

function ProfileTab({ me }: { me: Me }) {
  const router = useRouter();
  const [image, setImage] = useState<string | null>(me.image);
  const [bannerImage, setBannerImage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [bio, setBio] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [tag, setTag] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<Presence>("online");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [created, setCreated] = useState(0);
  const [deco, setDeco] = useState<string | null>(null);
  const [effect, setEffect] = useState<string | null>(null);
  const [nameStyle, setNameStyle] = useState<string | null>(null);
  const [theme, setTheme] = useState<string | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`/api/users/${me.id}`).then((r) => r.json()).then((d) => {
      if (off) return;
      setBio(d.bio ?? ""); setTag(d.tag ?? ""); setBannerImage(d.bannerImage ?? null); setBanner(d.bannerColor); setCustom(d.customStatus ?? ""); setStatus(d.status); setCreated(d.createdAt); setDeco(d.deco ?? null); setEffect(d.effect ?? null); setNameStyle(d.nameStyle ?? null); setTheme(d.theme ?? null); setActivity(d.activity ?? null); setLoaded(true);
    }).catch(() => setLoaded(true));
    return () => { off = true; };
  }, [me.id]);
  if (!loaded) return <Loader2 className="animate-spin text-muted" />;
  return (
    <div>
      <H>Profil</H>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
        <AvatarUpload me={me} image={image} onChange={(img) => { setImage(img); router.refresh(); }} />
        <div>
          <Label>Profil afişi</Label>
          <ImagePick label="Afiş yükle" url="/api/me/banner" w={960} h={320} current={bannerImage} onDone={setBannerImage}
            onRemove={async () => { const r = await fetch("/api/me/banner", { method: "DELETE" }); if (r.ok) setBannerImage(null); }} />
          <p className="mt-1 text-xs text-muted">Geniş bir resim seç (3:1). Hareketli GIF de olur (en fazla 2 MB). Afiş yoksa aşağıdaki renk kullanılır.</p>
        </div>
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setState("saving");
            setErr(null);
            const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ bio, bannerColor: banner, customStatus: custom, tag, deco, effect, nameStyle, theme }) });
            if (!r.ok) setErr((await r.json().catch(() => ({}))).error ?? "Kaydedilemedi");
            else router.refresh();
            setState(r.ok ? "saved" : "idle");
          }}
        >
          <div>
            <Label>Afiş rengi</Label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setBanner(null)} aria-label="Marka geçişi" aria-pressed={banner === null}
                className={`h-10 w-10 rounded-xl brand-gradient ${banner === null ? "ring-2 ring-text ring-offset-2 ring-offset-[#11142a]" : ""}`} />
              {BANNERS.map((c) => (
                <button key={c} type="button" onClick={() => setBanner(c)} aria-label={c} aria-pressed={banner === c} style={{ background: c }}
                  className={`h-10 w-10 rounded-xl ${banner === c ? "ring-2 ring-text ring-offset-2 ring-offset-[#11142a]" : ""}`} />
              ))}
              <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-2 text-xs text-muted">
                Özel <input type="color" value={banner ?? "#9b5cff"} onChange={(e) => setBanner(e.target.value)} className="h-6 w-8 cursor-pointer bg-transparent" />
              </label>
            </div>
          </div>
          <label className="block">
            <Label>Etiket</Label>
            <div className="flex items-center gap-3">
              <input value={tag} onChange={(e) => setTag(e.target.value.toLocaleUpperCase("tr").replace(/[^\p{L}\p{N}]/gu, "").slice(0, 6))}
                placeholder="ör. FQAN" aria-label="Etiket" className={`${inputCls} max-w-40 font-bold uppercase tracking-wider`} />
              <span className="text-sm text-muted">Adının yanında görünür (2–6 harf/rakam). Boş bırakırsan görünmez.</span>
            </div>
          </label>
          <Cosmetics me={me} theme={theme} setTheme={setTheme} deco={deco} setDeco={setDeco} effect={effect} setEffect={setEffect} nameStyle={nameStyle} setNameStyle={setNameStyle} image={image} />
          <ActivityEditor value={activity} onChange={setActivity} />
          <label className="block"><Label>Özel durum</Label><input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={80} placeholder="ör. Kod yazıyorum 🚀" className={inputCls} /></label>
          <label className="block">
            <Label>Hakkımda</Label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={4} placeholder="Kendinden biraz bahset" className={`${inputCls} resize-none`} />
            <span className="mt-1 block text-right text-xs text-muted">{bio.length}/300</span>
          </label>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <SaveBtn state={state} />
        </form>
        </div>
        <div>
          <Label>Önizleme</Label>
          <ProfileCard p={{ id: me.id, name: me.name, username: me.username, image, bannerImage, tag: tag || null, status, customStatus: custom || null, bio: bio || null, bannerColor: banner, createdAt: created, deco, effect, nameStyle, theme, activity }} />
        </div>
      </div>
    </div>
  );
}

/** Profil süsleri: avatar çerçevesi, profil efekti, ad stili. Herkese ücretsiz. */
function Cosmetics({ me, image, deco, setDeco, effect, setEffect, nameStyle, setNameStyle, theme, setTheme }: {
  theme: string | null; setTheme: (v: string | null) => void;
  me: Me; image: string | null; deco: string | null; setDeco: (v: string | null) => void; effect: string | null; setEffect: (v: string | null) => void;
  nameStyle: string | null; setNameStyle: (v: string | null) => void;
}) {
  const tile = (on: boolean) => `relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border p-3 text-xs font-medium transition-colors ${on ? "border-primary bg-primary/15 text-text" : "border-border bg-surface-2/60 text-muted hover:border-primary/50 hover:text-text"}`;
  const none = (on: boolean, set: () => void, h: string) => (
    <button type="button" onClick={set} aria-pressed={on} className={`${tile(on)} ${h}`}><X size={22} />Yok</button>
  );
  return (
    <div className="space-y-5 rounded-3xl border border-primary/30 bg-gradient-to-br from-[#4c8dff14] via-[#9b5cff14] to-transparent p-4">
      <div className="flex items-center gap-2">
        <span className="brand-gradient rounded-lg px-2 py-0.5 text-[11px] font-bold text-white">✦ ÜCRETSİZ</span>
        <span className="font-semibold">Profil Süsleri</span>
        <span className="text-xs text-muted">— herkes kullanabilir</span>
      </div>
      <div>
        <Label>Avatar çerçevesi</Label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {none(deco === null, () => setDeco(null), "h-24")}
          <CustomTile kind="deco" current={deco} onDone={setDeco} tile={tile} h="h-24" preview={(u) => <Avatar name={me.name} seed={me.id} src={image} size={40} deco={u} />} />
          {DECORATIONS.map((d) => (
            <button key={d.id} type="button" onClick={() => setDeco(d.id)} aria-pressed={deco === d.id} aria-label={`Çerçeve: ${d.label}`} className={`${tile(deco === d.id)} h-24`}>
              <Avatar name={me.name} seed={me.id} src={image} size={40} deco={d.id} />{d.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Profil efekti</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {none(effect === null, () => setEffect(null), "h-28")}
          <CustomTile kind="effect" current={effect} onDone={setEffect} tile={tile} h="h-28" preview={(u) => <ProfileEffect effect={u} />} />
          {EFFECTS.map((f) => (
            <button key={f.id} type="button" onClick={() => setEffect(f.id)} aria-pressed={effect === f.id} aria-label={`Efekt: ${f.label}`} className={`${tile(effect === f.id)} h-28 bg-[#0b0d1d] justify-end`}>
              <ProfileEffect effect={f.id} /><span className="relative z-[4]">{f.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Profil teması</Label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setTheme(null)} aria-pressed={theme === null} aria-label="Tema yok" className={`${tile(theme === null)} h-14 w-14 p-0`}><X size={18} /></button>
          {THEMES.map((t) => (
            <button key={t} type="button" onClick={() => setTheme(t)} aria-pressed={theme === t} aria-label={`Tema ${t}`}
              style={{ background: `linear-gradient(180deg, ${t.split(",")[0]}, ${t.split(",")[1]})` }}
              className={`h-14 w-14 rounded-2xl border-2 ${theme === t ? "border-white" : "border-transparent"}`} />
          ))}
          <label className="flex h-14 items-center gap-2 rounded-2xl border border-border px-3 text-xs text-muted">
            Özel
            <input type="color" aria-label="Tema üst rengi" value={(theme ?? "#4c8dff,#9b5cff").split(",")[0]} onChange={(e) => setTheme(`${e.target.value},${(theme ?? "#4c8dff,#9b5cff").split(",")[1]}`)} className="h-7 w-8 cursor-pointer bg-transparent" />
            <input type="color" aria-label="Tema alt rengi" value={(theme ?? "#4c8dff,#9b5cff").split(",")[1]} onChange={(e) => setTheme(`${(theme ?? "#4c8dff,#9b5cff").split(",")[0]},${e.target.value}`)} className="h-7 w-8 cursor-pointer bg-transparent" />
          </label>
        </div>
      </div>
      <div>
        <Label>Ad stili</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {none(nameStyle === null, () => setNameStyle(null), "h-16")}
          {NAME_STYLES.map((n) => (
            <button key={n.id} type="button" onClick={() => setNameStyle(n.id)} aria-pressed={nameStyle === n.id} aria-label={`Ad stili: ${n.label}`} className={`${tile(nameStyle === n.id)} h-16`}>
              <span className={`ns ns-${n.id} inline-block max-w-full py-0.5 text-base font-bold leading-tight`}>{me.name.split(" ")[0]}</span>{n.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Etkinlik durumu: "Oynuyor: Valorant". Hemen kaydedilir (formdan bağımsız). */
function ActivityEditor({ value, onChange }: { value: Activity | null; onChange: (a: Activity | null) => void }) {
  const [type, setType] = useState<Activity["type"]>(value?.type ?? "playing");
  const [name, setName] = useState(value?.name ?? "");
  const [details, setDetails] = useState(value?.details ?? "");
  const [err, setErr] = useState<string | null>(null);
  const save = async (a: { type: string; name: string; details: string } | null) => {
    setErr(null);
    const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ activity: a }) });
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? "Kaydedilemedi"); return; }
    onChange(a ? { type: a.type as Activity["type"], name: a.name.trim(), details: a.details.trim() || null, since: Date.now() } : null);
    if (!a) { setName(""); setDetails(""); }
  };
  return (
    <div className="rounded-2xl border border-border p-4">
      <Label>Etkinlik durumu</Label>
      <p className="-mt-1 mb-3 text-xs text-muted">Arkadaşların ve Evren üyeleri ne yaptığını görür. Tarayıcı oyunları kendisi algılayamadığı için buradan seçiyorsun.</p>
      <div className="flex flex-wrap gap-1.5">
        {ACTIVITY_TYPES.map((t) => (
          <button key={t.id} type="button" onClick={() => setType(t.id)} aria-pressed={type === t.id}
            className={`rounded-xl border px-3 py-1.5 text-sm ${type === t.id ? "border-primary bg-primary/15" : "border-border hover:border-primary/50"}`}>{t.emoji} {t.label}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} placeholder={type === "listening" ? "ör. Spotify" : type === "watching" ? "ör. YouTube" : "ör. Valorant"} aria-label="Etkinlik adı" className={inputCls} />
        <input value={details} onChange={(e) => setDetails(e.target.value)} maxLength={64} placeholder="Ayrıntı (isteğe bağlı)" aria-label="Etkinlik ayrıntısı" className={inputCls} />
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!name.trim()} onClick={() => save({ type, name, details })} className="rounded-full brand-gradient px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Etkinliği göster</button>
        {value && <button type="button" onClick={() => save(null)} className="rounded-full border border-border px-4 py-1.5 text-sm">Temizle</button>}
        {value && <span className="text-sm text-success" data-current-activity>{activityText(value)}</span>}
      </div>
    </div>
  );
}

/** "Kendin yükle" kutucuğu: GIF / hareketli WebP / PNG çerçeve ya da efekt (≤ 2 MB). */
function CustomTile({ kind, current, onDone, tile, h, preview }: {
  kind: "deco" | "effect"; current: string | null; onDone: (u: string | null) => void; tile: (on: boolean) => string; h: string; preview: (u: string) => React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [mine, setMine] = useState<string | null>(isCustom(current) ? current : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = !!mine && current === mine;
  return (
    <div className="contents">
      {mine && (
        <button type="button" onClick={() => onDone(mine)} aria-pressed={on} aria-label={kind === "deco" ? "Çerçeve: Benimki" : "Efekt: Benimki"} className={`${tile(on)} ${h} ${kind === "effect" ? "justify-end bg-[#0b0d1d]" : ""}`}>
          {preview(mine)}<span className="relative z-[4]">Benimki</span>
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={`${tile(false)} ${h} border-dashed`} title="GIF, hareketli WebP ya da PNG (en fazla 2 MB). Saydam arka planlı olursa en güzel görünür.">
        {busy ? <Loader2 size={20} className="animate-spin" /> : <span className="text-2xl leading-none">＋</span>}
        Kendin yükle
        {error && <span role="alert" className="text-[10px] text-danger">{error}</span>}
      </button>
      <input ref={input} type="file" accept="image/gif,image/png,image/webp" className="hidden" aria-label={kind === "deco" ? "Çerçeve dosyası" : "Efekt dosyası"}
        onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          setError(null);
          if (f.size > 2_000_000) { setError("En fazla 2 MB"); return; }
          setBusy(true);
          const r = await fetch(`/api/me/cosmetic/${kind}`, { method: "POST", headers: { "content-type": f.type }, body: f });
          const d = await r.json().catch(() => ({}));
          setBusy(false);
          if (r.ok) { setMine(d.image); onDone(d.image); } else setError(d.error ?? "Yüklenemedi");
        }} />
    </div>
  );
}

/* ───────── Ses ve Görüntü ───────── */

function AvTab() {
  const prefs = usePrefs();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micTest, setMicTest] = useState<MediaStream | null>(null);
  const [camTest, setCamTest] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const level = useAudioLevel(micTest, !!micTest);

  useEffect(() => {
    const load = () => navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => {});
    load();
    navigator.mediaDevices?.addEventListener("devicechange", load);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", load);
  }, []);
  // Testleri kapatırken cihazları bırak
  useEffect(() => () => micTest?.getTracks().forEach((t) => t.stop()), [micTest]);
  useEffect(() => () => camTest?.getTracks().forEach((t) => t.stop()), [camTest]);
  useEffect(() => { if (video.current) video.current.srcObject = camTest; }, [camTest]);

  const startMic = async (p: Prefs = getPrefs()) => {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints(p) });
      setMicTest(s);
      setDevices(await navigator.mediaDevices.enumerateDevices()); // izin sonrası cihaz adları görünür
    } catch { setError("Mikrofona erişilemedi. Tarayıcı iznini kontrol et."); }
  };
  const startCam = async (p: Prefs = getPrefs()) => {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(p) });
      setCamTest(s);
      setDevices(await navigator.mediaDevices.enumerateDevices());
    } catch { setError("Kameraya erişilemedi. Tarayıcı iznini kontrol et."); }
  };
  // Ayar değişince çalışan testi yeni ayarla yeniden başlat
  const change = (patch: Partial<Prefs>) => {
    setPrefs(patch);
    const p = getPrefs();
    if (micTest && ("micId" in patch || "voiceProfile" in patch)) void startMic(p);
    if (camTest && ("camId" in patch || "blur" in patch)) void startCam(p);
  };

  const of = (kind: MediaDeviceKind) => devices.filter((d) => d.kind === kind && d.deviceId);
  const sinkOk = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

  return (
    <div className="max-w-2xl space-y-8">
      <H>Ses ve Görüntü</H>
      <div className="grid gap-4 sm:grid-cols-2">
        <DeviceSelect label="Mikrofon" value={prefs.micId} options={of("audioinput")} onChange={(v) => change({ micId: v })} />
        {sinkOk
          ? <DeviceSelect label="Hoparlör" value={prefs.speakerId} options={of("audiooutput")} onChange={(v) => change({ speakerId: v })} />
          : <div><Label>Hoparlör</Label><p className="text-sm text-muted">Bu tarayıcı hoparlör seçimini desteklemiyor; sistem hoparlörü kullanılır.</p></div>}
      </div>

      <div>
        <Label>Mikrofon testi</Label>
        <div className="flex items-center gap-4">
          <button onClick={() => (micTest ? setMicTest(null) : void startMic())} className="shrink-0 rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white">
            {micTest ? "Testi durdur" : "Mikrofonu test et"}
          </button>
          <div className="flex h-6 flex-1 items-center gap-[3px]" aria-label="Mikrofon seviyesi" data-level={level.toFixed(2)}>
            {Array.from({ length: 40 }, (_, i) => (
              <span key={i} className={`h-full flex-1 rounded-sm transition-colors ${i / 40 < level ? "bg-success" : "bg-surface-3"}`} />
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">{micTest ? (level > 0.05 ? "Sesin geliyor 👍" : "Bir şey söyle…") : "Testi başlatıp konuş; çubuklar dolmalı."}</p>
      </div>

      <div>
        <Label>Ses profili</Label>
        <div className="space-y-2">
          {([
            ["isolation", "Ses izolasyonu", "Gürültü ve yankı engellenir; yalnızca senin sesin duyulur. Çoğu kişi için en iyisi."],
            ["studio", "Stüdyo", "İşlemesiz, ham mikrofon. İyi bir mikrofon ve sessiz bir oda için."],
          ] as const).map(([v, t, d]) => (
            <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${prefs.voiceProfile === v ? "border-primary bg-primary/10" : "border-border hover:bg-surface-2"}`}>
              <input type="radio" name="voice" checked={prefs.voiceProfile === v} onChange={() => change({ voiceProfile: v })} className="mt-1 accent-[var(--primary)]" />
              <span><span className="block font-medium">{t}</span><span className="text-sm text-muted">{d}</span></span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Değişiklik bir sonraki görüşmeye katılışında uygulanır.</p>
      </div>

      <div className="space-y-4">
        <DeviceSelect label="Kamera" value={prefs.camId} options={of("videoinput")} onChange={(v) => change({ camId: v })} />
        <div className="relative aspect-video max-w-md overflow-hidden rounded-2xl border border-border bg-black/40">
          <video ref={video} autoPlay playsInline muted className={`h-full w-full -scale-x-100 object-cover ${camTest ? "" : "hidden"}`} />
          {!camTest && (
            <div className="absolute inset-0 flex items-center justify-center">
              <button onClick={() => void startCam()} className="flex items-center gap-2 rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white"><Video size={16} /> Görüntüyü test et</button>
            </div>
          )}
        </div>
        {camTest && <button onClick={() => setCamTest(null)} className="text-sm text-muted hover:text-text">Kamerayı kapat</button>}
        {blurSupported() ? (
          <label className="flex items-center justify-between rounded-2xl border border-border p-3">
            <span><span className="block font-medium">Arka planı bulanıklaştır</span><span className="text-sm text-muted">Tarayıcın kameranın arkasını bulanıklaştırır.</span></span>
            <Toggle on={prefs.blur} onChange={(v) => change({ blur: v })} label="Arka planı bulanıklaştır" />
          </label>
        ) : (
          <p className="text-xs text-muted">Arka plan bulanıklaştırma bu tarayıcıda/cihazda desteklenmiyor.</p>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function DeviceSelect({ label, value, options, onChange }: { label: string; value?: string; options: MediaDeviceInfo[]; onChange: (v: string | undefined) => void }) {
  return (
    <label className="block">
      <Label>{label}</Label>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} className={inputCls}>
        <option value="">Varsayılan</option>
        {options.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</option>)}
      </select>
    </label>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-success" : "bg-surface-3"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/* ───────── Görünüm ───────── */

function LookTab() {
  const prefs = usePrefs();
  const card = (active: boolean) => `rounded-2xl border p-2 text-left transition ${active ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/40"}`;
  return (
    <div className="max-w-2xl space-y-8">
      <H>Görünüm</H>
      <div>
        <Label>Tema</Label>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          {([["dark", "Koyu", <Moon key="m" size={16} />, "#05060f"], ["light", "Açık", <Sun key="s" size={16} />, "#f3f4ff"]] as const).map(([v, t, i, bg]) => (
            <button key={v} onClick={() => setPrefs({ theme: v })} aria-pressed={prefs.theme === v} className={card(prefs.theme === v)}>
              <span className="block h-16 rounded-xl border border-border" style={{ background: bg }} />
              <span className="mt-2 flex items-center gap-2 px-1 text-sm font-medium">{i} {t}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Arka plan</Label>
        <div className="grid grid-cols-3 gap-3">
          {([
            ["nebula", "Nebula", "radial-gradient(circle at 85% 0%, #9b5cff66, transparent 60%), radial-gradient(circle at 0% 60%, #4c8dff55, transparent 60%), #05060f"],
            ["deep", "Derin uzay", "radial-gradient(circle at 50% 120%, #4c8dff33, transparent 60%), #05060f"],
            ["aurora", "Aurora", "radial-gradient(circle at 20% 0%, #4fe3ff55, transparent 55%), radial-gradient(circle at 80% 0%, #3ddc9744, transparent 55%), #05060f"],
          ] as const).map(([v, t, bg]) => (
            <button key={v} onClick={() => setPrefs({ backdrop: v })} aria-pressed={prefs.backdrop === v} className={card(prefs.backdrop === v)}>
              <span className="block h-20 rounded-xl" style={{ background: bg }} />
              <span className="mt-2 block px-1 text-sm font-medium">{t}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

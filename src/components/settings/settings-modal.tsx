"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, LogOut, Mic, Monitor, Moon, Palette, Sun, UserRound, Video, X } from "lucide-react";
import { authClient, signOut } from "@/lib/auth-client";
import { blurSupported, setPrefs, usePrefs, audioConstraints, videoConstraints, getPrefs, type Prefs } from "@/lib/prefs";
import { useAudioLevel } from "../meeting/audio-level";
import { ProfileCard, type Presence } from "../profile-card";
import type { Me } from "../profile-dialog";
import { Avatar } from "../avatar";
import { useRouter } from "next/navigation";
import { uploadImage } from "@/lib/shrink";
import { Portal } from "../portal";

export type SettingsTab = "account" | "profile" | "av" | "look";

const BANNERS = ["#4c8dff", "#9b5cff", "#e45cff", "#22b8d6", "#2bc48a", "#ff9f5c", "#ff5a7a", "#1f2440"];

/** Kullanıcı ayarları: solda bölümler, sağda içerik (tam ekran pencere). */
export function SettingsModal({ me, initialTab = "account", onClose, onSaved }: {
  me: Me; initialTab?: SettingsTab; onClose: () => void; onSaved?: (m: Me) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const nav: { id: SettingsTab; label: string; icon: React.ReactNode; group: string }[] = [
    { id: "account", label: "Hesabım", icon: <UserRound size={16} />, group: "Kullanıcı ayarları" },
    { id: "profile", label: "Profil", icon: <Palette size={16} />, group: "Kullanıcı ayarları" },
    { id: "av", label: "Ses ve Görüntü", icon: <Mic size={16} />, group: "Uygulama ayarları" },
    { id: "look", label: "Görünüm", icon: <Monitor size={16} />, group: "Uygulama ayarları" },
  ];

  return (
    <Portal>
    <div role="dialog" aria-modal="true" aria-label="Ayarlar" className="fixed inset-0 z-[80] flex bg-[#05060f]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col sm:flex-row">
        <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-3 sm:w-60 sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r sm:py-12">
          {nav.map((n, i) => (
            <div key={n.id} className="contents">
              {(i === 0 || nav[i - 1].group !== n.group) && (
                <div className="hidden px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted first:pt-0 sm:block">{n.group}</div>
              )}
              <button onClick={() => setTab(n.id)} aria-current={tab === n.id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition ${tab === n.id ? "bg-surface-3 text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}>
                {n.icon} {n.label}
              </button>
            </div>
          ))}
          <div className="my-2 hidden h-px bg-border sm:block" />
          <button
            onClick={async () => { await signOut(); window.location.replace("/"); }}
            className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-danger hover:bg-danger/10"
          ><LogOut size={16} /> Çıkış yap</button>
        </aside>
        <section className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-10 sm:py-12">
          <button onClick={onClose} aria-label="Ayarları kapat" className="absolute right-4 top-4 flex flex-col items-center gap-1 text-xs text-muted hover:text-text sm:right-8 sm:top-10">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border"><X size={18} /></span>ESC
          </button>
          {tab === "account" && <AccountTab me={me} onSaved={onSaved} />}
          {tab === "profile" && <ProfileTab me={me} />}
          {tab === "av" && <AvTab />}
          {tab === "look" && <LookTab />}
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

function AccountTab({ me, onSaved }: { me: Me; onSaved?: (m: Me) => void }) {
  const [name, setName] = useState(me.name);
  const [username, setUsername] = useState(me.username ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="max-w-lg space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setState("saving"); setError(null);
        const res = await authClient.updateUser({ name: name.trim(), username: username.trim() || undefined });
        if (res.error) {
          setState("idle");
          setError(res.error.code === "USERNAME_IS_ALREADY_TAKEN" ? "Bu kullanıcı adı alınmış." : res.error.message ?? "Kaydedilemedi.");
          return;
        }
        setState("saved");
        onSaved?.({ ...me, name: name.trim(), username: username.trim() || null });
      }}
    >
      <H>Hesabım</H>
      <label className="block"><Label>Görünen ad</Label><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} className={inputCls} /></label>
      <label className="block">
        <Label>Kullanıcı adı</Label>
        <div className="flex items-center rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-primary">
          <span className="text-muted">@</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} pattern="[A-Za-z0-9_.]{3,32}" title="3-32 karakter: harf, rakam, _ ve ." className="w-full bg-transparent px-1 py-2.5 outline-none" />
        </div>
      </label>
      <div><Label>E-posta</Label><p className="rounded-xl border border-border bg-surface-2/30 px-3 py-2.5 text-muted">{me.email}</p></div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <SaveBtn state={state} />
    </form>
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
  useEffect(() => {
    let off = false;
    fetch(`/api/users/${me.id}`).then((r) => r.json()).then((d) => {
      if (off) return;
      setBio(d.bio ?? ""); setTag(d.tag ?? ""); setBannerImage(d.bannerImage ?? null); setBanner(d.bannerColor); setCustom(d.customStatus ?? ""); setStatus(d.status); setCreated(d.createdAt); setLoaded(true);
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
          <p className="mt-1 text-xs text-muted">Geniş bir resim seç (3:1). Afiş yoksa aşağıdaki renk kullanılır.</p>
        </div>
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setState("saving");
            setErr(null);
            const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ bio, bannerColor: banner, customStatus: custom, tag }) });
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
          <ProfileCard p={{ id: me.id, name: me.name, username: me.username, image, bannerImage, tag: tag || null, status, customStatus: custom || null, bio: bio || null, bannerColor: banner, createdAt: created }} />
        </div>
      </div>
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

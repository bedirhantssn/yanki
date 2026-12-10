"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Video, Keyboard, Plus, Link2, Radio, Users, Check, Trash2, ChevronDown, Zap, CalendarPlus, X, Globe, ShieldCheck, Sparkles, Orbit, Compass,
} from "lucide-react";
import { CreateSpaceDialog, JoinSpaceDialog, planetStyle } from "./space/dialogs";
import { Logo, LogoMark } from "./logo";
import { Avatar } from "./avatar";
import { ThemeToggle, UserMenu } from "./user-menu";
import type { Me } from "./profile-dialog";
import { createPersistentRoom, joinByCode, removeRoom, startInstantMeeting } from "@/app/actions";

export type RoomCard = { id: string; code: string; name: string; kind: "meeting" | "stage"; mine: boolean };

export function Home({ me, rooms, spaces }: { me: Me | null; rooms: RoomCard[]; spaces: { id: string; name: string }[] }) {
  const [creating, setCreating] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState<null | "create" | "join">(null);
  const tooMany = useSyncExternalStore(() => () => {}, () => new URLSearchParams(location.search).get("hata") === "cok-oda", () => false);

  return (
    <div className="relative min-h-full overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-transparent">
        <div className="mx-auto mt-3 flex max-w-6xl items-center justify-between rounded-full px-4 py-2 sm:px-5 glass-card">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <UserMenu me={me} />
          </div>
        </div>
      </header>

      {tooMany && (
        <p role="alert" className="relative mx-auto mt-4 max-w-6xl rounded-xl bg-warning/15 px-4 py-2 text-sm text-warning">
          Kısa sürede çok fazla oda oluşturdun. Biraz sonra tekrar dene ya da &quot;Odalarım&quot;daki bir odayı kullan.
        </p>
      )}
      <main className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-12 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <section>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">
            <Sparkles size={14} className="text-cyan" /> İndirme yok · Hesap şart değil · Tarayıcıda çalışır
          </span>
          <h1 className="mt-5 text-[2.6rem] font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
            Evrenin neresinde olursan ol,{" "}
            <span className="brand-text">tek bağlantıyla buluş.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted">
            Bir bağlantı paylaş, herkes tarayıcısından anında katılsın. Kalıcı odalarınla ekibin ve arkadaşların hep aynı yörüngede.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <NewMeetingButton signedIn={!!me} onCreateRoom={() => setCreating(true)} />
            <JoinForm />
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <li className="flex items-center gap-2"><Globe size={16} className="text-cyan" /> Her cihazda</li>
            <li className="flex items-center gap-2"><Users size={16} className="text-primary" /> Misafirler hesapsız katılır</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-accent" /> Uçtan uca şifreli bağlantı</li>
          </ul>
        </section>

        <CosmosPreview />
      </main>

      <section className="relative mx-auto grid max-w-6xl gap-4 px-6 pb-16 sm:grid-cols-3">
        <Feature icon={<Link2 size={20} />} color="text-cyan" title="Tek bağlantı" desc="Kurulum, indirme, hesap yok. Bağlantıya dokunan görüşmede." />
        <Feature icon={<Orbit size={20} />} color="text-primary" title="Evrenler" desc="Topluluğun için kalıcı bir yer: yazı ve ses kanalları, kim çevrimiçi, kim konuşuyor." />
        <Feature icon={<Radio size={20} />} color="text-nova" title="Sahne" desc="Konuşmacılar sahnede, dinleyiciler salonda. Söz isteyene söz ver." />
      </section>

      {me && (
        <section className="relative mx-auto max-w-6xl px-6 pb-12" aria-label="Evrenlerim">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Evrenlerim</h2>
            <button onClick={() => setSpaceDialog("join")} className="flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm hover:border-cyan/50">
              <Compass size={16} className="text-cyan" /> Davetle katıl
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {spaces.map((sp) => (
              <Link key={sp.id} href={`/e/${sp.id}`} className="glass-card group flex flex-col items-center gap-3 rounded-3xl p-5 text-center transition hover:-translate-y-0.5 hover:border-primary/40">
                <span className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold text-white transition group-hover:scale-105" style={planetStyle(sp.id)}>
                  {sp.name.trim().slice(0, 2).toLocaleUpperCase("tr")}
                </span>
                <span className="w-full truncate font-medium">{sp.name}</span>
              </Link>
            ))}
            <button onClick={() => setSpaceDialog("create")} className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-border p-5 text-muted transition hover:border-success/60 hover:text-text">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-success"><Plus size={26} /></span>
              <span className="font-medium">Evren oluştur</span>
            </button>
          </div>
        </section>
      )}

      {me && (
        <section className="relative mx-auto max-w-6xl px-6 pb-20">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Odalarım</h2>
            <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm hover:border-primary/50">
              <Plus size={16} className="text-primary" /> Kalıcı oda
            </button>
          </div>
          {rooms.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface/40 p-10 text-center text-muted">
              Henüz kalıcı odan yok. Bir oda oluştur; bağlantısı hep aynı kalır, istediğin zaman dön.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r) => <RoomTile key={r.id} room={r} />)}
            </div>
          )}
        </section>
      )}

      <footer className="relative mx-auto flex max-w-6xl items-center justify-between border-t border-border px-6 py-6 text-xs text-muted">
        <span className="flex items-center gap-2"><LogoMark size={18} /> © TopXCosmun</span>
        <Link href="/gizlilik" className="hover:text-text hover:underline">Gizlilik ve KVKK</Link>
      </footer>

      {creating && <CreateRoomDialog onClose={() => setCreating(false)} />}
      {spaceDialog === "create" && <CreateSpaceDialog onClose={() => setSpaceDialog(null)} />}
      {spaceDialog === "join" && <JoinSpaceDialog onClose={() => setSpaceDialog(null)} />}
    </div>
  );
}

function Feature({ icon, color, title, desc }: { icon: React.ReactNode; color: string; title: string; desc: string }) {
  return (
    <div className="glass-card group rounded-3xl p-5 transition hover:-translate-y-0.5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-3 ${color}`}>{icon}</span>
      <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
      <p className="mt-1 text-sm text-muted">{desc}</p>
    </div>
  );
}

function NewMeetingButton({ signedIn, onCreateRoom }: { signedIn: boolean; onCreateRoom: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!signedIn) {
    return (
      <Link href="/giris?next=/" className="flex items-center justify-center gap-2 rounded-full brand-gradient glow px-6 py-3 font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
        <Video size={18} /> Yeni görüşme
      </Link>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-center gap-2 rounded-full brand-gradient glow px-6 py-3 font-semibold text-white transition hover:brightness-110 active:scale-[0.98]">
        <Video size={18} /> Yeni görüşme <ChevronDown size={16} />
      </button>
      {open && (
        <div className="glass-card absolute left-0 z-30 mt-2 w-72 overflow-hidden rounded-2xl">
          <form action={startInstantMeeting}>
            <button className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2">
              <Zap size={18} className="mt-0.5 text-primary" />
              <span><span className="block font-medium">Hemen başlat</span><span className="text-xs text-muted">Tek seferlik görüşme bağlantısı</span></span>
            </button>
          </form>
          <button onClick={() => { setOpen(false); onCreateRoom(); }} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2">
            <CalendarPlus size={18} className="mt-0.5 text-accent" />
            <span><span className="block font-medium">Kalıcı oda oluştur</span><span className="text-xs text-muted">Bağlantısı hep aynı kalır</span></span>
          </button>
        </div>
      )}
    </div>
  );
}

function JoinForm() {
  const [state, action, pending] = useActionState(joinByCode, undefined);
  const [code, setCode] = useState("");
  return (
    <form action={action} className="flex flex-1 flex-col">
      <div className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-full border border-border bg-surface px-4 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
          <Keyboard size={18} className="text-muted" />
          <input name="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kod veya bağlantı gir" aria-label="Oda kodu veya bağlantısı" className="w-full bg-transparent py-3 outline-none placeholder:text-muted" />
        </label>
        <button disabled={!code.trim() || pending} className="rounded-full px-4 py-3 font-semibold text-primary hover:bg-primary/10 disabled:text-muted disabled:hover:bg-transparent">
          Katıl
        </button>
      </div>
      {state?.error && <p role="alert" className="mt-2 px-4 text-sm text-danger">{state.error}</p>}
    </form>
  );
}

/** Ana sayfadaki "evren": ortada gezegen, yörüngelerde dönen kişiler, yüzen cam kartlar. */
function CosmosPreview() {
  const inner = ["Deniz Kaya", "Ada Yılmaz", "Kaan Demir"];
  const outer = ["Selin Aydın", "Mert Can", "Elif Su", "Bora Tan"];
  return (
    <div aria-hidden className="relative mx-auto hidden aspect-square w-full max-w-[520px] lg:block">
      {/* Gezegen */}
      <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full brand-gradient shadow-[0_0_120px_30px_rgb(155_92_255/0.35)]">
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.55),transparent_55%)]" />
      </div>
      {/* İç yörünge */}
      <Ring size="62%" items={inner} slow={false} />
      {/* Dış yörünge */}
      <Ring size="96%" items={outer} slow />

      {/* Yüzen kartlar */}
      <div className="glass-card animate-float absolute -left-4 bottom-10 flex items-center gap-3 rounded-2xl px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-nova/15 text-nova"><Radio size={18} /></span>
        <div className="text-sm"><div className="font-medium">Haftalık Sahne</div><div className="text-xs text-muted">12.480 kişi dinliyor</div></div>
      </div>
      <div className="glass-card animate-float absolute -right-2 top-8 rounded-2xl px-4 py-3 [animation-delay:-3s]">
        <div className="flex -space-x-1.5">
          {inner.concat(outer.slice(0, 1)).map((n) => <span key={n} className="rounded-full ring-2 ring-[#11142a]"><Avatar name={n} size={30} /></span>)}
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-success" /> 4 kişi görüşmede</div>
      </div>
    </div>
  );
}

function Ring({ size, items, slow }: { size: string; items: string[]; slow: boolean }) {
  return (
    <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`} style={{ width: size, height: size }}>
      <div className={`relative h-full w-full rounded-full border border-dashed border-border ${slow ? "animate-orbit-slow" : "animate-orbit"}`}>
        {items.map((n, i) => {
          const angle = (i / items.length) * 2 * Math.PI;
          // Sunucu ve tarayıcı aynı sayıyı yazsın (yoksa hidrasyon uyuşmazlığı)
          const pos = (v: number) => `${(50 + 50 * v).toFixed(2)}%`;
          return (
            <span key={n} className="absolute" style={{ left: pos(Math.cos(angle)), top: pos(Math.sin(angle)), transform: "translate(-50%, -50%)" }}>
              <span className={`block rounded-full p-0.5 brand-gradient ${slow ? "animate-counter-slow" : "animate-counter"} ${i === 0 && !slow ? "speaking" : ""}`}>
                <span className="block rounded-full bg-[var(--bg)] p-0.5"><Avatar name={n} size={slow ? 40 : 48} /></span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function RoomTile({ room }: { room: RoomCard }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/${room.code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="glass-card group flex flex-col rounded-3xl p-4 transition hover:-translate-y-0.5 hover:border-primary/40">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${room.kind === "stage" ? "bg-accent/15 text-accent" : "bg-primary/15 text-primary"}`}>
          {room.kind === "stage" ? <Radio size={18} /> : <Video size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{room.name}</div>
          <div className="font-mono text-xs text-muted">{room.code}</div>
        </div>
        {room.mine && (
          <button onClick={() => confirm(`"${room.name}" silinsin mi?`) && removeRoom(room.id)} title="Odayı sil" aria-label="Odayı sil" className="rounded-lg p-1.5 text-muted opacity-0 hover:bg-danger/10 hover:text-danger group-hover:opacity-100 focus:opacity-100">
            <Trash2 size={16} />
          </button>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <Link href={`/${room.code}`} className="flex-1 rounded-full brand-gradient py-2 text-center text-sm font-semibold text-white hover:brightness-110">Katıl</Link>
        <button onClick={copy} title="Bağlantıyı kopyala" className="flex items-center gap-1.5 rounded-full border border-border px-3 text-sm hover:bg-surface-2">
          {copied ? <Check size={14} className="text-success" /> : <Link2 size={14} />} {copied ? "Kopyalandı" : "Bağlantı"}
        </button>
      </div>
    </div>
  );
}

function CreateRoomDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<"meeting" | "stage">("meeting");
  return (
    <div role="dialog" aria-modal="true" aria-label="Kalıcı oda oluştur" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md" onClick={onClose}>
      <form action={createPersistentRoom} onClick={(e) => e.stopPropagation()} className="glass-card w-full max-w-md space-y-4 rounded-3xl p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold">Kalıcı oda oluştur</h2>
            <p className="text-sm text-muted">Bağlantısı hep aynı kalır, Odalarım&apos;da görünür.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Oda adı</span>
          <input name="name" autoFocus required maxLength={80} placeholder="ör. Haftalık Toplantı" className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
        </label>
        <input type="hidden" name="kind" value={kind} />
        <div className="grid grid-cols-2 gap-3">
          <KindOption active={kind === "meeting"} onClick={() => setKind("meeting")} icon={<Video size={18} />} title="Görüşme" desc="Herkes konuşabilir" />
          <KindOption active={kind === "stage"} onClick={() => setKind("stage")} icon={<Radio size={18} />} title="Sahne" desc="Konuşmacılar + sınırsız dinleyici" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
          <button className="flex items-center gap-2 rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white hover:brightness-110">Oluştur</button>
        </div>
      </form>
    </div>
  );
}

function KindOption({ active, onClick, icon, title, desc }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`rounded-2xl border p-3 text-left transition ${active ? "border-primary bg-primary/10" : "border-border hover:bg-surface-2"}`}>
      <span className={active ? "text-primary" : "text-muted"}>{icon}</span>
      <span className="mt-2 block font-medium">{title}</span>
      <span className="block text-xs text-muted">{desc}</span>
    </button>
  );
}

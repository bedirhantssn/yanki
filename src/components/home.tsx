"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Video, Keyboard, Plus, Link2, Radio, Users, Check, Trash2, ChevronDown, Zap, CalendarPlus, X, Globe, ShieldCheck,
} from "lucide-react";
import { Logo } from "./logo";
import { Avatar } from "./avatar";
import { ThemeToggle, UserMenu } from "./user-menu";
import type { Me } from "./profile-dialog";
import { createPersistentRoom, joinByCode, removeRoom, startInstantMeeting } from "@/app/actions";

export type RoomCard = { id: string; code: string; name: string; kind: "meeting" | "stage"; mine: boolean };

export function Home({ me, rooms }: { me: Me | null; rooms: RoomCard[] }) {
  const [creating, setCreating] = useState(false);
  const tooMany = useSyncExternalStore(() => () => {}, () => new URLSearchParams(location.search).get("hata") === "cok-oda", () => false);

  return (
    <div className="relative min-h-full overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-60 h-[720px] w-[720px] rounded-full brand-gradient opacity-15 blur-3xl" />

      <header className="relative flex items-center justify-between px-6 py-4">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <UserMenu me={me} />
        </div>
      </header>

      {tooMany && (
        <p role="alert" className="relative mx-auto mt-2 max-w-6xl rounded-xl bg-warning/15 px-4 py-2 text-sm text-warning">
          Kısa sürede çok fazla oda oluşturdun. Biraz sonra tekrar dene ya da &quot;Odalarım&quot;daki bir odayı kullan.
        </p>
      )}
      <main className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-10 lg:grid-cols-2 lg:pt-20">
        <section>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            İndirmeden, kurulumsuz.{" "}
            <span className="bg-clip-text text-transparent brand-gradient">Bağlantıyla konuş.</span>
          </h1>
          <p className="mt-4 max-w-lg text-lg text-muted">
            Bir bağlantı paylaş, herkes tarayıcısından anında katılsın. Kalıcı odalarınla ekibin, arkadaşların hep aynı yerde.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <NewMeetingButton signedIn={!!me} onCreateRoom={() => setCreating(true)} />
            <JoinForm />
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <li className="flex items-center gap-2"><Globe size={16} className="text-primary" /> Tarayıcıda çalışır</li>
            <li className="flex items-center gap-2"><Users size={16} className="text-primary" /> Misafirler hesapsız katılır</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-primary" /> Şifreli bağlantı</li>
          </ul>
        </section>

        <HeroPreview />
      </main>

      {me && (
        <section className="relative mx-auto max-w-6xl px-6 pb-20">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Odalarım</h2>
            <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-full px-4 py-2 text-sm text-primary hover:bg-primary/10">
              <Plus size={16} /> Kalıcı oda
            </button>
          </div>
          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-muted">
              Henüz kalıcı odan yok. Bir oda oluştur; bağlantısı hep aynı kalır, istediğin zaman dön.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r) => <RoomTile key={r.id} room={r} />)}
            </div>
          )}
        </section>
      )}

      <footer className="relative mx-auto flex max-w-6xl items-center justify-between px-6 pb-8 text-xs text-muted">
        <span>© Yankı</span>
        <Link href="/gizlilik" className="hover:text-text hover:underline">Gizlilik ve KVKK</Link>
      </footer>

      {creating && <CreateRoomDialog onClose={() => setCreating(false)} />}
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
      <Link href="/giris?next=/" className="flex items-center justify-center gap-2 rounded-full brand-gradient px-6 py-3 font-semibold text-white shadow-lg shadow-primary/20 hover:brightness-110">
        <Video size={18} /> Yeni görüşme
      </Link>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-center gap-2 rounded-full brand-gradient px-6 py-3 font-semibold text-white shadow-lg shadow-primary/20 hover:brightness-110">
        <Video size={18} /> Yeni görüşme <ChevronDown size={16} />
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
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
        <label className="flex flex-1 items-center gap-2 rounded-full border border-border bg-surface px-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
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

function HeroPreview() {
  const people = [
    { n: "Deniz Kaya", speaking: true },
    { n: "Ada Yılmaz" },
    { n: "Kaan Demir" },
    { n: "Selin Aydın" },
  ];
  return (
    <div aria-hidden className="relative hidden lg:block">
      <div className="rounded-3xl border border-border bg-surface/70 p-4 shadow-2xl backdrop-blur">
        <div className="grid grid-cols-2 gap-3">
          {people.map((p) => (
            <div key={p.n} className={`relative flex aspect-video items-center justify-center rounded-2xl bg-surface-2 ${p.speaking ? "speaking" : ""}`}>
              <Avatar name={p.n} size={56} />
              <span className="absolute bottom-2 left-2 rounded-md bg-bg/70 px-2 py-0.5 text-xs">{p.n}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-2">
          {[0, 1, 2, 3].map((i) => <span key={i} className="h-10 w-10 rounded-full bg-surface-3" />)}
          <span className="h-10 w-14 rounded-full bg-danger" />
        </div>
      </div>
      <div className="absolute -bottom-6 -left-6 flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-xl">
        <Radio size={18} className="text-accent" />
        <div className="text-sm"><div className="font-medium">Haftalık Sahne</div><div className="text-xs text-muted">12.480 kişi dinliyor</div></div>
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
    <div className="group flex flex-col rounded-2xl border border-border bg-surface p-4 transition hover:border-primary/50">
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
    <div role="dialog" aria-modal="true" aria-label="Kalıcı oda oluştur" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <form action={createPersistentRoom} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 rounded-3xl border border-border bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold">Kalıcı oda oluştur</h2>
            <p className="text-sm text-muted">Bağlantısı hep aynı kalır, Odalarım&apos;da görünür.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2"><X size={18} /></button>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Oda adı</span>
          <input name="name" autoFocus required maxLength={80} placeholder="ör. Haftalık Toplantı" className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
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

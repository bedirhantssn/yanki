"use client";

import { useState } from "react";
import {
  Hash, Volume2, Radio, Mic, MicOff, Headphones, Video, VideoOff, MonitorUp,
  PhoneOff, Plus, Send, Users, Sun, Moon, Hand, LogOut,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { ProfileDialog, type Me } from "./profile-dialog";
import { LogoMark } from "./logo";
import { byId, channels, members, messages, servers, type Channel, type Member } from "@/lib/demo-data";

function Avatar({ m, size = 36, speaking = false }: { m: Member; size?: number; speaking?: boolean }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-black/80 ${speaking ? "speaking" : ""}`}
      style={{ width: size, height: size, background: m.color, fontSize: size * 0.4 }}
    >
      {m.name[0]}
    </span>
  );
}

const statusColor = { online: "bg-success", idle: "bg-warning", offline: "bg-muted" };

const palette = ["#4c8dff", "#9b5cff", "#3ddc97", "#ffb547", "#ff5a6e", "#22d3c5"];
export const colorFor = (id: string) => palette[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];

export function AppShell({ me: initialMe }: { me: Me }) {
  const [me, setMe] = useState(initialMe);
  const [profileOpen, setProfileOpen] = useState(false);
  const meMember: Member = { id: me.id, name: me.name, color: colorFor(me.id), status: "online" };
  const [server, setServer] = useState(servers[0].id);
  const [active, setActive] = useState<Channel>(channels[0]);
  const [voice, setVoice] = useState<Channel | null>(channels[3]);
  const [muted, setMuted] = useState(false);
  const [cam, setCam] = useState(false);
  const [light, setLight] = useState(false);

  const toggleTheme = () => {
    const next = !light;
    setLight(next);
    document.documentElement.dataset.theme = next ? "light" : "dark";
  };

  const open = (c: Channel) => {
    setActive(c);
    if (c.kind !== "text") setVoice(c);
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sunucu şeridi */}
      <nav className="flex w-[72px] flex-col items-center gap-3 bg-bg py-3">
        <LogoMark size={44} />
        <div className="h-px w-8 bg-border" />
        {servers.map((s) => (
          <button
            key={s.id}
            onClick={() => setServer(s.id)}
            title={s.name}
            className={`flex h-12 w-12 items-center justify-center text-sm font-semibold transition-all ${
              server === s.id ? "rounded-2xl brand-gradient text-white" : "rounded-3xl bg-surface-2 hover:rounded-2xl hover:bg-surface-3"
            }`}
          >
            {s.short}
          </button>
        ))}
        <button title="Sunucu oluştur" className="flex h-12 w-12 items-center justify-center rounded-3xl bg-surface-2 text-primary hover:rounded-2xl hover:bg-primary hover:text-primary-fg transition-all">
          <Plus size={20} />
        </button>
      </nav>

      {/* Kanal listesi */}
      <aside className="flex w-64 flex-col bg-surface">
        <header className="flex h-14 items-center border-b border-border px-4 font-semibold">
          {servers.find((s) => s.id === server)?.name}
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-2 text-sm">
          <Section title="Metin kanalları">
            {channels.filter((c) => c.kind === "text").map((c) => (
              <ChannelRow key={c.id} c={c} active={active.id === c.id} onClick={() => open(c)} />
            ))}
          </Section>
          <Section title="Ses ve sahne">
            {channels.filter((c) => c.kind !== "text").map((c) => (
              <div key={c.id}>
                <ChannelRow c={c} active={active.id === c.id} onClick={() => open(c)} />
                <div className="ml-7 space-y-1 py-1">
                  {c.members?.map((id) => (
                    <div key={id} className="flex items-center gap-2 text-muted">
                      <Avatar m={byId(id)} size={20} speaking={c.id === voice?.id && id === "u2"} />
                      {byId(id).name}
                    </div>
                  ))}
                  {c.listeners ? <div className="text-xs text-muted">+ {c.listeners.toLocaleString("tr-TR")} dinleyici</div> : null}
                </div>
              </div>
            ))}
          </Section>
        </div>

        {/* Bağlı ses durumu + kullanıcı paneli */}
        {voice && (
          <div className="border-t border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-success">Ses bağlantısı kuruldu</div>
                <div className="text-xs text-muted">{voice.name}</div>
              </div>
              <IconBtn label="Ayrıl" onClick={() => setVoice(null)} danger><PhoneOff size={16} /></IconBtn>
            </div>
          </div>
        )}
        <div className="flex items-center gap-2 bg-bg/60 p-2">
          <button onClick={() => setProfileOpen(true)} title="Profil" className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left hover:bg-surface-2">
            <Avatar m={meMember} size={32} />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-medium">{me.name}</div>
              <div className="truncate text-xs text-muted">{me.username ? `@${me.username}` : "Çevrimiçi"}</div>
            </div>
          </button>
          <IconBtn label={muted ? "Sesi aç" : "Sustur"} onClick={() => setMuted(!muted)} danger={muted}>
            {muted ? <MicOff size={16} /> : <Mic size={16} />}
          </IconBtn>
          <IconBtn label="Tema" onClick={toggleTheme}>{light ? <Moon size={16} /> : <Sun size={16} />}</IconBtn>
          <IconBtn label="Çıkış yap" onClick={async () => {
            await signOut();
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- bilinçli tam yükleme
            window.location.assign("/giris");
          }}><LogOut size={16} /></IconBtn>
        </div>
        {profileOpen && <ProfileDialog me={me} onClose={() => setProfileOpen(false)} onSaved={(m) => setMe(m)} />}
      </aside>

      {/* Ana alan */}
      <main className="flex min-w-0 flex-1 flex-col bg-bg">
        <header className="flex h-14 items-center gap-2 border-b border-border px-4">
          <KindIcon kind={active.kind} />
          <span className="font-semibold">{active.name}</span>
          {active.kind === "stage" && (
            <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">CANLI</span>
          )}
        </header>
        {active.kind === "text" ? <Chat channel={active} /> : (
          <VoiceRoom channel={active} muted={muted} cam={cam} setMuted={setMuted} setCam={setCam} onLeave={() => { setVoice(null); setActive(channels[0]); }} />
        )}
      </main>

      {/* Üye listesi */}
      <aside className="hidden w-60 flex-col bg-surface p-3 lg:flex">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Users size={14} /> Üyeler — {members.length}
        </div>
        <div className="space-y-1">
          {members.map((m) => (
            <div key={m.id} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2 ${m.status === "offline" ? "opacity-50" : ""}`}>
              <span className="relative">
                <Avatar m={m} size={32} />
                <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface ${statusColor[m.status]}`} />
              </span>
              <span className="text-sm">{m.name}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function KindIcon({ kind }: { kind: Channel["kind"] }) {
  if (kind === "text") return <Hash size={18} className="text-muted" />;
  if (kind === "voice") return <Volume2 size={18} className="text-muted" />;
  return <Radio size={18} className="text-primary" />;
}

function ChannelRow({ c, active, onClick }: { c: Channel; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
        active ? "bg-surface-3 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
      }`}
    >
      <KindIcon kind={c.kind} />
      {c.name}
    </button>
  );
}

function IconBtn({ children, label, onClick, danger }: { children: React.ReactNode; label: string; onClick?: () => void; danger?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
        danger ? "text-danger hover:bg-danger/15" : "text-muted hover:bg-surface-3 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function Chat({ channel }: { channel: Channel }) {
  const [list, setList] = useState(messages);
  const [draft, setDraft] = useState("");
  const send = () => {
    if (!draft.trim()) return;
    const now = new Date();
    setList([...list, { id: crypto.randomUUID(), author: "u1", time: `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`, text: draft }]);
    setDraft("");
  };
  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="pb-4">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-2"><Hash size={28} /></div>
          <h2 className="text-2xl font-bold">#{channel.name} kanalına hoş geldin</h2>
          <p className="text-muted">Bu kanalın başlangıcı.</p>
        </div>
        {list.map((msg) => {
          const a = byId(msg.author);
          return (
            <div key={msg.id} className="flex gap-3 rounded-lg px-2 py-1 hover:bg-surface/60">
              <Avatar m={a} />
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-medium" style={{ color: a.color }}>{a.name}</span>
                  <span className="text-xs text-muted">{msg.time}</span>
                </div>
                <p className="text-[15px] leading-relaxed">{msg.text}</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="p-4 pt-0">
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 ring-primary/40 focus-within:ring-2">
          <button type="button" title="Dosya ekle" className="text-muted hover:text-text"><Plus size={20} /></button>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`#${channel.name} kanalına mesaj gönder`} className="flex-1 bg-transparent py-1 outline-none placeholder:text-muted" />
          <button type="submit" title="Gönder" className="rounded-lg p-1.5 text-primary hover:bg-primary/15"><Send size={18} /></button>
        </form>
      </div>
    </>
  );
}

function VoiceRoom({ channel, muted, cam, setMuted, setCam, onLeave }: {
  channel: Channel; muted: boolean; cam: boolean;
  setMuted: (v: boolean) => void; setCam: (v: boolean) => void; onLeave: () => void;
}) {
  const people = (channel.members ?? []).map(byId);
  const stage = channel.kind === "stage";
  return (
    <div className="flex flex-1 flex-col p-4">
      <div className={`grid flex-1 content-center gap-4 ${people.length > 2 ? "grid-cols-2 xl:grid-cols-3" : "grid-cols-1 md:grid-cols-2"}`}>
        {people.map((p) => (
          <div key={p.id} className={`relative flex aspect-video items-center justify-center rounded-2xl bg-surface ${p.id === "u2" ? "speaking" : ""}`}>
            <Avatar m={p} size={84} />
            <span className="absolute bottom-3 left-3 rounded-md bg-bg/70 px-2 py-0.5 text-sm backdrop-blur">{p.name}</span>
          </div>
        ))}
      </div>
      {stage && (
        <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
          <Headphones size={16} /> {channel.listeners?.toLocaleString("tr-TR")} kişi dinliyor
        </div>
      )}
      <div className="mt-4 flex justify-center gap-3">
        <RoundBtn label={muted ? "Sesi aç" : "Sustur"} onClick={() => setMuted(!muted)} off={muted}>{muted ? <MicOff /> : <Mic />}</RoundBtn>
        <RoundBtn label={cam ? "Kamerayı kapat" : "Kamerayı aç"} onClick={() => setCam(!cam)} off={!cam}>{cam ? <Video /> : <VideoOff />}</RoundBtn>
        <RoundBtn label="Ekran paylaş"><MonitorUp /></RoundBtn>
        {stage && <RoundBtn label="Söz iste"><Hand /></RoundBtn>}
        <button title="Ayrıl" onClick={onLeave} className="flex h-12 w-16 items-center justify-center rounded-full bg-danger text-white hover:brightness-110"><PhoneOff /></button>
      </div>
    </div>
  );
}

function RoundBtn({ children, label, onClick, off }: { children: React.ReactNode; label: string; onClick?: () => void; off?: boolean }) {
  return (
    <button title={label} aria-label={label} onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${off ? "bg-surface-3 text-danger" : "bg-surface-2 hover:bg-surface-3"}`}>
      {children}
    </button>
  );
}

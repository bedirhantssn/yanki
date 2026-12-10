"use client";

import { useState } from "react";
import { CalendarDays, Check, MapPin, Plus, Star, Trash2, Volume2 } from "lucide-react";
import { Modal } from "./dialogs";

export type SpaceEvent = {
  id: string; name: string; description: string | null; startAt: number; endAt: number | null;
  channelId: string | null; location: string | null; createdBy: string | null; interested: number; me: boolean;
};
type Ch = { id: string; name: string; kind: string };

const fmt = (t: number) => new Date(t).toLocaleString("tr-TR", { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const live = (e: SpaceEvent, now: number) => e.startAt <= now && (e.endAt ? e.endAt > now : now - e.startAt < 6 * 3600_000);

/** Kanal listesinin üstünde: "Etkinlikler (n)"; süren etkinlik varsa vurgulu kart. */
export function EventsButton({ spaceId, events, channels, canManage, meId, onChanged, onJoinChannel }: {
  spaceId: string; events: SpaceEvent[]; channels: Ch[]; canManage: boolean; meId: string; onChanged: () => void; onJoinChannel: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const running = events.find((e) => live(e, now));
  return (
    <div className="space-y-2">
      {running && (
        <button onClick={() => setOpen(true)} className="w-full rounded-xl border border-success/40 bg-success/10 p-2.5 text-left" data-live-event={running.name}>
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-success"><span className="h-2 w-2 animate-pulse rounded-full bg-success" /> Şimdi</span>
          <b className="mt-0.5 block truncate text-sm">{running.name}</b>
        </button>
      )}
      <button onClick={() => setOpen(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[15px] text-muted hover:bg-surface-2 hover:text-text" aria-label="Etkinlikler">
        <CalendarDays size={18} /> <span className="flex-1 text-left">Etkinlikler</span>
        {events.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-white" data-event-count={events.length}>{events.length}</span>}
      </button>
      {open && <EventsDialog spaceId={spaceId} events={events} channels={channels} canManage={canManage} meId={meId} onChanged={onChanged} onClose={() => setOpen(false)}
        onJoin={(id) => { setOpen(false); onJoinChannel(id); }} />}
    </div>
  );
}

function EventsDialog({ spaceId, events, channels, canManage, meId, onChanged, onClose, onJoin }: {
  spaceId: string; events: SpaceEvent[]; channels: Ch[]; canManage: boolean; meId: string; onChanged: () => void; onClose: () => void; onJoin: (id: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());
  if (creating) return <CreateEvent spaceId={spaceId} channels={channels} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); onChanged(); }} />;
  return (
    <Modal title="Etkinlikler" subtitle={events.length ? `${events.length} yaklaşan etkinlik` : "Yaklaşan etkinlik yok"} onClose={onClose}>
      <div className="max-h-[60vh] space-y-2 overflow-y-auto">
        {!events.length && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">Henüz planlanmış bir etkinlik yok.{canManage ? " Aşağıdan oluşturabilirsin." : ""}</p>}
        {events.map((e) => {
          const ch = channels.find((c) => c.id === e.channelId);
          const isLive = live(e, now);
          return (
            <div key={e.id} className="rounded-2xl border border-border bg-surface-2/50 p-3" data-event={e.name}>
              <p className={`text-xs font-semibold ${isLive ? "text-success" : "text-primary"}`}>{isLive ? "● Şimdi sürüyor" : fmt(e.startAt)}{e.endAt && !isLive ? ` – ${new Date(e.endAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}` : ""}</p>
              <b className="mt-0.5 block text-base">{e.name}</b>
              {e.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{e.description}</p>}
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">{ch ? <><Volume2 size={14} /> {ch.name}</> : <><MapPin size={14} /> {e.location}</>}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button aria-pressed={e.me} onClick={async () => { const r = await fetch(`/api/spaces/${spaceId}/events/${e.id}/interest`, { method: "POST" }); if (r.ok) onChanged(); }}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${e.me ? "border-success bg-success/15 text-success" : "border-border hover:border-primary/50"}`}>
                  {e.me ? <Check size={14} /> : <Star size={14} />} İlgileniyorum · {e.interested}
                </button>
                {ch && isLive && <button onClick={() => onJoin(ch.id)} className="rounded-full bg-success px-3 py-1.5 text-sm font-semibold text-black">Katıl</button>}
                {(canManage || e.createdBy === meId) && (
                  <button aria-label={`${e.name} etkinliğini sil`} onClick={async () => { if (!confirm(`"${e.name}" silinsin mi?`)) return; const r = await fetch(`/api/spaces/${spaceId}/events/${e.id}`, { method: "DELETE" }); if (r.ok) onChanged(); }}
                    className="ml-auto rounded-lg p-1.5 text-muted hover:bg-danger/15 hover:text-danger"><Trash2 size={15} /></button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {canManage && <button onClick={() => setCreating(true)} className="mt-4 flex items-center gap-1.5 rounded-full brand-gradient px-4 py-2 text-sm font-semibold text-white"><Plus size={15} /> Etkinlik oluştur</button>}
    </Modal>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

function CreateEvent({ spaceId, channels, onClose, onCreated }: { spaceId: string; channels: Ch[]; onClose: () => void; onCreated: () => void }) {
  const voice = channels.filter((c) => c.kind === "voice" || c.kind === "stage");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [start, setStart] = useState(() => { const d = new Date(Date.now() + 3600_000); d.setMinutes(0, 0, 0); return local(d); });
  const [end, setEnd] = useState("");
  const [where, setWhere] = useState<"channel" | "place">(voice.length ? "channel" : "place");
  const [channelId, setChannelId] = useState(voice[0]?.id ?? "");
  const [place, setPlace] = useState("");
  const [error, setError] = useState<string | null>(null);
  const field = "w-full rounded-xl border border-border bg-black/20 px-3 py-2.5 outline-none focus:border-primary";
  const label = "mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted";
  return (
    <Modal title="Etkinlik oluştur" subtitle="Üyeler takvimde görür ve 'İlgileniyorum' diyebilir." onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setError(null);
        const body = { name, description: desc, startAt: new Date(start).getTime(), endAt: end ? new Date(end).getTime() : null, channelId: where === "channel" ? channelId : null, location: where === "place" ? place : null };
        const r = await fetch(`/api/spaces/${spaceId}/events`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) onCreated(); else setError(d.error ?? "Oluşturulamadı");
      }}>
        <div className="flex gap-2">
          {voice.length > 0 && <button type="button" onClick={() => setWhere("channel")} aria-pressed={where === "channel"} className={`flex-1 rounded-xl border px-3 py-2 text-sm ${where === "channel" ? "border-primary bg-primary/15" : "border-border"}`}><Volume2 size={14} className="mr-1 inline" /> Ses kanalı</button>}
          <button type="button" onClick={() => setWhere("place")} aria-pressed={where === "place"} className={`flex-1 rounded-xl border px-3 py-2 text-sm ${where === "place" ? "border-primary bg-primary/15" : "border-border"}`}><MapPin size={14} className="mr-1 inline" /> Başka bir yer</button>
        </div>
        {where === "channel"
          ? <select value={channelId} onChange={(e) => setChannelId(e.target.value)} aria-label="Ses kanalı" className={field}>{voice.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          : <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={100} placeholder="ör. Kadıköy, ya da bir bağlantı" aria-label="Yer" className={field} />}
        <label className="block"><span className={label}>Etkinlik adı</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} aria-label="Etkinlik adı" className={field} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className={label}>Başlangıç</span><input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Başlangıç" className={field} /></label>
          <label className="block"><span className={label}>Bitiş (isteğe bağlı)</span><input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="Bitiş" className={field} /></label>
        </div>
        <label className="block"><span className={label}>Açıklama</span><textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} rows={3} aria-label="Açıklama" className={`${field} resize-none`} /></label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-border px-4 py-2 text-sm">Geri</button>
          <button disabled={!name.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Oluştur</button>
        </div>
      </form>
    </Modal>
  );
}

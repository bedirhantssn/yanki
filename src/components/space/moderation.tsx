"use client";

import { useEffect, useState } from "react";
import { Ban, Clock, Gavel, Loader2, Trash2 } from "lucide-react";
import { Modal } from "./dialogs";
import { Avatar } from "../avatar";

const input = "w-full rounded-xl border border-border bg-black/20 px-3 py-2.5 outline-none focus:border-primary";
const primary = "rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-60";
const danger = "rounded-full bg-danger px-5 py-2 text-sm font-semibold text-white disabled:opacity-60";

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, d };
}

/** Takma ad (bu Evren'de görünen ad). Boş bırakılırsa kaldırılır. */
export function NickDialog({ spaceId, userId, name, current, self, onClose, onDone }: {
  spaceId: string; userId: string; name: string; current: string | null; self: boolean; onClose: () => void; onDone: () => void;
}) {
  const [nick, setNick] = useState(current ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title={self ? "Takma adını değiştir" : `${name} için takma ad`} subtitle="Takma ad yalnızca bu Evren'de görünür. Boş bırakırsan asıl ad görünür." onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const r = await send(`/api/spaces/${spaceId}/members/${userId}`, "PATCH", { nick });
        if (r.ok) { onDone(); onClose(); } else setError(r.d.error ?? "Kaydedilemedi");
      }}>
        <input autoFocus value={nick} onChange={(e) => setNick(e.target.value)} maxLength={32} placeholder={name} aria-label="Takma ad" className={input} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          {current && <button type="button" onClick={() => setNick("")} className="rounded-full border border-border px-4 py-2 text-sm">Sıfırla</button>}
          <button className={primary}>Kaydet</button>
        </div>
      </form>
    </Modal>
  );
}

const DURATIONS = [{ m: 1, l: "60 saniye" }, { m: 5, l: "5 dakika" }, { m: 10, l: "10 dakika" }, { m: 60, l: "1 saat" }, { m: 1440, l: "1 gün" }, { m: 10080, l: "1 hafta" }];

/** Zaman aşımı: süre boyunca yazamaz ve tepki veremez. */
export function TimeoutDialog({ spaceId, userId, name, until, onClose, onDone }: {
  spaceId: string; userId: string; name: string; until: number | null; onClose: () => void; onDone: () => void;
}) {
  const [m, setM] = useState(10);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const go = async (minutes: number) => {
    const r = await send(`/api/spaces/${spaceId}/members/${userId}/timeout`, "POST", { minutes, reason });
    if (r.ok) { onDone(); onClose(); } else setError(r.d.error ?? "Yapılamadı");
  };
  return (
    <Modal title={`${name} için zaman aşımı`} subtitle="Süre dolana kadar mesaj yazamaz ve tepki veremez." onClose={onClose}>
      {until && <p className="mb-3 rounded-xl bg-warning/10 px-3 py-2 text-sm text-warning">Şu an zaman aşımında: {new Date(until).toLocaleString("tr-TR")} saatine kadar.</p>}
      <div className="grid grid-cols-3 gap-2">
        {DURATIONS.map((d) => (
          <button key={d.m} type="button" onClick={() => setM(d.m)} aria-pressed={m === d.m}
            className={`rounded-xl border px-2 py-2 text-sm ${m === d.m ? "border-primary bg-primary/15" : "border-border hover:border-primary/50"}`}>{d.l}</button>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Neden (isteğe bağlı, denetim kaydına yazılır)" aria-label="Neden" className={`${input} mt-3`} />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        {until && <button type="button" onClick={() => go(0)} className="rounded-full border border-border px-4 py-2 text-sm">Zaman aşımını kaldır</button>}
        <button type="button" onClick={() => go(m)} className={primary}><span className="flex items-center gap-1.5"><Clock size={14} /> Zaman aşımı ver</span></button>
      </div>
    </Modal>
  );
}

/** Yasakla: Evren'den çıkarır, davetle geri giremez. */
export function BanDialog({ spaceId, userId, name, onClose, onDone }: { spaceId: string; userId: string; name: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title={`${name} yasaklansın mı?`} subtitle="Evren'den çıkarılır ve davet bağlantısıyla geri giremez. Yasağı Evren ayarları → Yasaklar'dan kaldırabilirsin." onClose={onClose}>
      <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Neden (isteğe bağlı)" aria-label="Yasak nedeni" className={input} />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full border border-border px-4 py-2 text-sm">Vazgeç</button>
        <button type="button" disabled={busy} className={danger} onClick={async () => {
          setBusy(true);
          const r = await send(`/api/spaces/${spaceId}/bans`, "POST", { userId, reason });
          setBusy(false);
          if (r.ok) { onDone(); onClose(); } else setError(r.d.error ?? "Yasaklanamadı");
        }}><span className="flex items-center gap-1.5"><Gavel size={14} /> Yasakla</span></button>
      </div>
    </Modal>
  );
}

const SLOW = [{ s: 0, l: "Kapalı" }, { s: 5, l: "5 sn" }, { s: 10, l: "10 sn" }, { s: 30, l: "30 sn" }, { s: 60, l: "1 dk" }, { s: 300, l: "5 dk" }, { s: 900, l: "15 dk" }, { s: 3600, l: "1 saat" }, { s: 21600, l: "6 saat" }];

/** Kanal ayarları: ad, konu, yavaş mod. */
export function ChannelSettingsDialog({ spaceId, channel, onClose, onDone }: {
  spaceId: string; channel: { id: string; name: string; kind: string; topic?: string | null; slowmode?: number }; onClose: () => void; onDone: () => void;
}) {
  const [name, setName] = useState(channel.name);
  const [topic, setTopic] = useState(channel.topic ?? "");
  const [slow, setSlow] = useState(channel.slowmode ?? 0);
  const [error, setError] = useState<string | null>(null);
  const text = channel.kind === "text" || channel.kind === "forum" || channel.kind === "announcement";
  return (
    <Modal title="Kanalı düzenle" subtitle={`#${channel.name}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const r = await send(`/api/spaces/${spaceId}/channels/${channel.id}`, "PATCH", text ? { name, topic, slowmode: slow } : { name });
        if (r.ok) { onDone(); onClose(); } else setError(r.d.error ?? "Kaydedilemedi");
      }}>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">Kanal adı</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Kanal adı" className={input} /></label>
        {text && <>
          <label className="block"><span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">Kanal konusu</span>
            <textarea value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={1024} rows={2} placeholder="Bu kanal ne hakkında?" aria-label="Kanal konusu" className={`${input} resize-none`} /></label>
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">Yavaş mod</span>
            <div className="flex flex-wrap gap-1.5">
              {SLOW.map((o) => (
                <button key={o.s} type="button" onClick={() => setSlow(o.s)} aria-pressed={slow === o.s}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${slow === o.s ? "border-primary bg-primary/15" : "border-border hover:border-primary/50"}`}>{o.l}</button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">Üyeler bu aralıkla bir mesaj atabilir. &quot;Mesajları yönet&quot; yetkisi olanlar takılmaz.</p>
          </div>
        </>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end"><button className={primary}>Kaydet</button></div>
      </form>
    </Modal>
  );
}

/* ───────── Evren ayarları sekmeleri ───────── */

export function BansTab({ spaceId }: { spaceId: string }) {
  const [items, setItems] = useState<{ id: string; name: string; image: string | null; reason: string | null; at: number }[] | null>(null);
  const load = () => fetch(`/api/spaces/${spaceId}/bans`).then((r) => r.json()).then((d) => setItems(d.items ?? [])).catch(() => setItems([]));
  useEffect(() => { void load(); }, [spaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4">
      <div><h3 className="text-xl font-bold">Yasaklar</h3><p className="mt-1 text-sm text-muted">Yasaklananlar davet bağlantısıyla geri giremez. Yasak kaldırılınca yeniden davet edilebilir.</p></div>
      {!items ? <Loader2 className="animate-spin text-muted" /> : !items.length ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">Yasaklı kimse yok.</p> : (
        <ul className="space-y-1.5">{items.map((b) => (
          <li key={b.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2/50 p-2.5" data-ban={b.name}>
            <Avatar name={b.name} seed={b.id} src={b.image} size={32} deco={null} />
            <span className="min-w-0 flex-1"><b className="block truncate">{b.name}</b><span className="block truncate text-xs text-muted">{b.reason ?? "Neden belirtilmedi"} · {new Date(b.at).toLocaleDateString("tr-TR")}</span></span>
            <button onClick={async () => { const r = await send(`/api/spaces/${spaceId}/bans/${b.id}`, "DELETE"); if (r.ok) void load(); }} className="rounded-full border border-border px-3 py-1.5 text-sm hover:border-danger hover:text-danger">Yasağı kaldır</button>
          </li>
        ))}</ul>
      )}
    </div>
  );
}

const ACTIONS: Record<string, string> = {
  kick: "üyeyi attı", ban: "yasakladı", unban: "yasağı kaldırdı", timeout: "zaman aşımı verdi", timeout_remove: "zaman aşımını kaldırdı",
  channel_create: "kanal oluşturdu", channel_update: "kanalı düzenledi", channel_delete: "kanalı sildi",
  role_create: "rol oluşturdu", role_update: "rolü düzenledi", role_delete: "rolü sildi", member_roles: "üyenin rollerini değiştirdi",
  space_update: "Evren'i düzenledi", invite_create: "davet oluşturdu", invite_delete: "daveti sildi", nick: "takma adı değiştirdi",
  emoji_add: "emoji ekledi", sticker_add: "çıkartma ekledi", message_delete: "bir mesajı sildi", event_create: "etkinlik oluşturdu", event_delete: "etkinliği sildi",
};

export function AuditTab({ spaceId }: { spaceId: string }) {
  const [items, setItems] = useState<{ id: number; action: string; actor: { id: string; name: string; image: string | null } | null; targetName: string | null; detail: string | null; at: number }[] | null>(null);
  useEffect(() => {
    let off = false;
    fetch(`/api/spaces/${spaceId}/audit`).then((r) => r.json()).then((d) => { if (!off) setItems(d.items ?? []); }).catch(() => setItems([]));
    return () => { off = true; };
  }, [spaceId]);
  return (
    <div className="space-y-4">
      <div><h3 className="text-xl font-bold">Denetim kaydı</h3><p className="mt-1 text-sm text-muted">Evren&apos;de kimin ne yaptığı (son 50 işlem).</p></div>
      {!items ? <Loader2 className="animate-spin text-muted" /> : !items.length ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">Henüz kayıt yok.</p> : (
        <ul className="space-y-1.5">{items.map((x) => (
          <li key={x.id} className="flex items-start gap-3 rounded-xl border border-border bg-surface-2/50 p-2.5" data-audit={x.action}>
            {x.actor ? <Avatar name={x.actor.name} seed={x.actor.id} src={x.actor.image} size={30} deco={null} /> : <Ban size={30} className="text-muted" />}
            <span className="min-w-0 flex-1 text-sm">
              <b>{x.actor?.name ?? "Silinmiş hesap"}</b> {ACTIONS[x.action] ?? x.action}{x.targetName ? <>: <b>{x.targetName}</b></> : null}
              {x.detail && <span className="block truncate text-xs text-muted">{x.detail}</span>}
            </span>
            <span className="shrink-0 text-xs text-muted">{new Date(x.at).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </li>
        ))}</ul>
      )}
    </div>
  );
}

export function InvitesTab({ spaceId }: { spaceId: string }) {
  const [items, setItems] = useState<{ code: string; expiresAt: number | null; maxUses: number | null; uses: number; by: string | null; expired: boolean }[] | null>(null);
  const load = () => fetch(`/api/spaces/${spaceId}/invites`).then((r) => r.json()).then((d) => setItems(d.items ?? [])).catch(() => setItems([]));
  useEffect(() => { void load(); }, [spaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4">
      <div><h3 className="text-xl font-bold">Davetler</h3><p className="mt-1 text-sm text-muted">Üyelerin oluşturduğu süreli ve sınırlı davet bağlantıları. Evren&apos;in kalıcı bağlantısı &quot;Davet et&quot; penceresinde.</p></div>
      {!items ? <Loader2 className="animate-spin text-muted" /> : !items.length ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">Süreli davet yok.</p> : (
        <ul className="space-y-1.5">{items.map((i) => (
          <li key={i.code} className={`flex items-center gap-3 rounded-xl border border-border bg-surface-2/50 p-2.5 ${i.expired ? "opacity-50" : ""}`} data-invite={i.code}>
            <span className="min-w-0 flex-1">
              <b className="font-mono">{i.code}</b>
              <span className="block text-xs text-muted">{i.by ?? "?"} · {i.uses}{i.maxUses ? `/${i.maxUses}` : ""} kullanım · {i.expired ? "süresi doldu" : i.expiresAt ? `${new Date(i.expiresAt).toLocaleString("tr-TR")} bitiyor` : "süresiz"}</span>
            </span>
            <button aria-label={`${i.code} davetini sil`} onClick={async () => { const r = await send(`/api/spaces/${spaceId}/invites/${i.code}`, "DELETE"); if (r.ok) void load(); }} className="rounded-lg p-1.5 text-muted hover:bg-danger/15 hover:text-danger"><Trash2 size={15} /></button>
          </li>
        ))}</ul>
      )}
    </div>
  );
}

/** Davet penceresindeki "süreli davet oluştur" kısmı. */
export function InviteCreator({ spaceId }: { spaceId: string }) {
  const [hours, setHours] = useState(24);
  const [uses, setUses] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sel = "rounded-lg border border-border bg-black/30 px-2 py-1.5 text-sm outline-none";
  return (
    <div className="mt-4 rounded-2xl border border-border p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Süreli davet oluştur</p>
      <div className="flex flex-wrap items-center gap-2">
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Geçerlilik süresi" className={sel}>
          {[[1, "1 saat"], [6, "6 saat"], [12, "12 saat"], [24, "1 gün"], [168, "7 gün"], [0, "Süresiz"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={uses} onChange={(e) => setUses(Number(e.target.value))} aria-label="En fazla kullanım" className={sel}>
          {[[0, "Sınırsız kullanım"], [1, "1 kullanım"], [5, "5 kullanım"], [10, "10 kullanım"], [25, "25 kullanım"], [100, "100 kullanım"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" className="rounded-lg brand-gradient px-3 py-1.5 text-sm font-semibold text-white" onClick={async () => {
          setError(null);
          const r = await send(`/api/spaces/${spaceId}/invites`, "POST", { hours, maxUses: uses });
          if (r.ok) { const l = `${window.location.origin}/davet/${r.d.code}`; setLink(l); void navigator.clipboard?.writeText(l).catch(() => {}); } else setError(r.d.error ?? "Oluşturulamadı");
        }}>Oluştur</button>
      </div>
      {link && <p className="mt-2 break-all font-mono text-xs text-success" data-testid="timed-invite">{link} (kopyalandı)</p>}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}

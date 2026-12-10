"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Hash, Loader2, Pencil, SendHorizontal, SmilePlus, Trash2 } from "lucide-react";
import { Avatar } from "../avatar";
import { timeOf } from "../meeting/ui";
import type { Me } from "../profile-dialog";
import { Name } from "../name";
import { useUserMenu } from "../user-context-menu";

const POLL_MS = 2500;
const GROUP_MS = 5 * 60_000; // aynı kişinin 5 dk içindeki mesajları tek blokta
const QUICK = ["👍", "😂", "❤️", "🔥", "😮", "😢"];

type Msg = {
  id: string; identity: string; name: string; text: string; ts: number;
  editedAt: number | null; deleted: boolean; updatedAt: number;
  reactions: { emoji: string; count: number; me: boolean }[];
};

/**
 * Yazı kanalı ve DM sohbeti: kalıcı mesajlar; düzenleme, silme ve tepkiler herkese canlı yansır.
 * base: mesaj API'si; title: yazma kutusundaki ad ("#genel" ya da "@Ayşe").
 * canModerate: başkalarının mesajlarını silebilir ("Mesajları yönet").
 */
export function TextChannel({ base, title, welcome, sub, me, icon, placeholder, canModerate = false }: {
  base: string; title: string; welcome: string; sub: string; me: Me; icon?: React.ReactNode; placeholder?: string; canModerate?: boolean;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [lastRead, setLastRead] = useState<number | null>(null); // "YENİ" çizgisi için (açılıştaki okunma zamanı)
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // en alttaysak yeni mesajda aşağı kay
  const since = useRef(0);    // gördüğüm en son değişiklik
  const openMenu = useUserMenu();

  // Gelen mesajları birleştir: aynı kimlik güncellenir, silinen kalkar
  const merge = useCallback((incoming: Msg[]) => {
    for (const x of incoming) since.current = Math.max(since.current, x.updatedAt);
    setMessages((cur) => {
      const map = new Map(cur.map((x) => [x.id, x]));
      for (const x of incoming) { if (x.deleted) map.delete(x.id); else map.set(x.id, x); }
      return [...map.values()].sort((a, b) => a.ts - b.ts);
    });
  }, []);

  useEffect(() => {
    let stop = false;
    fetch(base).then((r) => r.json()).then((d: { messages: Msg[]; more: boolean; lastRead: number | null }) => {
      if (stop) return;
      merge(d.messages); setMore(d.more); setLastRead(d.lastRead);
      if (!since.current) since.current = Date.now() - 1000;
    }).catch(() => {}).finally(() => !stop && setLoading(false));
    return () => { stop = true; };
  }, [base, merge]);

  // Canlı akış: son gördüğümden sonra değişenleri sor (yeni, düzenlenen, tepki alan, silinen)
  useEffect(() => {
    if (loading) return;
    const t = setInterval(async () => {
      const r = await fetch(`${base}?since=${since.current}`).catch(() => null);
      if (r?.ok) merge((await r.json()).messages);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [base, loading, merge]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const loadOlder = async () => {
    const el = listRef.current;
    const prevH = el?.scrollHeight ?? 0;
    const r = await fetch(`${base}?before=${messages[0]?.ts ?? Date.now()}`);
    if (!r.ok) return;
    const d = await r.json();
    stick.current = false;
    merge(d.messages); setMore(d.more);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevH; });
  };

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft(""); setError(null);
    stick.current = true;
    const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.ok) merge([d.message]);
    else { setDraft(text); setError(d?.error ?? "Mesaj gönderilemedi"); }
  };

  const act = async (url: string, method: string, body?: unknown) => {
    setError(null);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (!r?.ok) { setError((await r?.json().catch(() => ({})))?.error ?? "Yapılamadı"); return; }
    // Değişikliği hemen çek (bir sonraki nabzı bekleme)
    const u = await fetch(`${base}?since=${since.current}`).catch(() => null);
    if (u?.ok) merge((await u.json()).messages);
  };
  const react = (id: string, emoji: string) => { setPicker(null); void act(`/api/messages/${id}/reactions`, "POST", { emoji }); };

  return (
    <div className="flex h-full flex-col">
      <div
        ref={listRef}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex-1 overflow-y-auto px-4 pb-4"
        aria-live="polite"
      >
        {loading ? (
          <div className="flex h-full items-center justify-center text-muted"><Loader2 className="animate-spin" /></div>
        ) : (
          <>
            {more ? (
              <button onClick={loadOlder} className="mx-auto my-4 block rounded-full border border-border px-4 py-1.5 text-xs text-muted hover:text-text">Daha eski mesajlar</button>
            ) : (
              <div className="pb-4 pt-10">
                {icon ?? <span className="flex h-16 w-16 items-center justify-center rounded-full brand-gradient text-white shadow-[0_0_50px_rgb(155_92_255/0.35)]"><Hash size={32} /></span>}
                <h2 className="mt-4 text-3xl font-bold tracking-tight">{welcome}</h2>
                <p className="mt-1 text-muted">{sub}</p>
              </div>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
              // Açılışta okunmamış ilk mesajın (başkasının) üstünde kırmızı "YENİ" çizgisi
              const firstNew = lastRead !== null && m.identity !== me.id && m.ts > lastRead
                && !messages.slice(0, i).some((x) => x.identity !== me.id && x.ts > lastRead);
              const head = !prev || newDay || firstNew || prev.identity !== m.identity || m.ts - prev.ts > GROUP_MS;
              const mine = m.identity === me.id;
              const mentioned = !!me.username && new RegExp(`(^|\\s)@${me.username.replace(/[.]/g, "\\.")}(?![\\w.])`, "i").test(m.text);
              return (
                <Fragment key={m.id}>
                {(newDay || firstNew) && (
                  <div className={`relative my-4 flex items-center ${firstNew ? "text-danger" : "text-muted"}`} role="separator" data-divider={firstNew ? "new" : "day"}>
                    <span className={`h-px flex-1 ${firstNew ? "bg-danger/70" : "bg-border"}`} />
                    {newDay && <span className="shrink-0 px-3 text-[11px] font-semibold">{new Date(m.ts).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}</span>}
                    {newDay && <span className={`h-px flex-1 ${firstNew ? "bg-danger/70" : "bg-border"}`} />}
                    {firstNew && <span className="ml-1 shrink-0 rounded-md bg-danger px-1.5 text-[10px] font-bold text-white">YENİ</span>}
                  </div>
                )}
                <div className={`group relative flex gap-3 rounded-lg px-2 py-0.5 ${mentioned ? "border-l-2 border-warning bg-warning/10 hover:bg-warning/15" : "hover:bg-surface/50"} ${head && !newDay && !firstNew ? "mt-4" : ""}`} data-message={m.text} data-mention={mentioned ? "true" : undefined}
                  onContextMenu={(e) => { if (!editing) openMenu(e, m.identity, m.name); }}>
                  {head
                    ? <Avatar name={m.name} seed={m.identity} size={40} className="mt-0.5" />
                    : <span className="w-10 shrink-0 pt-1 text-right text-[10px] text-muted opacity-0 group-hover:opacity-100">{new Date(m.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>}
                  <div className="min-w-0 flex-1">
                    {head && (
                      <div className="flex items-baseline gap-2">
                        <Name id={m.identity} name={m.name} className="font-semibold" />
                        <span className="text-xs text-muted">{timeOf(m.ts)}</span>
                      </div>
                    )}
                    {editing === m.id ? (
                      <EditBox initial={m.text} onCancel={() => setEditing(null)}
                        onSave={async (t) => { setEditing(null); if (t !== m.text) await act(`/api/messages/${m.id}`, "PATCH", { text: t }); }} />
                    ) : (
                      <p className="whitespace-pre-wrap break-words">
                        <RichText text={m.text} meUsername={me.username} />
                        {m.editedAt && <span className="ml-1 text-[10px] text-muted" title={new Date(m.editedAt).toLocaleString("tr-TR")}>(düzenlendi)</span>}
                      </p>
                    )}
                    {m.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.reactions.map((r) => (
                          <button key={r.emoji} onClick={() => react(m.id, r.emoji)} aria-pressed={r.me} data-reaction={r.emoji}
                            className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-sm ${r.me ? "border-primary/60 bg-primary/15" : "border-border bg-surface-2 hover:border-muted"}`}>
                            <span>{r.emoji}</span><span className="text-xs font-semibold">{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Üzerine gelince araç çubuğu */}
                  {editing !== m.id && (
                    <div className={`absolute -top-3 right-2 z-10 items-center gap-0.5 rounded-lg border border-border bg-[#11142a] p-0.5 shadow-lg ${picker === m.id ? "flex" : "hidden group-hover:flex focus-within:flex"}`}>
                      {picker === m.id
                        ? QUICK.map((e) => <button key={e} onClick={() => react(m.id, e)} aria-label={`${e} tepkisi ver`} className="rounded-md px-1.5 py-1 text-base hover:bg-surface-3">{e}</button>)
                        : <>
                            <button onClick={() => react(m.id, "👍")} aria-label="👍 tepkisi ver" className="rounded-md px-1.5 py-1 text-sm hover:bg-surface-3">👍</button>
                            <button onClick={() => setPicker(m.id)} aria-label="Tepki ekle" title="Tepki ekle" className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><SmilePlus size={15} /></button>
                          </>}
                      {mine && picker !== m.id && <button onClick={() => setEditing(m.id)} aria-label="Mesajı düzenle" title="Düzenle" className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><Pencil size={15} /></button>}
                      {(mine || canModerate) && picker !== m.id && (
                        <button onClick={() => { if (confirm("Bu mesaj silinsin mi?")) void act(`/api/messages/${m.id}`, "DELETE"); }} aria-label="Mesajı sil" title="Sil"
                          className="rounded-md p-1.5 text-muted hover:bg-danger/15 hover:text-danger"><Trash2 size={15} /></button>
                      )}
                    </div>
                  )}
                </div>
                </Fragment>
              );
            })}
          </>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error && <p role="alert" className="mb-1 px-2 text-xs text-danger">{error}</p>}
        <div className="glass-card flex items-end gap-2 rounded-2xl px-4 py-2 focus-within:border-primary/50">
          <textarea
            value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} maxLength={2000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            placeholder={placeholder ?? `${title} kanalına mesaj gönder`} aria-label="Mesaj"
            className="max-h-40 flex-1 resize-none bg-transparent py-1.5 outline-none placeholder:text-muted [field-sizing:content]"
          />
          <button disabled={!draft.trim()} aria-label="Gönder" className="mb-0.5 rounded-xl p-1.5 text-primary transition hover:bg-primary/10 disabled:text-muted"><SendHorizontal size={20} /></button>
        </div>
      </form>
    </div>
  );
}

/** Mesajı yerinde düzenle: Enter kaydeder, Esc vazgeçer. */
function EditBox({ initial, onSave, onCancel }: { initial: string; onSave: (t: string) => void; onCancel: () => void }) {
  const [t, setT] = useState(initial);
  return (
    <div className="mt-1">
      <textarea value={t} onChange={(e) => setT(e.target.value)} autoFocus rows={1} maxLength={2000} aria-label="Mesajı düzenle"
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (t.trim()) onSave(t.trim()); }
        }}
        className="w-full resize-none rounded-xl border border-primary/50 bg-surface-2/60 px-3 py-2 outline-none [field-sizing:content]" />
      <p className="mt-1 text-[11px] text-muted">Kaydetmek için Enter · vazgeçmek için Esc</p>
    </div>
  );
}

/** Mesaj metni: bağlantılar tıklanabilir (yeni sekmede), @bahsetmeler vurgulu. */
function RichText({ text, meUsername }: { text: string; meUsername: string | null }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+|@[A-Za-z0-9_.]{3,32})/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^https?:\/\//.test(p)) {
          const clean = p.replace(/[),.!?]+$/, "");
          const tail = p.slice(clean.length);
          return <Fragment key={i}><a href={clean} target="_blank" rel="noopener noreferrer nofollow" className="text-cyan hover:underline">{clean}</a>{tail}</Fragment>;
        }
        if (/^@[A-Za-z0-9_.]{3,32}$/.test(p)) {
          const me = !!meUsername && p.slice(1).toLowerCase() === meUsername.toLowerCase();
          return <span key={i} className={`rounded px-0.5 font-medium ${me ? "bg-warning/25 text-warning" : "bg-primary/20 text-primary"}`}>{p}</span>;
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

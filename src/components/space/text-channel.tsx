"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Hash, Loader2, MessagesSquare, Pencil, Pin, PinOff, PlusCircle, Reply, Search, SendHorizontal, Smile, SmilePlus, Sticker, Trash2, Upload, X } from "lucide-react";
import { Attachments, PendingFiles } from "../chat/attachments";
import { GifPicker, StickerPicker } from "../chat/media-pickers";
import { uploadFile, type Attachment } from "@/lib/upload-client";
import { CustomEmoji, Markdown, plain } from "../chat/markdown";
import { LinkEmbeds } from "../chat/link-embeds";
import { ProfileTrigger } from "../profile-host";
import { EmojiPicker, rememberEmoji } from "../chat/emoji-picker";
import { Avatar } from "../avatar";
import { timeOf } from "../meeting/ui";
import type { Me } from "../profile-dialog";
import { Name } from "../name";
import { useUserMenu } from "../user-context-menu";

const POLL_MS = 2500;
const GROUP_MS = 5 * 60_000; // aynı kişinin 5 dk içindeki mesajları tek blokta
const QUICK = ["👍", "😂", "❤️"];
const TYPING_EVERY = 3000; // "yazıyor" bildirimini en fazla 3 sn'de bir gönder

type Msg = {
  id: string; identity: string; name: string; text: string; ts: number;
  editedAt: number | null; deleted: boolean; updatedAt: number;
  reactions: { emoji: string; count: number; me: boolean }[];
  replyTo: { id: string; identity: string; name: string; text: string; deleted: boolean } | null;
  pinned: boolean;
  attachments: Attachment[];
  threadId: string | null;
  thread: { name: string; count: number; last: number | null } | null;
};
type Pending = { key: string; file: File; att?: Attachment; progress: number; error?: string };

/**
 * Yazı kanalı ve DM sohbeti: kalıcı mesajlar; düzenleme, silme ve tepkiler herkese canlı yansır.
 * base: mesaj API'si; title: yazma kutusundaki ad ("#genel" ya da "@Ayşe").
 * canModerate: başkalarının mesajlarını silebilir ("Mesajları yönet").
 */
export function TextChannel({ base, title, welcome, sub, me, icon, placeholder, canModerate = false, canPin = canModerate, emojis = [], stickers, thread, onCloseThread, readOnly, lockedUntil, slowmode = 0 }: {
  base: string; title: string; welcome: string; sub: string; me: Me; icon?: React.ReactNode; placeholder?: string; canModerate?: boolean; canPin?: boolean;
  /** Konu paneli: bu mesajın konusu gösterilir (araç çubuğu ve iç içe konu yok). */
  thread?: string; onCloseThread?: () => void;
  /** Yazma kapalıysa nedeni (duyuru kanalı). */
  readOnly?: string;
  /** Zaman aşımı bitişi (ms): o zamana kadar yazamaz. */
  lockedUntil?: number | null;
  /** Yavaş mod (saniye). */
  slowmode?: number;
  emojis?: { id: string; name: string; animated: boolean }[]; stickers?: { id: string; name: string; url: string }[];
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [picker, setPicker] = useState<string | null>(null); // tam emoji seçicisi açık mesaj ("composer": yazma kutusu)
  const [replying, setReplying] = useState<Msg | null>(null);
  const [typers, setTypers] = useState<{ id: string; name: string }[]>([]);
  const [panel, setPanel] = useState<"pins" | "search" | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const lastTyping = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const [popup, setPopup] = useState<"gif" | "sticker" | null>(null);
  const [openThread, setOpenThread] = useState<string | null>(null);
  // Zaman aşımı bitince yazma kutusu kendiliğinden açılsın
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [lockedUntil]);
  const [parent, setParent] = useState<Msg | null>(null);
  /** API adresi (konu panelinde ?thread= eklenir). */
  const u = useCallback((extra: Record<string, string> = {}) => {
    const p = new URLSearchParams(extra);
    if (thread) p.set("thread", thread);
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  }, [base, thread]);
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
    fetch(u()).then((r) => r.json()).then((d: { messages: Msg[]; more: boolean; lastRead: number | null; parent?: Msg }) => {
      if (stop) return;
      merge(d.messages); setMore(d.more); setLastRead(d.lastRead ?? null); setParent(d.parent ?? null);
      if (!since.current) since.current = Date.now() - 1000;
    }).catch(() => {}).finally(() => !stop && setLoading(false));
    return () => { stop = true; };
  }, [u, merge]);

  // Canlı akış: son gördüğümden sonra değişenleri sor (yeni, düzenlenen, tepki alan, silinen)
  useEffect(() => {
    if (loading) return;
    const t = setInterval(async () => {
      const r = await fetch(u({ since: String(since.current) })).catch(() => null);
      if (r?.ok) { const d = await r.json(); merge(d.messages); setTypers(d.typing ?? []); }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [u, loading, merge]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const loadOlder = async () => {
    const el = listRef.current;
    const prevH = el?.scrollHeight ?? 0;
    const r = await fetch(u({ before: String(messages[0]?.ts ?? Date.now()) }));
    if (!r.ok) return;
    const d = await r.json();
    stick.current = false;
    merge(d.messages); setMore(d.more);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevH; });
  };

  const uploading = pending.some((p) => !p.att && !p.error);
  const ready = pending.filter((p) => p.att).map((p) => p.att!);

  /** Dosya ekle (ataç, sürükle-bırak, yapıştır): hemen yüklenmeye başlar. */
  const addFiles = (files: FileList | File[]) => {
    const list = [...files].slice(0, 10 - pending.length);
    if (!list.length) return;
    const items = list.map((file) => ({ key: `${Date.now()}-${Math.random()}`, file, progress: 0 }));
    setPending((cur) => [...cur, ...items]);
    for (const it of items) {
      uploadFile(it.file, (p) => setPending((cur) => cur.map((x) => (x.key === it.key ? { ...x, progress: p } : x))))
        .then((att) => setPending((cur) => cur.map((x) => (x.key === it.key ? { ...x, att, progress: 100 } : x))))
        .catch((e) => setPending((cur) => cur.map((x) => (x.key === it.key ? { ...x, error: e instanceof Error ? e.message : "Yüklenemedi" } : x))));
    }
    requestAnimationFrame(() => input.current?.focus());
  };

  const post = async (body: { text: string; replyTo?: string; attachments?: Attachment[] }) => {
    stick.current = true; lastTyping.current = 0;
    const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, thread }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.ok) { merge([d.message]); return true; }
    setError(d?.error ?? "Mesaj gönderilemedi");
    return false;
  };

  const send = async () => {
    // :ad: → <:ad:kimlik> (bu Evren'in emojileri)
    const text = draft.trim().replace(/(^|[^<a-zA-Z0-9_]):([A-Za-z0-9_]{2,32}):(?![0-9a-f-]{8,}>)/g, (all, pre: string, name: string) => {
      const em = emojis.find((x) => x.name === name);
      return em ? `${pre}<${em.animated ? "a" : ""}:${em.name}:${em.id}>` : all;
    });
    if (uploading) { setError("Dosyalar yükleniyor, biraz bekle"); return; }
    if (!text && !ready.length) return;
    const reply = replying, keep = pending;
    setDraft(""); setError(null); setReplying(null); setPending([]);
    if (!(await post({ text, replyTo: reply?.id, attachments: ready }))) { setDraft(text); setReplying(reply); setPending(keep); }
  };

  /** GIF ya da çıkartma: hemen gönderilir. */
  const sendNow = async (att: Attachment) => {
    setPopup(null);
    const reply = replying;
    setReplying(null);
    await post({ text: "", replyTo: reply?.id, attachments: [att] });
  };

  // Yazarken diğerlerine "yazıyor…" göster
  const onDraft = (v: string) => {
    setDraft(v);
    if (v.trim() && Date.now() - lastTyping.current > TYPING_EVERY) {
      lastTyping.current = Date.now();
      void fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ typing: true }) }).catch(() => {});
    }
  };

  const insertEmoji = (raw: string) => {
    const e = raw.startsWith("<") ? `:${raw.split(":")[1]}: ` : raw; // evren emojisi yazma kutusunda :ad: görünür
    const el = input.current;
    const at = el?.selectionStart ?? draft.length;
    setDraft(draft.slice(0, at) + e + draft.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + e.length, at + e.length); });
  };

  const startReply = (m: Msg) => { setReplying(m); setEditing(null); requestAnimationFrame(() => input.current?.focus()); };

  /** Mesaja git (yanıt önizlemesine, sabitlenenlere ya da arama sonucuna tıklayınca). */
  const jump = (id: string) => {
    const el = listRef.current?.querySelector(`[data-id="${id}"]`);
    if (!el) { setError("Mesaj bu sayfada değil; “Daha eski mesajlar” düğmesine basıp tekrar dene"); return; }
    stick.current = false;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id); setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
  };

  const act = async (url: string, method: string, body?: unknown) => {
    setError(null);
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (!r?.ok) { setError((await r?.json().catch(() => ({})))?.error ?? "Yapılamadı"); return; }
    // Değişikliği hemen çek (bir sonraki nabzı bekleme)
    const r2 = await fetch(u({ since: String(since.current) })).catch(() => null);
    if (r2?.ok) merge((await r2.json()).messages);
  };

  /** Mesajdan konu aç (adı mesajın başı) ve paneli göster. */
  const startThread = async (m: Msg) => {
    if (!m.thread) await act(`/api/messages/${m.id}/thread`, "POST", {});
    setOpenThread(m.id);
  };
  const react = (id: string, emoji: string) => { setPicker(null); rememberEmoji(emoji); void act(`/api/messages/${id}/reactions`, "POST", { emoji }); };

  return (
    <div className="flex h-full min-w-0">
    <div className="relative flex h-full min-w-0 flex-1 flex-col"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); } }}>
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-primary bg-[#0b0d1d]/90 text-center">
          <Upload size={40} className="text-primary" />
          <p className="text-lg font-bold">{title} kanalına yükle</p>
          <p className="text-sm text-muted">Dosyaları bırak; en fazla 10 tane</p>
        </div>
      )}
      {/* Kanal araçları: sabitlenenler ve arama */}
      {thread ? (
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
          <MessagesSquare size={18} className="text-muted" />
          <b className="min-w-0 truncate" data-thread-title>{parent?.thread?.name ?? "Konu"}</b>
          <button onClick={onCloseThread} aria-label="Konuyu kapat" className="ml-auto rounded-full p-1 text-muted hover:text-text"><X size={18} /></button>
        </div>
      ) : (
      <div className="absolute right-4 top-2 z-20 flex items-center gap-1 rounded-xl border border-border bg-[#11142a]/90 p-1 shadow-lg backdrop-blur">
        <button onClick={() => setPanel(panel === "pins" ? null : "pins")} aria-pressed={panel === "pins"} aria-label="Sabitlenmiş mesajlar" title="Sabitlenmiş mesajlar"
          className={`rounded-lg p-1.5 ${panel === "pins" ? "bg-surface-3 text-text" : "text-muted hover:text-text"}`}><Pin size={16} /></button>
        <button onClick={() => setPanel(panel === "search" ? null : "search")} aria-pressed={panel === "search"} aria-label="Bu sohbette ara" title="Bu sohbette ara"
          className={`rounded-lg p-1.5 ${panel === "search" ? "bg-surface-3 text-text" : "text-muted hover:text-text"}`}><Search size={16} /></button>
      </div>
      )}
      {panel && !thread && <SidePanel kind={panel} base={base} me={me} onClose={() => setPanel(null)} onJump={(id) => { jump(id); }} />}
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
            ) : thread ? (
              <div className="pb-2 pt-4" data-thread-parent>
                {parent && (
                  <div className="rounded-2xl border border-border bg-surface-2/40 p-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={parent.name} seed={parent.identity} size={28} />
                      <Name id={parent.identity} name={parent.name} className="font-semibold" />
                      <span className="text-xs text-muted">{timeOf(parent.ts)}</span>
                    </div>
                    <div className="mt-1 whitespace-pre-wrap break-words"><Markdown text={parent.text} meUsername={me.username} /></div>
                    {parent.attachments.length > 0 && <Attachments items={parent.attachments} />}
                  </div>
                )}
                <p className="mt-3 text-xs text-muted">Konunun başlangıcı</p>
              </div>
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
              const mentioned = (!!me.username && new RegExp(`(^|\\s)@${me.username.replace(/[.]/g, "\\.")}(?![\\w.])`, "i").test(m.text))
                || (!!m.replyTo && m.replyTo.identity === me.id && !mine);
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
                <div className={`group relative rounded-lg px-2 py-0.5 transition-colors ${flash === m.id ? "bg-primary/20" : mentioned ? "border-l-2 border-warning bg-warning/10 hover:bg-warning/15" : replying?.id === m.id ? "bg-primary/10" : "hover:bg-surface/50"} ${(head || m.replyTo) && !newDay && !firstNew ? "mt-4" : ""}`}
                  data-message={m.text} data-id={m.id} data-mention={mentioned ? "true" : undefined} data-pinned={m.pinned ? "true" : undefined}
                  onContextMenu={(e) => { if (!editing) openMenu(e, m.identity, m.name); }}>
                  {m.replyTo && <ReplyLine r={m.replyTo} onJump={() => jump(m.replyTo!.id)} />}
                  <div className="flex gap-3">
                  {head || m.replyTo
                    ? <ProfileTrigger id={m.identity} className="mt-0.5 h-10 shrink-0 rounded-full hover:opacity-90"><Avatar name={m.name} seed={m.identity} size={40} /></ProfileTrigger>
                    : <span className="w-10 shrink-0 pt-1 text-right text-[10px] text-muted opacity-0 group-hover:opacity-100">{new Date(m.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>}
                  <div className="min-w-0 flex-1">
                    {(head || m.replyTo) && (
                      <div className="flex items-baseline gap-2">
                        <Name id={m.identity} name={m.name} className="font-semibold" />
                        <span className="text-xs text-muted">{timeOf(m.ts)}</span>
                        {m.pinned && <Pin size={11} className="self-center text-muted" aria-label="Sabitlendi" />}
                      </div>
                    )}
                    {editing === m.id ? (
                      <EditBox initial={m.text} onCancel={() => setEditing(null)}
                        onSave={async (t) => { setEditing(null); if (t !== m.text) await act(`/api/messages/${m.id}`, "PATCH", { text: t }); }} />
                    ) : (
                      <div className="whitespace-pre-wrap break-words">
                        <Markdown text={m.text} meUsername={me.username} />
                        {m.editedAt && <span className="ml-1 text-[10px] text-muted" title={new Date(m.editedAt).toLocaleString("tr-TR")}>(düzenlendi)</span>}
                      </div>
                    )}
                    {m.attachments.length > 0 && <Attachments items={m.attachments} />}
                    <LinkEmbeds text={m.text} />
                    {m.thread && !thread && (
                      <button type="button" onClick={() => setOpenThread(m.id)} data-thread-summary={m.thread.name}
                        className="mt-1.5 flex max-w-md items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-left text-sm hover:border-primary/50">
                        <MessagesSquare size={16} className="shrink-0 text-primary" />
                        <b className="min-w-0 truncate">{m.thread.name}</b>
                        <span className="shrink-0 font-semibold text-primary">{m.thread.count} mesaj ›</span>
                        {m.thread.last && <span className="shrink-0 text-xs text-muted">{timeOf(m.thread.last)}</span>}
                      </button>
                    )}
                    {m.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.reactions.map((r) => (
                          <button key={r.emoji} onClick={() => react(m.id, r.emoji)} aria-pressed={r.me} data-reaction={r.emoji}
                            className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-sm ${r.me ? "border-primary/60 bg-primary/15" : "border-border bg-surface-2 hover:border-muted"}`}>
                            <span>{r.emoji.startsWith("<") ? <CustomEmoji code={r.emoji} /> : r.emoji}</span><span className="text-xs font-semibold">{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  </div>
                  {/* Üzerine gelince araç çubuğu */}
                  {editing !== m.id && (
                    <div className={`absolute -top-4 right-2 z-10 items-center gap-0.5 rounded-lg border border-border bg-[#11142a] p-0.5 shadow-lg ${picker === m.id ? "flex" : "hidden group-hover:flex focus-within:flex"}`}>
                      {QUICK.map((e) => <button key={e} onClick={() => react(m.id, e)} aria-label={`${e} tepkisi ver`} className="rounded-md px-1.5 py-1 text-sm hover:bg-surface-3">{e}</button>)}
                      <button onClick={() => setPicker(picker === m.id ? null : m.id)} aria-label="Tepki ekle" title="Tepki ekle" className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><SmilePlus size={15} /></button>
                      <button onClick={() => startReply(m)} aria-label="Yanıtla" title="Yanıtla" className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><Reply size={15} /></button>
                      {!thread && <button onClick={() => void startThread(m)} aria-label={m.thread ? "Konuyu aç" : "Konu oluştur"} title={m.thread ? "Konuyu aç" : "Konu oluştur"}
                        className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><MessagesSquare size={15} /></button>}
                      {canPin && <button onClick={() => void act(`/api/messages/${m.id}/pin`, "POST")} aria-label={m.pinned ? "Sabitlemeyi kaldır" : "Mesajı sabitle"} title={m.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                        className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text">{m.pinned ? <PinOff size={15} /> : <Pin size={15} />}</button>}
                      {mine && <button onClick={() => setEditing(m.id)} aria-label="Mesajı düzenle" title="Düzenle" className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-text"><Pencil size={15} /></button>}
                      {(mine || canModerate) && (
                        <button onClick={() => { if (confirm("Bu mesaj silinsin mi?")) void act(`/api/messages/${m.id}`, "DELETE"); }} aria-label="Mesajı sil" title="Sil"
                          className="rounded-md p-1.5 text-muted hover:bg-danger/15 hover:text-danger"><Trash2 size={15} /></button>
                      )}
                      {picker === m.id && <EmojiPicker custom={emojis} className="absolute right-0 top-9" onPick={(e) => react(m.id, e)} onClose={() => setPicker(null)} />}
                    </div>
                  )}
                </div>
                </Fragment>
              );
            })}
          </>
        )}
      </div>
      {readOnly && !thread ? (
        <div className="mx-4 mb-4 rounded-2xl border border-border bg-surface-2/60 px-4 py-3 text-center text-sm text-muted" data-readonly>{readOnly}</div>
      ) : lockedUntil && lockedUntil > now ? (
        <div className="mx-4 mb-4 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-center text-sm text-danger" data-locked>
          Zaman aşımındasın: {new Date(lockedUntil).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} saatine kadar mesaj yazamaz ve tepki veremezsin.
        </div>
      ) : (
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error && <p role="alert" className="mb-1 px-2 text-xs text-danger">{error}</p>}
        {replying && (
          <div className="flex items-center gap-2 rounded-t-2xl border border-b-0 border-border bg-surface-2/80 px-4 py-1.5 text-sm text-muted" data-replying>
            <Reply size={14} /> <span className="min-w-0 truncate"><b className="text-text">{replying.name}</b> adlı kişiye yanıt veriliyor</span>
            <button type="button" onClick={() => setReplying(null)} aria-label="Yanıtı iptal et" className="ml-auto rounded-full p-0.5 hover:text-text"><X size={15} /></button>
          </div>
        )}
        <div className={`glass-card relative focus-within:border-primary/50 ${replying ? "rounded-b-2xl" : "rounded-2xl"}`}>
        <PendingFiles items={pending} onRemove={(k) => setPending((cur) => cur.filter((x) => x.key !== k))} />
        <div className="flex items-end gap-2 px-3 py-2">
          <button type="button" onClick={() => fileInput.current?.click()} aria-label="Dosya ekle" title="Dosya ekle"
            className="mb-0.5 rounded-xl p-1.5 text-muted transition hover:text-text"><PlusCircle size={20} /></button>
          <input ref={fileInput} type="file" multiple className="hidden" aria-label="Eklenecek dosyalar" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
          <textarea
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
            ref={input}
            value={draft} onChange={(e) => onDraft(e.target.value)} rows={1} maxLength={2000}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
              if (e.key === "Escape" && replying) setReplying(null);
            }}
            placeholder={placeholder ?? `${title} kanalına mesaj gönder`} aria-label="Mesaj"
            className="max-h-40 flex-1 resize-none bg-transparent py-1.5 outline-none placeholder:text-muted [field-sizing:content]"
          />
          <button type="button" onClick={() => setPopup(popup === "gif" ? null : "gif")} aria-label="GIF gönder" title="GIF"
            className="mb-1 rounded-md border border-current px-1 text-[10px] font-black leading-4 text-muted transition hover:text-text">GIF</button>
          {popup === "gif" && <GifPicker className="absolute bottom-14 right-0" onClose={() => setPopup(null)}
            onPick={(g) => void sendNow({ url: g.url, name: g.title || "GIF", size: 0, mime: "image/gif", w: g.w, h: g.h })} />}
          {stickers && <>
            <button type="button" onClick={() => setPopup(popup === "sticker" ? null : "sticker")} aria-label="Çıkartma gönder" title="Çıkartma"
              className="mb-0.5 rounded-xl p-1.5 text-muted transition hover:text-text"><Sticker size={20} /></button>
            {popup === "sticker" && <StickerPicker items={stickers} className="absolute bottom-14 right-0" onClose={() => setPopup(null)}
              onPick={(st) => void sendNow({ url: st.url, name: st.name, size: 0, mime: "image/webp", sticker: true })} />}
          </>}
          <button type="button" onClick={() => setPicker(picker === "composer" ? null : "composer")} aria-label="Emoji ekle" title="Emoji"
            className="mb-0.5 rounded-xl p-1.5 text-muted transition hover:text-warning"><Smile size={20} /></button>
          {picker === "composer" && <EmojiPicker custom={emojis} className="absolute bottom-14 right-0" onPick={(e) => { insertEmoji(e); setPicker(null); }} onClose={() => setPicker(null)} />}
          <button disabled={(!draft.trim() && !ready.length) || uploading} aria-label="Gönder" className="mb-0.5 rounded-xl p-1.5 text-primary transition hover:bg-primary/10 disabled:text-muted"><SendHorizontal size={20} /></button>
        </div>
        </div>
        <div className="flex items-center justify-between">
          <TypingLine typers={typers} />
          {slowmode > 0 && <span className="shrink-0 px-2 text-xs text-muted" data-slowmode={slowmode} title="Yavaş mod açık">🐢 Yavaş mod: {slowmode >= 60 ? `${Math.round(slowmode / 60)} dk` : `${slowmode} sn`}</span>}
        </div>
      </form>
      )}
    </div>
    {openThread && !thread && (
      <aside className="flex h-full w-[min(440px,45%)] shrink-0 flex-col border-l border-border bg-[#0b0d1d]/60" aria-label="Konu">
        <TextChannel key={openThread} base={base} thread={openThread} onCloseThread={() => setOpenThread(null)} title={title} welcome="" sub="" me={me}
          canModerate={canModerate} canPin={canPin} emojis={emojis} stickers={stickers} placeholder="Konuya yaz…" />
      </aside>
    )}
    </div>
  );
}

/** "Ayşe yazıyor…" satırı (yazma kutusunun altında; yer kaplamayı değiştirmez). */
function TypingLine({ typers }: { typers: { id: string; name: string }[] }) {
  const names = typers.map((t) => t.name);
  const text = !names.length ? "" : names.length === 1 ? `${names[0]} yazıyor…` : names.length <= 3 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)} yazıyor…` : "Birkaç kişi yazıyor…";
  return (
    <div className="flex h-5 items-center gap-1.5 px-2 text-xs text-muted" aria-live="polite" data-typing={names.length || undefined}>
      {text && <><span className="flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="h-1 w-1 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}</span><b className="font-semibold text-text">{text}</b></>}
    </div>
  );
}

/** Yanıtlanan mesajın kısa önizlemesi (mesajın üstünde, kıvrık çizgiyle). */
function ReplyLine({ r, onJump }: { r: Msg["replyTo"] & {}; onJump: () => void }) {
  return (
    <div className="relative ml-5 flex items-center gap-1.5 pl-8 text-[13px] text-muted" data-reply-to={r.id}>
      <span className="absolute left-0 top-1/2 h-3 w-7 rounded-tl-lg border-l-2 border-t-2 border-border" aria-hidden />
      {r.deleted ? <i>Orijinal mesaj silindi</i> : (
        <button type="button" onClick={onJump} className="flex min-w-0 items-center gap-1.5 hover:text-text">
          <Avatar name={r.name} seed={r.identity} size={16} deco={null} />
          <Name id={r.identity} name={r.name} className="shrink-0 font-semibold" />
          <span className="truncate">{plain(r.text) || "…"}</span>
        </button>
      )}
    </div>
  );
}

/** Sağdaki panel: sabitlenmiş mesajlar ya da bu sohbette arama. */
function SidePanel({ kind, base, me, onClose, onJump }: { kind: "pins" | "search"; base: string; me: Me; onClose: () => void; onJump: (id: string) => void }) {
  const [items, setItems] = useState<Msg[] | null>(null);
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  useEffect(() => {
    if (kind !== "pins") return;
    let off = false;
    fetch(`${base}?pinned=1`).then((r) => r.json()).then((d) => { if (!off) setItems(d.messages); }).catch(() => {});
    return () => { off = true; };
  }, [kind, base]);
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setItems(null); setAsked(q.trim());
    const r = await fetch(`${base}?q=${encodeURIComponent(q.trim())}`);
    setItems(r.ok ? (await r.json()).messages : []);
  };
  return (
    <div role="dialog" aria-label={kind === "pins" ? "Sabitlenmiş mesajlar" : "Arama"} className="absolute right-4 top-14 z-30 flex max-h-[70%] w-[380px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-[#11142a] shadow-2xl">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        {kind === "pins" ? <><Pin size={16} /><b>Sabitlenmiş mesajlar</b></> : (
          <form onSubmit={search} className="flex flex-1 items-center gap-2 rounded-xl bg-black/30 px-3">
            <Search size={15} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mesajlarda ara" aria-label="Mesajlarda ara" className="w-full bg-transparent py-2 text-sm outline-none" />
          </form>
        )}
        <button onClick={onClose} aria-label="Paneli kapat" className="ml-auto rounded-full p-1 text-muted hover:text-text"><X size={16} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {kind === "search" && !asked ? <p className="p-4 text-center text-sm text-muted">Bir kelime yaz ve Enter tuşuna bas</p>
          : items === null ? <div className="flex justify-center p-6 text-muted"><Loader2 className="animate-spin" /></div>
          : !items.length ? <p className="p-4 text-center text-sm text-muted">{kind === "pins" ? "Henüz sabitlenmiş mesaj yok. Mesajın üstündeki 📌 ile sabitleyebilirsin." : `"${asked}" için sonuç yok`}</p>
          : items.map((m) => (
            <button key={m.id} onClick={() => { onJump(m.id); onClose(); }} className="block w-full rounded-xl border border-border bg-surface-2/50 p-3 text-left hover:border-primary/50" data-result={m.id}>
              <div className="flex items-center gap-2">
                <Avatar name={m.name} seed={m.identity} size={24} />
                <Name id={m.identity} name={m.name} className="text-sm font-semibold" />
                <span className="ml-auto text-[11px] text-muted">{new Date(m.ts).toLocaleDateString("tr-TR")}</span>
              </div>
              <div className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm"><Markdown text={m.text} meUsername={me.username} /></div>
            </button>
          ))}
      </div>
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


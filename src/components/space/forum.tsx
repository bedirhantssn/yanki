"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MessageSquare, MessagesSquare, Plus, Search } from "lucide-react";
import { Avatar } from "../avatar";
import { Name } from "../name";
import { plain } from "../chat/markdown";
import { timeOf } from "../meeting/ui";
import type { Me } from "../profile-dialog";
import { TextChannel } from "./text-channel";
import { Modal } from "./dialogs";
import type { Attachment } from "@/lib/upload-client";

type Post = {
  id: string; identity: string; name: string; text: string; ts: number; deleted: boolean; attachments: Attachment[];
  thread: { name: string; count: number; last: number | null } | null; reactions: { emoji: string; count: number }[];
};

/** Forum kanalı: başlıklı gönderiler (kartlar); her gönderi bir konu, tıklayınca sağda açılır. */
export function ForumChannel({ base, name, topic, me, canModerate, emojis, stickers, lockedUntil }: {
  base: string; name: string; topic: string | null; me: Me; canModerate: boolean;
  emojis: { id: string; name: string; animated: boolean }[]; stickers: { id: string; name: string; url: string }[]; lockedUntil: number | null;
}) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"activity" | "new">("activity");
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => fetch(base).then((r) => (r.ok ? r.json() : null)).then((d) => d && (d.messages as Post[]).filter((m) => m.thread)).catch(() => null), [base]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let off = false;
    const run = () => load().then((p) => { if (!off && p) { setPosts(p); setNow(Date.now()); } });
    run();
    const t = setInterval(run, 4000);
    return () => { off = true; clearInterval(t); };
  }, [load]);
  const locked = !!lockedUntil && lockedUntil > now;
  const term = q.trim().toLocaleLowerCase("tr");
  const shown = (posts ?? [])
    .filter((p) => !term || `${p.thread!.name} ${p.text}`.toLocaleLowerCase("tr").includes(term))
    .sort((a, b) => (sort === "new" ? b.ts - a.ts : (b.thread!.last ?? b.ts) - (a.thread!.last ?? a.ts)));
  return (
    <div className="flex h-full min-w-0">
      <div className={`flex min-w-0 flex-1 flex-col ${open ? "max-lg:hidden" : ""}`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <label className="flex min-w-48 flex-1 items-center gap-2 rounded-xl bg-black/30 px-3">
            <Search size={15} className="text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gönderilerde ara" aria-label="Gönderilerde ara" className="w-full bg-transparent py-2 text-sm outline-none" />
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value as "activity" | "new")} aria-label="Sırala" className="rounded-xl border border-border bg-black/30 px-2 py-2 text-sm outline-none">
            <option value="activity">Son etkinlik</option><option value="new">En yeni</option>
          </select>
          <button disabled={locked} onClick={() => setCreating(true)} className="flex items-center gap-1.5 rounded-xl brand-gradient px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} /> Yeni gönderi</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {topic && <p className="mb-3 rounded-xl border border-border bg-surface-2/40 px-3 py-2 text-sm text-muted">{topic}</p>}
          {posts === null ? <div className="flex justify-center p-10 text-muted"><Loader2 className="animate-spin" /></div>
            : !shown.length ? (
              <div className="flex flex-col items-center gap-3 p-12 text-center text-muted">
                <span className="flex h-16 w-16 items-center justify-center rounded-full brand-gradient text-white"><MessagesSquare size={30} /></span>
                <p className="text-lg font-bold text-text">{term ? "Gönderi bulunamadı" : `#${name} forumunda henüz gönderi yok`}</p>
                {!term && <p className="text-sm">İlk gönderiyi sen başlat: bir başlık ve mesaj yaz.</p>}
              </div>
            ) : (
              <div className="grid gap-2">
                {shown.map((p) => {
                  const img = p.attachments.find((a) => a.mime.startsWith("image/"));
                  return (
                    <button key={p.id} onClick={() => setOpen(p.id)} data-post={p.thread!.name}
                      className={`flex gap-3 rounded-2xl border p-4 text-left transition hover:border-primary/50 ${open === p.id ? "border-primary bg-primary/10" : "border-border bg-surface-2/50"}`}>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-base">{p.thread!.name}</b>
                        <span className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                          <Avatar name={p.name} seed={p.identity} size={18} deco={null} /><Name id={p.identity} name={p.name} className="font-medium text-text" />
                          <span className="truncate">: {plain(p.text) || "…"}</span>
                        </span>
                        <span className="mt-2 flex items-center gap-3 text-xs text-muted">
                          <span className="flex items-center gap-1"><MessageSquare size={13} /> {p.thread!.count}</span>
                          {p.reactions.slice(0, 3).map((r) => <span key={r.emoji}>{r.emoji.startsWith("<") ? "✦" : r.emoji} {r.count}</span>)}
                          <span>{timeOf(p.thread!.last ?? p.ts)}</span>
                        </span>
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element -- gönderinin ilk resmi */}
                      {img && <img src={img.url} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />}
                    </button>
                  );
                })}
              </div>
            )}
        </div>
      </div>
      {open && (
        <aside className="flex h-full w-full shrink-0 flex-col border-l border-border bg-[#0b0d1d]/60 lg:w-[min(520px,50%)]" aria-label="Konu">
          <TextChannel key={open} base={base} thread={open} onCloseThread={() => setOpen(null)} title={`#${name}`} welcome="" sub="" me={me}
            canModerate={canModerate} emojis={emojis} stickers={stickers} placeholder="Gönderiye yanıt ver" lockedUntil={lockedUntil} />
        </aside>
      )}
      {creating && <NewPost base={base} onClose={() => setCreating(false)} onCreated={async (id) => { setCreating(false); const p = await load(); if (p) setPosts(p); setOpen(id); }} />}
    </div>
  );
}

function NewPost({ base, onClose, onCreated }: { base: string; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = "w-full rounded-xl border border-border bg-black/20 px-3 py-2.5 outline-none focus:border-primary";
  return (
    <Modal title="Yeni gönderi" subtitle="Başlık herkesin göreceği konu adı olur." onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError(null);
        const r = await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, text }) });
        const d = await r.json().catch(() => ({}));
        setBusy(false);
        if (r.ok) onCreated(d.message.id); else setError(d.error ?? "Gönderilemedi");
      }}>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Başlık" aria-label="Gönderi başlığı" className={field} />
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={5} placeholder="Mesajın (biçimlendirme kullanabilirsin)" aria-label="Gönderi mesajı" className={`${field} resize-none`} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end"><button disabled={busy || !title.trim() || !text.trim()} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Gönder</button></div>
      </form>
    </Modal>
  );
}

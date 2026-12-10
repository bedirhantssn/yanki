"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Hash, Loader2, SendHorizontal } from "lucide-react";
import { Avatar } from "../avatar";
import { timeOf } from "../meeting/ui";
import type { Me } from "../profile-dialog";
import type { ChatMessage } from "@/lib/chat-types";
import { Name } from "../name";

const POLL_MS = 2500;
const GROUP_MS = 5 * 60_000; // aynı kişinin 5 dk içindeki mesajları tek blokta

/**
 * Yazı kanalı ve DM sohbeti: kalıcı mesajlar, yeniler birkaç saniyede bir gelir.
 * base: mesaj API'si; title: yazma kutusundaki ad ("#genel" ya da "@Ayşe").
 */
export function TextChannel({ base, title, welcome, sub, icon, placeholder }: {
  base: string; title: string; welcome: string; sub: string; me: Me; icon?: React.ReactNode; placeholder?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // en alttaysak yeni mesajda aşağı kay

  const merge = useCallback((incoming: ChatMessage[]) => setMessages((cur) => {
    const ids = new Set(cur.map((m) => m.id));
    const add = incoming.filter((m) => !ids.has(m.id));
    return add.length ? [...cur, ...add].sort((a, b) => a.ts - b.ts) : cur;
  }), []);

  useEffect(() => {
    let stop = false;
    fetch(base).then((r) => r.json()).then((d: { messages: ChatMessage[]; more: boolean }) => {
      if (stop) return;
      merge(d.messages); setMore(d.more);
    }).catch(() => {}).finally(() => !stop && setLoading(false));
    return () => { stop = true; };
  }, [base, merge]);

  // Canlı akış: son mesajdan sonrakileri sor
  const lastTs = messages.at(-1)?.ts ?? 0;
  useEffect(() => {
    if (loading) return;
    const t = setInterval(async () => {
      const r = await fetch(`${base}?after=${lastTs || Date.now() - 60_000}`).catch(() => null);
      if (r?.ok) merge((await r.json()).messages);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [base, lastTs, loading, merge]);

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
              const head = !prev || prev.identity !== m.identity || m.ts - prev.ts > GROUP_MS;
              return head ? (
                <div key={m.id} className="group mt-4 flex gap-3 rounded-lg px-2 py-0.5 hover:bg-surface/50" data-message={m.text}>
                  <Avatar name={m.name} seed={m.identity} size={40} className="mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <Name id={m.identity} name={m.name} className="font-semibold" />
                      <span className="text-xs text-muted">{timeOf(m.ts)}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="group flex gap-3 rounded-lg px-2 py-0.5 hover:bg-surface/50" data-message={m.text}>
                  <span className="w-10 shrink-0 pt-1 text-right text-[10px] text-muted opacity-0 group-hover:opacity-100">{new Date(m.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</span>
                  <p className="min-w-0 whitespace-pre-wrap break-words">{m.text}</p>
                </div>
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

"use client";

import { Fragment, useState } from "react";
import { openProfile } from "../profile-host";

/**
 * Mesaj biçimi (Discord tarzı): **kalın**, *italik*, __altı çizili__, ~~üstü çizili~~, `kod`, ```kod bloğu```,
 * ||spoiler||, > alıntı, # başlık, -# küçük yazı, - liste; bağlantılar ve @bahsetmeler.
 */
export function Markdown({ text, meUsername }: { text: string; meUsername: string | null }) {
  if (isJumbo(text)) return <span className="text-5xl leading-tight" data-jumbo>{inline(text, meUsername, 0, true)}</span>;
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("```") && p.endsWith("```") && p.length >= 6) {
          const body = p.slice(3, -3);
          const nl = body.indexOf("\n");
          const lang = nl > 0 && /^[\w+-]{1,15}$/.test(body.slice(0, nl).trim()) ? body.slice(0, nl).trim() : "";
          const code = (lang ? body.slice(nl + 1) : body).replace(/^\n/, "").replace(/\n$/, "");
          return (
            <pre key={i} className="my-1 overflow-x-auto whitespace-pre rounded-lg border border-border bg-black/40 p-3 font-mono text-[13px] leading-relaxed" data-code-block>
              {lang && <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{lang}</span>}
              <code>{code}</code>
            </pre>
          );
        }
        return <Blocks key={i} text={p} me={meUsername} />;
      })}
    </>
  );
}

/** Yalnızca emojiden oluşan kısa mesaj büyük gösterilir. */
function isJumbo(t: string) {
  const s = t.replace(CUSTOM_RE, "😀").trim();
  if (!s || s.length > 60) return false;
  return /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u.test(s) && !/^[\d#*\s]+$/.test(s);
}

function Blocks({ text, me }: { text: string; me: string | null }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let quote: string[] = [];
  const flushQuote = (k: number) => {
    if (!quote.length) return;
    out.push(<blockquote key={`q${k}`} className="my-0.5 border-l-4 border-muted/50 pl-3">{quote.map((l, j) => <Fragment key={j}>{j > 0 && "\n"}{inline(l, me)}</Fragment>)}</blockquote>);
    quote = [];
  };
  lines.forEach((l, i) => {
    if (/^>\s?/.test(l)) { quote.push(l.replace(/^>\s?/, "")); return; }
    flushQuote(i);
    const last = i === lines.length - 1;
    const h = /^(#{1,3})\s+(.+)$/.exec(l);
    if (h) { const size = ["text-2xl", "text-xl", "text-lg"][h[1].length - 1]; out.push(<span key={i} className={`my-1 block font-bold ${size}`}>{inline(h[2], me)}</span>); return; }
    const sub = /^-#\s+(.+)$/.exec(l);
    if (sub) { out.push(<span key={i} className="block text-xs text-muted">{inline(sub[1], me)}</span>); return; }
    const li = /^\s*[-*]\s+(.+)$/.exec(l);
    if (li) { out.push(<span key={i} className="flex gap-2 pl-1"><span className="text-muted">•</span><span>{inline(li[1], me)}</span></span>); return; }
    out.push(<Fragment key={i}>{inline(l, me)}{!last && "\n"}</Fragment>);
  });
  flushQuote(lines.length);
  return <>{out}</>;
}

const CUSTOM_RE = /<a?:[A-Za-z0-9_]{2,32}:[A-Za-z0-9-]{8,40}>/g;

/** Evren emojisi: <:ad:kimlik> → resim. */
export function CustomEmoji({ code, big }: { code: string; big?: boolean }) {
  const m = /^<a?:([A-Za-z0-9_]{2,32}):([A-Za-z0-9-]{8,40})>$/.exec(code);
  if (!m) return <>{code}</>;
  // eslint-disable-next-line @next/next/no-img-element -- evren emojisi
  return <img src={`/api/media/emoji-${m[2]}`} alt={`:${m[1]}:`} title={`:${m[1]}:`} data-custom-emoji={m[1]} className={`inline-block object-contain align-[-0.3em] ${big ? "h-12 w-12" : "h-[1.4em] w-[1.4em]"}`} />;
}

const INLINE = /(`[^`\n]+`)|(\|\|[\s\S]+?\|\|)|(\*\*[\s\S]+?\*\*)|(__[\s\S]+?__)|(~~[\s\S]+?~~)|(\*[^*\s](?:[^*]*?[^*\s])?\*)|((?<![\p{L}\p{N}_])_[^_\s](?:[^_]*?[^_\s])?_(?![\p{L}\p{N}_]))|(https?:\/\/[^\s<>"]+)|(@[A-Za-z0-9_.]{3,32})|(<a?:[A-Za-z0-9_]{2,32}:[A-Za-z0-9-]{8,40}>)/gu;

function inline(text: string, me: string | null, depth = 0, big = false): React.ReactNode[] {
  if (depth > 5) return [text];
  const out: React.ReactNode[] = [];
  let last = 0, k = 0;
  for (const mt of text.matchAll(INLINE)) {
    const s = mt[0], at = mt.index!;
    if (at > last) out.push(text.slice(last, at));
    const key = `${depth}-${k++}`;
    const inner = (n: number) => inline(s.slice(n, -n), me, depth + 1);
    if (mt[1]) out.push(<code key={key} className="rounded bg-black/40 px-1 py-0.5 font-mono text-[0.85em]">{s.slice(1, -1)}</code>);
    else if (mt[2]) out.push(<Spoiler key={key}>{inner(2)}</Spoiler>);
    else if (mt[3]) out.push(<strong key={key}>{inner(2)}</strong>);
    else if (mt[4]) out.push(<u key={key}>{inner(2)}</u>);
    else if (mt[5]) out.push(<s key={key}>{inner(2)}</s>);
    else if (mt[6] || mt[7]) out.push(<em key={key}>{inner(1)}</em>);
    else if (mt[8]) {
      const clean = s.replace(/[),.!?]+$/, "");
      out.push(<a key={key} href={clean} target="_blank" rel="noopener noreferrer nofollow" className="text-cyan hover:underline">{clean}</a>);
      if (clean.length < s.length) out.push(s.slice(clean.length));
    } else if (mt[10]) {
      out.push(<CustomEmoji key={key} code={s} big={big} />);
    } else if (mt[9]) {
      const mine = !!me && s.slice(1).toLowerCase() === me.toLowerCase();
      out.push(<span key={key} role="button" tabIndex={0} data-mention-user={s.slice(1)} onClick={(e) => { e.stopPropagation(); openProfile(s); }}
        className={`cursor-pointer rounded px-0.5 font-medium hover:underline ${mine ? "bg-warning/25 text-warning" : "bg-primary/20 text-primary"}`}>{s}</span>);
    }
    last = at + s.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Spoiler({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span role="button" tabIndex={0} aria-label={open ? undefined : "Spoiler, göstermek için tıkla"} data-spoiler={open ? "open" : "hidden"}
      onClick={(e) => { e.stopPropagation(); setOpen(true); }} onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      className={`rounded px-0.5 transition-colors ${open ? "bg-white/10" : "cursor-pointer bg-[#1e1f2e] text-transparent hover:bg-[#262838] [&_*]:invisible"}`}>
      {children}
    </span>
  );
}

/** Yanıt önizlemesi gibi tek satırlık yerler için biçimsiz düz metin. */
export function plain(text: string) {
  return text.replace(CUSTOM_RE, (c) => `:${c.split(":")[1]}:`).replace(/```[\s\S]*?```/g, "[kod]").replace(/\|\|[\s\S]+?\|\|/g, "▒▒▒").replace(/[*_~`>#]/g, "").replace(/\s+/g, " ").trim();
}

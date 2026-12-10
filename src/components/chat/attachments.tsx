"use client";

import { useEffect, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import { Portal } from "../portal";
import { fmtSize, type Attachment } from "@/lib/upload-client";

const isImg = (a: Attachment) => /^image\/(png|jpeg|gif|webp|avif)$/.test(a.mime);
const isVideo = (a: Attachment) => /^video\/(mp4|webm|ogg)$/.test(a.mime);
const isAudio = (a: Attachment) => /^audio\//.test(a.mime);
const dl = (a: Attachment) => (a.url.startsWith("/api/media/") ? `${a.url}${a.url.includes("?") ? "&" : "?"}ad=${encodeURIComponent(a.name)}` : a.url);

/** Mesaj ekleri: resimler (tıklayınca büyür), video, ses, diğer dosyalar indirme kartı; çıkartma çerçevesiz. */
export function Attachments({ items }: { items: Attachment[] }) {
  const [open, setOpen] = useState<Attachment | null>(null);
  if (!items.length) return null;
  const imgs = items.filter((a) => isImg(a) && !a.sticker);
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      {items.filter((a) => a.sticker).map((a) => (
        // eslint-disable-next-line @next/next/no-img-element -- çıkartma
        <img key={a.url} src={a.url} alt={a.name} title={a.name} data-sticker={a.name} className="h-40 w-40 object-contain" />
      ))}
      {imgs.length > 0 && (
        <div className={`grid max-w-[520px] gap-1 ${imgs.length === 1 ? "grid-cols-1 justify-items-start" : imgs.length === 2 || imgs.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}>
          {imgs.map((a) => (
            <button key={a.url} type="button" onClick={() => setOpen(a)} aria-label={`${a.name} resmini büyüt`} className="overflow-hidden rounded-xl border border-border bg-black/30">
              {/* eslint-disable-next-line @next/next/no-img-element -- kullanıcı eki */}
              <img src={a.url} alt={a.name} loading="lazy" data-attachment="image"
                width={a.w} height={a.h} style={imgs.length === 1 && a.w && a.h ? { aspectRatio: `${a.w}/${a.h}`, width: Math.min(a.w, 520) } : undefined}
                className={imgs.length === 1 ? "block h-auto max-h-[350px] w-auto max-w-full object-contain" : "aspect-square w-full object-cover"} />
            </button>
          ))}
        </div>
      )}
      {items.filter(isVideo).map((a) => (
        <video key={a.url} src={a.url} controls preload="metadata" data-attachment="video" className="max-h-[350px] max-w-[520px] rounded-xl border border-border bg-black" />
      ))}
      {items.filter(isAudio).map((a) => (
        <div key={a.url} className="w-full max-w-[420px] rounded-xl border border-border bg-surface-2/70 p-3" data-attachment="audio">
          <p className="mb-2 truncate text-sm font-medium">{a.name}</p>
          <audio src={a.url} controls className="w-full" />
        </div>
      ))}
      {items.filter((a) => !isImg(a) && !isVideo(a) && !isAudio(a) && !a.sticker).map((a) => (
        <a key={a.url} href={dl(a)} download={a.name} target="_blank" rel="noopener noreferrer" data-attachment="file"
          className="flex w-full max-w-[420px] items-center gap-3 rounded-xl border border-border bg-surface-2/70 p-3 hover:border-primary/50">
          <FileText size={30} className="shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-cyan">{a.name}</span>
            <span className="text-xs text-muted">{fmtSize(a.size)}</span>
          </span>
          <Download size={18} className="text-muted" />
        </a>
      ))}
      {open && <Lightbox a={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Lightbox({ a, onClose }: { a: Attachment; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label="Resim" onClick={onClose} className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-3 bg-black/85 p-6 backdrop-blur-sm">
        {/* eslint-disable-next-line @next/next/no-img-element -- büyük önizleme */}
        <img src={a.url} alt={a.name} onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-full rounded-lg object-contain shadow-2xl" />
        <div className="flex items-center gap-4 text-sm text-white/80" onClick={(e) => e.stopPropagation()}>
          <a href={dl(a)} download={a.name} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">Orijinali aç</a>
          <button onClick={onClose} aria-label="Kapat" className="rounded-full p-1 hover:bg-white/10"><X size={18} /></button>
        </div>
      </div>
    </Portal>
  );
}

/** Yazma kutusunun üstünde bekleyen ekler (yükleniyor / hazır), kaldırılabilir. */
export function PendingFiles({ items, onRemove }: { items: { key: string; file: File; att?: Attachment; progress: number; error?: string }[]; onRemove: (key: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="flex gap-2 overflow-x-auto border-b border-border p-3" data-pending-files={items.length}>
      {items.map((p) => (
        <div key={p.key} className="relative flex h-32 w-32 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-2/70">
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {p.file.type.startsWith("image/") ? <Thumb file={p.file} /> : <FileText size={36} className="text-primary" />}
          </div>
          <p className="truncate px-2 py-1 text-[11px]">{p.file.name}</p>
          {!p.att && !p.error && <div className="absolute inset-x-0 bottom-0 h-1 bg-black/40"><div className="h-full bg-primary transition-all" style={{ width: `${Math.max(5, p.progress)}%` }} /></div>}
          {p.error && <p className="absolute inset-x-0 top-0 bg-danger/90 px-1 text-[10px] text-white" role="alert">{p.error}</p>}
          <button type="button" onClick={() => onRemove(p.key)} aria-label={`${p.file.name} ekini kaldır`} className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-white hover:bg-danger"><X size={13} /></button>
        </div>
      ))}
    </div>
  );
}

function Thumb({ file }: { file: File }) {
  const [url] = useState(() => URL.createObjectURL(file));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  // eslint-disable-next-line @next/next/no-img-element -- yerel önizleme
  return <img src={url} alt="" className="h-full w-full object-cover" />;
}

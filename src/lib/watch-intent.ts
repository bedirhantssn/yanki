"use client";

/** Kanal listesindeki CANLI rozetinden "bu yayını izle" isteği: görüşme bileşeni dinler. */
let pending: string | null = null;
export function requestWatch(identity: string) {
  pending = identity;
  window.dispatchEvent(new CustomEvent("topx:watch", { detail: identity }));
}
/** Görüşme yeni açıldıysa (kanala katılırken) bekleyen isteği bir kez al. */
export function takePendingWatch(identity: string | null = null) {
  if (!pending || (identity && pending !== identity)) return null;
  const p = pending; pending = null; return p;
}

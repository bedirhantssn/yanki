"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getPrefs } from "@/lib/prefs";

type Home = {
  incoming: { id: string; name: string }[];
  dms: { id: string; unread?: boolean; user: { name: string } }[];
  calls: { dmId: string; name: string }[];
};

/** Kısa, yumuşak bir "dıt" sesi (dosya gerekmez). */
function ding() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(880, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4);
    setTimeout(() => void ctx.close(), 600);
  } catch { /* ses çalınamadı */ }
}

/**
 * Yeni DM, gelen arama ve arkadaşlık isteği için bildirim (Ayarlar → Bildirimler).
 * Sekme arka plandayken masaüstü bildirimi; ses açıksa kısa bir ses.
 */
export function Notifier() {
  const router = useRouter();
  const seen = useRef<{ dms: Set<string>; calls: Set<string>; reqs: Set<string> } | null>(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const r = await fetch("/api/home").catch(() => null);
      if (stop || !r?.ok) return;
      const d: Home = await r.json();
      const now = {
        dms: new Set(d.dms.filter((x) => x.unread).map((x) => x.id)),
        calls: new Set(d.calls.map((c) => c.dmId)),
        reqs: new Set(d.incoming.map((x) => x.id)),
      };
      const prev = seen.current;
      seen.current = now;
      if (!prev) return; // ilk turda eskiler için bildirme
      const p = getPrefs();
      const here = location.pathname;
      const events: { title: string; body: string; href: string }[] = [];
      for (const c of d.calls) if (!prev.calls.has(c.dmId)) events.push({ title: "Gelen arama", body: `${c.name} seni arıyor`, href: `/me/${c.dmId}` });
      for (const x of d.dms) if (x.unread && !prev.dms.has(x.id) && here !== `/me/${x.id}`) events.push({ title: x.user.name, body: "Yeni mesaj", href: `/me/${x.id}` });
      for (const x of d.incoming) if (!prev.reqs.has(x.id)) events.push({ title: "Arkadaşlık isteği", body: `${x.name} seni arkadaş olarak eklemek istiyor`, href: "/me" });
      if (!events.length) return;
      if (p.notifySound) ding();
      if (p.notify && document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const e of events.slice(0, 3)) {
          const n = new Notification(e.title, { body: e.body, icon: "/icon-192.png", tag: e.href });
          n.onclick = () => { window.focus(); router.push(e.href); n.close(); };
        }
      }
    };
    const t = setInterval(tick, 8000);
    const first = setTimeout(tick, 1500);
    return () => { stop = true; clearInterval(t); clearTimeout(first); };
  }, [router]);
  return null;
}

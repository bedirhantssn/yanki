"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Meeting, type Exit, type MeetingRoom } from "../meeting/meeting";
import { unregisterCall } from "@/lib/voice-store";

/** Bağlanılacak ses yeri: bir Evren ses kanalı ya da bir DM araması. */
export type VoiceTarget = {
  key: string;          // kanal ya da DM kimliği (aynı yere tekrar tıklayınca yeniden bağlanmasın)
  room: MeetingRoom;
  title: string;        // "Sohbet Odası" / "Ayşe"
  subtitle: string;     // "Kod Kulübü" / "Özel arama"
  href: string;         // "Ses bağlı" panelinden dönülecek sayfa
};

type Ctx = {
  voice: VoiceTarget | null;
  connected: boolean;
  join: (t: VoiceTarget) => void;
  leave: () => void;
};

const VoiceCtx = createContext<Ctx>({ voice: null, connected: false, join: () => {}, leave: () => {} });
export const useVoiceHost = () => useContext(VoiceCtx);

/**
 * Sesli görüşmenin evi. Uygulamanın tüm ekranlarını sarar; görüşme burada yaşadığı için
 * Evrenler, DM'ler ve arkadaşlar arasında gezinirken kopmaz.
 * Görüntü, bulunulan sayfada [data-voice-stage="<key>"] kutusu varsa onun üstüne yerleşir;
 * yoksa gizlenir (bağlantı sürer).
 */
export function VoiceHost({ children }: { children: React.ReactNode }) {
  const [voice, setVoice] = useState<VoiceTarget | null>(null);
  const [connected, setConnected] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const join = useCallback((t: VoiceTarget) => {
    setNotice(null);
    setVoice((cur) => {
      if (cur?.key === t.key) return cur;
      setConnected(false);
      return t;
    });
  }, []);
  const leave = useCallback(() => { setVoice(null); setConnected(false); unregisterCall(); }, []);
  const onExit = useCallback((reason: Exit) => {
    leave();
    if (reason === "kicked") setNotice("Ses kanalından çıkarıldın");
    else if (reason === "lost") setNotice("Ses bağlantısı koptu");
  }, [leave]);
  const onPhase = useCallback((at: "joining" | "call") => setConnected(at === "call"), []);

  const rect = useStageRect(voice?.key ?? null);

  return (
    <VoiceCtx.Provider value={{ voice, connected, join, leave }}>
      {children}
      {voice && (
        <div
          className="fixed z-20 overflow-hidden"
          style={rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : { left: 0, top: 0, width: 1, height: 1, visibility: "hidden" }}
          aria-hidden={!rect}
          data-voice-overlay
        >
          <Meeting key={voice.key} room={voice.room} onExit={onExit} onPhase={onPhase} />
        </div>
      )}
      {notice && (
        <div role="status" className="glass-card fixed left-1/2 top-4 z-[90] flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 text-sm">
          {notice}<button onClick={() => setNotice(null)} aria-label="Kapat" className="text-muted"><X size={14} /></button>
        </div>
      )}
    </VoiceCtx.Provider>
  );
}

/** Sayfadaki sahne kutusunun ekrandaki yeri (yoksa null). Boyut/konum değişince güncellenir. */
function useStageRect(key: string | null) {
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    if (!key) return;
    let last = "";
    let raf = 0;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-voice-stage="${CSS.escape(key)}"]`);
      const r = el?.getBoundingClientRect();
      const next = r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
      const sig = JSON.stringify(next);
      if (sig !== last) { last = sig; setRect(next); }
    };
    // Sayfa geçişleri, menüler ve pencere boyutu: ucuz bir ölçümü düzenli yap
    const loop = () => { measure(); raf = window.setTimeout(loop, 200) as unknown as number; };
    raf = window.setTimeout(loop, 0) as unknown as number;
    window.addEventListener("resize", measure);
    return () => { clearTimeout(raf); window.removeEventListener("resize", measure); };
  }, [key]);
  return key ? rect : null;
}

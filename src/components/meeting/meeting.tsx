"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { Join, LeaveReason } from "./call";
import { getVoice } from "@/lib/voice-store";

// Görüşme ekranı (WebRTC / LiveKit) yalnızca bir ses kanalına girilince yüklenir.
const Call = dynamic(() => import("./call").then((m) => m.Call));

/** isOwner: görüşmede moderatör (Evren sahibi ya da yetkili). Sahnede moderatör konuşmacı başlar. */
export type MeetingRoom = { code: string; name: string; kind: "meeting" | "stage"; isOwner: boolean; persistent: boolean };
export type Exit = LeaveReason;

/**
 * Bir ses kanalına / DM aramasına doğrudan bağlanır (Discord'daki gibi ön ekran yok):
 * cihazlar Ayarlar'daki seçim, mikrofon alt paneldeki susturmaya göre, kamera kapalı başlar.
 */
export function Meeting({ room, onExit, onPhase }: {
  room: MeetingRoom; onExit: (reason: Exit) => void; onPhase?: (at: "joining" | "call") => void;
}) {
  const listener = room.kind === "stage" && !room.isOwner;
  const [join, setJoin] = useState<Join | null>(null);
  const [error, setError] = useState<string | null>(null);

  const connect = useRef(async () => {
    setError(null);
    const res = await fetch(`/api/rooms/${room.code}/token`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Bağlanılamadı");
    const v = getVoice();
    setJoin({ ...data, mic: !listener && !v.selfMute && !v.deafened, cam: false });
  });
  // React geliştirme modundaki çift çalışmaya karşı bir kez
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    connect.current().catch((e) => setError(e instanceof Error ? e.message : "Bağlanılamadı"));
  }, []);
  useEffect(() => { onPhase?.(join ? "call" : "joining"); }, [join, onPhase]);

  if (join) return <div className="h-full"><Call room={room} join={join} onLeave={onExit} /></div>;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      {error ? (
        <>
          <AlertTriangle size={30} className="text-warning" />
          <p className="max-w-sm">{error}</p>
          <button onClick={() => connect.current().catch((e) => setError(e instanceof Error ? e.message : "Bağlanılamadı"))}
            className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Tekrar dene</button>
        </>
      ) : (
        <><Loader2 size={30} className="animate-spin text-primary" /><p className="text-muted">{room.name} kanalına bağlanılıyor…</p></>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioConstraints, getPrefs, videoConstraints } from "@/lib/prefs";

export type MediaError = "denied" | "notfound" | "inuse" | "unknown" | null;

/**
 * Tarayıcının kamera/mikrofonunu yönetir. Önizleme ekranı ve görüşme aynı akışı kullanır;
 * 3. adımda LiveKit bu akıştaki parçaları (track) yayınlayacak.
 */
export function useLocalMedia({ wantMic = true, wantCam = true, enabled = true } = {}) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(wantMic);
  const [camOn, setCamOn] = useState(wantCam);
  const [error, setError] = useState<MediaError>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState<string | undefined>();
  const [camId, setCamId] = useState<string | undefined>();
  const streamRef = useRef<MediaStream | null>(null);

  const stopAll = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Cihaz seçimi değişince akışı yeniden al
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!enabled) return; // sahnede dinleyici: kamera/mikrofon izni isteme
      if (!navigator.mediaDevices?.getUserMedia) { setError("unknown"); return; }
      try {
        const p = getPrefs();
        const s = await navigator.mediaDevices.getUserMedia({
          audio: micId ? { ...audioConstraints(p), deviceId: { exact: micId } } : audioConstraints(p),
          video: camId ? { ...videoConstraints(p), deviceId: { exact: camId } } : videoConstraints(p),
        });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stopAll();
        streamRef.current = s;
        setStream(s);
        setError(null);
        setDevices(await navigator.mediaDevices.enumerateDevices());
      } catch (e) {
        if (cancelled) return;
        const name = (e as DOMException).name;
        setError(name === "NotAllowedError" ? "denied" : name === "NotFoundError" ? "notfound" : name === "NotReadableError" ? "inuse" : "unknown");
        setMicOn(false);
        setCamOn(false);
      }
    })();
    return () => { cancelled = true; };
  }, [micId, camId, stopAll, enabled]);

  // Aç/kapa: parçayı durdurmadan devre dışı bırak (anında geri açılır)
  useEffect(() => { stream?.getAudioTracks().forEach((t) => (t.enabled = micOn)); }, [stream, micOn]);
  useEffect(() => { stream?.getVideoTracks().forEach((t) => (t.enabled = camOn)); }, [stream, camOn]);

  useEffect(() => stopAll, [stopAll]);

  return {
    stream, error, devices, micId, camId, setMicId, setCamId, stopAll,
    micOn, camOn,
    hasAudio: !!stream?.getAudioTracks().length,
    hasVideo: !!stream?.getVideoTracks().length,
    toggleMic: () => setMicOn((v) => !v),
    toggleCam: () => setCamOn((v) => !v),
    setMicOn, setCamOn,
  };
}

/** Mikrofon ses seviyesi (0–1). Konuşma halkası ve mikrofon testi için. */
export function useAudioLevel(stream: MediaStream | null, enabled: boolean) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!track || !enabled) return;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); ctx.close(); };
  }, [stream, enabled]);
  const active = enabled && !!stream?.getAudioTracks().length;
  return active ? level : 0;
}

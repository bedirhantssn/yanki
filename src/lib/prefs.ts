"use client";

import { useSyncExternalStore } from "react";

/**
 * Kullanıcının cihaz ve görünüm tercihleri (bu tarayıcıda saklanır).
 * voiceProfile: "isolation" → gürültü/yankı engelleme açık; "studio" → işlemesiz, ham mikrofon.
 */
export type Prefs = {
  micId?: string; speakerId?: string; camId?: string;
  voiceProfile: "isolation" | "studio";
  blur: boolean;
  theme: "dark" | "light";
  backdrop: "nebula" | "deep" | "aurora";
};

const KEY = "topx:prefs";
const DEFAULTS: Prefs = { voiceProfile: "isolation", blur: false, theme: "dark", backdrop: "nebula" };
const listeners = new Set<() => void>();
let cache: Prefs | null = null;

function read(): Prefs {
  if (cache) return cache;
  try { cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { cache = { ...DEFAULTS }; }
  return cache!;
}

export function getPrefs(): Prefs {
  return typeof window === "undefined" ? DEFAULTS : read();
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = { ...read(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  applyLook(cache);
  listeners.forEach((l) => l());
}

export function usePrefs() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    getPrefs,
    () => DEFAULTS,
  );
}

/** Tema ve arka planı sayfaya uygula. */
export function applyLook(p: Pick<Prefs, "theme" | "backdrop">) {
  document.documentElement.dataset.theme = p.theme;
  document.documentElement.dataset.backdrop = p.backdrop;
}

/** Mikrofon kısıtları (ses profiline göre). */
export function audioConstraints(p: Prefs, deviceId?: string): MediaTrackConstraints {
  const on = p.voiceProfile === "isolation";
  return {
    deviceId: (deviceId ?? p.micId) ? { ideal: deviceId ?? p.micId } : undefined,
    echoCancellation: on, noiseSuppression: on, autoGainControl: on,
  };
}

/** Tarayıcı kamera arka planını kendisi bulanıklaştırabiliyor mu? (Chrome'un bazı sürümleri/cihazları) */
export function blurSupported() {
  return typeof navigator !== "undefined" && !!(navigator.mediaDevices?.getSupportedConstraints?.() as Record<string, boolean> | undefined)?.backgroundBlur;
}

export function videoConstraints(p: Prefs, deviceId?: string): MediaTrackConstraints {
  const c: MediaTrackConstraints & { backgroundBlur?: boolean } = {
    deviceId: (deviceId ?? p.camId) ? { ideal: deviceId ?? p.camId } : undefined,
    width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 },
  };
  if (blurSupported()) c.backgroundBlur = p.blur;
  return c;
}


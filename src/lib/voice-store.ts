"use client";

import { useSyncExternalStore } from "react";

/**
 * Etkin sesli görüşmenin kontrolü. Görüşme bileşeni (P2P ya da LiveKit) kendini buraya kaydeder;
 * alt kullanıcı paneli ve "Ses bağlı" paneli, hangi sayfada olunursa olsun buradan kontrol eder.
 * selfMute/deafened görüşme dışında da tutulur (Discord'daki gibi: girmeden önce susturabilirsin).
 */
export type VoiceControls = {
  mic: boolean; cam: boolean; screen: boolean;
  toggleMic: () => void; toggleCam: () => void; toggleScreen: () => void; leave: () => void;
};

type State = {
  call: (VoiceControls & { since: number }) | null;
  selfMute: boolean;
  deafened: boolean;
};

let state: State = { call: null, selfMute: false, deafened: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit(); };

export function useVoice() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => state, () => state);
}
export const getVoice = () => state;

/** Görüşme bileşeni her durum değişikliğinde çağırır. */
export function registerCall(c: VoiceControls) {
  const since = state.call?.since ?? Date.now();
  // Görüşmedeki mikrofon düğmesiyle değişen durum alt panele de yansısın
  set({ call: { ...c, since }, selfMute: state.deafened ? state.selfMute : !c.mic });
}
export function unregisterCall() { set({ call: null }); }

/** Mikrofon düğmesi: görüşmedeyken mikrofonu, değilken "susturulmuş gir" tercihini değiştirir. */
export function toggleMute() {
  const c = state.call;
  if (state.deafened) { toggleDeafen(); return; } // sağırken mikrofon açılırsa sağırlık da kalkar
  if (c) { c.toggleMic(); set({ selfMute: c.mic }); } else set({ selfMute: !state.selfMute });
}

/** Sağırlaştır: kimseyi duyma ve mikrofonu da kapat; geri alınca mikrofon eski haline döner. */
let micBeforeDeafen = false;
export function toggleDeafen() {
  const c = state.call;
  if (!state.deafened) {
    micBeforeDeafen = c ? c.mic : !state.selfMute;
    if (c?.mic) c.toggleMic();
    set({ deafened: true, selfMute: true });
  } else {
    if (c && micBeforeDeafen && !c.mic) c.toggleMic();
    set({ deafened: false, selfMute: !micBeforeDeafen });
  }
}

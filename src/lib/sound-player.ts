"use client";

import type { SoundRef } from "./sounds";

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

function tone(c: AudioContext, out: AudioNode, t: number, freq: number, dur: number, type: OscillatorType = "sine", vol = 0.3, to?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function noise(c: AudioContext, out: AudioNode, t: number, dur: number, vol = 0.3, hp = 1000) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "highpass"; f.frequency.value = hp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t);
}

function builtin(id: string, volume: number) {
  const c = ac(); void c.resume();
  const out = c.createGain(); out.gain.value = volume; out.connect(c.destination);
  const t = c.currentTime + 0.02;
  switch (id) {
    case "b:ding": tone(c, out, t, 1318, 1.2, "sine", 0.35); tone(c, out, t, 2637, 0.6, "sine", 0.08); break;
    case "b:tada": [523, 659, 784].forEach((f, i) => tone(c, out, t + i * 0.09, f, 0.25, "triangle", 0.25)); tone(c, out, t + 0.3, 1046, 0.9, "triangle", 0.3); break;
    case "b:davul": tone(c, out, t, 150, 0.25, "sine", 0.6, 45); tone(c, out, t + 0.18, 150, 0.25, "sine", 0.6, 45); noise(c, out, t + 0.4, 0.7, 0.25, 5000); break;
    case "b:alkis": for (let i = 0; i < 26; i++) noise(c, out, t + i * 0.06 + Math.random() * 0.04, 0.09, 0.25 * (1 - i / 30), 1500); break;
    case "b:korna": [440, 443, 437].forEach((f) => tone(c, out, t, f, 1.1, "sawtooth", 0.12)); break;
    case "b:huzun": [392, 370, 349].forEach((f, i) => tone(c, out, t + i * 0.45, f, 0.42, "sawtooth", 0.15)); tone(c, out, t + 1.35, 330, 1.1, "sawtooth", 0.15, 300); break;
    case "b:zil": tone(c, out, t, 659, 0.6, "sine", 0.3); tone(c, out, t + 0.45, 523, 0.9, "sine", 0.3); break;
    case "b:uzay": tone(c, out, t, 200, 1.4, "sine", 0.25, 1600); tone(c, out, t + 0.1, 1600, 1.3, "triangle", 0.08, 200); break;
  }
}

/** Ses panosu sesini çal (sağırlaştırılmışsa çağıran çalmaz). */
export function playSound(s: SoundRef, volume = 0.8) {
  if (s.sound.startsWith("b:")) { builtin(s.sound, volume); return; }
  if (s.url && s.url.startsWith("/api/media/sound-")) {
    const a = new Audio(s.url); a.volume = Math.min(1, volume); void a.play().catch(() => {});
  }
}

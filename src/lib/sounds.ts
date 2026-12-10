/** Ses panosunun hazır sesleri (tarayıcıda Web Audio ile üretilir; dosya gerekmez). */
export const BUILTIN_SOUNDS = [
  { id: "b:ding", name: "Ding", emoji: "🔔" },
  { id: "b:tada", name: "Tada", emoji: "🎉" },
  { id: "b:davul", name: "Ba-dum-tss", emoji: "🥁" },
  { id: "b:alkis", name: "Alkış", emoji: "👏" },
  { id: "b:korna", name: "Korna", emoji: "📯" },
  { id: "b:huzun", name: "Hüzün", emoji: "🎺" },
  { id: "b:zil", name: "Kapı zili", emoji: "🚪" },
  { id: "b:uzay", name: "Uzay", emoji: "🛸" },
] as const;
export type SoundRef = { sound: string; url?: string | null; name: string; emoji?: string | null; by?: string };

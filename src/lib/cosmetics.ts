/** Profil süsleri — herkese ücretsiz. Görselleri globals.css'teki .deco-*, .fx-*, .ns-* sınıfları çizer. */
export const DECORATIONS = [
  { id: "nebula", label: "Nebula" },
  { id: "alev", label: "Alev" },
  { id: "yorunge", label: "Yörünge" },
  { id: "buz", label: "Buz" },
  { id: "neon", label: "Neon" },
  { id: "altin", label: "Altın" },
] as const;

export const EFFECTS = [
  { id: "cehennem", label: "Cehennem" },
  { id: "aura", label: "Mor aura" },
  { id: "simsek", label: "Şimşek" },
  { id: "galaksi", label: "Galaksi" },
  { id: "duman", label: "Duman" },
  { id: "alev", label: "Alevler" },
  { id: "yildiz", label: "Yıldız yağmuru" },
  { id: "kar", label: "Kar" },
  { id: "kalp", label: "Kalpler" },
  { id: "aurora", label: "Kuzey ışıkları" },
  { id: "kivilcim", label: "Kıvılcımlar" },
] as const;

export const NAME_STYLES = [
  { id: "kozmik", label: "Kozmik" },
  { id: "alev", label: "Alev" },
  { id: "okyanus", label: "Okyanus" },
  { id: "altin", label: "Altın" },
  { id: "neon", label: "Neon" },
  { id: "gokkusagi", label: "Gökkuşağı" },
] as const;

/** Kişinin kendi yüklediği çerçeve/efekt: değer, medya adresidir (/api/media/deco-u-…). */
export const customKey = (kind: "deco" | "effect", userId: string) => `${kind}-u-${userId}`;
export const isCustom = (v?: string | null): v is string => !!v && v.startsWith("/api/media/");

/** Profil teması: "#rrggbb,#rrggbb" (üst ve alt renk). */
export const THEME_RE = /^#[0-9a-fA-F]{6},#[0-9a-fA-F]{6}$/;
export const THEMES = ["#4c8dff,#9b5cff", "#ff3d00,#5a0b2a", "#22b8d6,#0b3d5a", "#e45cff,#2b0b4a", "#2bc48a,#0b3a2a", "#ffd54a,#5a3a0b", "#ff5a9a,#3a0b2a", "#c0c8ff,#1f2440"];

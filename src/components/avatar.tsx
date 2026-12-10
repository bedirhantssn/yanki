"use client";

import { createContext, useContext, useState } from "react";

// Kozmik palet: her renk bir yıldız/nebula tonu; beyaz harf hepsinde okunur.
const palette = [
  "linear-gradient(135deg,#4c8dff,#6a5cff)", "linear-gradient(135deg,#9b5cff,#c45cff)", "linear-gradient(135deg,#22b8d6,#4c8dff)",
  "linear-gradient(135deg,#e45cff,#9b5cff)", "linear-gradient(135deg,#2bc48a,#22b8d6)", "linear-gradient(135deg,#ff7aa8,#e45cff)",
  "linear-gradient(135deg,#6a5cff,#22b8d6)",
];

export const colorFor = (seed: string) =>
  palette[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];

export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toLocaleUpperCase("tr")).join("") || "?";

/**
 * Kullanıcı kimliği → profil resmi, etiket ve rol rengi. Evren/ana ekran bildiği kişileri buraya koyar;
 * böylece mesajlar, ses kanalı listesi ve görüşme kutucukları bunları ayrıca sormadan gösterir.
 */
export type PersonMeta = { image?: string | null; tag?: string | null; color?: string | null };
export const PeopleMeta = createContext<Map<string, PersonMeta>>(new Map());

export function Avatar({ name, seed, src, size = 36, className = "" }: { name: string; seed?: string; src?: string | null; size?: number; className?: string }) {
  const meta = useContext(PeopleMeta);
  const url = src ?? (seed ? meta.get(seed)?.image : undefined);
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- küçük, kendi sunucumuzdan; next/image gereksiz
      <img
        src={url} alt="" aria-hidden width={size} height={size} onError={() => setBroken(url)}
        className={`inline-block shrink-0 select-none rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{ width: size, height: size, background: colorFor(seed ?? name), fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}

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

export function Avatar({ name, seed, size = 36, className = "" }: { name: string; seed?: string; size?: number; className?: string }) {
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

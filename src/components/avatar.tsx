const palette = ["#4c8dff", "#9b5cff", "#3ddc97", "#ffb547", "#ff5a6e", "#22d3c5", "#f472b6"];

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

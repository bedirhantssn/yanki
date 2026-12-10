import type { CSSProperties } from "react";

/** Her Evren'e kimliğinden türeyen bir "gezegen" rengi (aynı Evren hep aynı renk). */
const planets = [
  ["#4c8dff", "#9b5cff"], ["#9b5cff", "#e45cff"], ["#22b8d6", "#4c8dff"], ["#e45cff", "#ff7aa8"],
  ["#2bc48a", "#22b8d6"], ["#6a5cff", "#22b8d6"], ["#ff9f5c", "#e45cff"],
];
export function planetStyle(id: string): CSSProperties {
  const [a, b] = planets[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % planets.length];
  return { background: `radial-gradient(circle at 30% 25%, rgb(255 255 255 / 0.45), transparent 45%), linear-gradient(135deg, ${a}, ${b})` };
}


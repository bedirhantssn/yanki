import { useId } from "react";

/**
 * TopXCosmun logosu: halkalı bir gezegen ve köşesinde parlayan bir yıldız.
 * Halka gezegenin önünden geçer (arka yarısı gezegenin arkasında kalır).
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4c8dff" />
          <stop offset=".6" stopColor="#9b5cff" />
          <stop offset="1" stopColor="#e45cff" />
        </linearGradient>
        <radialGradient id={`${id}-pl`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cfd8ff" />
        </radialGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id}-bg)`} />
      {/* Halka: tamamı soluk (gezegenin arkası), alt yarısı parlak (gezegenin önü) */}
      <g transform="rotate(-22 16 16)">
        <clipPath id={`${id}-front`}><rect x="0" y="16" width="32" height="16" /></clipPath>
        <ellipse cx="16" cy="16" rx="12.5" ry="4.2" stroke="#fff" strokeOpacity=".4" strokeWidth="1.6" fill="none" />
      </g>
      <circle cx="16" cy="16" r="6.4" fill={`url(#${id}-pl)`} />
      <g transform="rotate(-22 16 16)">
        <ellipse cx="16" cy="16" rx="12.5" ry="4.2" stroke="#fff" strokeWidth="1.8" fill="none" clipPath={`url(#${id}-front)`} />
      </g>
      {/* yıldız */}
      <path d="M25 4.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-lg font-bold tracking-tight">
        Top<span className="brand-text">X</span>Cosmun
      </span>
    </span>
  );
}

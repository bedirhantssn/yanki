/** Yankı logosu: ortada bir nokta, dışa yayılan iki ses dalgası (yankı). */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="yanki-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#yanki-g)" />
      <circle cx="11" cy="16" r="3" fill="#fff" />
      <path d="M16 10.5a7.5 7.5 0 0 1 0 11" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M20.5 7a12 12 0 0 1 0 18" stroke="#fff" strokeOpacity=".6" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="text-lg font-semibold tracking-tight">yankı</span>
    </span>
  );
}

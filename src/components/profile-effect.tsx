/** Profil kartının üstünde oynayan efekt (alev, kar, yıldız…). Parçacıkların yerleri sabittir (her açılışta aynı). */
const COUNT: Record<string, number> = { alev: 26, kivilcim: 22, kalp: 10, kar: 28, yildiz: 14, aurora: 0 };

export function ProfileEffect({ effect }: { effect?: string | null }) {
  if (!effect || !(effect in COUNT)) return null;
  const n = COUNT[effect];
  return (
    <div className={`fx fx-${effect}`} aria-hidden data-effect={effect}>
      {Array.from({ length: n }, (_, i) => {
        const r = (k: number) => ((i * 9301 + k * 49297) % 233280) / 233280; // sabit sözde rastgele
        const style = {
          left: `${Math.round(r(1) * 100)}%`,
          animationDelay: `${(r(2) * -6).toFixed(2)}s`,
          "--d": `${(3 + r(3) * 4).toFixed(2)}s`,
          "--s": `${Math.round(10 + r(4) * 16)}px`,
          "--x": `${Math.round((r(5) - 0.5) * 60)}px`,
          "--y": `${Math.round(r(6) * 90)}%`,
        } as React.CSSProperties;
        return <i key={i} style={style}>{effect === "kalp" ? "♥" : null}</i>;
      })}
    </div>
  );
}

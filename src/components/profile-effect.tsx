"use client";

import { useId } from "react";
import { isCustom } from "@/lib/cosmetics";
import { usePrefs } from "@/lib/prefs";

/**
 * Profil kartının üstünde oynayan efekt. Hazır efektler CSS parçacıkları ve SVG (türbülans ile gerçekçi alev/duman)
 * ile çizilir; kişinin kendi yüklediği efekt (GIF/APNG) kartın tamamını kaplar. Tıklamayı engellemez.
 */
const PARTICLES: Record<string, number> = { alev: 26, kivilcim: 22, kalp: 10, kar: 28, yildiz: 14, aurora: 0, cehennem: 18, aura: 0, simsek: 0, galaksi: 26, duman: 0 };

function Particles({ n, kind }: { n: number; kind: string }) {
  return Array.from({ length: n }, (_, i) => {
    const r = (k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }; // sabit sözde rastgele
    const style = {
      left: `${Math.round(r(1) * 100)}%`,
      animationDelay: `${(r(2) * -6).toFixed(2)}s`,
      "--d": `${(3 + r(3) * 4).toFixed(2)}s`,
      "--s": `${Math.round(10 + r(4) * 16)}px`,
      "--x": `${Math.round((r(5) - 0.5) * 60)}px`,
      "--y": `${Math.round(r(6) * 90)}%`,
    } as React.CSSProperties;
    return <i key={i} style={style}>{kind === "kalp" ? "♥" : null}</i>;
  });
}

/** Türbülansla dalgalanan şekiller: alev dilleri, duman, aura. */
function Turbulent({ id, freq, scale, dur, children, blur = 0, still }: { still?: boolean; id: string; freq: [string, string]; scale: number; dur: string; children: React.ReactNode; blur?: number }) {
  return (
    <svg className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency={freq[0]} numOctaves={3} seed={3} result="n">
            {!still && <animate attributeName="baseFrequency" dur={dur} values={`${freq[0]};${freq[1]};${freq[0]}`} repeatCount="indefinite" />}
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="n" scale={scale} xChannelSelector="R" yChannelSelector="G" />
          {blur > 0 && <feGaussianBlur stdDeviation={blur} />}
        </filter>
      </defs>
      <g filter={`url(#${id})`}>{children}</g>
    </svg>
  );
}

function Svg({ effect, uid, still }: { effect: string; uid: string; still: boolean }) {
  const g = (k: string) => `${uid}-${k}`;
  if (effect === "cehennem") {
    return (
      <>
        <svg className="absolute h-0 w-0" aria-hidden>
          <defs>
            <radialGradient id={g("f")} cx="50%" cy="100%" r="80%">
              <stop offset="0%" stopColor="#fff6c0" /><stop offset="18%" stopColor="#ffd040" /><stop offset="40%" stopColor="#ff6a00" />
              <stop offset="70%" stopColor="#c8102e" stopOpacity="0.8" /><stop offset="100%" stopColor="#5a0010" stopOpacity="0" />
            </radialGradient>
          </defs>
        </svg>
        <Turbulent still={still} id={g("t")} freq={["0.045 0.012", "0.06 0.018"]} scale={60} dur="1.6s">
          <ellipse cx="50%" cy="112%" rx="80%" ry="48%" fill={`url(#${g("f")})`} />
          <ellipse cx="0%" cy="80%" rx="16%" ry="55%" fill={`url(#${g("f")})`} />
          <ellipse cx="100%" cy="80%" rx="16%" ry="55%" fill={`url(#${g("f")})`} />
          <ellipse cx="25%" cy="100%" rx="14%" ry="30%" fill={`url(#${g("f")})`} />
          <ellipse cx="78%" cy="100%" rx="12%" ry="34%" fill={`url(#${g("f")})`} />
        </Turbulent>
        <div className="fx-heat" />
      </>
    );
  }
  if (effect === "aura") {
    return (
      <Turbulent still={still} id={g("t")} freq={["0.02", "0.035"]} scale={26} dur="5s" blur={3}>
        <rect x="3%" y="2%" width="94%" height="96%" rx="28" fill="none" stroke="#b46bff" strokeWidth="10" opacity="0.9" />
        <rect x="5%" y="4%" width="90%" height="92%" rx="24" fill="none" stroke="#e45cff" strokeWidth="4" opacity="0.8" />
      </Turbulent>
    );
  }
  if (effect === "duman") {
    return (
      <Turbulent still={still} id={g("t")} freq={["0.02 0.008", "0.03 0.012"]} scale={90} dur="8s" blur={6}>
        <ellipse cx="20%" cy="100%" rx="45%" ry="28%" fill="#8a7dff" opacity="0.45" />
        <ellipse cx="80%" cy="104%" rx="45%" ry="30%" fill="#4c8dff" opacity="0.4" />
        <ellipse cx="50%" cy="-4%" rx="60%" ry="16%" fill="#9b5cff" opacity="0.3" />
      </Turbulent>
    );
  }
  if (effect === "simsek") {
    const bolts = ["M30,0 L22,38 L34,40 L18,100", "M78,0 L86,30 L74,34 L90,72", "M55,0 L50,22 L60,25 L46,60"];
    return (
      <>
        <div className="fx-flash" />
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {bolts.map((d, i) => (
            <path key={i} d={d} className="fx-bolt" style={{ animationDelay: `${i * 1.3}s` }} fill="none" stroke="#e8f6ff" strokeWidth="0.9" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </>
    );
  }
  if (effect === "galaksi") return <div className="fx-galaxy" />;
  return null;
}

export function ProfileEffect({ effect }: { effect?: string | null }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const still = usePrefs().reduceMotion;
  if (isCustom(effect)) {
    return (
      <div className="fx" aria-hidden data-effect="custom">
        {/* eslint-disable-next-line @next/next/no-img-element -- kişinin kendi yüklediği hareketli efekt */}
        <img src={effect} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  if (!effect || !(effect in PARTICLES)) return null;
  return (
    <div className={`fx fx-${effect}`} aria-hidden data-effect={effect}>
      <Svg effect={effect} uid={uid} still={still} />
      <Particles n={PARTICLES[effect]} kind={effect} />
    </div>
  );
}

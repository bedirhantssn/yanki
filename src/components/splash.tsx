import { LogoMark } from "./logo";

/** Sayfa yüklenirken: sabit logo (animasyon yok). */
export function Splash() {
  return (
    <div className="flex h-full min-h-screen items-center justify-center">
      <LogoMark size={56} />
    </div>
  );
}

/**
 * Uygulama ekranları (DM'ler ↔ Evrenler) arasında geçerken: animasyonsuz iskelet.
 * Sol şerit ve kenar çubuğu yerinde durur, böylece geçiş zıplamaz/yanıp sönmez.
 */
export function AppSkeleton() {
  return (
    <div className="flex h-dvh overflow-hidden" aria-busy="true">
      <div className="hidden w-[72px] flex-col items-center gap-2 bg-black/30 py-3 md:flex">
        <LogoMark size={46} />
        <div className="my-1 h-px w-8 bg-border" />
      </div>
      <div className="glass-card hidden w-64 rounded-none border-y-0 border-l-0 md:block" />
      <div className="flex-1" />
    </div>
  );
}

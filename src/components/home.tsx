"use client";

import Link from "next/link";
import { Headphones, MessageSquare, MonitorUp, Orbit, Radio, ShieldCheck, Sparkles, UserPlus } from "lucide-react";
import { Logo, LogoMark } from "./logo";
import { Avatar } from "./avatar";
import { ThemeToggle } from "./user-menu";

/** Giriş yapmamış ziyaretçinin gördüğü tanıtım sayfası. (Giriş yapan doğrudan /me'ye gider.) */
export function Landing() {
  return (
    <div className="relative min-h-full overflow-x-clip">
      <header className="sticky top-0 z-40">
        <div className="mx-auto mt-3 flex max-w-6xl items-center justify-between rounded-full px-4 py-2 sm:px-5 glass-card">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/giris" className="rounded-full px-4 py-2 text-sm font-medium hover:bg-surface-2">Giriş yap</Link>
            <Link href="/kayit" className="hidden rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white sm:inline-block">Kayıt ol</Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-12 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <section>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">
            <Sparkles size={14} className="text-cyan" /> İndirme yok · Tarayıcıda çalışır · Ücretsiz
          </span>
          <h1 className="mt-5 text-[2.6rem] font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
            Topluluğunun evreni,{" "}
            <span className="brand-text">tek yerde.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted">
            Evrenini kur, yazı ve ses kanalları aç, arkadaşlarınla konuş, yayın aç. Hepsi tarayıcında, indirmeden.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/kayit" className="flex items-center justify-center gap-2 rounded-full brand-gradient glow px-7 py-3 font-semibold text-white transition hover:brightness-110">
              Hemen başla
            </Link>
            <Link href="/giris" className="flex items-center justify-center rounded-full border border-border bg-surface px-7 py-3 font-semibold hover:border-primary/50">
              Hesabım var
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <li className="flex items-center gap-2"><Headphones size={16} className="text-cyan" /> Ses ve görüntü</li>
            <li className="flex items-center gap-2"><MonitorUp size={16} className="text-primary" /> Ekran yayını</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-accent" /> Şifreli bağlantı</li>
          </ul>
        </section>

        <CosmosPreview />
      </main>

      <section className="relative mx-auto grid max-w-6xl gap-4 px-6 pb-16 sm:grid-cols-3">
        <Feature icon={<Orbit size={20} />} color="text-primary" title="Evrenler" desc="Topluluğun için kalıcı bir yer: yazı ve ses kanalları, roller ve yetkiler." />
        <Feature icon={<Radio size={20} />} color="text-nova" title="Ses kanalları ve yayın" desc="Tıkla ve konuş. Ekranını paylaş; yayın herkesin ekranında büyük görünsün." />
        <Feature icon={<UserPlus size={20} />} color="text-cyan" title="Arkadaşlar ve mesajlar" desc="Kullanıcı adıyla arkadaş ekle, özel mesajlaş, tek tıkla sesli ara." />
      </section>

      <footer className="relative mx-auto flex max-w-6xl items-center justify-between border-t border-border px-6 py-6 text-xs text-muted">
        <span className="flex items-center gap-2"><LogoMark size={18} /> © TopXCosmun</span>
        <Link href="/gizlilik" className="hover:text-text hover:underline">Gizlilik ve KVKK</Link>
      </footer>
    </div>
  );
}

function Feature({ icon, color, title, desc }: { icon: React.ReactNode; color: string; title: string; desc: string }) {
  return (
    <div className="glass-card group rounded-3xl p-5 transition hover:-translate-y-0.5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-3 ${color}`}>{icon}</span>
      <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
      <p className="mt-1 text-sm text-muted">{desc}</p>
    </div>
  );
}

/** Ana sayfadaki "evren": ortada gezegen, yörüngelerde dönen kişiler, yüzen cam kartlar. */
function CosmosPreview() {
  const inner = ["Deniz Kaya", "Ada Yılmaz", "Kaan Demir"];
  const outer = ["Selin Aydın", "Mert Can", "Elif Su", "Bora Tan"];
  return (
    <div aria-hidden className="relative mx-auto hidden aspect-square w-full max-w-[520px] lg:block">
      {/* Gezegen */}
      <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full brand-gradient shadow-[0_0_120px_30px_rgb(155_92_255/0.35)]">
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.55),transparent_55%)]" />
      </div>
      {/* İç yörünge */}
      <Ring size="62%" items={inner} slow={false} />
      {/* Dış yörünge */}
      <Ring size="96%" items={outer} slow />

      {/* Yüzen kartlar */}
      <div className="glass-card animate-float absolute -left-4 bottom-10 flex items-center gap-3 rounded-2xl px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-nova/15 text-nova"><MessageSquare size={18} /></span>
        <div className="text-sm"><div className="font-medium"># genel</div><div className="text-xs text-muted">Deniz: bu akşam kim oyunda? 🎮</div></div>
      </div>
      <div className="glass-card animate-float absolute -right-2 top-8 rounded-2xl px-4 py-3 [animation-delay:-3s]">
        <div className="flex -space-x-1.5">
          {inner.concat(outer.slice(0, 1)).map((n) => <span key={n} className="rounded-full ring-2 ring-[#11142a]"><Avatar name={n} size={30} /></span>)}
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-success" /> 🔊 Sohbet Odası · 4 kişi</div>
      </div>
    </div>
  );
}

function Ring({ size, items, slow }: { size: string; items: string[]; slow: boolean }) {
  return (
    <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`} style={{ width: size, height: size }}>
      <div className={`relative h-full w-full rounded-full border border-dashed border-border ${slow ? "animate-orbit-slow" : "animate-orbit"}`}>
        {items.map((n, i) => {
          const angle = (i / items.length) * 2 * Math.PI;
          // Sunucu ve tarayıcı aynı sayıyı yazsın (yoksa hidrasyon uyuşmazlığı)
          const pos = (v: number) => `${(50 + 50 * v).toFixed(2)}%`;
          return (
            <span key={n} className="absolute" style={{ left: pos(Math.cos(angle)), top: pos(Math.sin(angle)), transform: "translate(-50%, -50%)" }}>
              <span className={`block rounded-full p-0.5 brand-gradient ${slow ? "animate-counter-slow" : "animate-counter"} ${i === 0 && !slow ? "speaking" : ""}`}>
                <span className="block rounded-full bg-[var(--bg)] p-0.5"><Avatar name={n} size={slow ? 40 : 48} /></span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}


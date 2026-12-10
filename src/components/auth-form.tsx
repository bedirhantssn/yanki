"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Logo } from "./logo";
import { signIn, signUp } from "@/lib/auth-client";

type Mode = "login" | "register";

/** Girişten sonra dönülecek sayfa (?next=/abc-defg-hij). Yalnızca site içi yollar kabul edilir. */
function nextPath() {
  if (typeof window === "undefined") return "/";
  const n = new URLSearchParams(window.location.search).get("next") ?? "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}
/** Giriş ⇄ kayıt bağlantısında ?next= korunur. Sunucuda boş döner (hidrasyon uyumu için). */
function useNextQuery() {
  return useSyncExternalStore(
    () => () => {},
    () => {
      const n = new URLSearchParams(window.location.search).get("next");
      return n ? `?next=${encodeURIComponent(n)}` : "";
    },
    () => "",
  );
}

const errorText: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-posta veya şifre hatalı.",
  INVALID_USERNAME_OR_PASSWORD: "Kullanıcı adı veya şifre hatalı.",
  USER_ALREADY_EXISTS: "Bu e-posta ile zaten bir hesap var.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Bu e-posta ile zaten bir hesap var.",
  USERNAME_IS_ALREADY_TAKEN: "Bu kullanıcı adı alınmış.",
  USERNAME_TOO_SHORT: "Kullanıcı adı en az 3 karakter olmalı.",
  INVALID_USERNAME: "Kullanıcı adı yalnızca harf, rakam, _ ve . içerebilir.",
  PASSWORD_TOO_SHORT: "Şifre en az 8 karakter olmalı.",
  INVALID_EMAIL: "Geçerli bir e-posta girin.",
};

export function AuthForm({ mode, googleEnabled }: { mode: Mode; googleEnabled: boolean }) {
  const nextQuery = useNextQuery();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const f = new FormData(e.currentTarget);
    const id = String(f.get("id") ?? "").trim();
    const password = String(f.get("password") ?? "");

    const res =
      mode === "register"
        ? await signUp.email({
            email: String(f.get("email")).trim(),
            password,
            name: String(f.get("name")).trim(),
            username: String(f.get("username")).trim(),
          })
        : id.includes("@")
          ? await signIn.email({ email: id, password })
          : await signIn.username({ username: id, password });

    setLoading(false);
    if (res.error) {
      setError(errorText[res.error.code ?? ""] ?? res.error.message ?? "Bir hata oluştu.");
      return;
    }
    // Oturum değişti: tam yükleme (istemci önbelleğinde eski yönlendirme kalmasın)
    window.location.assign(nextPath());
  }

  return (
    <main className="relative flex min-h-full flex-col">
      <header className="px-6 py-5 sm:px-10"><Link href="/" aria-label="Ana sayfa"><Logo /></Link></header>
      <div className="flex flex-1 items-center justify-center px-4 pb-10">
        <div className="glass-card grid w-full max-w-4xl overflow-hidden rounded-[28px] md:grid-cols-[1.15fr_1fr]">
          <div className="p-7 sm:p-10">
            <h1 className="text-center text-2xl font-bold tracking-tight md:text-left">{mode === "login" ? "Tekrar hoş geldin!" : "Hesabını oluştur"}</h1>
            <p className="mt-1 text-center text-sm text-muted md:text-left">
              {mode === "login" ? "Seni yeniden görmek güzel. Evrenin seni bekliyor." : "Birkaç saniye içinde topluluğuna katıl."}
            </p>

            <form method="post" onSubmit={onSubmit} className="mt-7 space-y-4">
              {mode === "register" ? (
                <>
                  <Field name="name" label="Görünen ad" autoComplete="nickname" required />
                  <Field name="username" label="Kullanıcı adı (arkadaşların seni bununla ekler)" autoComplete="username" required pattern="[A-Za-z0-9_.]{3,32}" title="3-32 karakter: harf, rakam, _ ve ." />
                  <Field name="email" label="E-posta" type="email" autoComplete="email" required />
                </>
              ) : (
                <Field name="id" label="E-posta veya kullanıcı adı" autoComplete="username" required />
              )}
              <PasswordField label="Şifre" autoComplete={mode === "login" ? "current-password" : "new-password"} />
              {mode === "login" && (
                <div className="-mt-2"><Link href="/sifremi-unuttum" className="text-xs font-medium text-primary hover:underline">Şifreni mi unuttun?</Link></div>
              )}

              {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

              <button disabled={loading} className="glow flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-3 font-semibold text-white transition hover:brightness-110 disabled:opacity-60">
                {loading && <Loader2 size={16} className="animate-spin" />}
                {mode === "login" ? "Giriş yap" : "Kayıt ol"}
              </button>
            </form>

            {googleEnabled && (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-muted">
                  <span className="h-px flex-1 bg-border" /> veya <span className="h-px flex-1 bg-border" />
                </div>
                <button
                  type="button"
                  onClick={() => signIn.social({ provider: "google", callbackURL: nextPath() })}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface-2 py-2.5 font-medium hover:bg-surface-3"
                >
                  <GoogleIcon /> Google ile devam et
                </button>
              </>
            )}

            {mode === "register" && (
              <p className="mt-4 text-xs text-muted">
                Kayıt olarak <Link href="/gizlilik" className="text-primary hover:underline">Gizlilik ve KVKK Aydınlatma Metni</Link>&apos;ni okuduğunu kabul edersin.
              </p>
            )}
            <p className="mt-6 text-sm text-muted">
              {mode === "login" ? (
                <>Bir hesaba mı ihtiyacın var? <Link href={`/kayit${nextQuery}`} className="font-semibold text-primary hover:underline">Kayıt ol</Link></>
              ) : (
                <>Zaten hesabın var mı? <Link href={`/giris${nextQuery}`} className="font-semibold text-primary hover:underline">Giriş yap</Link></>
              )}
            </p>
          </div>

          {/* Sağ panel: dekoratif evren (telefonda gizli) */}
          <div aria-hidden className="relative hidden flex-col items-center justify-center gap-6 overflow-hidden border-l border-border bg-black/20 p-10 text-center md:flex">
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full brand-gradient opacity-25 blur-3xl" />
            <div className="relative h-52 w-52">
              <span className="absolute inset-0 animate-orbit-slow rounded-full border border-dashed border-border" />
              <span className="absolute inset-8 animate-orbit rounded-full border border-dashed border-border" />
              <span className="absolute inset-[4.5rem] rounded-full brand-gradient shadow-[0_0_80px_20px_rgb(155_92_255/0.35)]">
                <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.55),transparent_55%)]" />
              </span>
              <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 rounded-full bg-cyan shadow-[0_0_12px_#4fe3ff]" />
              <span className="absolute bottom-6 right-2 h-2.5 w-2.5 rounded-full bg-nova shadow-[0_0_12px_#e45cff]" />
            </div>
            <div className="relative">
              <h2 className="text-xl font-bold">{mode === "login" ? "Evrenine dön" : "Topluluğunu kur"}</h2>
              <p className="mt-2 max-w-60 text-sm text-muted">
                {mode === "login" ? "Kanalların, arkadaşların ve sesli sohbetlerin kaldığın yerde." : "Evrenler, ses kanalları, arkadaşlar ve özel mesajlar — tarayıcında, indirmeden."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Şifre alanı: göster/gizle düğmeli. */
function PasswordField({ label, autoComplete }: { label: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">{label} <span className="text-danger">*</span></span>
      <span className="flex items-center rounded-xl border border-border bg-surface-2/60 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
        <input name="password" type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={8} className="w-full bg-transparent px-3 py-2.5 outline-none" />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"} className="px-3 text-muted hover:text-text">
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">{label}{props.required && <span className="text-danger"> *</span>}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

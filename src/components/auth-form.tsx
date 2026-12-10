"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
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
    // Oturum değişti: istemci önbelleğinde eski yönlendirme kalmasın diye tam yükleme
    // Oturum değişti: tam yükleme (istemci önbelleğinde eski yönlendirme kalmasın)
    window.location.assign(nextPath());
  }

  return (
    <main className="relative flex min-h-full items-center justify-center overflow-hidden p-4">
      {/* Arka plan: mavi-mor ışıltı halkaları */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[640px] w-[640px] -translate-x-1/2 rounded-full brand-gradient opacity-20 blur-3xl" />

      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-surface/80 p-8 shadow-2xl backdrop-blur">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo />
          <h1 className="text-2xl font-bold">{mode === "login" ? "Tekrar hoş geldin" : "Hesap oluştur"}</h1>
          <p className="text-sm text-muted">
            {mode === "login" ? "Topluluğun seni bekliyor." : "Sesini duyurmaya birkaç saniye kaldı."}
          </p>
        </div>

        <form method="post" onSubmit={onSubmit} className="space-y-3">
          {mode === "register" ? (
            <>
              <Field name="name" label="Görünen ad" autoComplete="nickname" required />
              <Field name="username" label="Kullanıcı adı (arkadaşların seni bununla ekler)" autoComplete="username" required pattern="[A-Za-z0-9_.]{3,32}" title="3-32 karakter: harf, rakam, _ ve ." />
              <Field name="email" label="E-posta" type="email" autoComplete="email" required />
            </>
          ) : (
            <Field name="id" label="E-posta veya kullanıcı adı" autoComplete="username" required />
          )}
          <Field name="password" label="Şifre" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} />
          {mode === "login" && (
            <div className="-mt-1 text-right"><Link href="/sifremi-unuttum" className="text-xs text-primary hover:underline">Şifremi unuttum</Link></div>
          )}

          {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

          <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-2.5 font-semibold text-white transition hover:brightness-110 disabled:opacity-60">
            {loading && <Loader2 size={16} className="animate-spin" />}
            {mode === "login" ? "Giriş yap" : "Kayıt ol"}
          </button>
        </form>

        {googleEnabled && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-muted">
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
          <p className="mt-4 text-center text-xs text-muted">
            Kayıt olarak <Link href="/gizlilik" className="text-primary hover:underline">Gizlilik ve KVKK Aydınlatma Metni</Link>&apos;ni okuduğunu kabul edersin.
          </p>
        )}
        <p className="mt-6 text-center text-sm text-muted">
          {mode === "login" ? (
            <>Hesabın yok mu? <Link href={`/kayit${nextQuery}`} className="font-medium text-primary hover:underline">Kayıt ol</Link></>
          ) : (
            <>Zaten hesabın var mı? <Link href={`/giris${nextQuery}`} className="font-medium text-primary hover:underline">Giriş yap</Link></>
          )}
        </p>
      </div>
    </main>
  );
}

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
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

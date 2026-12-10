"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, MailCheck } from "lucide-react";
import { Logo } from "./logo";
import { Field } from "./auth-form";
import { authClient } from "@/lib/auth-client";

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-full items-center justify-center overflow-hidden p-4">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[640px] w-[640px] -translate-x-1/2 rounded-full brand-gradient opacity-20 blur-3xl" />
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-surface/80 p-8 shadow-2xl backdrop-blur">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Logo />
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

const SubmitBtn = ({ loading, children }: { loading: boolean; children: React.ReactNode }) => (
  <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-2.5 font-semibold text-white hover:brightness-110 disabled:opacity-60">
    {loading && <Loader2 size={16} className="animate-spin" />} {children}
  </button>
);

export function ForgotPasswordForm({ mailEnabled }: { mailEnabled: boolean }) {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  if (!mailEnabled) {
    // E-posta servisi kurulmadıysa bağlantı gönderilemez; kullanıcıyı boşuna bekletme
    return (
      <Card title="Şifremi unuttum" subtitle="E-posta gönderimi bu sitede henüz açılmadı, bu yüzden sıfırlama bağlantısı gönderemiyoruz.">
        <p className="text-center text-sm text-muted">Şifreni hatırlamıyorsan site yöneticisine yaz. Hesap açmadan da misafir olarak görüşmelere katılabilirsin.</p>
        <p className="mt-6 text-center text-sm"><Link href="/giris" className="text-primary hover:underline">Girişe dön</Link></p>
      </Card>
    );
  }
  if (sent) {
    return (
      <Card title="E-postanı kontrol et" subtitle="Bu adrese kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderdik. Bağlantı 1 saat geçerli.">
        <div className="flex justify-center text-success"><MailCheck size={40} /></div>
        <p className="mt-6 text-center text-sm"><Link href="/giris" className="text-primary hover:underline">Girişe dön</Link></p>
      </Card>
    );
  }
  return (
    <Card title="Şifremi unuttum" subtitle="Hesabının e-posta adresini yaz, sana yeni şifre bağlantısı gönderelim.">
      <form
        method="post"
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          const email = String(new FormData(e.currentTarget).get("email")).trim();
          // Hesap var mı yok mu belli etmemek için sonuç ne olursa olsun aynı mesajı gösteriyoruz
          await authClient.requestPasswordReset({ email, redirectTo: "/sifre-sifirla" }).catch(() => null);
          setLoading(false);
          setSent(true);
        }}
      >
        <Field name="email" label="E-posta" type="email" autoComplete="email" required />
        <SubmitBtn loading={loading}>Bağlantı gönder</SubmitBtn>
      </form>
      <p className="mt-6 text-center text-sm text-muted"><Link href="/giris" className="text-primary hover:underline">Girişe dön</Link></p>
    </Card>
  );
}

const useQuery = (key: string) =>
  useSyncExternalStore(() => () => {}, () => new URLSearchParams(window.location.search).get(key), () => null);

export function ResetPasswordForm() {
  const token = useQuery("token");
  const linkError = useQuery("error");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Card title="Şifren değişti" subtitle="Güvenliğin için diğer cihazlardaki oturumların kapatıldı.">
        <div className="flex justify-center text-success"><CheckCircle2 size={40} /></div>
        <Link href="/giris" className="mt-6 block rounded-xl brand-gradient py-2.5 text-center font-semibold text-white">Giriş yap</Link>
      </Card>
    );
  }
  if (linkError || (!token && typeof window !== "undefined")) {
    return (
      <Card title="Bağlantı geçersiz" subtitle="Bu şifre sıfırlama bağlantısının süresi dolmuş ya da daha önce kullanılmış.">
        <Link href="/sifremi-unuttum" className="block rounded-xl brand-gradient py-2.5 text-center font-semibold text-white">Yeni bağlantı iste</Link>
      </Card>
    );
  }
  return (
    <Card title="Yeni şifre belirle" subtitle="En az 8 karakter.">
      <form
        method="post"
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const pw = String(f.get("password")), pw2 = String(f.get("password2"));
          if (pw !== pw2) { setError("Şifreler aynı değil."); return; }
          setLoading(true);
          setError(null);
          const res = await authClient.resetPassword({ newPassword: pw, token: token ?? "" });
          setLoading(false);
          if (res.error) setError(res.error.code === "INVALID_TOKEN" ? "Bağlantının süresi dolmuş. Yeni bağlantı iste." : res.error.message ?? "Şifre değiştirilemedi.");
          else setDone(true);
        }}
      >
        <Field name="password" label="Yeni şifre" type="password" autoComplete="new-password" required minLength={8} />
        <Field name="password2" label="Yeni şifre (tekrar)" type="password" autoComplete="new-password" required minLength={8} />
        {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <SubmitBtn loading={loading}>Şifreyi değiştir</SubmitBtn>
      </form>
    </Card>
  );
}

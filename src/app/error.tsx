"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Logo } from "@/components/logo";

/** Bir sayfa çizilirken hata olursa (ör. veritabanına ulaşılamadı) gösterilen Türkçe ekran. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-warning/15 text-warning"><AlertTriangle size={30} /></span>
      <h1 className="text-3xl font-bold">Bir şeyler ters gitti</h1>
      <p className="max-w-md text-muted">Sayfa yüklenirken bir sorun oluştu. Genelde birkaç saniye sonra tekrar denemek yeter.</p>
      <div className="flex gap-3">
        <button onClick={() => retry()} className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white hover:brightness-110">Tekrar dene</button>
        <Link href="/" className="rounded-full border border-border px-6 py-2.5 font-medium hover:bg-surface-2">Ana sayfa</Link>
      </div>
      {digest && <p className="font-mono text-xs text-muted">Hata kodu: {digest}</p>}
    </div>
  );
}

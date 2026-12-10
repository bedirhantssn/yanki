"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

export function JoinSpaceButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true); setError(null);
          const r = await fetch(`/api/invite/${code}`, { method: "POST" });
          const d = await r.json().catch(() => ({}));
          if (r.ok) { router.push(`/e/${d.id}`); router.refresh(); }
          else { setBusy(false); setError(d.error ?? "Katılınamadı"); }
        }}
        className="flex w-full items-center justify-center gap-2 rounded-full brand-gradient glow py-3 font-semibold text-white disabled:opacity-60"
      >
        {busy && <Loader2 size={18} className="animate-spin" />} Evren&apos;e katıl
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </>
  );
}

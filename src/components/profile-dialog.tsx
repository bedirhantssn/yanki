"use client";

import { useState } from "react";
import { X, Loader2, MailWarning, MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export type Me = { id: string; name: string; username: string | null; email: string; image: string | null; emailVerified?: boolean };

export function ProfileDialog({ me, onClose, onSaved }: { me: Me; onClose: () => void; onSaved: (m: Me) => void }) {
  const [name, setName] = useState(me.name);
  const [username, setUsername] = useState(me.username ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifySent, setVerifySent] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await authClient.updateUser({ name: name.trim(), username: username.trim() || undefined });
    setSaving(false);
    if (res.error) {
      setError(res.error.code === "USERNAME_IS_ALREADY_TAKEN" ? "Bu kullanıcı adı alınmış." : res.error.message ?? "Kaydedilemedi.");
      return;
    }
    onSaved({ ...me, name: name.trim(), username: username.trim() || null });
    onClose();
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Profil" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-surface shadow-2xl">
        <div className="h-24 brand-gradient" />
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold">Profil</h2>
              <p className="text-sm text-muted">{me.email}</p>
              {me.emailVerified === false && (
                verifySent ? (
                  <p className="mt-1 flex items-center gap-1 text-xs text-success"><MailCheck size={12} /> Doğrulama e-postası gönderildi</p>
                ) : (
                  <button type="button" onClick={async () => { await authClient.sendVerificationEmail({ email: me.email, callbackURL: "/" }); setVerifySent(true); }}
                    className="mt-1 flex items-center gap-1 text-xs text-warning hover:underline">
                    <MailWarning size={12} /> E-posta doğrulanmadı · doğrulama e-postası gönder
                  </button>
                )
              )}
            </div>
            <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-text"><X size={18} /></button>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Görünen ad</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} className="w-full rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Kullanıcı adı</span>
            <div className="flex items-center rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
              <span className="text-muted">@</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} pattern="[A-Za-z0-9_.]{3,32}" title="3-32 karakter: harf, rakam, _ ve ." className="w-full bg-transparent px-1 py-2.5 outline-none" />
            </div>
          </label>
          {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-surface-2">Vazgeç</button>
            <button disabled={saving} className="flex items-center gap-2 rounded-xl brand-gradient px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60">
              {saving && <Loader2 size={14} className="animate-spin" />} Kaydet
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

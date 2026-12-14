"use client";

import { useEffect, useState } from "react";
import { ProfileModal } from "./profile-card";

/** Her yerden profil aç: kimlik ya da "@kullanıcıadı". */
export function openProfile(idOrUsername: string) {
  if (!idOrUsername || idOrUsername.startsWith("guest_")) return;
  window.dispatchEvent(new CustomEvent("topx:profile", { detail: idOrUsername }));
}

/** Uygulama genelinde tek profil penceresi (app düzeninde bir kez). */
export function ProfileHost() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setId((e as CustomEvent<string>).detail);
    window.addEventListener("topx:profile", on);
    return () => window.removeEventListener("topx:profile", on);
  }, []);
  return id ? <ProfileModal key={id} userId={id} onClose={() => setId(null)} /> : null;
}

/** Tıklanınca profil açan sarmalayıcı (iç içe düğme olmasın diye span). */
export function ProfileTrigger({ id, children, className = "" }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <span role="button" tabIndex={0} aria-label="Profili aç" className={`cursor-pointer ${className}`} data-profile-trigger={id}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); openProfile(id); }}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); openProfile(id); } }}>
      {children}
    </span>
  );
}

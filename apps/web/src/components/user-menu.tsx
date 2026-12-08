"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogOut, Moon, Sun, UserRound } from "lucide-react";
import { Avatar } from "./avatar";
import { ProfileDialog, type Me } from "./profile-dialog";
import { signOut } from "@/lib/auth-client";

export function ThemeToggle() {
  const [light, setLight] = useState(false);
  return (
    <button
      onClick={() => {
        const next = !light;
        setLight(next);
        document.documentElement.dataset.theme = next ? "light" : "dark";
      }}
      title={light ? "Koyu tema" : "Açık tema"}
      aria-label="Temayı değiştir"
      className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
    >
      {light ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
}

export function UserMenu({ me: initial, next = "/" }: { me: Me | null; next?: string }) {
  const [me, setMe] = useState(initial);
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!me) {
    return (
      <Link href={`/giris?next=${encodeURIComponent(next)}`} className="rounded-full brand-gradient px-5 py-2 text-sm font-semibold text-white hover:brightness-110">
        Giriş yap
      </Link>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Hesap menüsü" aria-expanded={open} className="rounded-full ring-primary/50 hover:ring-4">
        <Avatar name={me.name} seed={me.id} size={38} />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
          <div className="flex items-center gap-3 border-b border-border p-4">
            <Avatar name={me.name} seed={me.id} size={40} />
            <div className="min-w-0">
              <div className="truncate font-medium">{me.name}</div>
              <div className="truncate text-xs text-muted">{me.username ? `@${me.username}` : me.email}</div>
            </div>
          </div>
          <MenuItem onClick={() => { setOpen(false); setProfile(true); }}><UserRound size={16} /> Profil</MenuItem>
          <MenuItem
            onClick={async () => {
              await signOut();
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- oturum değişti, tam yükleme
              window.location.assign("/");
            }}
            danger
          >
            <LogOut size={16} /> Çıkış yap
          </MenuItem>
        </div>
      )}
      {profile && <ProfileDialog me={me} onClose={() => setProfile(false)} onSaved={setMe} />}
    </div>
  );
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-2 ${danger ? "text-danger" : ""}`}>
      {children}
    </button>
  );
}

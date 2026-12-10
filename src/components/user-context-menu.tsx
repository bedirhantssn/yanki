"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, Check, Clock, MessageSquare, UserMinus, UserPlus, UserRound, UserX } from "lucide-react";
import { Portal } from "./portal";
import { ProfileModal } from "./profile-card";

type Open = (e: React.MouseEvent, userId: string, name: string) => void;
const Ctx = createContext<Open>(() => {});

/** Bir kişiye sağ tıklayınca menü açan işlev (UserMenuProvider içindeyken). */
export const useUserMenu = () => useContext(Ctx);

type Rel = "self" | "friend" | "incoming" | "outgoing" | "none";
type MenuState = { x: number; y: number; id: string; name: string; rel: Rel | null; username: string | null };

/**
 * Sağ tık menüsü (Discord'daki gibi): Profil, Mesaj gönder, Arkadaş ekle / kabul et / çıkar,
 * kullanıcı adını kopyala; Evren'de yetkin varsa "Evren'den at".
 */
export function UserMenuProvider({ children, meId, space }: {
  children: React.ReactNode; meId: string;
  space?: { id: string; ownerId: string; canKick: boolean; onKicked: () => void };
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const open = useCallback<Open>((e, userId, name) => {
    e.preventDefault();
    // Menü ekrandan taşmasın
    const x = Math.min(e.clientX, window.innerWidth - 240);
    const y = Math.min(e.clientY, window.innerHeight - 300);
    setNote(null);
    setMenu({ x, y, id: userId, name, rel: userId === meId ? "self" : null, username: null });
    if (userId !== meId) {
      fetch(`/api/users/${userId}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
        setMenu((m) => (m && m.id === userId ? { ...m, rel: d?.relation ?? "none", username: d?.username ?? null } : m));
      }).catch(() => {});
    }
  }, [meId]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(null); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", () => setMenu(null), { once: true });
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", key); };
  }, [menu]);

  const post = async (url: string, method: string, body?: unknown) => {
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  };

  const m = menu;
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-3 disabled:opacity-50";
  return (
    <Ctx.Provider value={open}>
      {children}
      {m && (
        <Portal>
          <div ref={ref} role="menu" aria-label={`${m.name} menüsü`} className="glass-card fixed z-[95] w-56 rounded-xl p-1.5" style={{ left: m.x, top: m.y }}>
            <div className="truncate px-3 pb-1.5 pt-1 text-xs font-semibold text-muted">{m.name}</div>
            <button role="menuitem" className={item} onClick={() => { setProfile(m.id); setMenu(null); }}><UserRound size={16} /> Profil</button>
            {m.rel !== "self" && (
              <>
                <button role="menuitem" className={item} onClick={async () => {
                  const r = await post("/api/dms", "POST", { userId: m.id });
                  setMenu(null);
                  if (r.ok) router.push(`/me/${r.d.id}`); else setNote(r.d.error ?? "Açılamadı");
                }}><MessageSquare size={16} /> Mesaj gönder</button>
                <div className="my-1 h-px bg-border" />
                {m.rel === null && <div className="px-3 py-2 text-xs text-muted">…</div>}
                {m.rel === "none" && (
                  <button role="menuitem" className={`${item} text-success`} onClick={async () => {
                    const r = await post("/api/friends", "POST", { userId: m.id });
                    if (r.ok) setMenu({ ...m, rel: r.d.accepted ? "friend" : "outgoing" }); else setNote(r.d.error ?? "Gönderilemedi");
                  }}><UserPlus size={16} /> Arkadaş ekle</button>
                )}
                {m.rel === "incoming" && (
                  <button role="menuitem" className={`${item} text-success`} onClick={async () => {
                    const r = await post(`/api/friends/${m.id}`, "POST");
                    if (r.ok) setMenu({ ...m, rel: "friend" });
                  }}><Check size={16} /> İsteği kabul et</button>
                )}
                {m.rel === "outgoing" && <div className={`${item} cursor-default text-muted hover:bg-transparent`}><Clock size={16} /> İstek gönderildi</div>}
                {m.rel === "friend" && (
                  <button role="menuitem" className={`${item} text-danger`} onClick={async () => {
                    if (!confirm(`${m.name} arkadaşlarından çıkarılsın mı?`)) return;
                    const r = await post(`/api/friends/${m.id}`, "DELETE");
                    if (r.ok) setMenu({ ...m, rel: "none" });
                  }}><UserMinus size={16} /> Arkadaşlıktan çıkar</button>
                )}
                {m.username && (
                  <button role="menuitem" className={item} onClick={async () => { await navigator.clipboard.writeText(m.username!); setMenu(null); }}>
                    <AtSign size={16} /> Kullanıcı adını kopyala
                  </button>
                )}
                {space?.canKick && m.id !== space.ownerId && (
                  <>
                    <div className="my-1 h-px bg-border" />
                    <button role="menuitem" className={`${item} text-danger`} onClick={async () => {
                      if (!confirm(`${m.name} Evren'den atılsın mı?`)) return;
                      const r = await post(`/api/spaces/${space.id}/members/${m.id}`, "DELETE");
                      setMenu(null);
                      if (r.ok) space.onKicked(); else setNote(r.d.error ?? "Atılamadı");
                    }}><UserX size={16} /> Evren&apos;den at</button>
                  </>
                )}
              </>
            )}
          </div>
        </Portal>
      )}
      {note && (
        <Portal>
          <div role="alert" className="glass-card fixed left-1/2 top-4 z-[95] -translate-x-1/2 rounded-full px-4 py-2 text-sm" onClick={() => setNote(null)}>{note}</div>
        </Portal>
      )}
      {profile && <ProfileModal userId={profile} onClose={() => setProfile(null)} />}
    </Ctx.Provider>
  );
}

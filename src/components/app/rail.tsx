"use client";

import Link from "next/link";
import { Compass, Plus } from "lucide-react";
import { LogoMark } from "../logo";
import { SpaceIcon } from "./space-icon";

export type SpaceSummary = { id: string; name: string; ownerId: string; iconImage?: string | null; bannerImage?: string | null };

/** En soldaki şerit: ana ekran (arkadaşlar ve DM'ler), Evrenler, Evren oluştur, davetle katıl. */
export function Rail({ spaces, activeId, unread = [], onCreate, onJoin }: { spaces: SpaceSummary[]; activeId: string | null; unread?: string[]; onCreate: () => void; onJoin: () => void }) {
  return (
    <div className="flex w-[72px] flex-col items-center gap-2 overflow-y-auto bg-black/30 py-3" aria-label="Evrenler">
      <Link href="/me" title="Arkadaşlar ve mesajlar" aria-label="Arkadaşlar ve mesajlar" aria-current={activeId === null ? "page" : undefined} className="group relative flex items-center">
        <span className={`absolute -left-3 w-1 rounded-r-full bg-text transition-all ${activeId === null ? "h-9" : "h-0 group-hover:h-4"}`} />
        <span className="transition hover:scale-105"><LogoMark size={46} /></span>
      </Link>
      <div className="my-1 h-px w-8 bg-border" />
      {spaces.map((s) => {
        const active = s.id === activeId;
        return (
          <Link key={s.id} href={`/e/${s.id}`} title={s.name} aria-label={s.name} aria-current={active ? "page" : undefined} className="group relative flex items-center">
            <span className={`absolute -left-3 w-1 rounded-r-full bg-text transition-all ${active ? "h-9" : unread.includes(s.id) ? "h-2" : "h-0 group-hover:h-4"}`} data-unread={unread.includes(s.id) && !active ? "true" : undefined} />
            <SpaceIcon id={s.id} name={s.name} icon={s.iconImage} size={48}
              className={`overflow-hidden transition-all ${active ? "rounded-2xl" : "rounded-[24px] group-hover:rounded-2xl"}`} />
          </Link>
        );
      })}
      <button onClick={onCreate} title="Evren oluştur" aria-label="Evren oluştur" className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-surface-2 text-success transition-all hover:rounded-2xl hover:bg-success hover:text-white">
        <Plus size={22} />
      </button>
      <button onClick={onJoin} title="Davetle katıl" aria-label="Davetle katıl" className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-surface-2 text-cyan transition-all hover:rounded-2xl hover:bg-cyan hover:text-black">
        <Compass size={22} />
      </button>
    </div>
  );
}


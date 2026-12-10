"use client";

import { useContext } from "react";
import { PeopleMeta } from "./avatar";

/** Adın yanındaki etiket ("FQAN" gibi). */
export function TagBadge({ tag }: { tag?: string | null }) {
  if (!tag) return null;
  return (
    <span className="ml-1.5 inline-flex shrink-0 items-center rounded-md border border-border bg-surface-3 px-1.5 py-px align-middle text-[10px] font-bold uppercase tracking-wider text-text" data-tag={tag}>
      ✦ {tag}
    </span>
  );
}

/** Ad + etiket; rol rengi varsa ad o renkte. Bilgiler PeopleMeta'dan (ya da açıkça verilir). */
export function Name({ id, name, tag, color, className = "" }: { id?: string; name: string; tag?: string | null; color?: string | null; className?: string }) {
  const meta = useContext(PeopleMeta).get(id ?? "");
  const c = color ?? meta?.color ?? undefined;
  return (
    <span className={`inline-flex min-w-0 items-center ${className}`}>
      <span className="truncate" style={c ? { color: c } : undefined}>{name}</span>
      <TagBadge tag={tag ?? meta?.tag} />
    </span>
  );
}

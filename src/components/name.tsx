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
export function Name({ id, name, tag, color, nameStyle, className = "" }: { id?: string; name: string; tag?: string | null; color?: string | null; nameStyle?: string | null; className?: string }) {
  const meta = useContext(PeopleMeta).get(id ?? "");
  const c = color ?? meta?.color ?? undefined;
  const ns = nameStyle === undefined ? meta?.nameStyle : nameStyle;
  return (
    <span className={`inline-flex min-w-0 items-center ${className}`}>
      <span className={`truncate ${ns ? `ns ns-${ns}` : ""}`} style={c && !ns ? { color: c } : undefined} data-name-style={ns ?? undefined} title={meta?.nick ? name : undefined}>{meta?.nick || name}</span>
      <TagBadge tag={tag ?? meta?.tag} />
    </span>
  );
}

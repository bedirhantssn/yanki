import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { ACTIVITY_TYPES, type Activity } from "@/lib/activity";
import { DECORATIONS, EFFECTS, NAME_STYLES, THEME_RE, customKey } from "@/lib/cosmetics";

const STATUSES = new Set(["online", "idle", "dnd", "invisible"]);

/** Kendi profilim: biyografi, afiş rengi, durum, özel durum. (Ad ve kullanıcı adı Better Auth üzerinden.) */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const [u] = await db.select({ status: schema.user.status, customStatus: schema.user.customStatus, bio: schema.user.bio, bannerColor: schema.user.bannerColor, tag: schema.user.tag })
    .from(schema.user).where(eq(schema.user.id, session.user.id)).limit(1);
  return NextResponse.json(u);
}

export async function PATCH(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const b = await readJson<{ status: string; customStatus: string | null; bio: string | null; bannerColor: string | null; tag: string | null; deco: string | null; effect: string | null; nameStyle: string | null; theme: string | null; activity: { type: string; name: string; details?: string | null } | null }>(req);
  const set: Partial<typeof schema.user.$inferInsert> = {};
  if (b.status !== undefined) {
    if (typeof b.status !== "string" || !STATUSES.has(b.status)) return NextResponse.json({ error: "Geçersiz durum" }, { status: 400 });
    set.status = b.status;
  }
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
  if (b.customStatus !== undefined) set.customStatus = text(b.customStatus, 80);
  if (b.bio !== undefined) set.bio = text(b.bio, 300);
  if (b.bannerColor !== undefined) {
    if (b.bannerColor !== null && !/^#[0-9a-fA-F]{6}$/.test(String(b.bannerColor))) return NextResponse.json({ error: "Geçersiz renk" }, { status: 400 });
    set.bannerColor = b.bannerColor;
  }
  if (b.tag !== undefined) {
    // Etiket: 2–6 harf/rakam, büyük harfe çevrilir ("fqan" → "FQAN"); boş bırakılırsa kaldırılır
    const t = typeof b.tag === "string" ? b.tag.trim().toLocaleUpperCase("tr") : "";
    if (t && !/^[\p{L}\p{N}]{2,6}$/u.test(t)) return NextResponse.json({ error: "Etiket 2–6 harf ya da rakam olmalı" }, { status: 400 });
    set.tag = t || null;
  }
  // Profil süsleri: herkese açık, yalnızca listedeki kimlikler kabul edilir
  // Kendi yüklediği çerçeve/efekt: yalnızca kendi medya adresi (/api/media/deco-u-<ben>?v=…)
  const own = (v: unknown, kind: "deco" | "effect") => typeof v === "string" && new RegExp(`^/api/media/${customKey(kind, session.user.id)}\\?v=\\d+$`).test(v);
  const pick = (v: unknown, list: readonly { id: string }[], kind?: "deco" | "effect") =>
    v === null || v === "" ? null : list.some((x) => x.id === v) || (kind && own(v, kind)) ? (v as string) : undefined;
  for (const [key, col, list, kind] of [["deco", "avatarDecoration", DECORATIONS, "deco"], ["effect", "profileEffect", EFFECTS, "effect"], ["nameStyle", "nameStyle", NAME_STYLES, undefined]] as const) {
    if (b[key] === undefined) continue;
    const v = pick(b[key], list, kind);
    if (v === undefined) return NextResponse.json({ error: "Geçersiz süs" }, { status: 400 });
    set[col] = v;
  }
  if (b.activity !== undefined) {
    if (b.activity === null) set.activity = null;
    else {
      const a = b.activity;
      const name = typeof a?.name === "string" ? a.name.trim().slice(0, 64) : "";
      if (!a || !ACTIVITY_TYPES.some((t) => t.id === a.type) || !name) return NextResponse.json({ error: "Etkinlik adı gerekli" }, { status: 400 });
      set.activity = { type: a.type as Activity["type"], name, details: typeof a.details === "string" ? a.details.trim().slice(0, 64) || null : null, since: Date.now() };
    }
  }
  if (b.theme !== undefined) {
    if (b.theme !== null && !THEME_RE.test(String(b.theme))) return NextResponse.json({ error: "Geçersiz tema" }, { status: 400 });
    set.profileTheme = b.theme;
  }
  if (!Object.keys(set).length) return NextResponse.json({ error: "Değişiklik yok" }, { status: 400 });
  await db.update(schema.user).set({ ...set, updatedAt: new Date() }).where(eq(schema.user.id, session.user.id));
  return NextResponse.json({ ok: true });
}

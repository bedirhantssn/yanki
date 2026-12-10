import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { rateLimited } from "@/lib/rate-limit";
import { readAudio, saveMedia } from "@/lib/media";
import { audit } from "@/lib/audit";

const LIMIT = 24;
async function listSpaceSounds(spaceId: string) {
  const s = schema.soundboardSound;
  const rows = await db.select({ id: s.id, name: s.name, emoji: s.emoji }).from(s).where(eq(s.spaceId, spaceId)).orderBy(asc(s.createdAt));
  return rows.map((r) => ({ ...r, url: `/api/media/sound-${r.id}` }));
}

export async function GET(_req: Request, ctx: RouteContext<"/api/spaces/[id]/sounds">) {
  const a = await requireMember((await ctx.params).id);
  if (a.error) return a.error;
  return NextResponse.json({ items: await listSpaceSounds(a.space.id) });
}

/** Ses panosuna ses ekle ("Evren'i yönet"): gövde ses dosyası (≤ 512 KB), ad x-name, emoji x-emoji. */
export async function POST(req: Request, ctx: RouteContext<"/api/spaces/[id]/sounds">) {
  const a = await requireMember((await ctx.params).id, PERM.MANAGE_SPACE);
  if (a.error) return a.error;
  if (await rateLimited(`media:${a.session.user.id}`, 40, 3600)) return NextResponse.json({ error: "Çok sık yükledin, biraz bekle" }, { status: 429 });
  const name = decodeURIComponent(req.headers.get("x-name") ?? "").trim().slice(0, 32);
  if (!name) return NextResponse.json({ error: "Sesin bir adı olmalı" }, { status: 400 });
  const emoji = decodeURIComponent(req.headers.get("x-emoji") ?? "").trim().slice(0, 16) || null;
  const s = schema.soundboardSound;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s).where(eq(s.spaceId, a.space.id));
  if (n >= LIMIT) return NextResponse.json({ error: `En fazla ${LIMIT} ses olabilir` }, { status: 400 });
  const audio = await readAudio(req, 512_000);
  if ("error" in audio) return audio.error;
  const id = randomUUID();
  await saveMedia(`sound-${id}`, audio.buf, audio.mime);
  await db.insert(s).values({ id, spaceId: a.space.id, name, emoji, createdBy: a.session.user.id });
  await audit(a.space.id, a.session.user.id, "sound_add", { id, name });
  return NextResponse.json({ id, name, emoji, url: `/api/media/sound-${id}` });
}

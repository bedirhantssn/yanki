import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { deleteMedia, readImage, saveMedia, sniffImage } from "./media";

const { spaceEmoji, spaceSticker } = schema;
export const EMOJI_LIMIT = 50;
export const STICKER_LIMIT = 30;
const NAME = /^[A-Za-z0-9_]{2,32}$/;

export const listEmojis = (spaceId: string) =>
  db.select({ id: spaceEmoji.id, name: spaceEmoji.name, animated: spaceEmoji.animated }).from(spaceEmoji).where(eq(spaceEmoji.spaceId, spaceId)).orderBy(asc(spaceEmoji.createdAt));
export const listStickers = (spaceId: string) =>
  db.select({ id: spaceSticker.id, name: spaceSticker.name, url: spaceSticker.url }).from(spaceSticker).where(eq(spaceSticker.spaceId, spaceId)).orderBy(asc(spaceSticker.createdAt));

/** Evren emojisi ya da çıkartması ekle. Gövde: resim; ad x-name başlığında. */
export async function addAsset(kind: "emoji" | "sticker", spaceId: string, userId: string, req: Request) {
  const name = decodeURIComponent(req.headers.get("x-name") ?? "").trim();
  if (!NAME.test(name)) return NextResponse.json({ error: "Ad 2–32 harf, rakam ya da _ olmalı" }, { status: 400 });
  const table = kind === "emoji" ? spaceEmoji : spaceSticker;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(table).where(eq(table.spaceId, spaceId));
  if (n >= (kind === "emoji" ? EMOJI_LIMIT : STICKER_LIMIT)) return NextResponse.json({ error: `En fazla ${kind === "emoji" ? EMOJI_LIMIT : STICKER_LIMIT} ${kind === "emoji" ? "emoji" : "çıkartma"} olabilir` }, { status: 400 });
  const [dup] = await db.select({ id: table.id }).from(table).where(and(eq(table.spaceId, spaceId), eq(table.name, name))).limit(1);
  if (dup) return NextResponse.json({ error: "Bu ad zaten kullanılıyor" }, { status: 409 });
  const img = await readImage(req, kind === "emoji" ? 256_000 : 512_000, kind === "emoji" ? 512_000 : 1_000_000);
  if ("error" in img) return img.error;
  const id = randomUUID();
  const url = await saveMedia(`${kind}-${id}`, img.buf, img.mime);
  if (kind === "emoji") await db.insert(spaceEmoji).values({ id, spaceId, name, animated: !!sniffImage(img.buf)?.animated, createdBy: userId });
  else await db.insert(spaceSticker).values({ id, spaceId, name, url, createdBy: userId });
  return NextResponse.json({ id, name, url });
}

export async function removeAsset(kind: "emoji" | "sticker", spaceId: string, id: string) {
  const table = kind === "emoji" ? spaceEmoji : spaceSticker;
  const r = await db.delete(table).where(and(eq(table.spaceId, spaceId), eq(table.id, id))).returning({ id: table.id });
  if (!r.length) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  await deleteMedia(`${kind}-${id}`);
  return NextResponse.json({ ok: true });
}

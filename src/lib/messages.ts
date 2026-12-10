import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { has, PERM } from "./permissions";
import { permsOf } from "./roles";
import { rateLimited } from "./rate-limit";
import { blobEnabled, cleanAttachments } from "./uploads";
import { del } from "@vercel/blob";
import type { Attachment } from "@/db/schema";

const { roomMessage: m, reaction, readState, channel, dm, typing } = schema;

export const QUICK_REACTIONS = ["👍", "😂", "❤️", "🔥", "😮", "😢"];
const PAGE = 50;

export type Msg = {
  id: string; identity: string; name: string; text: string; ts: number;
  editedAt: number | null; deleted: boolean; updatedAt: number;
  reactions: { emoji: string; count: number; me: boolean }[];
  replyTo: { id: string; identity: string; name: string; text: string; deleted: boolean } | null;
  pinned: boolean;
  attachments: Attachment[];
  threadId: string | null;
  thread: { name: string; count: number; last: number | null } | null;
};

async function withReactions(rows: (typeof m.$inferSelect)[], me: string): Promise<Msg[]> {
  const ids = rows.map((r) => r.id);
  const rs = ids.length ? await db.select().from(reaction).where(inArray(reaction.messageId, ids)) : [];
  const by = new Map<string, Map<string, { count: number; me: boolean }>>();
  for (const r of rs) {
    const e = by.get(r.messageId) ?? new Map();
    const cur = e.get(r.emoji) ?? { count: 0, me: false };
    e.set(r.emoji, { count: cur.count + 1, me: cur.me || r.userId === me });
    by.set(r.messageId, e);
  }
  // Yanıtlanan mesajların kısa özeti
  const replyIds = [...new Set(rows.map((r) => r.replyToId).filter((x): x is string => !!x))];
  const replied = replyIds.length ? await db.select({ id: m.id, identity: m.authorIdentity, name: m.authorName, text: m.content, deleted: m.deleted }).from(m).where(inArray(m.id, replyIds)) : [];
  const rmap = new Map(replied.map((r) => [r.id, { ...r, text: r.deleted ? "" : r.text.slice(0, 200) }]));
  // Konu açılmış mesajların özet sayısı
  const starters = rows.filter((r) => r.threadName).map((r) => r.id);
  const counts = starters.length ? await db.select({ id: m.threadId, n: sql<number>`count(*)::int`, last: sql<Date | null>`max(${m.createdAt})` })
    .from(m).where(and(inArray(m.threadId, starters), eq(m.deleted, false))).groupBy(m.threadId) : [];
  const cmap = new Map(counts.map((c) => [c.id, c]));
  return rows.map((r) => ({
    id: r.id, identity: r.authorIdentity, name: r.authorName, text: r.deleted ? "" : r.content, ts: r.createdAt.getTime(),
    editedAt: r.editedAt?.getTime() ?? null, deleted: r.deleted, updatedAt: r.updatedAt.getTime(),
    reactions: [...(by.get(r.id) ?? new Map()).entries()].map(([emoji, v]) => ({ emoji, ...v })),
    replyTo: r.replyToId ? rmap.get(r.replyToId) ?? { id: r.replyToId, identity: "", name: "", text: "", deleted: true } : null,
    pinned: !!r.pinnedAt,
    attachments: r.deleted ? [] : r.attachments ?? [],
    threadId: r.threadId,
    thread: r.threadName ? { name: r.threadName, count: cmap.get(r.id)?.n ?? 0, last: cmap.get(r.id)?.last ? new Date(cmap.get(r.id)!.last!).getTime() : null } : null,
  }));
}

/**
 * Mesajlar. since: bundan sonra DEĞİŞENLER (yeni, düzenlenen, tepki alan, silinen) — açık sohbetin canlı akışı.
 * before: daha eskiler. Hiçbiri yoksa son 50. Okuyanın "okundu" zamanı güncellenir.
 */
export async function listMessages(roomId: string, me: string, opt: { since?: number | null; before?: number | null; thread?: string | null }) {
  // Ana akış konu mesajlarını göstermez; konu paneli yalnızca o konunun mesajlarını alır
  const scope = and(eq(m.roomId, roomId), opt.thread ? eq(m.threadId, opt.thread) : isNull(m.threadId));
  // İlk açılışta "YENİ" çizgisi için: okundu yapmadan önceki okunma zamanı
  let lastRead: number | null = null;
  if (!opt.since && !opt.before && !opt.thread) {
    const [rs] = await db.select({ t: readState.lastReadAt }).from(readState).where(and(eq(readState.userId, me), eq(readState.roomId, roomId))).limit(1);
    lastRead = rs?.t.getTime() ?? null;
  }
  if (!opt.before) await markRead(me, roomId);
  if (opt.since) {
    const rows = await db.select().from(m).where(and(scope, gt(m.updatedAt, new Date(opt.since)))).orderBy(asc(m.updatedAt)).limit(200);
    return { messages: await withReactions(rows, me), more: false };
  }
  const where = opt.before
    ? and(scope, eq(m.deleted, false), lt(m.createdAt, new Date(opt.before)))
    : and(scope, eq(m.deleted, false));
  const rows = await db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(PAGE);
  return { messages: await withReactions(rows.reverse(), me), more: rows.length === PAGE, lastRead };
}

export async function postMessage(roomId: string, u: { id: string; name: string }, text: string, replyTo?: string | null, attachments: Attachment[] = [], threadId: string | null = null) {
  const now = new Date();
  // Yanıt yalnızca aynı odadaki bir mesaja olabilir
  let replyToId: string | null = null;
  if (replyTo) {
    const [r] = await db.select({ id: m.id }).from(m).where(and(eq(m.id, replyTo), eq(m.roomId, roomId))).limit(1);
    replyToId = r?.id ?? null;
  }
  const row = { id: randomUUID(), roomId, authorId: u.id, authorIdentity: u.id, authorName: u.name, content: text, createdAt: now, updatedAt: now, replyToId, attachments: attachments.length ? attachments : null, threadId };
  // Konuya yazınca ana akıştaki başlangıç mesajı güncellensin (sayı/son etkinlik); konu adı yoksa verilir
  if (threadId) {
    const [p] = await db.select({ name: m.threadName, text: m.content }).from(m).where(eq(m.id, threadId)).limit(1);
    await db.update(m).set({ updatedAt: now, ...(p && !p.name ? { threadName: threadTitle(p.text) } : {}) }).where(eq(m.id, threadId));
  }
  await db.delete(typing).where(and(eq(typing.roomId, roomId), eq(typing.userId, u.id)));
  await db.insert(m).values(row);
  await markRead(u.id, roomId);
  const [full] = await db.select().from(m).where(eq(m.id, row.id)).limit(1);
  return (await withReactions([full], u.id))[0];
}

export async function markRead(userId: string, roomId: string) {
  await db.insert(readState).values({ userId, roomId, lastReadAt: new Date() })
    .onConflictDoUpdate({ target: [readState.userId, readState.roomId], set: { lastReadAt: new Date() } });
}

/**
 * Mesaja erişim: kanal mesajıysa Evren üyesi, DM mesajıysa iki taraf.
 * canDelete: yazan ya da "Mesajları yönet" yetkisi olan.
 */
export async function messageAccess(id: string, me: string) {
  const [msg] = await db.select().from(m).where(eq(m.id, id)).limit(1);
  if (!msg || msg.deleted) return null;
  const mine = msg.authorIdentity === me;
  const [c] = await db.select({ spaceId: channel.spaceId }).from(channel).where(eq(channel.roomId, msg.roomId)).limit(1);
  if (c) {
    const p = await permsOf(c.spaceId, me);
    const member = p.owner || (await db.select().from(schema.spaceMember).where(and(eq(schema.spaceMember.spaceId, c.spaceId), eq(schema.spaceMember.userId, me))).limit(1)).length > 0;
    if (!member) return null;
    const [mm] = await db.select({ t: schema.spaceMember.timeoutUntil }).from(schema.spaceMember).where(and(eq(schema.spaceMember.spaceId, c.spaceId), eq(schema.spaceMember.userId, me))).limit(1);
    const timedOut = !!mm?.t && mm.t > new Date();
    return { msg, mine, canDelete: mine || has(p.perms, PERM.MANAGE_MESSAGES), canPin: has(p.perms, PERM.MANAGE_MESSAGES), timedOut, spaceId: c.spaceId };
  }
  const [d] = await db.select().from(dm).where(eq(dm.roomId, msg.roomId)).limit(1);
  if (d && (d.userA === me || d.userB === me)) return { msg, mine, canDelete: mine, canPin: true, timedOut: false, spaceId: null };
  const [grp] = await db.select({ id: schema.groupDm.id }).from(schema.groupDm).innerJoin(schema.groupDmMember, eq(schema.groupDmMember.groupId, schema.groupDm.id))
    .where(and(eq(schema.groupDm.roomId, msg.roomId), eq(schema.groupDmMember.userId, me))).limit(1);
  if (grp) return { msg, mine, canDelete: mine, canPin: true, timedOut: false, spaceId: null };
  return null;
}

export async function editMessage(id: string, text: string) {
  const now = new Date();
  await db.update(m).set({ content: text, editedAt: now, updatedAt: now }).where(eq(m.id, id));
}

export async function deleteMessage(id: string) {
  await db.delete(reaction).where(eq(reaction.messageId, id));
  // Ekleri de kaldır (veritabanındaki dosyalar ve Vercel Blob); çıkartma ve GIF'ler paylaşılır, dokunma
  const [row] = await db.select({ a: m.attachments }).from(m).where(eq(m.id, id)).limit(1);
  for (const a of row?.a ?? []) {
    const k = /^\/api\/media\/(f-[A-Za-z0-9-]+)/.exec(a.url)?.[1];
    if (k) await db.delete(schema.media).where(eq(schema.media.key, k));
    else if (blobEnabled() && a.url.includes(".public.blob.vercel-storage.com/")) await del(a.url).catch(() => {});
  }
  await db.update(m).set({ deleted: true, content: "", updatedAt: new Date() }).where(eq(m.id, id));
}

/** Tepki ekle / kaldır (aynı emojiye tekrar basınca kalkar). */
export async function toggleReaction(id: string, me: string, emoji: string) {
  const r = await db.delete(reaction).where(and(eq(reaction.messageId, id), eq(reaction.userId, me), eq(reaction.emoji, emoji))).returning();
  if (!r.length) {
    const [{ n }] = await db.select({ n: sql<number>`count(distinct ${reaction.emoji})::int` }).from(reaction).where(eq(reaction.messageId, id));
    if (n >= 20) return false; // bir mesajda en fazla 20 farklı emoji
    await db.insert(reaction).values({ messageId: id, userId: me, emoji }).onConflictDoNothing();
  }
  await db.update(m).set({ updatedAt: new Date() }).where(eq(m.id, id));
  return true;
}

/**
 * Okunmamışı olan odalar: başkasının yazdığı, okunma zamanımdan (yoksa baseline'dan) sonraki mesaj var mı.
 * baseline: Evren'e katıldığım an (katılmadan önceki mesajlar "okunmamış" sayılmasın).
 */
export async function unreadRooms(me: string, roomIds: string[], baseline: Date) {
  if (!roomIds.length) return new Set<string>();
  const rows = await db.execute<{ room_id: string }>(sql`
    select distinct msg.room_id from room_message msg
    left join read_state rs on rs.room_id = msg.room_id and rs.user_id = ${me}
    where msg.room_id in (${sql.join(roomIds.map((r) => sql`${r}`), sql`, `)})
      and msg.author_identity <> ${me} and msg.deleted = false
      and msg.created_at > coalesce(rs.last_read_at, ${baseline})`);
  return new Set(rows.rows.map((r) => r.room_id));
}

/** Okunmamış yazı kanalı olan Evrenler (sol şeritteki nokta için). */
export async function unreadSpaces(me: string) {
  const rows = await db.execute<{ space_id: string }>(sql`
    select distinct c.space_id from channel c
    join space_member sm on sm.space_id = c.space_id and sm.user_id = ${me}
    join room_message msg on msg.room_id = c.room_id
    left join read_state rs on rs.room_id = c.room_id and rs.user_id = ${me}
    where c.kind = 'text' and msg.author_identity <> ${me} and msg.deleted = false
      and msg.created_at > coalesce(rs.last_read_at, sm.joined_at)`);
  return rows.rows.map((r) => r.space_id);
}

/** Sabitle / sabitlemeyi kaldır. Bir odada en fazla 50 sabit mesaj. */
export async function togglePin(id: string, roomId: string, pinned: boolean) {
  if (!pinned) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(m).where(and(eq(m.roomId, roomId), isNotNull(m.pinnedAt), eq(m.deleted, false)));
    if (n >= 50) return false;
  }
  const now = new Date();
  await db.update(m).set({ pinnedAt: pinned ? null : now, updatedAt: now }).where(eq(m.id, id));
  return true;
}

export async function pinnedMessages(roomId: string, me: string) {
  const rows = await db.select().from(m).where(and(eq(m.roomId, roomId), isNotNull(m.pinnedAt), eq(m.deleted, false))).orderBy(desc(m.pinnedAt)).limit(50);
  return withReactions(rows, me);
}

/** Odada ara: metinde geçen (büyük/küçük harf duyarsız), en yeniden eskiye 25 sonuç. */
export async function searchMessages(roomId: string, me: string, q: string) {
  const term = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await db.select().from(m).where(and(eq(m.roomId, roomId), eq(m.deleted, false), ilike(m.content, term))).orderBy(desc(m.createdAt)).limit(25);
  return withReactions(rows, me);
}

const TYPING_MS = 6000;
export async function setTyping(roomId: string, u: { id: string; name: string }) {
  await db.insert(typing).values({ roomId, userId: u.id, name: u.name, at: new Date() })
    .onConflictDoUpdate({ target: [typing.roomId, typing.userId], set: { at: new Date(), name: u.name } });
}
export async function typingIn(roomId: string, me: string) {
  const rows = await db.select({ id: typing.userId, name: typing.name }).from(typing)
    .where(and(eq(typing.roomId, roomId), gt(typing.at, new Date(Date.now() - TYPING_MS))));
  return rows.filter((r) => r.id !== me);
}

/** Mesaj uçlarının ortak GET'i: ?since (canlı akış + yazanlar), ?before, ?pinned=1, ?q=arama. */
export async function messagesGet(roomId: string, me: string, url: string) {
  const q = new URL(url).searchParams;
  if (q.get("pinned")) return { messages: await pinnedMessages(roomId, me) };
  const term = q.get("q")?.trim();
  if (term) return { messages: await searchMessages(roomId, me, term.slice(0, 100)) };
  const since = Number(q.get("since")) || null;
  const thread = q.get("thread");
  if (thread) {
    const [p] = await db.select().from(m).where(and(eq(m.id, thread), eq(m.roomId, roomId))).limit(1);
    if (!p || p.threadId) return { messages: [], more: false, error: "Konu bulunamadı" };
    const res = await listMessages(roomId, me, { since, before: Number(q.get("before")) || null, thread });
    return { ...res, parent: since ? undefined : (await withReactions([p], me))[0] };
  }
  const res = await listMessages(roomId, me, { since, before: Number(q.get("before")) || null });
  return since ? { ...res, typing: await typingIn(roomId, me) } : res;
}

/** Mesaj uçlarının ortak POST'u: { typing: true } ya da { text, replyTo }. */
export async function messagesPost(roomId: string, u: { id: string; name: string }, body: { text?: unknown; replyTo?: unknown; typing?: unknown; attachments?: unknown; thread?: unknown }, opt?: { title?: string }) {
  if (body.typing) { await setTyping(roomId, u); return { ok: true as const, typing: true as const }; }
  const t = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  const att = cleanAttachments(body.attachments);
  if (att === null) return { error: "Geçersiz ek", status: 400 } as const;
  if (!t && !att.length) return { error: "Boş mesaj", status: 400 } as const;
  if (await rateLimited(`chat:${u.id}`, 8, 10)) return { error: "Çok hızlı mesaj gönderiyorsun", status: 429 } as const;
  let thread: string | null = null;
  if (typeof body.thread === "string") {
    const [p] = await db.select({ id: m.id, threadId: m.threadId, deleted: m.deleted }).from(m).where(and(eq(m.id, body.thread), eq(m.roomId, roomId))).limit(1);
    if (!p || p.threadId || p.deleted) return { error: "Konu bulunamadı", status: 404 } as const;
    thread = p.id;
  }
  const message = await postMessage(roomId, u, t, typeof body.replyTo === "string" ? body.replyTo : null, att, thread);
  if (opt?.title) { await setThreadName(message.id, opt.title.trim().slice(0, 100)); message.thread = { name: opt.title.trim().slice(0, 100), count: 0, last: null }; }
  return { ok: true as const, message };
}

/** Konu adı: verilmezse mesajın başı. */
export function threadTitle(text: string) {
  return text.replace(/<a?:([A-Za-z0-9_]+):[^>]+>/g, ":$1:").replace(/[*_~`>#|]/g, "").replace(/\s+/g, " ").trim().slice(0, 40) || "Konu";
}

/** Mesajdan konu aç ya da konunun adını değiştir. */
export async function setThreadName(id: string, name: string) {
  await db.update(m).set({ threadName: name, updatedAt: new Date() }).where(eq(m.id, id));
}

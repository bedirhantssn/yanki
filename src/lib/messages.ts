import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { has, PERM } from "./permissions";
import { permsOf } from "./roles";

const { roomMessage: m, reaction, readState, channel, dm } = schema;

export const QUICK_REACTIONS = ["👍", "😂", "❤️", "🔥", "😮", "😢"];
const PAGE = 50;

export type Msg = {
  id: string; identity: string; name: string; text: string; ts: number;
  editedAt: number | null; deleted: boolean; updatedAt: number;
  reactions: { emoji: string; count: number; me: boolean }[];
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
  return rows.map((r) => ({
    id: r.id, identity: r.authorIdentity, name: r.authorName, text: r.deleted ? "" : r.content, ts: r.createdAt.getTime(),
    editedAt: r.editedAt?.getTime() ?? null, deleted: r.deleted, updatedAt: r.updatedAt.getTime(),
    reactions: [...(by.get(r.id) ?? new Map()).entries()].map(([emoji, v]) => ({ emoji, ...v })),
  }));
}

/**
 * Mesajlar. since: bundan sonra DEĞİŞENLER (yeni, düzenlenen, tepki alan, silinen) — açık sohbetin canlı akışı.
 * before: daha eskiler. Hiçbiri yoksa son 50. Okuyanın "okundu" zamanı güncellenir.
 */
export async function listMessages(roomId: string, me: string, opt: { since?: number | null; before?: number | null }) {
  // İlk açılışta "YENİ" çizgisi için: okundu yapmadan önceki okunma zamanı
  let lastRead: number | null = null;
  if (!opt.since && !opt.before) {
    const [rs] = await db.select({ t: readState.lastReadAt }).from(readState).where(and(eq(readState.userId, me), eq(readState.roomId, roomId))).limit(1);
    lastRead = rs?.t.getTime() ?? null;
  }
  if (!opt.before) await markRead(me, roomId);
  if (opt.since) {
    const rows = await db.select().from(m).where(and(eq(m.roomId, roomId), gt(m.updatedAt, new Date(opt.since)))).orderBy(asc(m.updatedAt)).limit(200);
    return { messages: await withReactions(rows, me), more: false };
  }
  const where = opt.before
    ? and(eq(m.roomId, roomId), eq(m.deleted, false), lt(m.createdAt, new Date(opt.before)))
    : and(eq(m.roomId, roomId), eq(m.deleted, false));
  const rows = await db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(PAGE);
  return { messages: await withReactions(rows.reverse(), me), more: rows.length === PAGE, lastRead };
}

export async function postMessage(roomId: string, u: { id: string; name: string }, text: string) {
  const now = new Date();
  const row = { id: randomUUID(), roomId, authorId: u.id, authorIdentity: u.id, authorName: u.name, content: text, createdAt: now, updatedAt: now };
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
    return { msg, mine, canDelete: mine || has(p.perms, PERM.MANAGE_MESSAGES) };
  }
  const [d] = await db.select().from(dm).where(eq(dm.roomId, msg.roomId)).limit(1);
  if (d && (d.userA === me || d.userB === me)) return { msg, mine, canDelete: mine };
  return null;
}

export async function editMessage(id: string, text: string) {
  const now = new Date();
  await db.update(m).set({ content: text, editedAt: now, updatedAt: now }).where(eq(m.id, id));
}

export async function deleteMessage(id: string) {
  await db.delete(reaction).where(eq(reaction.messageId, id));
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

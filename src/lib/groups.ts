import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { createRoom } from "./rooms";
import { areFriends } from "./friends";
import { unreadRooms } from "./messages";

const { groupDm: g, groupDmMember: gm, user, room, roomPeer } = schema;
export const GROUP_MAX = 10;

const memberCols = { id: user.id, name: user.name, username: user.displayUsername, image: user.image, tag: user.tag, deco: user.avatarDecoration, nameStyle: user.nameStyle, status: user.status };

/** Grup DM oluştur: arkadaşlarından en fazla 9 kişi (sen dahil 10). */
export async function createGroup(me: string, userIds: string[], name?: string | null) {
  const ids = [...new Set(userIds.filter((x) => x !== me))];
  if (ids.length < 1) return { error: "En az bir arkadaşını seç" as const };
  if (ids.length > GROUP_MAX - 1) return { error: `Grupta en fazla ${GROUP_MAX} kişi olabilir` as const };
  for (const id of ids) if (!(await areFriends(me, id))) return { error: "Yalnızca arkadaşlarını gruba ekleyebilirsin" as const };
  const r = await createRoom({ ownerId: me, name: "Grup", kind: "meeting", persistent: true });
  const id = randomUUID();
  await db.insert(g).values({ id, roomId: r.id, name: name?.trim().slice(0, 100) || null, ownerId: me });
  await db.insert(gm).values([me, ...ids].map((userId) => ({ groupId: id, userId })));
  return { id };
}

export async function isGroupMember(groupId: string, userId: string) {
  const [m] = await db.select({ u: gm.userId }).from(gm).where(and(eq(gm.groupId, groupId), eq(gm.userId, userId))).limit(1);
  return !!m;
}

export async function groupMembers(groupId: string) {
  return db.select(memberCols).from(gm).innerJoin(user, eq(user.id, gm.userId)).where(eq(gm.groupId, groupId)).orderBy(asc(gm.joinedAt));
}

/** Üyesi olduğum grup (yoksa null). */
export async function getGroup(me: string, id: string) {
  const [x] = await db.select({ id: g.id, name: g.name, ownerId: g.ownerId, roomId: g.roomId, roomCode: room.code }).from(g).innerJoin(room, eq(room.id, g.roomId)).where(eq(g.id, id)).limit(1);
  if (!x || !(await isGroupMember(id, me))) return null;
  const members = await groupMembers(id);
  return { ...x, members };
}

export const groupTitle = (name: string | null, members: { id: string; name: string }[], me: string) =>
  name || members.filter((m) => m.id !== me).map((m) => m.name).join(", ") || "Boş grup";

export async function listGroups(me: string) {
  const mine = await db.select({ id: g.id, name: g.name, roomId: g.roomId, last: g.lastMessageAt, ownerId: g.ownerId }).from(gm).innerJoin(g, eq(g.id, gm.groupId))
    .where(eq(gm.userId, me)).orderBy(desc(g.lastMessageAt)).limit(50);
  if (!mine.length) return [];
  const all = await db.select({ groupId: gm.groupId, id: user.id, name: user.name, image: user.image }).from(gm).innerJoin(user, eq(user.id, gm.userId))
    .where(inArray(gm.groupId, mine.map((x) => x.id))).orderBy(asc(gm.joinedAt));
  const unread = await unreadRooms(me, mine.map((x) => x.roomId), new Date(0));
  return mine.map((x) => {
    const members = all.filter((m) => m.groupId === x.id).map(({ groupId: _g, ...m }) => m);
    return { id: x.id, name: groupTitle(x.name, members, me), custom: !!x.name, unread: unread.has(x.roomId), last: x.last.getTime(), count: members.length, members: members.slice(0, 3) };
  });
}

export async function addMembers(groupId: string, me: string, userIds: string[]) {
  const current = await db.select({ u: gm.userId }).from(gm).where(eq(gm.groupId, groupId));
  const have = new Set(current.map((x) => x.u));
  const ids = [...new Set(userIds)].filter((x) => !have.has(x));
  if (!ids.length) return { error: "Eklenecek yeni kişi yok" as const };
  if (have.size + ids.length > GROUP_MAX) return { error: `Grupta en fazla ${GROUP_MAX} kişi olabilir` as const };
  for (const id of ids) if (!(await areFriends(me, id))) return { error: "Yalnızca arkadaşlarını ekleyebilirsin" as const };
  await db.insert(gm).values(ids.map((userId) => ({ groupId, userId }))).onConflictDoNothing();
  return { ok: true as const, added: ids.length };
}

/** Gruptan çık / çıkar. Sahip çıkarsa en eski üye sahip olur; kimse kalmazsa grup silinir. */
export async function removeMember(groupId: string, userId: string) {
  await db.delete(gm).where(and(eq(gm.groupId, groupId), eq(gm.userId, userId)));
  const [x] = await db.select({ ownerId: g.ownerId, roomId: g.roomId }).from(g).where(eq(g.id, groupId)).limit(1);
  if (!x) return;
  const [next] = await db.select({ u: gm.userId }).from(gm).where(eq(gm.groupId, groupId)).orderBy(asc(gm.joinedAt)).limit(1);
  if (!next) { await db.delete(room).where(eq(room.id, x.roomId)); return; } // grup da (cascade) silinir
  if (x.ownerId === userId) await db.update(g).set({ ownerId: next.u }).where(eq(g.id, groupId));
}

export async function groupForRoom(roomId: string) {
  const [x] = await db.select({ id: g.id }).from(g).where(eq(g.roomId, roomId)).limit(1);
  return x ?? null;
}

export async function touchGroup(groupId: string) {
  await db.update(g).set({ lastMessageAt: new Date() }).where(eq(g.id, groupId));
}

/** Grup aramaları: grupta biri seste, ben değilim. */
export async function groupCalls(me: string) {
  const rows = await db.select({ groupId: g.id, name: g.name, identity: roomPeer.identity, peerName: roomPeer.name })
    .from(gm).innerJoin(g, eq(g.id, gm.groupId)).innerJoin(roomPeer, eq(roomPeer.roomId, g.roomId))
    .where(and(eq(gm.userId, me), eq(roomPeer.kicked, false), gt(roomPeer.lastSeen, new Date(Date.now() - 20_000))));
  const inRoom = new Set(rows.filter((r) => r.identity === me).map((r) => r.groupId));
  const seen = new Set<string>();
  return rows.filter((r) => r.identity !== me && !inRoom.has(r.groupId) && !seen.has(r.groupId) && seen.add(r.groupId))
    .map((r) => ({ groupId: r.groupId, userId: r.identity, name: r.peerName, group: r.name }));
}

export const countMembers = async (groupId: string) => (await db.select({ n: sql<number>`count(*)::int` }).from(gm).where(eq(gm.groupId, groupId)))[0].n;

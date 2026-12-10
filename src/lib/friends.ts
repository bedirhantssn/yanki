import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, ilike, inArray, isNull, lt, or, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { createRoom } from "./rooms";
import type { Activity } from "./activity";
import { mediaMode } from "./p2p";
import { unreadRooms } from "./messages";

const { friendship, user, dm, room, roomPeer, spaceMember } = schema;

export type FriendRow = { id: string; name: string; username: string | null; image: string | null; tag: string | null; deco?: string | null; nameStyle?: string | null; activity?: Activity | null; status: string; customStatus: string | null };

const userCols = {
  id: user.id, name: user.name, username: user.displayUsername, image: user.image, tag: user.tag, deco: user.avatarDecoration, nameStyle: user.nameStyle, activity: user.activity,
  status: user.status, customStatus: user.customStatus, lastSeen: user.updatedAt,
};

/** Arkadaşlar ve bekleyen istekler. Görünmez olan arkadaş çevrimdışı görünür. */
export async function listFriends(me: string) {
  const rows = await db.select().from(friendship).where(or(eq(friendship.requesterId, me), eq(friendship.addresseeId, me)));
  const ids = rows.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId));
  const users = ids.length ? await db.select(userCols).from(user).where(inArray(user.id, ids)) : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const online = await onlineUsers(ids);
  const out = { friends: [] as (FriendRow & { online: boolean })[], incoming: [] as FriendRow[], outgoing: [] as FriendRow[] };
  for (const r of rows) {
    const other = r.requesterId === me ? r.addresseeId : r.requesterId;
    const u = byId.get(other);
    if (!u) continue;
    const base: FriendRow = { id: u.id, name: u.name, username: u.username, image: u.image, tag: u.tag, deco: u.deco, nameStyle: u.nameStyle, activity: u.status === "invisible" ? null : u.activity, status: u.status === "invisible" ? "offline" : u.status, customStatus: u.customStatus };
    if (r.status === "accepted") out.friends.push({ ...base, online: online.has(u.id) && u.status !== "invisible", status: online.has(u.id) && u.status !== "invisible" ? base.status : "offline" });
    else if (r.addresseeId === me) out.incoming.push(base);
    else out.outgoing.push(base);
  }
  out.friends.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, "tr"));
  return out;
}

/** Son 60 sn içinde uygulamayı açık tutanlar (çevrimiçi). */
async function onlineUsers(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await db.select({ id: user.id }).from(user)
    .where(and(inArray(user.id, ids), gt(user.lastSeenAt, new Date(Date.now() - 60_000))));
  return new Set(rows.map((r) => r.id));
}

/** "Buradayım": en fazla 20 sn'de bir yazar (ana ekran ve Evren her birkaç saniyede çağırır). */
export async function touchPresence(me: string) {
  await db.update(user).set({ lastSeenAt: new Date() })
    .where(and(eq(user.id, me), or(isNull(user.lastSeenAt), lt(user.lastSeenAt, new Date(Date.now() - 20_000)))));
}

/**
 * Arkadaşlık isteği: kullanıcı adıyla ya da (profil kartından) kimlikle.
 * Karşı taraf zaten istek gönderdiyse doğrudan arkadaş olunur.
 */
export async function sendRequest(me: string, username: string, userId?: string): Promise<{ ok: true; accepted: boolean } | { error: string }> {
  const name = username.trim().replace(/^@/, "");
  if (!userId && !/^[A-Za-z0-9_.]{3,32}$/.test(name)) return { error: "Geçerli bir kullanıcı adı yaz" };
  const [target] = await db.select({ id: user.id }).from(user).where(userId ? eq(user.id, userId) : ilike(user.username, name)).limit(1);
  if (!target) return { error: "Bu kullanıcı adıyla kimse bulunamadı. Büyük/küçük harfi ve yazımı kontrol et." };
  if (target.id === me) return { error: "Kendini arkadaş olarak ekleyemezsin 🙂" };
  const [existing] = await db.select().from(friendship).where(or(
    and(eq(friendship.requesterId, me), eq(friendship.addresseeId, target.id)),
    and(eq(friendship.requesterId, target.id), eq(friendship.addresseeId, me)),
  )).limit(1);
  if (existing?.status === "accepted") return { error: "Zaten arkadaşsınız" };
  if (existing && existing.requesterId === me) return { error: "İsteğin zaten gönderildi, cevap bekleniyor" };
  if (existing) {
    await db.update(friendship).set({ status: "accepted" }).where(and(eq(friendship.requesterId, target.id), eq(friendship.addresseeId, me)));
    return { ok: true, accepted: true };
  }
  await db.insert(friendship).values({ requesterId: me, addresseeId: target.id });
  return { ok: true, accepted: false };
}

export async function acceptRequest(me: string, from: string) {
  const r = await db.update(friendship).set({ status: "accepted" })
    .where(and(eq(friendship.requesterId, from), eq(friendship.addresseeId, me), eq(friendship.status, "pending"))).returning();
  return r.length > 0;
}

/** İsteği reddet / geri çek / arkadaşlıktan çıkar (hepsi kaydı siler). */
export async function removeFriendship(me: string, other: string) {
  await db.delete(friendship).where(or(
    and(eq(friendship.requesterId, me), eq(friendship.addresseeId, other)),
    and(eq(friendship.requesterId, other), eq(friendship.addresseeId, me)),
  ));
}

export async function areFriends(a: string, b: string) {
  const [r] = await db.select().from(friendship).where(and(eq(friendship.status, "accepted"), or(
    and(eq(friendship.requesterId, a), eq(friendship.addresseeId, b)),
    and(eq(friendship.requesterId, b), eq(friendship.addresseeId, a)),
  ))).limit(1);
  return !!r;
}

/** İki kişi aynı Evren'de mi? (DM açmak için arkadaş olmak ya da aynı Evren'de bulunmak yeter.) */
async function shareSpace(a: string, b: string) {
  const mine = db.select({ s: spaceMember.spaceId }).from(spaceMember).where(eq(spaceMember.userId, a));
  const [r] = await db.select({ s: spaceMember.spaceId }).from(spaceMember).where(and(eq(spaceMember.userId, b), inArray(spaceMember.spaceId, mine))).limit(1);
  return !!r;
}

/** DM kanalını bul ya da oluştur. */
export async function openDm(me: string, other: string) {
  if (me === other) return { error: "Kendine mesaj atamazsın" as const };
  if (!(await areFriends(me, other)) && !(await shareSpace(me, other))) return { error: "Yalnızca arkadaşlarınla ya da aynı Evren'deki kişilerle mesajlaşabilirsin" as const };
  const [a, b] = me < other ? [me, other] : [other, me];
  const [found] = await db.select({ id: dm.id }).from(dm).where(and(eq(dm.userA, a), eq(dm.userB, b))).limit(1);
  if (found) return { id: found.id };
  const r = await createRoom({ ownerId: a, name: "Özel mesaj", kind: "meeting", persistent: true });
  const id = randomUUID();
  await db.insert(dm).values({ id, userA: a, userB: b, roomId: r.id }).onConflictDoNothing();
  const [again] = await db.select({ id: dm.id }).from(dm).where(and(eq(dm.userA, a), eq(dm.userB, b))).limit(1);
  return { id: again.id };
}

/** DM'i (katılımcıysam) karşı tarafla birlikte getir. */
export async function getDm(me: string, id: string) {
  const [d] = await db.select({ id: dm.id, userA: dm.userA, userB: dm.userB, roomId: dm.roomId, roomCode: room.code })
    .from(dm).innerJoin(room, eq(room.id, dm.roomId)).where(eq(dm.id, id)).limit(1);
  if (!d || (d.userA !== me && d.userB !== me)) return null;
  const otherId = d.userA === me ? d.userB : d.userA;
  const [other] = await db.select(userCols).from(user).where(eq(user.id, otherId)).limit(1);
  return { ...d, other };
}

export async function listDms(me: string) {
  const rows = await db.select({ id: dm.id, userA: dm.userA, userB: dm.userB, last: dm.lastMessageAt, roomId: dm.roomId }).from(dm)
    .where(or(eq(dm.userA, me), eq(dm.userB, me))).orderBy(desc(dm.lastMessageAt)).limit(50);
  const ids = rows.map((r) => (r.userA === me ? r.userB : r.userA));
  const users = ids.length ? await db.select(userCols).from(user).where(inArray(user.id, ids)) : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const unread = await unreadRooms(me, rows.map((r) => r.roomId), new Date(0));
  return rows.flatMap((r) => {
    const u = byId.get(r.userA === me ? r.userB : r.userA);
    return u ? [{ id: r.id, unread: unread.has(r.roomId), user: { id: u.id, name: u.name, image: u.image, tag: u.tag, deco: u.deco, nameStyle: u.nameStyle } }] : [];
  });
}

/** Oda bir DM'e aitse katılımcıları. */
export async function dmForRoom(roomId: string) {
  const [d] = await db.select({ userA: dm.userA, userB: dm.userB }).from(dm).where(eq(dm.roomId, roomId)).limit(1);
  return d ?? null;
}

/** "Şimdi Aktif": arkadaşlarımdan şu an bir ses kanalında ya da aramada olanlar. */
export async function activeFriends(friendIds: string[]) {
  if (!friendIds.length || mediaMode() !== "p2p") return [];
  const rows = await db.select({ userId: roomPeer.identity, roomName: room.name, spaceId: room.spaceId, spaceName: schema.space.name })
    .from(roomPeer).innerJoin(room, eq(room.id, roomPeer.roomId)).leftJoin(schema.space, eq(schema.space.id, room.spaceId))
    .where(and(inArray(roomPeer.identity, friendIds), eq(roomPeer.kicked, false), gt(roomPeer.lastSeen, new Date(Date.now() - 20_000))));
  const seen = new Set<string>();
  return rows.filter((r) => r.spaceId && !seen.has(r.userId) && seen.add(r.userId)).map((r) => ({ userId: r.userId, place: `${r.roomName} · ${r.spaceName}` }));
}

/** Beni DM'den arayanlar: DM odasında karşı taraf var, ben yokum. */
export async function incomingCalls(me: string) {
  const rows = await db.select({ dmId: dm.id, userA: dm.userA, userB: dm.userB, identity: roomPeer.identity, name: roomPeer.name })
    .from(dm).innerJoin(roomPeer, eq(roomPeer.roomId, dm.roomId))
    .where(and(or(eq(dm.userA, me), eq(dm.userB, me)), eq(roomPeer.kicked, false), gt(roomPeer.lastSeen, new Date(Date.now() - 20_000))));
  const inRoom = new Set(rows.filter((r) => r.identity === me).map((r) => r.dmId));
  const seen = new Set<string>();
  return rows.filter((r) => r.identity !== me && !inRoom.has(r.dmId) && !seen.has(r.dmId) && seen.add(r.dmId))
    .map((r) => ({ dmId: r.dmId, userId: r.identity, name: r.name }));
}

/** İki kişi arasındaki ilişki (profil kartındaki düğme için). */
export async function relation(me: string, other: string): Promise<"self" | "friend" | "incoming" | "outgoing" | "none"> {
  if (me === other) return "self";
  const [r] = await db.select().from(friendship).where(or(
    and(eq(friendship.requesterId, me), eq(friendship.addresseeId, other)),
    and(eq(friendship.requesterId, other), eq(friendship.addresseeId, me)),
  )).limit(1);
  if (!r) return "none";
  if (r.status === "accepted") return "friend";
  return r.requesterId === me ? "outgoing" : "incoming";
}

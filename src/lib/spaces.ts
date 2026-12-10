import "server-only";
import { isTextKind } from "./channel-kinds";
import { groupForRoom, isGroupMember } from "./groups";
import { upcomingEvents } from "./events";
import { listEmojis, listStickers } from "./space-assets";
import { randomInt, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { createRoom } from "./rooms";
import { mediaMode } from "./p2p";
import { TrackSource } from "livekit-server-sdk";
import { roomService } from "./livekit";
import { deleteMedia } from "./media";
import { unreadRooms, unreadSpaces } from "./messages";
import { listRoles, memberRoles, permsOf } from "./roles";
import { has, PERM } from "./permissions";
import { dmForRoom, touchPresence } from "./friends";

const { space, spaceMember, channel, room, user, roomPeer } = schema;

export type Space = typeof space.$inferSelect;
export type Channel = typeof channel.$inferSelect;
export type ChannelKind = Channel["kind"];

const ONLINE_MS = 60_000;
const INVITE_CHARS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newInvite = () => Array.from({ length: 8 }, () => INVITE_CHARS[randomInt(INVITE_CHARS.length)]).join("");

/** Kanal adı: yazı kanallarında Discord'daki gibi küçük harf ve tire; ses kanallarında serbest. */
export function cleanChannelName(name: string, kind: ChannelKind) {
  const n = name.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!isTextKind(kind)) return n;
  return n.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
}

export async function createSpace(ownerId: string, name: string) {
  const id = randomUUID();
  await db.insert(space).values({ id, name, ownerId, inviteCode: newInvite() });
  await db.insert(spaceMember).values({ spaceId: id, userId: ownerId, role: "owner" });
  await createChannel(id, ownerId, "genel", "text");
  await createChannel(id, ownerId, "Sohbet Odası", "voice");
  return id;
}

export async function createChannel(spaceId: string, ownerId: string, name: string, kind: ChannelKind, categoryId?: string | null) {
  const clean = cleanChannelName(name, kind);
  if (!clean) throw new Error("Kanal adı gerekli");
  const r = await createRoom({ ownerId, name: clean, kind: kind === "stage" ? "stage" : "meeting", persistent: true, spaceId });
  const [{ n }] = await db.select({ n: count() }).from(channel).where(eq(channel.spaceId, spaceId));
  const id = randomUUID();
  // Kategori bu Evren'e ait olmalı
  let cat: string | null = null;
  if (categoryId) {
    const [c] = await db.select({ id: schema.category.id }).from(schema.category).where(and(eq(schema.category.id, categoryId), eq(schema.category.spaceId, spaceId))).limit(1);
    cat = c?.id ?? null;
  }
  await db.insert(channel).values({ id, spaceId, roomId: r.id, name: clean, kind, position: n, categoryId: cat });
  return id;
}

export async function deleteChannel(spaceId: string, channelId: string) {
  const [c] = await db.select().from(channel).where(and(eq(channel.id, channelId), eq(channel.spaceId, spaceId))).limit(1);
  if (!c) return false;
  await db.delete(room).where(eq(room.id, c.roomId)); // kanal da (cascade) silinir
  return true;
}

export async function getMembership(spaceId: string, userId: string) {
  const [m] = await db.select().from(spaceMember).where(and(eq(spaceMember.spaceId, spaceId), eq(spaceMember.userId, userId))).limit(1);
  return m ?? null;
}

export async function getSpace(spaceId: string) {
  const [s] = await db.select().from(space).where(eq(space.id, spaceId)).limit(1);
  return s ?? null;
}

export async function getSpaceByInvite(code: string) {
  if (!/^[A-Za-z0-9]{6,16}$/.test(code)) return null;
  const [s] = await db.select().from(space).where(eq(space.inviteCode, code)).limit(1);
  if (!s) return null;
  const [{ n }] = await db.select({ n: count() }).from(spaceMember).where(eq(spaceMember.spaceId, s.id));
  return { ...s, memberCount: n };
}

export async function joinSpace(spaceId: string, userId: string) {
  await db.insert(spaceMember).values({ spaceId, userId }).onConflictDoNothing();
}

export async function isBanned(spaceId: string, userId: string) {
  const [b] = await db.select({ u: schema.spaceBan.userId }).from(schema.spaceBan).where(and(eq(schema.spaceBan.spaceId, spaceId), eq(schema.spaceBan.userId, userId))).limit(1);
  return !!b;
}

/** Davet kodu: önce süreli/sınırlı davetler, sonra Evren'in kalıcı bağlantısı. */
export async function resolveInvite(code: string) {
  if (!/^[A-Za-z0-9]{6,16}$/.test(code)) return null;
  const [inv] = await db.select().from(schema.spaceInvite).where(eq(schema.spaceInvite.code, code)).limit(1);
  if (inv) {
    if ((inv.expiresAt && inv.expiresAt < new Date()) || (inv.maxUses && inv.uses >= inv.maxUses)) return null;
    const s = await getSpaceByIdWithCount(inv.spaceId);
    return s ? { ...s, invite: inv.code } : null;
  }
  const s = await getSpaceByInvite(code);
  return s ? { ...s, invite: null } : null;
}

async function getSpaceByIdWithCount(id: string) {
  const s = await getSpace(id);
  if (!s) return null;
  const [{ n }] = await db.select({ n: count() }).from(spaceMember).where(eq(spaceMember.spaceId, s.id));
  return { ...s, memberCount: n };
}

export async function leaveSpace(spaceId: string, userId: string) {
  await db.delete(spaceMember).where(and(eq(spaceMember.spaceId, spaceId), eq(spaceMember.userId, userId)));
}

export async function deleteSpace(spaceId: string) {
  await deleteMedia(`icon-s-${spaceId}`);
  await deleteMedia(`banner-s-${spaceId}`);
  await db.delete(room).where(eq(room.spaceId, spaceId)); // kanalların odaları ve mesajları
  await db.delete(space).where(eq(space.id, spaceId));
}

export async function regenerateInvite(spaceId: string) {
  const inviteCode = newInvite();
  await db.update(space).set({ inviteCode }).where(eq(space.id, spaceId));
  return inviteCode;
}

export async function listMySpaces(userId: string) {
  return db.select({ id: space.id, name: space.name, ownerId: space.ownerId, iconImage: space.iconImage, bannerImage: space.bannerImage })
    .from(spaceMember).innerJoin(space, eq(space.id, spaceMember.spaceId))
    .where(eq(spaceMember.userId, userId))
    .orderBy(asc(spaceMember.joinedAt));
}

export async function listChannels(spaceId: string) {
  return db.select({ id: channel.id, name: channel.name, kind: channel.kind, roomCode: room.code, roomId: channel.roomId, categoryId: channel.categoryId, slowmode: channel.slowmode, topic: channel.topic })
    .from(channel).innerJoin(room, eq(room.id, channel.roomId))
    .where(eq(channel.spaceId, spaceId))
    .orderBy(asc(channel.position), asc(channel.createdAt));
}

export async function getChannel(spaceId: string, channelId: string) {
  const [c] = await db.select({ id: channel.id, name: channel.name, kind: channel.kind, roomId: channel.roomId, roomCode: room.code, persistent: room.persistent, slowmode: channel.slowmode })
    .from(channel).innerJoin(room, eq(room.id, channel.roomId))
    .where(and(eq(channel.id, channelId), eq(channel.spaceId, spaceId))).limit(1);
  return c ?? null;
}

export type VoiceOccupant = { id: string; name: string; seed: string; mic: boolean; cam: boolean; screen: boolean };

/** Evren'in anlık durumu: kanallar, üyeler (çevrimiçi mi), ses kanallarında kimler var. */
export async function spaceState(spaceId: string, meId: string) {
  // Çevrimiçi göstergesi: sık yazma yapmamak için en fazla 20 saniyede bir güncelle
  await db.update(spaceMember).set({ lastSeenAt: new Date() })
    .where(and(eq(spaceMember.spaceId, spaceId), eq(spaceMember.userId, meId), lt(spaceMember.lastSeenAt, new Date(Date.now() - 20_000))));

  await touchPresence(meId);
  const [channels, members, roles, mroles, mine] = await Promise.all([
    listChannels(spaceId),
    db.select({ id: user.id, name: user.name, image: user.image, tag: user.tag, deco: user.avatarDecoration, nameStyle: user.nameStyle, role: spaceMember.role, lastSeenAt: user.lastSeenAt, status: user.status, customStatus: user.customStatus, nick: spaceMember.nick, timeoutUntil: spaceMember.timeoutUntil, activity: user.activity })
      .from(spaceMember).innerJoin(user, eq(user.id, spaceMember.userId))
      .where(eq(spaceMember.spaceId, spaceId))
      .orderBy(desc(user.lastSeenAt)).limit(500),
    listRoles(spaceId),
    memberRoles(spaceId),
    permsOf(spaceId, meId),
  ]);
  const now = Date.now();
  // Okunmamış yazı kanalları (katılmadan önceki mesajlar sayılmaz) ve okunmamışı olan Evrenler
  const [member] = await db.select({ joinedAt: spaceMember.joinedAt }).from(spaceMember).where(and(eq(spaceMember.spaceId, spaceId), eq(spaceMember.userId, meId))).limit(1);
  const unread = await unreadRooms(meId, channels.filter((c) => isTextKind(c.kind)).map((c) => c.roomId), member?.joinedAt ?? new Date());
  const voice = await voiceOccupants(spaceId, channels.filter((c) => !isTextKind(c.kind)).map((c) => c.roomCode));
  return {
    channels: channels.map(({ roomId, ...c }) => ({ ...c, unread: unread.has(roomId) })),
    unreadSpaces: await unreadSpaces(meId),
    members: members.map((m) => {
      const me = m.id === meId;
      // Görünmez: başkalarına çevrimdışı. Kendine gerçek durumunu gösteririz.
      const online = me || (m.status !== "invisible" && !!m.lastSeenAt && now - m.lastSeenAt.getTime() < ONLINE_MS);
      type P = "online" | "idle" | "dnd" | "invisible" | "offline";
      const presence: P = !online ? "offline" : m.status === "invisible" ? (me ? "invisible" : "offline") : (m.status as P);
      return { id: m.id, name: m.name, image: m.image, tag: m.tag, deco: m.deco, nameStyle: m.nameStyle, role: m.role, roleIds: mroles.get(m.id) ?? [], online: presence !== "offline", presence, customStatus: m.customStatus,
        nick: m.nick, activity: m.status === "invisible" && !me ? null : m.activity, timeoutUntil: m.timeoutUntil && m.timeoutUntil.getTime() > now ? m.timeoutUntil.getTime() : null };
    }),
    voice, // oda kodu → içerideki kişiler
    emojis: await listEmojis(spaceId),
    events: await upcomingEvents(spaceId, meId),
    stickers: await listStickers(spaceId),
    categories: await db.select({ id: schema.category.id, name: schema.category.name, position: schema.category.position })
      .from(schema.category).where(eq(schema.category.spaceId, spaceId)).orderBy(asc(schema.category.position)),
    roles: roles.map((r) => ({ id: r.id, name: r.name, color: r.color, position: r.position, permissions: r.permissions, hoist: r.hoist })),
    me: { perms: mine.perms, top: mine.top, owner: mine.owner },
  };
}

async function voiceOccupants(spaceId: string, codes: string[]): Promise<Record<string, VoiceOccupant[]>> {
  const out: Record<string, VoiceOccupant[]> = {};
  if (!codes.length) return out;
  if (mediaMode() === "p2p") {
    const rows = await db.select({ code: room.code, id: roomPeer.id, identity: roomPeer.identity, name: roomPeer.name, state: roomPeer.state })
      .from(roomPeer).innerJoin(room, eq(room.id, roomPeer.roomId))
      .where(and(eq(room.spaceId, spaceId), inArray(room.code, codes), eq(roomPeer.kicked, false), gt(roomPeer.lastSeen, new Date(Date.now() - 20_000))));
    for (const r of rows) {
      const st = r.state as { mic?: boolean; cam?: boolean; screen?: boolean };
      (out[r.code] ??= []).push({ id: r.id, name: r.name, seed: r.identity, mic: !!st.mic, cam: !!st.cam, screen: !!st.screen });
    }
    return out;
  }
  // LiveKit: sunucudan odadaki katılımcıları sor
  await Promise.all(codes.map(async (code) => {
    try {
      const list = await roomService().listParticipants(code);
      out[code] = list.map((p) => ({
        id: p.identity, name: p.name || "Katılımcı", seed: p.identity,
        mic: p.tracks.some((t) => t.source === TrackSource.MICROPHONE && !t.muted),
        cam: p.tracks.some((t) => t.source === TrackSource.CAMERA && !t.muted),
        screen: p.tracks.some((t) => t.source === TrackSource.SCREEN_SHARE),
      }));
    } catch { /* oda henüz yok */ }
  }));
  return out;
}

/**
 * Odaya kim girebilir? Evren kanalı → üyeler; DM → iki taraf. moderator: görüşmede susturma/atma yetkisi.
 */
export async function roomAccess(r: { id: string; spaceId: string | null; ownerId: string }, userId: string):
  Promise<{ ok: true; moderator: boolean } | { ok: false; error: string }> {
  if (r.spaceId) {
    if (!(await getMembership(r.spaceId, userId))) return { ok: false, error: "Bu kanala yalnızca Evren üyeleri girebilir" };
    const p = await permsOf(r.spaceId, userId);
    return { ok: true, moderator: has(p.perms, PERM.MUTE_MEMBERS) };
  }
  const d = await dmForRoom(r.id);
  if (d && (d.userA === userId || d.userB === userId)) return { ok: true, moderator: false };
  const grp = await groupForRoom(r.id);
  if (grp && (await isGroupMember(grp.id, userId))) return { ok: true, moderator: false };
  return { ok: false, error: "Bu görüşmeye giremezsin" };
}

/** Oda bir Evren kanalına aitse kanalın kimliği. */
export async function channelForRoom(roomId: string) {
  const [c] = await db.select({ id: channel.id, spaceId: channel.spaceId }).from(channel).where(eq(channel.roomId, roomId)).limit(1);
  return c ?? null;
}

export async function createCategory(spaceId: string, name: string) {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!clean) throw new Error("Kategori adı gerekli");
  const [{ n }] = await db.select({ n: count() }).from(schema.category).where(eq(schema.category.spaceId, spaceId));
  const id = randomUUID();
  await db.insert(schema.category).values({ id, spaceId, name: clean, position: n });
  return id;
}

/** Kategoriyi sil: içindeki kanallar silinmez, kategorisiz olur. */
export async function deleteCategory(spaceId: string, id: string) {
  const r = await db.delete(schema.category).where(and(eq(schema.category.id, id), eq(schema.category.spaceId, spaceId))).returning();
  return r.length > 0;
}

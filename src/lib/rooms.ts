import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

const { room, roomVisit } = schema;

/** Meet tarzı oda kodu: abc-defg-hij (yalnızca küçük harf, karışan harfler hariç). */
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
export function newRoomCode() {
  const part = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${part(3)}-${part(4)}-${part(3)}`;
}

export const ROOM_CODE_RE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

/** Kullanıcının yazdığı kodu veya tam bağlantıyı "abc-defg-hij" biçimine getirir. */
export function normalizeCode(input: string): string | null {
  const last = input.trim().toLowerCase().split(/[/?#]/).filter(Boolean).pop() ?? "";
  const letters = last.replace(/[^a-z]/g, "");
  if (letters.length !== 10) return null;
  const code = `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`;
  return ROOM_CODE_RE.test(code) ? code : null;
}

export type Room = typeof room.$inferSelect;

export async function createRoom(opts: { ownerId: string; name: string; kind: "meeting" | "stage"; persistent: boolean; spaceId?: string }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newRoomCode();
    const rows = await db
      .insert(room)
      .values({ id: randomUUID(), code, ...opts })
      .onConflictDoNothing({ target: room.code })
      .returning();
    if (rows[0]) return rows[0];
  }
  throw new Error("Oda kodu üretilemedi");
}

export async function getRoomByCode(code: string) {
  if (!ROOM_CODE_RE.test(code)) return null;
  const rows = await db.select().from(room).where(eq(room.code, code)).limit(1);
  return rows[0] ?? null;
}

export async function recordVisit(roomId: string, userId: string) {
  await db
    .insert(roomVisit)
    .values({ roomId, userId })
    .onConflictDoUpdate({ target: [roomVisit.roomId, roomVisit.userId], set: { lastJoinedAt: new Date() } });
}

/** "Odalarım": sahip olunan kalıcı odalar + son katılınan odalar, en yeni önce. */
export async function listMyRooms(userId: string) {
  const owned = await db
    .select()
    .from(room)
    .where(and(eq(room.ownerId, userId), eq(room.persistent, true), isNull(room.spaceId)))
    .orderBy(desc(room.createdAt));
  const visited = await db
    .select({ room, lastJoinedAt: roomVisit.lastJoinedAt })
    .from(roomVisit)
    .innerJoin(room, eq(room.id, roomVisit.roomId))
    .where(and(eq(roomVisit.userId, userId), eq(room.persistent, true), isNull(room.spaceId)))
    .orderBy(desc(roomVisit.lastJoinedAt))
    .limit(20);

  const seen = new Set<string>();
  const out: (Room & { mine: boolean; lastJoinedAt: Date | null })[] = [];
  const lastJoin = new Map(visited.map((v) => [v.room.id, v.lastJoinedAt]));
  for (const r of owned) { seen.add(r.id); out.push({ ...r, mine: true, lastJoinedAt: lastJoin.get(r.id) ?? null }); }
  for (const v of visited) if (!seen.has(v.room.id)) out.push({ ...v.room, mine: false, lastJoinedAt: v.lastJoinedAt });
  return out;
}

export async function deleteRoom(roomId: string, userId: string) {
  await db.delete(room).where(and(eq(room.id, roomId), eq(room.ownerId, userId)));
}

// ── Kilit ve bekleme odası ───────────────────────────────────────────────────

const REQUEST_TTL_MS = 30 * 60 * 1000;

export async function setLocked(roomId: string, locked: boolean) {
  await db.update(room).set({ locked }).where(eq(room.id, roomId));
}

export async function createJoinRequest(roomId: string, name: string, userId: string | null) {
  const id = randomUUID();
  await db.insert(schema.joinRequest).values({ id, roomId, name, userId });
  return id;
}

export async function getJoinRequest(roomId: string, id: string) {
  const rows = await db.select().from(schema.joinRequest)
    .where(and(eq(schema.joinRequest.id, id), eq(schema.joinRequest.roomId, roomId))).limit(1);
  const r = rows[0];
  if (!r || Date.now() - r.createdAt.getTime() > REQUEST_TTL_MS) return null;
  return r;
}

export async function listPendingRequests(roomId: string) {
  const since = new Date(Date.now() - REQUEST_TTL_MS);
  return db.select({ id: schema.joinRequest.id, name: schema.joinRequest.name, createdAt: schema.joinRequest.createdAt })
    .from(schema.joinRequest)
    .where(and(eq(schema.joinRequest.roomId, roomId), eq(schema.joinRequest.status, "pending"), gt(schema.joinRequest.createdAt, since)))
    .orderBy(schema.joinRequest.createdAt);
}

export async function decideJoinRequest(roomId: string, id: string, admit: boolean) {
  const rows = await db.update(schema.joinRequest)
    .set({ status: admit ? "admitted" : "denied" })
    .where(and(eq(schema.joinRequest.id, id), eq(schema.joinRequest.roomId, roomId), eq(schema.joinRequest.status, "pending")))
    .returning({ id: schema.joinRequest.id });
  return rows.length > 0;
}

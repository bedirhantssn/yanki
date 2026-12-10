import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

const { room } = schema;

/** Odanın iç kodu (abc-defg-hij): görüşme altyapısındaki oda adı. Kullanıcıya gösterilmez. */
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
export function newRoomCode() {
  const part = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return `${part(3)}-${part(4)}-${part(3)}`;
}

export const ROOM_CODE_RE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

export type Room = typeof room.$inferSelect;

/** Bir kanalın ya da DM'in arkasındaki oda (sesli görüşme ve mesajlar bu odada). */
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

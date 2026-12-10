import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, max } from "drizzle-orm";
import { db, schema } from "@/db";
import { ALL_PERMS, has, PERM } from "./permissions";

const { role, memberRole, space } = schema;
export type Role = typeof role.$inferSelect;

/** Kullanıcının bu Evren'deki yetkileri ve en yüksek rol sırası (sahip: hepsi, sonsuz). */
export async function permsOf(spaceId: string, userId: string) {
  const [s] = await db.select({ ownerId: space.ownerId }).from(space).where(eq(space.id, spaceId)).limit(1);
  if (!s) return { perms: 0, top: -1, owner: false };
  if (s.ownerId === userId) return { perms: ALL_PERMS, top: Number.MAX_SAFE_INTEGER, owner: true };
  const rows = await db.select({ permissions: role.permissions, position: role.position })
    .from(memberRole).innerJoin(role, eq(role.id, memberRole.roleId))
    .where(and(eq(memberRole.spaceId, spaceId), eq(memberRole.userId, userId)));
  return {
    perms: rows.reduce((a, r) => a | r.permissions, 0),
    top: rows.reduce((a, r) => Math.max(a, r.position), -1),
    owner: false,
  };
}

export async function can(spaceId: string, userId: string, bit: number) {
  return has((await permsOf(spaceId, userId)).perms, bit);
}

export async function listRoles(spaceId: string) {
  return db.select().from(role).where(eq(role.spaceId, spaceId)).orderBy(desc(role.position), asc(role.createdAt));
}

/** Üye → rol kimlikleri. */
export async function memberRoles(spaceId: string) {
  const rows = await db.select().from(memberRole).where(eq(memberRole.spaceId, spaceId));
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.userId, [...(m.get(r.userId) ?? []), r.roleId]);
  return m;
}

export async function createRole(spaceId: string, data: { name: string; color: string | null; permissions: number; hoist: boolean }, position?: number) {
  const [{ top }] = await db.select({ top: max(role.position) }).from(role).where(eq(role.spaceId, spaceId));
  const id = randomUUID();
  await db.insert(role).values({ id, spaceId, ...data, position: position ?? (top ?? 0) + 1 });
  return id;
}

export async function getRole(spaceId: string, roleId: string) {
  const [r] = await db.select().from(role).where(and(eq(role.id, roleId), eq(role.spaceId, spaceId))).limit(1);
  return r ?? null;
}

export async function updateRole(roleId: string, data: Partial<{ name: string; color: string | null; permissions: number; hoist: boolean }>) {
  await db.update(role).set(data).where(eq(role.id, roleId));
}

export async function deleteRole(roleId: string) {
  await db.delete(role).where(eq(role.id, roleId));
}

/** Üyenin rollerini verilen listeye eşitle (yalnızca izin verilen rollerle). */
export async function setMemberRoles(spaceId: string, userId: string, roleIds: string[]) {
  await db.delete(memberRole).where(and(eq(memberRole.spaceId, spaceId), eq(memberRole.userId, userId)));
  if (roleIds.length) await db.insert(memberRole).values(roleIds.map((roleId) => ({ spaceId, userId, roleId })));
}

export async function rolesByIds(spaceId: string, ids: string[]) {
  if (!ids.length) return [];
  return db.select().from(role).where(and(eq(role.spaceId, spaceId), inArray(role.id, ids)));
}

export { PERM };

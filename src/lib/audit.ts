import "server-only";
import { desc, eq, inArray, lt, and } from "drizzle-orm";
import { db, schema } from "@/db";

/** Denetim kaydına yaz. Hata olursa asıl işi bozmasın. */
export async function audit(spaceId: string, actorId: string, action: string, target?: { id?: string | null; name?: string | null }, detail?: string) {
  await db.insert(schema.auditLog).values({ spaceId, actorId, action, targetId: target?.id ?? null, targetName: target?.name?.slice(0, 100) ?? null, detail: detail?.slice(0, 300) ?? null }).catch(() => {});
}

export async function listAudit(spaceId: string, before?: number | null) {
  const a = schema.auditLog;
  const rows = await db.select().from(a).where(before ? and(eq(a.spaceId, spaceId), lt(a.id, before)) : eq(a.spaceId, spaceId)).orderBy(desc(a.id)).limit(50);
  const ids = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
  const users = ids.length ? await db.select({ id: schema.user.id, name: schema.user.name, image: schema.user.image }).from(schema.user).where(inArray(schema.user.id, ids)) : [];
  const um = new Map(users.map((u) => [u.id, u]));
  return rows.map((r) => ({ id: r.id, action: r.action, actor: r.actorId ? um.get(r.actorId) ?? null : null, targetId: r.targetId, targetName: r.targetName, detail: r.detail, at: r.createdAt.getTime() }));
}

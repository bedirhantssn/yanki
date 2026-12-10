import "server-only";
import { and, asc, eq, gt, inArray, or, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { spaceEvent: ev, eventInterest: ei } = schema;

/** Yaklaşan ve süren etkinlikler (bitenler gizlenir: bitişi yoksa başlangıçtan 6 saat sonra). */
export async function upcomingEvents(spaceId: string, me: string) {
  const now = new Date();
  const rows = await db.select().from(ev).where(and(eq(ev.spaceId, spaceId), or(gt(ev.endAt, now), and(isNull(ev.endAt), gt(ev.startAt, new Date(now.getTime() - 6 * 3600_000))))))
    .orderBy(asc(ev.startAt)).limit(50);
  const ids = rows.map((r) => r.id);
  const counts = ids.length ? await db.select({ id: ei.eventId, n: sql<number>`count(*)::int`, mine: sql<boolean>`bool_or(${ei.userId} = ${me})` }).from(ei).where(inArray(ei.eventId, ids)).groupBy(ei.eventId) : [];
  const cm = new Map(counts.map((c) => [c.id, c]));
  return rows.map((r) => ({
    id: r.id, name: r.name, description: r.description, startAt: r.startAt.getTime(), endAt: r.endAt?.getTime() ?? null,
    channelId: r.channelId, location: r.location, createdBy: r.createdBy, interested: cm.get(r.id)?.n ?? 0, me: !!cm.get(r.id)?.mine,
  }));
}

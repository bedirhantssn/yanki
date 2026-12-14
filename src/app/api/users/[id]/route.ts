import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { areFriends, relation } from "@/lib/friends";

/**
 * Profil kartı. Yalnızca kendine, arkadaşlarına ya da aynı Evren'de bulunduğun kişilere açık
 * (rastgele birinin profili kimlik numarasıyla taranamasın).
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/users/[id]">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  let { id } = await ctx.params;
  id = decodeURIComponent(id);
  // "@kullanıcıadı" ile de açılabilir (mesajdaki @bahsetmeye tıklayınca)
  if (id.startsWith("@")) {
    const [found] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.username, id.slice(1).toLowerCase())).limit(1);
    if (!found) return NextResponse.json({ error: "Profil bulunamadı" }, { status: 404 });
    id = found.id;
  }
  const m = schema.spaceMember;
  if (id !== session.user.id) {
    const mine = db.select({ s: m.spaceId }).from(m).where(eq(m.userId, session.user.id));
    const [shared] = await db.select({ s: m.spaceId }).from(m).where(and(eq(m.userId, id), inArray(m.spaceId, mine))).limit(1);
    if (!shared && !(await areFriends(session.user.id, id))) return NextResponse.json({ error: "Profil bulunamadı" }, { status: 404 });
  }
  const u = schema.user;
  const [p] = await db.select({
    id: u.id, name: u.name, image: u.image, tag: u.tag, bannerImage: u.bannerImage, username: u.username, displayUsername: u.displayUsername, status: u.status, customStatus: u.customStatus,
    bio: u.bio, bannerColor: u.bannerColor, deco: u.avatarDecoration, effect: u.profileEffect, nameStyle: u.nameStyle, theme: u.profileTheme, activity: u.activity, createdAt: u.createdAt,
  }).from(u).where(eq(u.id, id)).limit(1);
  if (!p) return NextResponse.json({ error: "Profil bulunamadı" }, { status: 404 });
  // Görünmez olan başkalarına çevrimdışı görünür
  const status = id !== session.user.id && p.status === "invisible" ? "offline" : p.status;
  const { displayUsername, ...rest } = p;
  return NextResponse.json({ ...rest, username: displayUsername ?? p.username, status, createdAt: p.createdAt.getTime(), relation: await relation(session.user.id, id) });
}

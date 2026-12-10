import { NextResponse } from "next/server";
import { inArray, asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import { listMySpaces } from "@/lib/spaces";
import { listDms, listFriends } from "@/lib/friends";

/** Hızlı geçiş (Ctrl+K) için gidilebilecek her yer: Evrenler, kanallar, DM'ler, arkadaşlar. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const me = session.user.id;
  const [spaces, dms, f] = await Promise.all([listMySpaces(me), listDms(me), listFriends(me)]);
  const ids = spaces.map((s) => s.id);
  const channels = ids.length
    ? await db.select({ id: schema.channel.id, name: schema.channel.name, kind: schema.channel.kind, spaceId: schema.channel.spaceId })
      .from(schema.channel).where(inArray(schema.channel.spaceId, ids)).orderBy(asc(schema.channel.position))
    : [];
  const spaceName = new Map(spaces.map((s) => [s.id, s.name]));
  return NextResponse.json({
    spaces: spaces.map((s) => ({ id: s.id, name: s.name, icon: s.iconImage })),
    channels: channels.map((c) => ({ ...c, spaceName: spaceName.get(c.spaceId) ?? "" })),
    dms: dms.map((d) => ({ id: d.id, userId: d.user.id, name: d.user.name, image: d.user.image })),
    friends: f.friends.map((x) => ({ id: x.id, name: x.name, username: x.username, image: x.image })),
  });
}

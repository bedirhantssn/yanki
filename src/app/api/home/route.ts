import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { unreadSpaces } from "@/lib/messages";
import { groupCalls, listGroups } from "@/lib/groups";
import { activeFriends, incomingCalls, listDms, listFriends, touchPresence } from "@/lib/friends";

/** Ana ekran: arkadaşlar (çevrimiçi mi), bekleyen istekler, DM listesi, "Şimdi Aktif". */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const me = session.user.id;
  await touchPresence(me);
  const [f, dms, groups] = await Promise.all([listFriends(me), listDms(me), listGroups(me)]);
  const [active, calls, gcalls] = await Promise.all([activeFriends(f.friends.map((x) => x.id)), incomingCalls(me), groupCalls(me)]);
  return NextResponse.json({ ...f, dms, groups, active, calls, groupCalls: gcalls, unreadSpaces: await unreadSpaces(me) });
}

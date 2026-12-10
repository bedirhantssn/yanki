import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { unreadSpaces } from "@/lib/messages";
import { activeFriends, incomingCalls, listDms, listFriends, touchPresence } from "@/lib/friends";

/** Ana ekran: arkadaşlar (çevrimiçi mi), bekleyen istekler, DM listesi, "Şimdi Aktif". */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const me = session.user.id;
  await touchPresence(me);
  const [f, dms] = await Promise.all([listFriends(me), listDms(me)]);
  const [active, calls] = await Promise.all([activeFriends(f.friends.map((x) => x.id)), incomingCalls(me)]);
  return NextResponse.json({ ...f, dms, active, calls, unreadSpaces: await unreadSpaces(me) });
}

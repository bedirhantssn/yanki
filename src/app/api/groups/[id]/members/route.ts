import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { addMembers, getGroup } from "@/lib/groups";

/** Gruba arkadaşlarını ekle ({ userIds }). */
export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/members">) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const grp = await getGroup(session.user.id, (await ctx.params).id);
  if (!grp) return NextResponse.json({ error: "Grup bulunamadı" }, { status: 404 });
  const { userIds } = await readJson<{ userIds: string[] }>(req);
  if (!Array.isArray(userIds) || userIds.some((x) => typeof x !== "string")) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const r = await addMembers(grp.id, session.user.id, userIds);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json(r);
}

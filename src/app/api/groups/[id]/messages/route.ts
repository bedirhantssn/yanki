import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { messagesGet, messagesPost } from "@/lib/messages";
import { getGroup, touchGroup } from "@/lib/groups";

async function load(ctx: RouteContext<"/api/groups/[id]/messages">) {
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 }) };
  const grp = await getGroup(session.user.id, (await ctx.params).id);
  if (!grp) return { error: NextResponse.json({ error: "Grup bulunamadı" }, { status: 404 }) };
  return { session, grp };
}

export async function GET(req: Request, ctx: RouteContext<"/api/groups/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  return NextResponse.json(await messagesGet(l.grp.roomId, l.session.user.id, req.url));
}

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/messages">) {
  const l = await load(ctx);
  if (l.error) return l.error;
  const r = await messagesPost(l.grp.roomId, l.session.user, await readJson(req));
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  if ("message" in r) await touchGroup(l.grp.id);
  return NextResponse.json(r);
}

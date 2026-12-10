import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readJson } from "@/lib/room-access";
import { rateLimited } from "@/lib/rate-limit";
import { createGroup } from "@/lib/groups";

/** Grup DM oluştur ({ userIds, name }). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  if (await rateLimited(`group:${session.user.id}`, 10, 3600)) return NextResponse.json({ error: "Çok fazla grup oluşturdun, biraz bekle" }, { status: 429 });
  const { userIds, name } = await readJson<{ userIds: string[]; name: string }>(req);
  if (!Array.isArray(userIds) || userIds.some((x) => typeof x !== "string")) return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  const r = await createGroup(session.user.id, userIds, typeof name === "string" ? name : null);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json(r);
}

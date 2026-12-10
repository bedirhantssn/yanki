import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { sendRequest } from "@/lib/friends";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";

/** Kullanıcı adıyla arkadaşlık isteği gönder. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  if (await rateLimited(`friend:${session.user.id}`, 20, 600)) return NextResponse.json({ error: "Çok fazla istek gönderdin, biraz bekle" }, { status: 429 });
  const { username } = await readJson<{ username: string }>(req);
  const r = await sendRequest(session.user.id, typeof username === "string" ? username : "");
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json(r);
}

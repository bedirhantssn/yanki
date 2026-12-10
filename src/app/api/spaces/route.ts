import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { createSpace } from "@/lib/spaces";
import { rateLimited } from "@/lib/rate-limit";
import { readJson } from "@/lib/room-access";

/** Yeni Evren oluştur (içinde #genel ve bir ses kanalıyla). */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  const { name } = await readJson<{ name: string }>(req);
  const clean = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 50) : "";
  if (!clean) return NextResponse.json({ error: "Evren adı gerekli" }, { status: 400 });
  if (await rateLimited(`space:${session.user.id}`, 10, 3600)) {
    return NextResponse.json({ error: "Kısa sürede çok fazla Evren oluşturdun" }, { status: 429 });
  }
  const id = await createSpace(session.user.id, clean);
  return NextResponse.json({ id });
}

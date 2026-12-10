"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { createRoom, deleteRoom, normalizeCode } from "@/lib/rooms";
import { rateLimited } from "@/lib/rate-limit";

/** Hesap başına saatte en fazla 30 oda. */
const tooMany = (userId: string) => rateLimited(`room:${userId}`, 30, 3600);

/** Hemen başlayan tek seferlik görüşme (Meet'teki "Yeni toplantı"). */
export async function startInstantMeeting() {
  const session = await getSession();
  if (!session) redirect("/giris?next=/");
  if (await tooMany(session.user.id)) redirect("/?hata=cok-oda");
  const r = await createRoom({ ownerId: session.user.id, name: `${session.user.name} ile görüşme`, kind: "meeting", persistent: false });
  redirect(`/${r.code}`);
}

/** Kalıcı oda: bağlantısı hep aynı kalır, "Odalarım"da görünür. */
export async function createPersistentRoom(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/giris?next=/");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80) || "Yeni oda";
  const kind = formData.get("kind") === "stage" ? "stage" : "meeting";
  if (await tooMany(session.user.id)) redirect("/?hata=cok-oda");
  const r = await createRoom({ ownerId: session.user.id, name, kind, persistent: true });
  revalidatePath("/");
  redirect(`/${r.code}`);
}

export async function joinByCode(_prev: { error?: string } | undefined, formData: FormData) {
  const code = normalizeCode(String(formData.get("code") ?? ""));
  if (!code) return { error: "Geçerli bir kod veya bağlantı girin (ör. abc-defg-hij)." };
  redirect(`/${code}`);
}

export async function removeRoom(roomId: string) {
  const session = await getSession();
  if (!session) return;
  await deleteRoom(roomId, session.user.id);
  revalidatePath("/");
}

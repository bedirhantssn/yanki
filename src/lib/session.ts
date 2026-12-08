import "server-only";
import { headers } from "next/headers";
import { auth } from "./auth";

/** Sunucu bileşenlerinde geçerli oturumu döndürür (yoksa null). */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

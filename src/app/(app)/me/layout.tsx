import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { AppSkeleton } from "@/components/splash";
import { HomeApp } from "@/components/home/home-app";
import { getSession } from "@/lib/session";
import { listMySpaces } from "@/lib/spaces";

export const metadata: Metadata = { title: "Arkadaşlar — TopXCosmun" };

/** Ana ekran (arkadaşlar ve DM'ler). Arayüz yerleşimde; alt sayfalar yalnızca adresi belirler. */
export default function MeLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppSkeleton />}>
      <Loader />
      {children}
    </Suspense>
  );
}

async function Loader() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/giris?next=/me");
  const u = session.user;
  const spaces = await listMySpaces(u.id);
  return <HomeApp spaces={spaces} me={{ id: u.id, name: u.name, username: u.username ?? null, email: u.email, image: u.image ?? null, deco: u.avatarDecoration ?? null, nameStyle: u.nameStyle ?? null }} />;
}

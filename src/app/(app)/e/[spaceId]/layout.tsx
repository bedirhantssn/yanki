import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { connection } from "next/server";
import type { Metadata } from "next";
import { AppSkeleton } from "@/components/splash";
import { SpaceApp } from "@/components/space/space-app";
import { getSession } from "@/lib/session";
import { getMembership, getSpace, listMySpaces, spaceState } from "@/lib/spaces";

export const metadata: Metadata = { title: "Evren — TopXCosmun" };

/**
 * Evren ekranı yerleşimi. Kanal değişince yalnızca alt sayfa değişir; bu yerleşim (ve içindeki ses
 * bağlantısı) yerinde kalır. Bu yüzden arayüzün tamamı burada.
 */
export default function SpaceLayout({ params, children }: LayoutProps<"/e/[spaceId]">) {
  return (
    <Suspense fallback={<AppSkeleton />}>
      <Loader params={params} />
      {children}
    </Suspense>
  );
}

async function Loader({ params }: { params: LayoutProps<"/e/[spaceId]">["params"] }) {
  const { spaceId } = await params;
  await connection();
  const session = await getSession();
  if (!session) redirect(`/giris?next=/e/${spaceId}`);
  const u = session.user;
  const [space, member] = await Promise.all([getSpace(spaceId), getMembership(spaceId, u.id)]);
  if (!space || !member) return <NoAccess />;
  const [spaces, state] = await Promise.all([listMySpaces(u.id), spaceState(spaceId, u.id)]);
  return (
    <SpaceApp
      space={{ id: space.id, name: space.name, ownerId: space.ownerId, iconImage: space.iconImage, bannerImage: space.bannerImage }}
      spaces={spaces}
      initial={state}
      me={{ id: u.id, name: u.name, username: u.username ?? null, email: u.email, image: u.image ?? null, deco: u.avatarDecoration ?? null, nameStyle: u.nameStyle ?? null }}
    />
  );
}

/** Evren yok ya da üye değil: hangisi olduğunu söylemeden (var olup olmadığı sızmasın) bilgi ver. */
function NoAccess() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <h1 className="text-3xl font-bold">Bu Evren&apos;e erişimin yok</h1>
      <p className="max-w-md text-muted">Evren silinmiş olabilir ya da henüz üyesi değilsin. Katılmak için bir üyeden davet bağlantısı iste.</p>
      <Link href="/me" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Ana ekrana dön</Link>
    </div>
  );
}

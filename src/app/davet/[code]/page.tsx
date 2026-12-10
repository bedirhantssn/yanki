import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { Splash } from "@/components/splash";
import { JoinSpaceButton } from "@/components/space/join-button";
import { planetStyle } from "@/lib/planet";
import { getSession } from "@/lib/session";
import { getMembership, getSpaceByInvite } from "@/lib/spaces";

export const metadata: Metadata = {
  title: "Evren daveti — TopXCosmun",
  openGraph: { title: "Bir Evren'e davet edildin — TopXCosmun", description: "Davet bağlantısına dokun, topluluğa katıl.", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

export default function Page({ params }: PageProps<"/davet/[code]">) {
  return (
    <Suspense fallback={<Splash />}>
      <Invite params={params} />
    </Suspense>
  );
}

async function Invite({ params }: { params: PageProps<"/davet/[code]">["params"] }) {
  const { code } = await params;
  await connection();
  const [space, session] = await Promise.all([getSpaceByInvite(code), getSession()]);
  if (space && session && (await getMembership(space.id, session.user.id))) redirect(`/e/${space.id}`);

  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <div className="glass-card w-full max-w-sm rounded-3xl p-8 text-center">
        <div className="mb-6 flex justify-center"><Logo /></div>
        {space ? (
          <>
            <span className="mx-auto flex h-24 w-24 items-center justify-center rounded-full text-3xl font-bold text-white shadow-[0_0_70px_rgb(155_92_255/0.45)]" style={planetStyle(space.id)}>
              {space.name.trim().slice(0, 2).toLocaleUpperCase("tr")}
            </span>
            <p className="mt-5 text-sm text-muted">Bir Evren&apos;e davet edildin</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{space.name}</h1>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-muted">
              <span className="h-2 w-2 rounded-full bg-muted" /> {space.memberCount.toLocaleString("tr-TR")} üye
            </p>
            <div className="mt-6">
              {session ? (
                <JoinSpaceButton code={code} />
              ) : (
                <div className="space-y-3">
                  <Link href={`/giris?next=/davet/${code}`} className="block rounded-full brand-gradient glow py-3 font-semibold text-white">Katılmak için giriş yap</Link>
                  <Link href={`/kayit?next=/davet/${code}`} className="block text-sm text-primary hover:underline">Hesabın yok mu? Kayıt ol</Link>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Davet geçersiz</h1>
            <p className="mt-2 text-muted">Bu davet bağlantısı yenilenmiş ya da Evren silinmiş olabilir. Gönderen kişiden yeni bir bağlantı iste.</p>
            <Link href="/" className="mt-6 inline-block rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Ana sayfa</Link>
          </>
        )}
      </div>
    </main>
  );
}

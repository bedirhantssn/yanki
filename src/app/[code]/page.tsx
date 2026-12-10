import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Meeting } from "@/components/meeting/meeting";
import { Splash } from "@/components/splash";
import { Logo } from "@/components/logo";
import { getSession } from "@/lib/session";
import { mailEnabled } from "@/lib/mail";
import { getRoomByCode, recordVisit } from "@/lib/rooms";
import { canEnterRoom, channelForRoom } from "@/lib/spaces";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Görüşme — TopXCosmun",
  // Kendi openGraph nesnesi kökteki görseli ezer; görseli burada da veriyoruz
  openGraph: { title: "Görüşmeye katıl — TopXCosmun", description: "İndirme gerekmez: bağlantıya dokun, tarayıcından katıl.", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

export default function RoomPage({ params }: PageProps<"/[code]">) {
  return (
    <Suspense fallback={<Splash />}>
      <RoomLoader params={params} />
    </Suspense>
  );
}

async function RoomLoader({ params }: { params: PageProps<"/[code]">["params"] }) {
  const { code } = await params;
  await connection(); // oda bilgisi her istekte veritabanından okunur (önceden çizilmez)
  const [room, session] = await Promise.all([getRoomByCode(code), getSession()]);
  if (!room) return <RoomNotFound code={code} />;
  // Evren kanalı: üyeyi Evren ekranındaki kanala götür, üye olmayana bilgi ver
  if (room.spaceId) {
    if (!(await canEnterRoom(room.spaceId, session?.user.id))) return <SpaceOnly loggedIn={!!session} code={code} />;
    const c = await channelForRoom(room.id);
    if (c) redirect(`/e/${c.spaceId}/${c.id}`);
  }

  const u = session?.user;
  if (u) await recordVisit(room.id, u.id);

  return (
    <Meeting
      room={{ code: room.code, name: room.name, kind: room.kind, isOwner: u?.id === room.ownerId, persistent: room.persistent, locked: room.locked }}
      me={u ? { id: u.id, name: u.name, username: u.username ?? null, email: u.email, image: u.image ?? null, emailVerified: mailEnabled() ? u.emailVerified : undefined } : null}
    />
  );
}

function RoomNotFound({ code }: { code: string }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <h1 className="text-3xl font-bold">Bu görüşme bulunamadı</h1>
      <p className="max-w-md text-muted">
        <span className="font-mono">{decodeURIComponent(code).slice(0, 40)}</span> kodlu bir oda yok. Kodu kontrol et ya da yeni bir görüşme başlat.
      </p>
      <Link href="/" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white hover:brightness-110">Ana sayfaya dön</Link>
    </div>
  );
}

function SpaceOnly({ loggedIn, code }: { loggedIn: boolean; code: string }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <h1 className="text-3xl font-bold">Bu kanal bir Evren&apos;e ait</h1>
      <p className="max-w-md text-muted">Bu ses kanalına yalnızca Evren üyeleri girebilir. Bir üyeden davet bağlantısı iste.</p>
      {loggedIn
        ? <Link href="/" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Ana sayfa</Link>
        : <Link href={`/giris?next=/${code}`} className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white">Giriş yap</Link>}
    </div>
  );
}

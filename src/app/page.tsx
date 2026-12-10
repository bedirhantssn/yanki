import { Suspense } from "react";
import { Home } from "@/components/home";
import { Splash } from "@/components/splash";
import { getSession } from "@/lib/session";
import { mailEnabled } from "@/lib/mail";
import { listMyRooms } from "@/lib/rooms";
import { listMySpaces } from "@/lib/spaces";

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <HomeLoader />
    </Suspense>
  );
}

async function HomeLoader() {
  const session = await getSession();
  const u = session?.user;
  const [rooms, spaces] = u ? await Promise.all([listMyRooms(u.id), listMySpaces(u.id)]) : [[], []];
  return (
    <Home
      me={u ? { id: u.id, name: u.name, username: u.username ?? null, email: u.email, image: u.image ?? null, emailVerified: mailEnabled() ? u.emailVerified : undefined } : null}
      rooms={rooms.map((r) => ({ id: r.id, code: r.code, name: r.name, kind: r.kind, mine: r.mine }))}
      spaces={spaces.map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { LogoMark } from "@/components/logo";
import { getSession } from "@/lib/session";

export default function Home() {
  return (
    <Suspense fallback={<Splash />}>
      <App />
    </Suspense>
  );
}

async function App() {
  const session = await getSession();
  if (!session) redirect("/giris");
  const u = session.user;
  return (
    <AppShell
      me={{ id: u.id, name: u.name, username: u.username ?? null, email: u.email, image: u.image ?? null }}
    />
  );
}

function Splash() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="animate-pulse"><LogoMark size={56} /></div>
    </div>
  );
}

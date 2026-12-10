import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Landing } from "@/components/home";
import { Splash } from "@/components/splash";
import { getSession } from "@/lib/session";

/** Giriş yapmışsa ana ekrana (arkadaşlar ve Evrenler), yapmamışsa tanıtım sayfası. */
export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  if (await getSession()) redirect("/me");
  return <Landing />;
}

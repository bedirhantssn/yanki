import { Suspense } from "react";
import { connection } from "next/server";
import { AuthForm } from "@/components/auth-form";
import { Splash } from "@/components/splash";
import { googleEnabled } from "@/lib/auth";

export const metadata = { title: "Kayıt ol — TopXCosmun" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <Form />
    </Suspense>
  );
}

// Google anahtarları sunucu başlarken okunur (derleme anında değil), bu yüzden istek anında işlenir.
async function Form() {
  await connection();
  return <AuthForm mode="register" googleEnabled={googleEnabled} />;
}

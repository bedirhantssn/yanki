import { Suspense } from "react";
import { connection } from "next/server";
import { ForgotPasswordForm } from "@/components/password-forms";
import { Splash } from "@/components/splash";
import { mailEnabled } from "@/lib/mail";

export const metadata = { title: "Şifremi unuttum — TopXCosmun" };

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <Form />
    </Suspense>
  );
}

// E-posta ayarı sunucu başlarken okunur (derleme anında değil).
async function Form() {
  await connection();
  return <ForgotPasswordForm mailEnabled={mailEnabled()} />;
}

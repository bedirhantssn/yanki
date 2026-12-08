import { AuthForm } from "@/components/auth-form";
import { googleEnabled } from "@/lib/auth";

export const metadata = { title: "Kayıt ol — Yankı" };

export default function Page() {
  return <AuthForm mode="register" googleEnabled={googleEnabled} />;
}

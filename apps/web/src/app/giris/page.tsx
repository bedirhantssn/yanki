import { AuthForm } from "@/components/auth-form";
import { googleEnabled } from "@/lib/auth";

export const metadata = { title: "Giriş yap — Yankı" };

export default function Page() {
  return <AuthForm mode="login" googleEnabled={googleEnabled} />;
}

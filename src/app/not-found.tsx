import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Sayfa bulunamadı — TopXCosmun" };

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <Logo />
      <h1 className="text-3xl font-bold">Sayfa bulunamadı</h1>
      <p className="max-w-md text-muted">Aradığın sayfa yok ya da taşınmış. Bir görüşmeye katılmak istiyorsan bağlantıyı tekrar kontrol et.</p>
      <Link href="/" className="rounded-full brand-gradient px-6 py-2.5 font-semibold text-white hover:brightness-110">Ana sayfaya dön</Link>
    </div>
  );
}

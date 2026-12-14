import { VoiceHost } from "@/components/app/voice-host";
import { QuickSwitcher } from "@/components/app/quick-switcher";
import { Notifier } from "@/components/app/notifier";
import { ProfileHost } from "@/components/profile-host";

/**
 * Giriş yapmış kullanıcının ekranları (Evrenler, arkadaşlar, DM'ler). Ses bağlantısı burada yaşar;
 * bu yüzden bu ekranlar arasında gezinirken görüşme kopmaz.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <VoiceHost>{children}<QuickSwitcher /><Notifier /><ProfileHost /></VoiceHost>;
}

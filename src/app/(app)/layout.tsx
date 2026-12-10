import { VoiceHost } from "@/components/app/voice-host";

/**
 * Giriş yapmış kullanıcının ekranları (Evrenler, arkadaşlar, DM'ler). Ses bağlantısı burada yaşar;
 * bu yüzden bu ekranlar arasında gezinirken görüşme kopmaz.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <VoiceHost>{children}</VoiceHost>;
}

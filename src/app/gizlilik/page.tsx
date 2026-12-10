import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Gizlilik ve KVKK Aydınlatma Metni — TopXCosmun" };

// TASLAK: Bu metin genel bir başlangıç şablonudur, hukuki danışmanlık değildir.
// Yayına almadan önce bir hukukçuya kontrol ettirin ve [köşeli parantezli] alanları doldurun.
export default function PrivacyPage() {
  return (
    <div className="min-h-full">
      <header className="flex items-center justify-between px-6 py-4">
        <Link href="/" aria-label="Ana sayfa"><Logo /></Link>
      </header>
      <main className="prose-yanki mx-auto max-w-3xl px-6 pb-20">
        <div role="note" className="mb-8 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
          Taslak metin: yayına almadan önce hukukçu kontrolünden geçirilmeli ve köşeli parantezli alanlar doldurulmalıdır.
        </div>

        <h1 className="text-3xl font-bold">Gizlilik ve KVKK Aydınlatma Metni</h1>
        <p className="mt-2 text-sm text-muted">Son güncelleme: [tarih]</p>

        <Section title="1. Veri sorumlusu">
          <p>6698 sayılı Kişisel Verilerin Korunması Kanunu (&quot;KVKK&quot;) kapsamında veri sorumlusu: [ad soyad / şirket unvanı], [adres], [e-posta].</p>
        </Section>

        <Section title="2. Hangi verileri işliyoruz?">
          <ul>
            <li><b>Hesap bilgileri</b> (hesap açarsan): görünen ad, kullanıcı adı, e-posta adresi, şifrenin geri döndürülemez özeti (şifrenin kendisi saklanmaz). Google ile girersen Google&apos;ın paylaştığı ad, e-posta ve profil bilgisi.</li>
            <li><b>Misafir bilgileri</b>: görüşmeye katılırken yazdığın ad.</li>
            <li><b>Görüşme verileri</b>: ses, görüntü ve ekran paylaşımı görüşme sırasında anlık olarak iletilir; <b>TopXCosmun bunları kaydetmez</b>.</li>
            <li><b>Mesajlar</b>: kalıcı odalarda yazılan mesajlar, yazanın adıyla birlikte saklanır ve odaya katılan herkes görebilir. Tek seferlik görüşmelerdeki mesajlar saklanmaz.</li>
            <li><b>Teknik veriler</b>: oturum için IP adresi ve tarayıcı bilgisi, oluşturduğun ve girdiğin odaların listesi.</li>
          </ul>
        </Section>

        <Section title="3. Amaç ve hukuki sebep">
          <p>Veriler; hesabının oluşturulması ve güvenliği, görüşme hizmetinin sunulması, kalıcı oda sohbetinin tutulması ve kötüye kullanımın önlenmesi amacıyla, KVKK m.5/2-c (sözleşmenin ifası) ve m.5/2-f (meşru menfaat) hukuki sebeplerine dayanılarak işlenir.</p>
        </Section>

        <Section title="4. Kimlere aktarılıyor?">
          <ul>
            <li><b>LiveKit</b> (ses/görüntü altyapısı, [LiveKit Cloud kullanılıyorsa: ABD merkezli LiveKit, Inc.]): görüşme akışlarını iletir.</li>
            <li><b>Barındırma sağlayıcısı</b>: [sağlayıcı adı ve ülkesi].</li>
            <li><b>E-posta servisi</b>: [ör. Resend] — doğrulama ve şifre sıfırlama e-postaları için.</li>
          </ul>
          <p>Yurt dışında bulunan hizmet sağlayıcılara aktarım KVKK m.9 kapsamında [açık rıza / standart sözleşme / diğer dayanak] ile yapılır.</p>
        </Section>

        <Section title="5. Ne kadar süre saklıyoruz?">
          <ul>
            <li>Hesap bilgileri: hesabını silene kadar.</li>
            <li>Kalıcı oda mesajları: oda silinene kadar.</li>
            <li>Oturum kayıtları: en fazla 30 gün.</li>
            <li>Katılma istekleri (bekleme odası): 30 dakika sonra geçersiz olur.</li>
          </ul>
        </Section>

        <Section title="6. Haklarınız (KVKK m.11)">
          <p>Kişisel verilerinin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltilmesini veya silinmesini isteme, itiraz etme ve zararın giderilmesini talep etme haklarına sahipsin. Başvurularını [e-posta] adresine iletebilirsin.</p>
        </Section>

        <Section title="7. Çerezler">
          <p>Yalnızca oturumunu açık tutmak için zorunlu bir çerez kullanıyoruz. Reklam veya takip çerezi kullanılmıyor.</p>
        </Section>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-3 leading-relaxed text-text/90 [&_li]:ml-5 [&_li]:list-disc [&_li]:py-0.5">
      <h2 className="text-xl font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}

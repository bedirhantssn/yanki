# TopXCosmun — ürün planı

Tarayıcıda çalışan, Discord tarzı topluluk ve sesli sohbet uygulaması (Aralık 2026). İndirme gerekmez.

## Kapsam

| Özellik | Durum |
|---|---|
| Kayıt / giriş (e-posta veya kullanıcı adı), şifre sıfırlama (e-posta servisi varsa) | ✅ |
| **Evrenler** (topluluklar): oluştur, davet bağlantısı, ayrıl, sil | ✅ |
| Yazı kanalları (kalıcı mesajlar), ses ve sahne kanalları (tıkla ve bağlan) | ✅ |
| Ses bağlantısı tüm ekranlar arasında gezinirken kopmaz; "Ses bağlantısı kuruldu" paneli | ✅ |
| Ekran yayını: yayın üstte büyük, katılımcılar altta | ✅ |
| **Roller ve yetkiler**: Yönetici, Evren'i yönet, Kanalları yönet, Rolleri yönet, Üyeleri at, Üyeleri sustur; rol hiyerarşisi | ✅ |
| Üye listesi rollere göre gruplu, rol renkleri | ✅ |
| **Arkadaşlar**: kullanıcı adıyla ekle, bekleyen istekler, çevrimiçi / tümü | ✅ |
| **Özel mesajlar (DM)** ve DM'den sesli arama ("seni arıyor" bildirimi) | ✅ |
| Profil: resim, afiş rengi, hakkımda, özel durum, **etiket** (adın yanında) | ✅ |
| Durumlar: çevrimiçi / boşta / rahatsız etmeyin / görünmez | ✅ |
| Ayarlar: cihaz seçimi, mikrofon testi, ses izolasyonu / stüdyo, tema ve arka plan | ✅ |
| Kalabalık kanallar (>6 kişi) için LiveKit; TURN sunucusu | İsteğe bağlı |
| Okunmamış mesaj sayaçları, bildirimler, mesaj düzenleme/silme, emoji tepkileri | Sırada |

## Altyapı

- Next.js 16 + Tailwind, Better Auth, Drizzle + PostgreSQL (Neon), Vercel.
- Ses/görüntü: varsayılan olarak tarayıcılar arası doğrudan bağlantı (WebRTC, `src/components/meeting/mesh.ts`);
  `LIVEKIT_*` tanımlıysa LiveKit.
- Gerçek zamanlılık: kısa aralıklı istekler (Vercel'de kalıcı WebSocket yok).

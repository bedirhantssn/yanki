# TopXCosmun — Araştırma ve Başlangıç Planı

Discord, Google Meet ve Zoom incelenerek hazırlandı (Aralık 2026).

## 1. Ürün kapsamı — Meet tarzı, kalıcı odalı

> **Yön değişikliği (8 Aralık 2026):** Discord'a çok benzediği için Discord tarzı sunucu/kanal yapısı bırakıldı.
> Temel Google Meet: indirme yok, bağlantıyla katıl, misafirler hesapsız girer. Discord'dan yalnızca **kalıcı odalar** fikri alındı.

| Özellik | Durum |
|---|---|
| Ana sayfa: "Yeni görüşme" (hemen başlat / kalıcı oda), "Kodla katıl", "Odalarım" | ✅ 2. adım |
| Oda bağlantısı `abc-defg-hij`, tam bağlantı yapıştırınca da çalışır | ✅ 2. adım |
| Misafir katılımı (yalnızca ad) | ✅ 2. adım |
| Katılmadan önce kontrol: kamera önizleme, mikrofon seviyesi, cihaz seçimi | ✅ 2. adım |
| Görüşme ekranı: kontrol çubuğu, ekran paylaşımı, el kaldırma, sohbet/kişiler/bilgi paneli, Ctrl+D / Ctrl+E | ✅ |
| Sahne odası: sahip konuşur, diğerleri dinleyici; söz iste → sahip söz verir / geri alır | ✅ 3. adım |
| Başkalarını görmek/duymak, konuşan göstergesi, giriş/çıkış bildirimleri (LiveKit) | ✅ 3. adım |
| Görüşme içi sohbet herkese anlık iletilir | ✅ 3. adım |
| Kalıcı odalarda sohbet geçmişi (son 100 + "Daha eski mesajlar"); tek seferlik görüşmede saklanmaz | ✅ 4. adım |
| Oda kilidi + bekleme odası, sahibinin susturması / çıkarması | ✅ |
| Şifremi unuttum, e-posta doğrulama (Resend) | ✅ |
| Telefon görünümü, PWA (ana ekrana ekle) | ✅ |
| Gizlilik / KVKK aydınlatma metni | 🟡 taslak — hukukçu onayı gerekli |
| Arka plan bulanıklaştırma, gelişmiş gürültü engelleme (Krisp), kayıt, altyazı | Sonra |

## 2. Mimari

```
[Tarayıcı / PWA]  ── HTTPS (REST) ──►  [API sunucusu]  ──►  [PostgreSQL]
       │                                     │
       ├── WebSocket (mesaj, presence) ──► [Gateway] ◄─► [Redis pub/sub]
       │
       └── WebRTC (ses/görüntü, UDP) ──► [SFU: LiveKit]  (token API'den gelir)
                                                │
                                         [TURN: coturn / LiveKit dahili]
```

- **SFU zorunlu.** Discord, Meet ve Zoom'un üçü de medyayı sunucu üzerinden yönlendiriyor (P2P değil). Bu hem çok kişili odaları ölçekler hem de kullanıcı IP'lerini gizler.
- **Sinyal ve medya ayrı.** Discord'da da sinyal (Elixir) ve ses sunucuları ayrı servisler; bir kanalın tüm ses odaları aynı ses sunucusuna atanır.
- **Mesajlaşma gateway'i** her kullanıcı oturumu için bir bağlantı tutar; sunucu (guild) olaylarını Redis pub/sub ile dağıtır.

## 3. Önerilen teknoloji yığını

| Katman | Öneri | Neden |
|---|---|---|
| Ön yüz | **Next.js (React) + TypeScript + Tailwind CSS + shadcn/ui** | Modern web tasarımı hızlı çıkar; koyu tema, bileşen kütüphanesi hazır |
| Durum yönetimi | Zustand + TanStack Query | Basit, gerçek zamanlı güncellemelere uygun |
| Ses/görüntü | **LiveKit** (açık kaynak, Apache 2.0, kendi sunucunda barındırılabilir) | Oda yönetimi, React bileşenleri, ekran paylaşımı, simulcast, TURN hazır. mediasoup daha esnek ama sinyalleşmeyi kendin yazarsın; Janus GPL ve telefon odaklı |
| Arka uç API | **Node.js (NestJS veya Fastify) + TypeScript** | Ön yüzle aynı dil; LiveKit sunucu SDK'sı var |
| Gerçek zamanlı mesaj | Socket.IO veya ham WebSocket + **Redis** | Çok sunuculu ölçek için pub/sub |
| Veritabanı | **PostgreSQL + Prisma/Drizzle** | Başlangıç için yeterli. Discord'un ScyllaDB'si milyarlarca mesaj ölçeği içindir, şimdi gereksiz |
| Dosya/medya | S3 uyumlu depolama (MinIO / Cloudflare R2) | Avatar, ek dosyalar |
| Kimlik doğrulama | Auth.js veya Lucia; JWT + yenileme token'ı | Google ile giriş kolay |
| Altyapı | Docker Compose (geliştirme), tek VPS ile başla | LiveKit UDP portları açık bir sunucu ister |

Alternatif (daha ileri ölçek): gateway'i Elixir/Phoenix ile yazmak (Discord'un yolu) ya da Go. MVP için gereksiz.

## 4. Veri modeli

- `user`, `session`, `account`, `verification` — Better Auth (giriş sistemi)
- `room` (kod, ad, tür: `meeting` | `stage`, sahibi, kalıcı mı)
- `room_visit` (hangi kullanıcı hangi odaya en son ne zaman girdi → "Odalarım")
- `room_message` (oda sohbeti; misafirlerin hesabı olmadığı için yazar adı metin olarak da tutulur)

## 5. Arayüz (Meet akışı)

1. **Ana sayfa** — büyük başlık, "Yeni görüşme" ve kod kutusu; giriş yapınca altında "Odalarım" kartları
2. **Katılmadan önce** — solda büyük kamera önizlemesi ve mikrofon seviyesi, sağda oda adı, misafir için ad kutusu, "Şimdi katıl"
3. **Görüşme** — tam ekran görüntü ızgarası; altta saat + oda adı | mikrofon, kamera, ekran paylaş, el kaldır, ayrıl | bilgi, kişiler, mesajlar
4. **Ayrıldın** — "Tekrar katıl" / "Ana sayfaya dön"

## 6. Güvenlik ve kalite gereksinimleri

- Tüm medya DTLS-SRTP ile şifreli (WebRTC varsayılanı); uçtan uca şifreleme (Discord'un DAVE'i gibi) sonraki aşama
- LiveKit erişim token'ları yalnızca API'de, kısa ömürlü üretilir; izin kontrolü sunucuda
- Hız sınırlama (mesaj spam'i), dosya yükleme boyut/tür kontrolü
- TURN sunucusu: kurumsal ağ ve NAT arkasındaki kullanıcılar için şart
- İzleme: Prometheus + Grafana; LiveKit metrikleri hazır geliyor
- Discord'un 25 Mart 2026 ses kesintisi dersi: yapılandırma değişikliklerini kademeli dağıt, ses yönlendirme servisinin aşırı yükte çökmemesini sağla

## 7. Yol haritası

| Aşama | Durum | Çıktı |
|---|---|---|
| 0. Kurulum | ✅ | Next.js monorepo, Docker Compose: Postgres, Redis, LiveKit |
| 1. Hesaplar | ✅ | Kayıt/giriş (e-posta veya kullanıcı adı), profil, isteğe bağlı Google |
| 2. Meet akışı | ✅ | Ana sayfa, kalıcı/tek seferlik odalar, misafir girişi, katılmadan önce kontrol, görüşme ekranı |
| 3. Gerçek ses ve görüntü | ✅ | LiveKit: giriş anahtarı, 16:9 ızgara (16'lık sayfalar), konuşan halkası, ekran paylaşımı, anlık sohbet, el kaldırma, sahne izinleri |
| 4. Sohbet geçmişi | ✅ | Mesajlar sunucu üzerinden: LiveKit anahtarıyla kimlik doğrulama, hız sınırı, kalıcı odada kayıt |
| 5. Yayına alma | 🟡 hazır, sunucu bekleniyor — DEPLOY.md | Sunucu, alan adı, HTTPS, TURN; LiveKit kendi sunucumuzda mı / Cloud mu kararı |
| 6. Cila | | PWA, bildirimler, gürültü engelleme, arka plan bulanıklaştırma |

## 8. Verilen kararlar

| Konu | Karar |
|---|---|
| Ürün türü | ~~Karma Discord + Meet~~ → **Meet tarzı, kalıcı odalı** (8 Aralık 2026 güncellemesi) |
| Barındırma | Açık. Geliştirmede LiveKit yerel Docker'da çalışıyor; kendi sunucumuz mu LiveKit Cloud mu sonra seçilecek |
| Oda boyutu | Sınırsız (aşağıya bakın) |
| Ad | **TopXCosmun** ("sesin topluluğu"). Uygulama mağazalarında bu adla bir sesli sohbet uygulaması bulunmadı; marka tescili ve alan adı ayrıca kontrol edilmeli |

## 9. Sınırsız oda nasıl olur

Tek bir sunucunun kaldırabileceği bağlantı sayısı sınırlı, bu yüzden "sınırsız" üç teknikle sağlanır:

1. **İki tür oda.** Ses/görüntü odası (herkes konuşabilir, pratikte onlarca/yüzlerce kişi) ve **Sahne** (birkaç konuşmacı, sınırsız dinleyici; Discord Stage / Zoom Webinar gibi). Dinleyici "söz iste" ile konuşmacı olur.
2. **Seçici abonelik.** İstemci yalnızca ekranda görünen ve konuşan kişilerin görüntüsünü alır; ızgara sayfalanır. LiveKit'te `adaptiveStream` + `dynacast` + simulcast.
3. **Çok düğümlü LiveKit.** Redis ile birden fazla LiveKit sunucusu aynı odayı paylaşır; on binlerce dinleyicide CDN üzerinden canlı yayına (HLS/WHEP) geçiş seçeneği.

LiveKit ayarında `max_participants: 0` (sınırsız) olarak bırakıldı.

## 10. Marka kimliği

- **Logo:** Yuvarlatılmış karede bir nokta ve dışa yayılan iki ses dalgası (`src/components/logo.tsx`)
- **Yazı tipi:** Geist Sans / Geist Mono
- **Varsayılan tema koyu**, açık tema da var. Saf siyah yerine laciverte çalan tonlar (2026 trendleri ve okunabilirlik önerileri bu yönde)

| Ad | Koyu | Açık | Kullanım |
|---|---|---|---|
| Gece (zemin) | `#0B0E14` | `#F4F6FA` | Arka plan |
| Panel | `#11151F` | `#FFFFFF` | Kenar çubukları |
| **Kozmik Mavi** | `#4C8DFF` | `#2F6FE8` | Ana vurgu, butonlar, bağlantılar |
| **Nebula Moru** | `#9B5CFF` | `#7C3AED` | İkinci vurgu |
| **Marka geçişi** | mavi → mor (135°) | | Logo, seçili sunucu, konuşan halkası |
| Başarılı | `#3DDC97` | | Çevrimiçi, bağlandı |
| Uyarı | `#FFB547` | | Boşta |
| Tehlike | `#FF5A6E` | | Ayrıl, susturuldu |

Discord'un "blurple"ından bilinçli olarak uzak durduk; markanın kimliği düz bir renk değil, mavi→mor geçişi; bu onu ayırt edici kılıyor.

## Kaynaklar

- Discord, WebRTC ile 2,5 milyon eşzamanlı ses kullanıcısı: https://discord.com/blog/how-discord-handles-two-and-half-million-concurrent-voice-users-using-webrtc
- Discord, Elixir ölçekleme: https://discord.com/blog/how-discord-scaled-elixir-to-5-000-000-concurrent-users
- Discord, trilyonlarca mesaj depolama (ScyllaDB): https://discord.com/blog/how-discord-stores-trillions-of-messages
- Discord, 25.03.2026 ses kesintisi: https://discord.com/blog/behind-the-scenes-of-the-3-25-26-voice-outage
- SFU karşılaştırması (mediasoup / Janus / LiveKit): https://www.forasoft.com/learn/video-streaming/articles-streaming/sfu-comparison-mediasoup-janus-livekit-jitsi-pion
- Açık kaynak WebRTC medya sunucuları 2026: https://webrtc.ventures/2026/06/open-source-webrtc-media-servers/
- 2026 arayüz renk trendleri: https://updivision.com/blog/post/ui-color-trends-to-watch-in-2026
- Açık kaynak Discord alternatifleri (Stoat, Element): https://engadget.com/2193599/open-source-discord-alternatives-what-stoat-and-element-actually-fix

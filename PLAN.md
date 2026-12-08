# Yankı — Araştırma ve Başlangıç Planı

Discord, Google Meet ve Zoom incelenerek hazırlandı (Aralık 2026).

## 1. Ürün kapsamı (ilk sürüm / MVP)

| Özellik | Kaynak ilham | MVP'de? |
|---|---|---|
| Hesap, giriş (e-posta + Google ile giriş) | Hepsi | Evet |
| Sunucular (topluluklar) ve kanallar | Discord | Evet |
| Yazılı mesajlaşma (gerçek zamanlı, geçmiş) | Discord | Evet |
| Sesli kanal: tıkla-katıl, kim konuşuyor göstergesi | Discord | Evet |
| Görüntülü görüşme ve ekran paylaşımı | Meet / Zoom | Evet |
| Davet bağlantısı ile katılma | Meet | Evet |
| Arkadaşlar, DM, çevrimiçi durumu (presence) | Discord | Evet |
| Roller ve izinler | Discord | Basit hali |
| Gürültü engelleme, bekleme odası, kayıt, altyazı | Meet / Zoom | Sonra |
| Mobil uygulama | Hepsi | Sonra (PWA ile başla) |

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

## 4. Veri modeli (ilk taslak)

- `User` (id, kullanıcı adı, e-posta, avatar, durum)
- `Server` (id, ad, ikon, sahip)
- `Member` (kullanıcı ↔ sunucu, roller)
- `Role` (izin bit maskesi, Discord gibi)
- `Channel` (id, sunucu, tür: `text` | `voice`, sıra)
- `Message` (id, kanal, yazar, içerik, ekler, düzenlenme zamanı)
- `Invite` (kod, sunucu, son kullanma)
- `Friendship` / `DirectChannel`

## 5. Arayüz (Discord düzeni + Meet sadeliği)

1. Sol dar şerit: sunucu ikonları
2. Kanal listesi: metin ve ses kanalları, ses kanalında kimlerin olduğu
3. Orta: mesaj akışı veya görüntü ızgarası (konuşan kişi vurgulu kenarlık)
4. Sağ: üye listesi, çevrimiçi durumu
5. Alt çubuk: mikrofon, kulaklık, kamera, ekran paylaş, ayrıl
6. Koyu/açık tema, klavye kısayolları (bas-konuş dahil), mobil uyumlu düzen

## 6. Güvenlik ve kalite gereksinimleri

- Tüm medya DTLS-SRTP ile şifreli (WebRTC varsayılanı); uçtan uca şifreleme (Discord'un DAVE'i gibi) sonraki aşama
- LiveKit erişim token'ları yalnızca API'de, kısa ömürlü üretilir; izin kontrolü sunucuda
- Hız sınırlama (mesaj spam'i), dosya yükleme boyut/tür kontrolü
- TURN sunucusu: kurumsal ağ ve NAT arkasındaki kullanıcılar için şart
- İzleme: Prometheus + Grafana; LiveKit metrikleri hazır geliyor
- Discord'un 25 Mart 2026 ses kesintisi dersi: yapılandırma değişikliklerini kademeli dağıt, ses yönlendirme servisinin aşırı yükte çökmemesini sağla

## 7. Yol haritası

| Aşama | Süre (tahmini) | Çıktı |
|---|---|---|
| 0. Kurulum | 1 hafta | Monorepo (pnpm + Turborepo), Docker Compose: Postgres, Redis, LiveKit |
| 1. Hesap + sunucu/kanal | 1–2 hafta | Giriş, sunucu oluşturma, davet |
| 2. Yazılı sohbet | 2 hafta | Gerçek zamanlı mesaj, geçmiş, yazıyor göstergesi |
| 3. Sesli kanal | 2 hafta | LiveKit ile katıl/ayrıl, sessize alma, konuşan göstergesi |
| 4. Görüntü + ekran paylaşımı | 1–2 hafta | Izgara görünümü, ekran paylaşma |
| 5. Cila | sürekli | DM, arkadaşlar, roller, bildirimler, PWA |

## 8. Verilen kararlar

| Konu | Karar |
|---|---|
| Ürün türü | Karma: Discord gibi topluluk (sunucu, kanal, mesaj) + Meet/Zoom gibi toplantı (davet bağlantısı, görüntü, ekran paylaşımı) |
| Barındırma | Açık. Geliştirmede LiveKit yerel Docker'da çalışıyor; kendi sunucumuz mu LiveKit Cloud mu sonra seçilecek |
| Oda boyutu | Sınırsız (aşağıya bakın) |
| Ad | **Yankı** ("sesin topluluğu"). Uygulama mağazalarında bu adla bir sesli sohbet uygulaması bulunmadı; marka tescili ve alan adı ayrıca kontrol edilmeli |

## 9. Sınırsız oda nasıl olur

Tek bir sunucunun kaldırabileceği bağlantı sayısı sınırlı, bu yüzden "sınırsız" üç teknikle sağlanır:

1. **İki tür oda.** Ses/görüntü odası (herkes konuşabilir, pratikte onlarca/yüzlerce kişi) ve **Sahne** (birkaç konuşmacı, sınırsız dinleyici; Discord Stage / Zoom Webinar gibi). Dinleyici "söz iste" ile konuşmacı olur.
2. **Seçici abonelik.** İstemci yalnızca ekranda görünen ve konuşan kişilerin görüntüsünü alır; ızgara sayfalanır. LiveKit'te `adaptiveStream` + `dynacast` + simulcast.
3. **Çok düğümlü LiveKit.** Redis ile birden fazla LiveKit sunucusu aynı odayı paylaşır; on binlerce dinleyicide CDN üzerinden canlı yayına (HLS/WHEP) geçiş seçeneği.

LiveKit ayarında `max_participants: 0` (sınırsız) olarak bırakıldı.

## 10. Marka kimliği

- **Logo:** Yuvarlatılmış karede bir nokta ve dışa yayılan iki ses dalgası (`apps/web/src/components/logo.tsx`)
- **Yazı tipi:** Geist Sans / Geist Mono
- **Varsayılan tema koyu**, açık tema da var. Saf siyah yerine laciverte çalan tonlar (2026 trendleri ve okunabilirlik önerileri bu yönde)

| Ad | Koyu | Açık | Kullanım |
|---|---|---|---|
| Gece (zemin) | `#0B0E14` | `#F4F6FA` | Arka plan |
| Panel | `#11151F` | `#FFFFFF` | Kenar çubukları |
| **Yankı Mavisi** | `#4C8DFF` | `#2F6FE8` | Ana vurgu, butonlar, bağlantılar |
| **Gece Moru** | `#9B5CFF` | `#7C3AED` | İkinci vurgu |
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

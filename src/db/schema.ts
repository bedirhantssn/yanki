import {
  pgTable, text, timestamp, boolean, pgEnum, primaryKey, index, jsonb, bigserial, bigint, integer, type AnyPgColumn, uniqueIndex,
} from "drizzle-orm/pg-core";

// ── Kimlik doğrulama tabloları (Better Auth'un beklediği yapı) ─────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),                 // görünen ad
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  username: text("username").unique(),          // @kullanici_adi (username eklentisi)
  displayUsername: text("display_username"),
  status: text("status").notNull().default("online"), // online | idle | dnd | invisible
  customStatus: text("custom_status"),          // "Kod yazıyorum 🚀" gibi
  bio: text("bio"),                             // profil kartındaki "Hakkımda"
  bannerColor: text("banner_color"),            // profil afişinin rengi (#rrggbb)
  bannerImage: text("banner_image"),            // profil afişi resmi (/api/media/…)
  tag: text("tag"),
  activity: jsonb("activity").$type<{ type: "playing" | "listening" | "watching" | "streaming" | "competing"; name: string; details?: string | null; since: number } | null>(), // "Oynuyor: …"
  avatarDecoration: text("avatar_decoration"), // avatar çerçevesi (lib/cosmetics.ts)
  profileEffect: text("profile_effect"),       // profil kartı efekti (alev, yıldız yağmuru…)
  nameStyle: text("name_style"),               // renkli/parlayan ad stili
  profileTheme: text("profile_theme"),         // profil kartı teması "#üst,#alt"
  lastSeenAt: timestamp("last_seen_at"),        // çevrimiçi göstergesi (uygulama açıkken birkaç saniyede bir)                             // adın yanındaki etiket ("FQAN" gibi, 2–6 karakter)
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("session_user_idx").on(t.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),     // "credential" | "google"
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),                    // yalnızca karma (hash) saklanır
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("account_user_idx").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ── Odalar: her ses/yazı kanalının ve DM'in arkasındaki görüşme odası ──────────────────────────────────

// meeting: herkes konuşabilir · stage: birkaç konuşmacı, sınırsız dinleyici
export const roomKind = pgEnum("room_kind", ["meeting", "stage"]);

export const room = pgTable("room", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),          // abc-defg-hij (bağlantıdaki kod)
  name: text("name").notNull(),
  kind: roomKind("kind").notNull().default("meeting"),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  persistent: boolean("persistent").notNull().default(true), // (eski alan; kanallar ve DM'ler hep kalıcı)
  // Bir Evren'in kanalına aitse dolu: o zaman yalnızca Evren üyeleri girebilir
  spaceId: text("space_id").references((): AnyPgColumn => space.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("room_owner_idx").on(t.ownerId)]);

// Odadaki yazılı mesajlar (kanal, DM ve görüşme içi sohbet). Yazarın adı da saklanır.
export const roomMessage = pgTable("room_message", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  authorIdentity: text("author_identity").notNull(), // yazanın hesap kimliği
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  // Değişiklik zamanı (yeni, düzenleme, tepki, silme): açık sohbetler "şundan beri değişenler"i çeker
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  editedAt: timestamp("edited_at"),
  deleted: boolean("deleted").notNull().default(false), // silinen mesaj iz olarak kalır ki herkesten kalksın
  replyToId: text("reply_to_id"),               // yanıtlanan mesaj (silinse de iz kalır)
  pinnedAt: timestamp("pinned_at"),             // sabitlenme zamanı (boşsa sabit değil)
  attachments: jsonb("attachments").$type<Attachment[]>(), // dosya/resim/GIF/çıkartma ekleri
  threadId: text("thread_id"),                  // konu mesajıysa: konuyu başlatan mesaj (ana akışta görünmez)
  threadName: text("thread_name"),              // bu mesajdan konu açıldıysa konunun adı
}, (t) => [index("room_message_room_time_idx").on(t.roomId, t.createdAt), index("room_message_room_upd_idx").on(t.roomId, t.updatedAt), index("room_message_thread_idx").on(t.threadId, t.createdAt)]);

/** Bağlantı önizlemesi önbelleği (Open Graph). */
export const linkPreview = pgTable("link_preview", {
  url: text("url").primaryKey(),
  data: jsonb("data").$type<{ title?: string; description?: string; image?: string; site?: string; color?: string } | null>(),
  fetchedAt: timestamp("fetched_at").notNull().defaultNow(),
});

// ── Sunucusuz görüşme (LiveKit yokken): tarayıcılar birbirine doğrudan (WebRTC) bağlanır.
// Bağlantı kurmak için gereken kısa mesajlar (teklif/cevap/ağ adayı) bu tablolardan geçer.

/** Odadaki kişi (bir sekme = bir kayıt). lastSeen birkaç saniyede bir yenilenir; yenilenmeyen ayrılmış sayılır. */
export const roomPeer = pgTable("room_peer", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  identity: text("identity").notNull(), // hesap kimliği
  name: text("name").notNull(),
  role: text("role").notNull(), // owner | speaker | listener
  state: jsonb("state").$type<Record<string, unknown>>().notNull().default({}),
  kicked: boolean("kicked").notNull().default(false),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("room_peer_room_idx").on(t.roomId, t.lastSeen)]);

/** Kişiden kişiye (toPeer) veya odadaki herkese (toPeer boş) giden kısa mesajlar. Birkaç dakika sonra silinir. */
export const roomSignal = pgTable("room_signal", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  fromPeer: text("from_peer").notNull(),
  toPeer: text("to_peer"),
  kind: text("kind").notNull(),
  data: jsonb("data"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("room_signal_room_idx").on(t.roomId, t.id)]);

// ── Hız sınırı ───────────────────────────────────────────────────────────────
// Vercel'de her istek farklı bir sunucuda çalışabilir; sayaçlar bu yüzden bellekte değil veritabanında.

/** Better Auth'un giriş/kayıt denemeleri için kullandığı tablo (rateLimit.storage = "database"). */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** Uygulamanın kendi sayaçları (sohbet, katılma, oda açma): sabit pencere. */
export const appRateLimit = pgTable("app_rate_limit", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start").notNull(),
});

// ── Evrenler (topluluklar) ────────────────────────────────────────────────────
// Bir Evren'in üyeleri ve kanalları var. Her kanal arkasında kalıcı bir "room" taşır:
// yazı kanalının mesajları room_message'da, ses kanalının görüşmesi o odada.

export const space = pgTable("space", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  inviteCode: text("invite_code").notNull().unique(),
  iconImage: text("icon_image"),     // Evren logosu (/api/media/…); yoksa gezegen + baş harfler
  bannerImage: text("banner_image"), // Evren afişi (kanal listesinin üstünde)
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const spaceMember = pgTable("space_member", {
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("member"), // owner | member
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(), // çevrimiçi göstergesi
  nick: text("nick"),                           // bu Evren'deki takma ad
  timeoutUntil: timestamp("timeout_until"),     // zaman aşımı: bu zamana kadar yazamaz, tepki veremez
}, (t) => [primaryKey({ columns: [t.spaceId, t.userId] }), index("space_member_user_idx").on(t.userId)]);

/** Evren'den yasaklananlar: davetle geri giremez. */
export const spaceBan = pgTable("space_ban", {
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  reason: text("reason"),
  bannedBy: text("banned_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.spaceId, t.userId] })]);

/** Süreli / sınırlı davet bağlantıları (Evren'in kalıcı bağlantısı space.inviteCode). */
export const spaceInvite = pgTable("space_invite", {
  code: text("code").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at"),
  maxUses: integer("max_uses"),
  uses: integer("uses").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("space_invite_space_idx").on(t.spaceId)]);

/** Denetim kaydı: kim, ne zaman, ne yaptı. */
export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetId: text("target_id"),
  targetName: text("target_name"),
  detail: text("detail"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("audit_log_space_idx").on(t.spaceId, t.createdAt)]);

/** Evren etkinlikleri. */
export const spaceEvent = pgTable("space_event", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  startAt: timestamp("start_at").notNull(),
  endAt: timestamp("end_at"),
  channelId: text("channel_id"),  // ses/sahne kanalında ise
  location: text("location"),     // ya da serbest yer ("Discord dışı", adres, bağlantı)
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("space_event_space_idx").on(t.spaceId, t.startAt)]);

export const eventInterest = pgTable("event_interest", {
  eventId: text("event_id").notNull().references(() => spaceEvent.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.eventId, t.userId] })]);

export const channelKind = pgEnum("channel_kind", ["text", "voice", "stage", "forum", "announcement"]);

/** Kanal kategorisi ("Genel", "Oyun"…): kanalları başlıklar altında toplar. */
export const category = pgTable("category", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
}, (t) => [index("category_space_idx").on(t.spaceId)]);

export const channel = pgTable("channel", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  categoryId: text("category_id").references(() => category.id, { onDelete: "set null" }),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: channelKind("kind").notNull(),
  position: integer("position").notNull().default(0),
  slowmode: integer("slowmode").notNull().default(0), // saniye: üye bu aralıkla bir mesaj atabilir
  topic: text("topic"),                               // kanal konusu (başlıkta görünür)
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("channel_space_idx").on(t.spaceId, t.position)]);

// Profil resimleri. Tarayıcıda 256×256'ya küçültülüp gönderilir (birkaç on KB); user.image bu tabloya
// işaret eden sürümlü bir adres tutar: /api/avatar/<kullanıcı>?v=<zaman>.
export const userAvatar = pgTable("user_avatar", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: text("data").notNull(), // base64
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ── Arkadaşlar ve özel mesajlar ───────────────────────────────────────────────

/** Arkadaşlık: istek gönderen → alan. Kabul edilince status "accepted". */
export const friendship = pgTable("friendship", {
  requesterId: text("requester_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  addresseeId: text("addressee_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // pending | accepted
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.requesterId, t.addresseeId] }), index("friendship_addressee_idx").on(t.addresseeId)]);

/** İki kişi arasındaki özel mesaj kanalı. userA < userB (sıralı) → aynı ikili için tek kayıt. */
export const dm = pgTable("dm", {
  id: text("id").primaryKey(),
  userA: text("user_a").notNull().references(() => user.id, { onDelete: "cascade" }),
  userB: text("user_b").notNull().references(() => user.id, { onDelete: "cascade" }),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  lastMessageAt: timestamp("last_message_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("dm_pair_idx").on(t.userA, t.userB), index("dm_b_idx").on(t.userB)]);

/** Grup DM (en fazla 10 kişi). */
export const groupDm = pgTable("group_dm", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  name: text("name"),
  ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
  lastMessageAt: timestamp("last_message_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const groupDmMember = pgTable("group_dm_member", {
  groupId: text("group_id").notNull().references(() => groupDm.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index("group_dm_member_user_idx").on(t.userId)]);

/** Ses panosu: Evren'e yüklenen kısa sesler (ses /api/media/sound-<kimlik>). */
export const soundboardSound = pgTable("soundboard_sound", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  emoji: text("emoji"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("soundboard_space_idx").on(t.spaceId)]);

// ── Roller ────────────────────────────────────────────────────────────────────

/** Evren rolü. permissions: yetki bitleri (src/lib/permissions.ts). hoist: üye listesinde ayrı grup. */
export const role = pgTable("role", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color"),
  position: integer("position").notNull().default(0), // büyük olan üstte
  permissions: integer("permissions").notNull().default(0),
  hoist: boolean("hoist").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("role_space_idx").on(t.spaceId)]);

export const memberRole = pgTable("member_role", {
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  roleId: text("role_id").notNull().references(() => role.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.userId, t.roleId] }), index("member_role_space_idx").on(t.spaceId)]);

// Afişler ve Evren logoları. Tarayıcıda küçültülüp gönderilir; adres sürümlüdür: /api/media/<anahtar>?v=<zaman>.
// Anahtar: "banner-u-<kullanıcı>", "icon-s-<evren>", "banner-s-<evren>".
export const media = pgTable("media", {
  key: text("key").primaryKey(),
  mime: text("mime").notNull(),
  data: text("data").notNull(), // base64
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ── Tepkiler ve okunma ─────────────────────────────────────────────────────────

export const reaction = pgTable("reaction", {
  messageId: text("message_id").notNull().references(() => roomMessage.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  emoji: text("emoji").notNull(),
}, (t) => [primaryKey({ columns: [t.messageId, t.userId, t.emoji] })]);

export type Attachment = { url: string; name: string; size: number; mime: string; w?: number; h?: number; sticker?: boolean };

/** Evrene özel emojiler (mesajda <:ad:kimlik> olarak yazılır; resim /api/media/emoji-<kimlik>). */
export const spaceEmoji = pgTable("space_emoji", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  animated: boolean("animated").notNull().default(false),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("space_emoji_space_idx").on(t.spaceId)]);

/** Evrene özel çıkartmalar (resim /api/media/sticker-<kimlik>). */
export const spaceSticker = pgTable("space_sticker", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => space.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("space_sticker_space_idx").on(t.spaceId)]);

/** "Yazıyor…" göstergesi: son birkaç saniyede yazanlar. */
export const typing = pgTable("typing", {
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  at: timestamp("at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.roomId, t.userId] })]);

/** Kullanıcının bir yazı kanalını / DM'i en son ne zaman okuduğu (okunmamış işaretleri için). */
export const readState = pgTable("read_state", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  roomId: text("room_id").notNull().references(() => room.id, { onDelete: "cascade" }),
  lastReadAt: timestamp("last_read_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.roomId] })]);

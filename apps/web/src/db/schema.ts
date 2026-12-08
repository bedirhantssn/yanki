import {
  pgTable, text, timestamp, boolean, integer, pgEnum, primaryKey, index, uniqueIndex,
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

// ── Uygulama tabloları (2. ve 3. adımda kullanılacak) ──────────────────────

export const channelKind = pgEnum("channel_kind", ["text", "voice", "stage"]);

export const server = pgTable("server", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon"),
  ownerId: text("owner_id").notNull().references(() => user.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const member = pgTable("member", {
  serverId: text("server_id").notNull().references(() => server.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  nickname: text("nickname"),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.serverId, t.userId] }), index("member_user_idx").on(t.userId)]);

export const role = pgTable("role", {
  id: text("id").primaryKey(),
  serverId: text("server_id").notNull().references(() => server.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color"),
  permissions: text("permissions").notNull().default("0"), // bit maskesi (bigint metin olarak)
  position: integer("position").notNull().default(0),
});

export const memberRole = pgTable("member_role", {
  serverId: text("server_id").notNull(),
  userId: text("user_id").notNull(),
  roleId: text("role_id").notNull().references(() => role.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.serverId, t.userId, t.roleId] })]);

export const channel = pgTable("channel", {
  id: text("id").primaryKey(),
  serverId: text("server_id").notNull().references(() => server.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: channelKind("kind").notNull().default("text"),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("channel_server_idx").on(t.serverId)]);

export const message = pgTable("message", {
  id: text("id").primaryKey(),
  channelId: text("channel_id").notNull().references(() => channel.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => user.id),
  content: text("content").notNull(),
  editedAt: timestamp("edited_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("message_channel_time_idx").on(t.channelId, t.createdAt)]);

export const invite = pgTable("invite", {
  code: text("code").primaryKey(),
  serverId: text("server_id").notNull().references(() => server.id, { onDelete: "cascade" }),
  creatorId: text("creator_id").notNull().references(() => user.id),
  maxUses: integer("max_uses"),
  uses: integer("uses").notNull().default(0),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const friendship = pgTable("friendship", {
  requesterId: text("requester_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  addresseeId: text("addressee_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"), // pending | accepted | blocked
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.requesterId, t.addresseeId] }),
  uniqueIndex("friendship_pair_idx").on(t.addresseeId, t.requesterId),
]);

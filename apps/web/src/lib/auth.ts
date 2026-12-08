import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { db, schema } from "@/db";

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
    : undefined;

/** Google ile giriş yalnızca anahtarlar tanımlıysa açılır. */
export const googleEnabled = Boolean(google);

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  socialProviders: google,
  user: {
    additionalFields: {
      status: { type: "string", defaultValue: "online", input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,      // 30 gün
    updateAge: 60 * 60 * 24,           // günde bir yenile
  },
  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 32 }),
    nextCookies(),                     // sunucu eylemlerinde çerezleri ayarlar; listede son olmalı
  ],
});

export type Session = typeof auth.$Infer.Session;

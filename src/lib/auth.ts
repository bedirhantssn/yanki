import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { db, schema } from "@/db";
import { mailEnabled, mailTemplate, sendMail } from "./mail";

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
      rateLimit: schema.rateLimit,
    },
  }),
  // Giriş/kayıt/şifre sıfırlama denemelerine sınır. Sayaçlar veritabanında: Vercel'de istekler
  // farklı sunuculara düşse de sınır tutar. (Better Auth'un varsayılan kuralları: ör. girişte 10 sn'de 3 deneme.)
  rateLimit: { enabled: process.env.NODE_ENV === "production", storage: "database", window: 60, max: 100 },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60,      // 1 saat
    revokeSessionsOnPasswordReset: true,       // şifre değişince diğer cihazlardaki oturumlar kapanır
    sendResetPassword: async ({ user, url }) => {
      const m = mailTemplate({
        title: "Şifreni sıfırla",
        intro: `Merhaba ${user.name}, TopXCosmun hesabın için şifre sıfırlama isteği aldık.`,
        button: "Yeni şifre belirle",
        url,
        note: "Bu bağlantı 1 saat geçerlidir. İsteği sen yapmadıysan bu e-postayı yok sayabilirsin.",
      });
      await sendMail(user.email, "TopXCosmun: şifre sıfırlama", m.html, m.text);
    },
  },
  emailVerification: {
    sendOnSignUp: mailEnabled(), // e-posta servisi yoksa kayıtta boşuna "gönderildi" denmesin
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      const m = mailTemplate({
        title: "E-postanı doğrula",
        intro: `Merhaba ${user.name}, TopXCosmun'a hoş geldin! Hesabını doğrulamak için butona tıkla.`,
        button: "E-postamı doğrula",
        url,
        note: "Bu hesabı sen açmadıysan bu e-postayı yok sayabilirsin.",
      });
      await sendMail(user.email, "TopXCosmun: e-postanı doğrula", m.html, m.text);
    },
  },
  socialProviders: google,
  user: {
    additionalFields: {
      status: { type: "string", defaultValue: "online", input: false },
      avatarDecoration: { type: "string", required: false, input: false },
      nameStyle: { type: "string", required: false, input: false },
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

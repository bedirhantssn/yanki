import { defineConfig } from "drizzle-kit";

// Migrasyonlar doğrudan (havuzsuz) bağlantıyla çalışmalı; Neon bunu DATABASE_URL_UNPOOLED olarak verir.
// Yalnızca DATABASE_URL varsa (yerel Postgres, Docker) onu kullan.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)! },
});

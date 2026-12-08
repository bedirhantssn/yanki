// Veritabanı tablolarını günceller (Vercel derlemesinin ilk adımı).
// Adresleri ASLA yazdırmaz; yalnızca eksik/yanlış biçimli olup olmadıklarını Türkçe söyler.
import { spawnSync } from "node:child_process";

const fail = (msg) => {
  console.error(`\n✖ Veritabanı adımı durdu: ${msg}\n`);
  process.exit(1);
};

const check = (name, required) => {
  const raw = process.env[name];
  if (!raw) {
    if (required) fail(`${name} tanımlı değil. Vercel → Ortam Değişkenleri'ne ekleyin ve "Production" seçili olsun.`);
    return null;
  }
  const v = raw.trim();
  if (/^psql\s/i.test(v)) fail(`${name} "psql ..." ile başlıyor. Yalnızca postgresql:// ile başlayan kısmı yapıştırın (psql ve tırnaklar olmadan).`);
  if (/^['"]/.test(v)) fail(`${name} tırnak işaretiyle başlıyor. Tırnakları silin.`);
  if (!/^postgres(ql)?:\/\//i.test(v)) fail(`${name} postgresql:// ile başlamıyor. Neon → Bağlan penceresindeki bağlantı adresini kopyalayın.`);
  return v;
};

check("DATABASE_URL", true);
const unpooled = check("DATABASE_URL_UNPOOLED", false);
if (!unpooled) console.warn("⚠ DATABASE_URL_UNPOOLED yok; tablolar havuzlu adresle güncellenecek. Neon için doğrudan adresi eklemeniz önerilir.");
if (unpooled && /-pooler\./.test(unpooled)) console.warn("⚠ DATABASE_URL_UNPOOLED adresinde '-pooler' var; bu havuzlu adres. Neon → Bağlan'da 'Connection pooling' kapalıyken çıkan adresi kullanın.");

console.log("→ Veritabanı tabloları güncelleniyor…");
const r = spawnSync("drizzle-kit", ["migrate"], { stdio: ["inherit", "pipe", "pipe"], shell: process.platform === "win32" });
// drizzle-kit hata mesajlarında bağlantı adresi geçebilir: maskele
const mask = (b) => String(b ?? "").replace(/postgres(ql)?:\/\/[^\s"']+/gi, "[GİZLİ-ADRES]");
process.stdout.write(mask(r.stdout));
process.stderr.write(mask(r.stderr));
if (r.status !== 0) {
  const out = mask(r.stderr) + mask(r.stdout);
  if (/password authentication failed/i.test(out)) fail("Şifre reddedildi: adres eksik veya eski kopyalanmış olabilir. Neon → Bağlan'dan yeniden kopyalayın.");
  if (/ENOTFOUND|getaddrinfo/i.test(out)) fail("Sunucu adı bulunamadı: adres yanlış kopyalanmış olabilir.");
  if (/does not exist/i.test(out) && /database/i.test(out)) fail("Adresteki veritabanı adı Neon'da yok.");
  fail(`drizzle-kit migrate başarısız (çıkış kodu ${r.status}). Yukarıdaki satırlara bakın.`);
}
console.log("✓ Veritabanı tabloları güncel.");

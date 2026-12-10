// Şifre sıfırlama, e-posta doğrulama, gizlilik/PWA, kilit + bekleme odası, moderasyon ve telefon görünümü.
// Önce: LiveKit + üretim sunucusu (port 3000), boş veritabanı.
// YANKI_SERVER_LOG: sunucu kayıt dosyası (RESEND_API_KEY yokken e-posta bağlantıları buraya yazılır).
// Çalıştır: YANKI_SERVER_LOG=/yol/srv.log node e2e/extras.e2e.cjs
const { chromium, devices } = require("playwright");
const fs = require("fs");
const path = require("path");
const D = path.join(__dirname, "../docs/");
const BASE = "http://localhost:3000";
const LOG = process.env.YANKI_SERVER_LOG;
let failed = 0;
const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const lastLink = (re) => { const all = [...fs.readFileSync(LOG, "utf8").matchAll(re)]; return all.length ? all.at(-1)[0] : null; };

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + path.join(__dirname, "konusma.wav")] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };

  // ── Kayıt → doğrulama e-postası
  const p = await (await b.newContext(opts)).newPage();
  await p.goto(BASE + "/kayit");
  ok(await p.isVisible("a:has-text('Gizlilik ve KVKK Aydınlatma Metni')"), "Kayıt formunda gizlilik metni bağlantısı var");
  await p.fill("input[name=name]", "Emre Metin"); await p.fill("input[name=username]", "emre3");
  await p.fill("input[name=email]", "emre3@example.com"); await p.fill("input[name=password]", "eskisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/");
  await p.waitForTimeout(500);
  const verifyLink = lastLink(/http:\/\/localhost:3000\/api\/auth\/verify-email\?token=[^\s]+/g);
  ok(!!verifyLink, "Kayıtta doğrulama e-postası hazırlandı");
  await p.click("[aria-label='Hesap menüsü']"); await p.click("text=Profil");
  ok(await p.isVisible("text=E-posta doğrulanmadı"), "Profilde 'E-posta doğrulanmadı' uyarısı görünüyor");
  await p.goto(verifyLink); await p.waitForURL(BASE + "/");
  await p.click("[aria-label='Hesap menüsü']"); await p.click("text=Profil");
  ok(!(await p.isVisible("text=E-posta doğrulanmadı")), "Doğrulama bağlantısına tıklayınca uyarı kalkıyor");
  await p.keyboard.press("Escape").catch(() => {});

  // ── Şifre sıfırlama
  const r = await (await b.newContext(opts)).newPage();
  await r.goto(BASE + "/giris");
  await r.click("text=Şifremi unuttum");
  await r.fill("input[name=email]", "emre3@example.com");
  await r.click("button:has-text('Bağlantı gönder')");
  await r.waitForSelector("text=E-postanı kontrol et");
  await r.waitForTimeout(500);
  const resetLink = lastLink(/http:\/\/localhost:3000\/api\/auth\/reset-password\/[^\s]+/g);
  ok(!!resetLink, "Şifre sıfırlama bağlantısı gönderildi");
  await r.goto(resetLink);
  await r.waitForSelector("text=Yeni şifre belirle");
  await r.fill("input[name=password]", "yenisifre456"); await r.fill("input[name=password2]", "yenisifre456");
  await r.click("button:has-text('Şifreyi değiştir')");
  await r.waitForSelector("text=Şifren değişti");
  await r.goto(resetLink);
  const invalid = await r.waitForSelector("text=Bağlantı geçersiz", { timeout: 8000 }).then(() => true, () => false);
  if (!invalid) console.log("     ikinci açılışta adres:", r.url().replace(/token=[^&]+/, "token=…"), "| başlık:", await r.textContent("h1").catch(() => "?"));
  ok(invalid, "Kullanılmış sıfırlama bağlantısı ikinci kez çalışmıyor");
  await r.goto(BASE + "/giris");
  await r.fill("input[name=id]", "emre3"); await r.fill("input[name=password]", "eskisifre123");
  await r.click("button:has-text('Giriş yap')"); await r.waitForSelector("p[role=alert]");
  ok(true, "Eski şifreyle giriş reddediliyor");
  await r.fill("input[name=password]", "yenisifre456"); await r.click("button:has-text('Giriş yap')");
  await r.waitForURL(BASE + "/"); ok(true, "Yeni şifreyle giriş yapılıyor");
  await p.reload();
  const loggedOut = await p.waitForSelector("a:has-text('Giriş yap')", { timeout: 8000 }).then(() => true, () => false);
  ok(loggedOut, "Şifre değişince diğer cihazdaki oturum kapandı");

  // ── Gizlilik + PWA
  const priv = await r.goto(BASE + "/gizlilik");
  ok(priv.status() === 200 && (await r.isVisible("h1:has-text('KVKK')")), "Gizlilik/KVKK sayfası açılıyor");
  const man = await (await r.request.get(BASE + "/manifest.webmanifest")).json();
  ok(man.short_name === "TopXCosmun" && man.icons.length === 3 && man.display === "standalone", "PWA manifest'i doğru");
  ok((await r.request.get(BASE + "/icon-512.png")).ok(), "Uygulama simgesi sunuluyor");

  // ── Kilit + bekleme odası + moderasyon (sahip: r)
  const host = r;
  await host.goto(BASE);
  await host.click("button:has-text('Yeni görüşme')"); await host.click("text=Kalıcı oda oluştur");
  await host.fill("input[name=name]", "Kilitli Oda"); await host.click("[role=dialog] button:has-text('Oluştur')");
  await host.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const roomUrl = host.url(); const code = roomUrl.split("/").pop();
  await host.click("button:has-text('Şimdi katıl')"); await host.waitForSelector("text=Emre Metin (Sen)");
  await host.click("[aria-label='Kişiler']");
  await host.click("button:has-text('Odayı kilitle')");
  await host.waitForSelector("button:has-text('Oda kilitli')");
  ok(true, "Sahip odayı kilitledi");

  const ayse = await (await b.newContext(opts)).newPage();
  await ayse.goto(roomUrl);
  const lock403 = await ayse.evaluate(async (c) => (await fetch(`/api/rooms/${c}/lock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ locked: false }) })).status, code);
  const kick403 = await ayse.evaluate(async (c) => (await fetch(`/api/rooms/${c}/moderate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identity: "x", action: "kick" }) })).status, code);
  const tok423 = await ayse.evaluate(async (c) => (await fetch(`/api/rooms/${c}/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Hileci" }) })).status, code);
  ok(lock403 === 403 && kick403 === 403, "Misafir kilidi açamıyor ve kimseyi çıkaramıyor (403)");
  ok(tok423 === 423, "Kilitli odaya onaysız giriş anahtarı verilmiyor (423)");

  await ayse.fill("input[placeholder^='Diğerleri']", "Ayşe");
  await ayse.click("button:has-text('Şimdi katıl')");
  await ayse.waitForSelector("text=Katılma isteğin gönderildi");
  await host.waitForSelector("[data-request='Ayşe']", { timeout: 8000 });
  ok(true, "Misafir bekleme odasında, sahibe 'Ayşe katılmak istiyor' geldi");
  await host.screenshot({ path: D + "bekleme-istegi.png" });
  await host.click("[data-request='Ayşe'] button:has-text('İçeri al')");
  await ayse.waitForSelector("text=Ayşe (Sen)", { timeout: 10000 });
  ok(true, "Sahip içeri alınca misafir otomatik olarak görüşmeye girdi");

  const can = await (await b.newContext(opts)).newPage();
  await can.goto(roomUrl);
  await can.fill("input[placeholder^='Diğerleri']", "Can");
  await can.click("button:has-text('Şimdi katıl')");
  await host.waitForSelector("[data-request='Can']", { timeout: 8000 });
  await host.click("[data-request='Can'] button:has-text('Reddet')");
  await can.waitForSelector("text=katılma isteğini reddetti", { timeout: 8000 });
  ok(true, "Reddedilen misafire 'reddetti' ekranı gösteriliyor");

  // Susturma
  await host.waitForSelector("[aria-label='Ayşe sustur']", { timeout: 8000 });
  await host.click("[aria-label='Ayşe sustur']");
  await ayse.waitForSelector("text=Oda sahibi mikrofonunu kapattı", { timeout: 8000 });
  ok(await ayse.isVisible("[aria-label^='Mikrofonu aç']"), "Sahip susturunca misafirin mikrofonu kapandı ve haber verildi");

  // Çıkarma
  host.once("dialog", (d) => d.accept());
  await host.click("[aria-label='Ayşe çıkar']");
  await ayse.waitForSelector("text=Oda sahibi seni görüşmeden çıkardı", { timeout: 10000 });
  ok(true, "Sahip çıkarınca misafir görüşmeden atıldı ve sebebi gösterildi");

  // ── Telefon görünümü (kilidi aç, telefondan katıl)
  await host.click("button:has-text('Oda kilitli')");
  await host.waitForSelector("button:has-text('Odayı kilitle')");
  const phone = await (await b.newContext({ ...devices["iPhone 13"], permissions: ["camera", "microphone"] })).newPage();
  await phone.goto(roomUrl);
  await phone.screenshot({ path: D + "telefon-katilmadan-once.png" });
  await phone.fill("input[placeholder^='Diğerleri']", "Zeynep");
  await phone.click("button:has-text('Şimdi katıl')");
  await phone.waitForSelector("text=Zeynep (Sen)");
  await phone.waitForSelector('[data-participant]:has(span:text-is("Emre Metin"))', { timeout: 10000 });
  await phone.waitForTimeout(1500);
  const fits = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const btns = await phone.evaluate(() => ["Görüşmeden ayrıl", "Mesajlar", "Kişiler"].every((l) => { const e = document.querySelector(`[aria-label='${l}']`); if (!e) return false; const r = e.getBoundingClientRect(); return r.right <= window.innerWidth && r.bottom <= window.innerHeight && r.width > 0; }));
  ok(fits && btns, "Telefonda görüşme ekranı yatay taşmıyor, butonlar ekranda");
  await phone.screenshot({ path: D + "telefon-gorusme.png" });
  await phone.click("[aria-label='Mesajlar']");
  const full = await phone.evaluate(() => { const a = document.querySelector("aside"); const r = a.getBoundingClientRect(); return r.width >= window.innerWidth - 1; });
  ok(full, "Telefonda mesaj paneli tam ekran açılıyor");
  await phone.screenshot({ path: D + "telefon-sohbet.png" });

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

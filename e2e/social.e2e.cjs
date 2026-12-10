// Profil, durum, ayarlar ve alt panel (sustur/sağırlaştır) testi. Sunucu LIVEKIT_* olmadan çalışmalı.
// Çalıştır: BASE=http://localhost:3000 node e2e/social.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3000";
const D = path.join(__dirname, "../docs/");
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const tileOf = (page, name) => page.locator(`[data-participant]:has(span:text-is("${name}"))`);
const wait = (p, sel, t = 10000) => p.waitForSelector(sel, { timeout: t }).then(() => true, () => false);

async function register(b, opts, name) {
  const p = await (await b.newContext(opts)).newPage();
  const u = "s" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  return p;
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--use-file-for-fake-audio-capture=" + path.join(__dirname, "konusma.wav")] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };

  const a = await register(b, opts, "Emre Metin");
  const id = await a.evaluate(async () => (await (await fetch("/api/spaces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Uzay Kulübü" }) })).json()).id);
  const invite = await a.evaluate(async (i) => (await (await fetch(`/api/spaces/${i}/invite`)).json()).code, id);
  await a.goto(`${BASE}/e/${id}`); await a.waitForSelector("text=kanalına hoş geldin");

  // ── Profil: biyografi, afiş, özel durum
  await a.click("[aria-label='Kullanıcı ayarları']");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Profil')");
  await a.fill("input[placeholder^='ör. Kod']", "Gezegenler arası yolculukta 🚀");
  await a.fill("textarea[placeholder='Kendinden biraz bahset']", "Merhaba! Ben Emre, TopXCosmun'u kuruyorum.");
  await a.click("[aria-label='#e45cff']");
  ok(await a.isVisible("[data-profile='Emre Metin'] >> text=Merhaba! Ben Emre"), "Ayarlarda profil kartı önizlemesi canlı güncelleniyor");
  await a.screenshot({ path: D + "ayarlar-profil.png" });
  // Profil resmi: küçük bir PNG üretip yükle
  const png = await a.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 400; c.height = 300;
    const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 400, 300); gr.addColorStop(0, "#4c8dff"); gr.addColorStop(1, "#e45cff");
    g.fillStyle = gr; g.fillRect(0, 0, 400, 300); g.fillStyle = "#fff"; g.font = "bold 120px sans-serif"; g.fillText("EM", 110, 190);
    return c.toDataURL("image/png").split(",")[1];
  });
  await a.setInputFiles("input[aria-label='Profil resmi dosyası']", { name: "avatar.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  ok(await wait(a, "[role=dialog][aria-label=Ayarlar] img[src^='/api/avatar/']"), "Profil resmi yüklendi ve önizlemede görünüyor");
  await a.click("button:has-text('Değişiklikleri kaydet')");
  ok(await wait(a, "button:has-text('Kaydedildi')"), "Profil kaydedildi");

  // ── Ses ve Görüntü: mikrofon testi
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Ses ve Görüntü')");
  await a.click("button:has-text('Mikrofonu test et')");
  const heard = await a.waitForFunction(() => Number(document.querySelector("[aria-label='Mikrofon seviyesi']")?.dataset.level) > 0.05, null, { timeout: 8000 }).then(() => true, () => false);
  ok(heard, "Ayarlarda mikrofon testi sesi algılıyor");
  await a.click("text=Stüdyo");
  ok(await a.evaluate(() => JSON.parse(localStorage.getItem("topx:prefs")).voiceProfile === "studio"), "Ses profili (Stüdyo) kaydediliyor");
  await a.click("text=Ses izolasyonu");
  await a.screenshot({ path: D + "ayarlar-ses.png" });
  await a.click("button:has-text('Testi durdur')");

  // ── Görünüm
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Görünüm')");
  await a.click("button:has-text('Aurora')");
  ok(await a.evaluate(() => document.documentElement.dataset.backdrop === "aurora"), "Arka plan değişiyor (Aurora)");
  await a.screenshot({ path: D + "ayarlar-gorunum.png" });
  await a.click("button:has-text('Nebula')");
  await a.click("[aria-label='Ayarları kapat']");
  ok(await wait(a, "[data-testid=my-status]:has-text('Gezegenler arası')"), "Alt panelde özel durum görünüyor");

  // ── İkinci üye ve durum
  const c = await register(b, opts, "Ayşe Yıldız");
  await c.goto(`${BASE}/davet/${invite}`); await c.click("button:has-text('Evren\\'e katıl')");
  await c.waitForSelector("text=kanalına hoş geldin");
  await c.click("[data-member='Emre Metin']");
  ok(await wait(c, "[data-profile='Emre Metin'] >> text=Merhaba! Ben Emre"), "Üyeye tıklayınca profil kartı (biyografi) açılıyor");
  ok(await c.locator("[data-profile='Emre Metin'] img[src^='/api/avatar/']").count() > 0, "Profil kartında yüklenen resim görünüyor");
  ok(await c.locator("[data-member='Emre Metin'] img[src^='/api/avatar/']").count() > 0, "Üye listesinde profil resmi görünüyor");
  await c.screenshot({ path: D + "profil-karti.png" });
  await c.keyboard.press("Escape");

  await a.click("[aria-label='Durumunu değiştir']");
  await a.click("[role=menuitemradio]:has-text('Boşta')");
  await c.waitForTimeout(6000); // Evren durumu 5 sn'de bir yenilenir
  ok(await c.locator("[data-member='Emre Metin'] [aria-label='Boşta']").count() > 0, "Durum (Boşta) diğer üyenin listesinde görünüyor");

  // ── Ses: alt panelden sustur / sağırlaştır
  await a.click("[data-channel='Sohbet Odası']"); // tıklayınca doğrudan katılır
  await a.waitForSelector("text=Emre Metin (Sen)");
  await c.click("[data-channel='Sohbet Odası']"); // tıklayınca doğrudan katılır
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  await a.click("[data-channel='genel']");
  ok(await wait(a, "[data-testid=voice-bar]:has-text('Ses bağlantısı kuruldu')"), "Ses bağlantısı paneli görünüyor");
  const t1 = await a.textContent("[aria-label='Görüşme süresi']");
  await a.waitForTimeout(2100);
  ok(t1 !== (await a.textContent("[aria-label='Görüşme süresi']")), "Görüşme süresi sayıyor");

  await a.click("[aria-label='Mikrofonu kapat']");
  const mutedSeen = await tileOf(c, "Emre Metin").locator("[aria-label='Mikrofonu kapalı']").waitFor({ timeout: 8000 }).then(() => true, () => false);
  ok(mutedSeen, "Alt paneldeki mikrofon düğmesi görüşmedeki mikrofonu kapatıyor (diğer üye görüyor)");
  await a.click("[aria-label='Mikrofonu aç']");

  await a.click("[aria-label='Sağırlaştır']");
  const deaf = await a.evaluate(() => [...document.querySelectorAll("audio")].every((x) => x.muted));
  ok(deaf, "Sağırlaştırınca gelen sesler susuyor");
  ok(await a.isVisible("[aria-label='Mikrofonu aç']"), "Sağırlaştırınca mikrofon da kapanıyor");
  await a.screenshot({ path: D + "alt-panel.png" });
  await a.click("[aria-label='Sesi aç']");
  ok(await a.evaluate(() => [...document.querySelectorAll("audio")].every((x) => !x.muted)) && await a.isVisible("[aria-label='Mikrofonu kapat']"), "Sağırlık kalkınca ses ve mikrofon geri geliyor");

  await a.click("[data-testid=voice-bar] [aria-label='Kamerayı kapat'], [data-testid=voice-bar] [aria-label='Kamerayı aç']");
  await a.waitForTimeout(500);
  await a.click("[aria-label='Ses kanalından ayrıl']");
  await tileOf(c, "Emre Metin").waitFor({ state: "detached", timeout: 15000 });
  ok(true, "Panelden ayrılınca diğer üyenin ekranından kalkıyor");

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

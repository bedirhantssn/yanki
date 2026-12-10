// Evren (topluluk) testi: oluşturma, davet, yazı kanalı, ses kanalı, kanallar arası gezinirken ses bağlantısı.
// Sunucu LIVEKIT_* olmadan çalışmalı. Çalıştır: BASE=http://localhost:3000 node e2e/space.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3000";
const D = path.join(__dirname, "../docs/");
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const tileOf = (page, name) => page.locator(`[data-participant]:has(span:text-is("${name}"))`);

async function register(b, opts, name) {
  const p = await (await b.newContext(opts)).newPage();
  const u = "v" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/");
  return p;
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };

  // ── Evren oluştur
  const a = await register(b, opts, "Emre Metin");
  await a.click("button:has-text('Evren oluştur')");
  await a.fill("input[name=space]", "Kod Kulübü");
  await a.click("[role=dialog] button:has-text('Evren oluştur')");
  await a.waitForURL(/\/e\/[^/]+\/[^/]+$/);
  await a.waitForSelector("text=#genel kanalına hoş geldin!");
  ok(true, "Evren oluşturuldu, #genel kanalı açıldı");
  ok(await a.isVisible("[data-channel='Sohbet Odası']"), "Varsayılan ses kanalı (Sohbet Odası) var");
  const spaceUrl = a.url().replace(/\/[^/]+$/, "");

  await a.fill("textarea[aria-label=Mesaj]", "Herkese merhaba! 👋");
  await a.press("textarea[aria-label=Mesaj]", "Enter");
  await a.waitForSelector("[data-message='Herkese merhaba! 👋']");
  ok(true, "Yazı kanalına mesaj gönderildi");

  // ── Davet
  await a.click("[aria-label='Davet et']");
  await a.waitForFunction(() => document.querySelector("[data-testid=invite-link]")?.textContent?.includes("/davet/"));
  const invite = (await a.textContent("[data-testid=invite-link]")).trim();
  ok(/\/davet\/[A-Za-z0-9]{8}$/.test(invite), "Davet bağlantısı üretildi");
  await a.keyboard.press("Escape");
  await a.waitForSelector("[role=dialog]", { state: "hidden" });

  const bb = await register(b, opts, "Ayşe Yıldız");
  await bb.goto(invite);
  await bb.waitForSelector("text=Kod Kulübü");
  await bb.screenshot({ path: D + "evren-davet.png" });
  await bb.click("button:has-text('Evren\\'e katıl')");
  await bb.waitForURL(/\/e\/[^/]+\/[^/]+$/);
  await bb.waitForSelector("[data-message='Herkese merhaba! 👋']");
  ok(true, "Davetle katılan üye önceki mesajları görüyor");

  await bb.fill("textarea[aria-label=Mesaj]", "Selam Emre, ben de geldim");
  await bb.press("textarea[aria-label=Mesaj]", "Enter");
  const live = await a.waitForSelector("[data-message='Selam Emre, ben de geldim']", { timeout: 8000 }).then(() => true, () => false);
  ok(live, "Yeni mesaj diğer üyeye canlı ulaşıyor");
  const online = await a.waitForSelector("[data-member='Ayşe Yıldız']", { timeout: 8000 }).then(() => true, () => false);
  ok(online, "Yeni üye, üye listesinde görünüyor");

  // ── Kanal oluştur
  await a.click("button[aria-label='Yazı kanalları: kanal oluştur']");
  await a.fill("input[name=channel]", "Duyurular ve Haberler");
  await a.click("[role=dialog] button:has-text('Kanal oluştur')");
  await a.waitForSelector("[data-channel='duyurular-ve-haberler']");
  ok(true, "Yazı kanalı oluşturuldu (ad küçük harfe ve tireye çevrildi)");
  await a.waitForSelector("text=#duyurular-ve-haberler kanalına hoş geldin!");
  ok(true, "Yeni kanala geçildi");
  await a.screenshot({ path: D + "evren-yazi.png" });

  // ── Ses kanalı
  await a.click("[data-channel='Sohbet Odası']");
  await a.click("button:has-text('Ses kanalına katıl')");
  await a.click("button:has-text('Şimdi katıl')");
  await a.waitForSelector("text=Emre Metin (Sen)");
  ok(true, "Sahip ses kanalına girdi");
  const occ = await bb.waitForSelector("[data-occupant='Emre Metin']", { timeout: 12000 }).then(() => true, () => false);
  ok(occ, "Diğer üye, ses kanalında kimin olduğunu kanal listesinde görüyor");

  await bb.click("[data-channel='Sohbet Odası']");
  await bb.waitForSelector("text=1 kişi şu an burada");
  await bb.click("button:has-text('Ses kanalına katıl')");
  await bb.click("button:has-text('Şimdi katıl')");
  await bb.waitForSelector("text=Ayşe Yıldız (Sen)");
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  const vid = await a.waitForFunction(() => [...document.querySelectorAll("[data-participant] video")].some((v) => !v.classList.contains("-scale-x-100") && v.videoWidth > 0), null, { timeout: 15000 }).then(() => true, () => false);
  ok(vid, "Ses kanalında iki üye birbirinin görüntüsünü alıyor");
  await a.waitForTimeout(800);
  await a.screenshot({ path: D + "evren-ses.png" });

  // ── Başka kanala geçince bağlantı sürüyor
  await a.click("[data-channel='genel']");
  await a.waitForSelector("[data-testid=voice-bar]");
  ok(true, "Yazı kanalına geçince altta 'Ses bağlı' çubuğu var");
  await a.waitForTimeout(3000);
  ok(await tileOf(bb, "Emre Metin").count() > 0, "Sahip yazı kanalına geçse de ses bağlantısı kopmuyor");
  await a.screenshot({ path: D + "evren-ses-bagli.png" });
  await a.click("[aria-label='Ses kanalından ayrıl']");
  await tileOf(bb, "Emre Metin").waitFor({ state: "detached", timeout: 15000 });
  ok(true, "'Ses bağlı' çubuğundan ayrılınca diğer üyenin ekranından kalkıyor");

  // ── Üye olmayan
  const c = await register(b, opts, "Yabancı");
  await c.goto(spaceUrl);
  const denied = await c.waitForSelector("text=Bu Evren'e erişimin yok", { timeout: 10000 }).then(() => true, () => false);
  ok(denied, "Üye olmayan Evren sayfasını açamıyor");
  ok(await c.evaluate(async (u) => (await fetch(u.replace(/^(.*\/e\/[^/]+).*$/, "$1").replace("/e/", "/api/spaces/") + "/state")).status, spaceUrl) === 404, "Üye olmayan Evren verisini alamıyor (404)");
  const code = await bb.evaluate(async () => (await (await fetch(location.pathname.replace(/^\/e\/([^/]+).*$/, "/api/spaces/$1/state"))).json()).channels.find((x) => x.kind === "voice").roomCode);
  await c.goto(BASE + "/" + code);
  ok(await c.waitForSelector("text=Bu kanal bir Evren'e ait", { timeout: 10000 }).then(() => true, () => false), "Üye olmayan, ses kanalının oda bağlantısıyla giremiyor");
  const tok = await c.evaluate(async (cd) => (await fetch(`/api/rooms/${cd}/token`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, code);
  ok(tok === 403, "Üye olmayana katılım anahtarı verilmiyor (403)");

  // ── Ana sayfada Evrenlerim
  await a.goto(BASE + "/");
  const listed = await a.waitForSelector("section[aria-label=Evrenlerim] a:has-text('Kod Kulübü')", { timeout: 10000 }).then(() => true, () => false);
  ok(listed, "Ana sayfada Evrenlerim listesinde görünüyor");
  await a.screenshot({ path: D + "evren-ana-sayfa.png" });

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

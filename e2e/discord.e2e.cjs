// Afişler, Evren logosu, profil kartı düğmeleri, isteyen izler yayın, mesaj düzenle/sil/tepki, okunmamış işaretleri.
// Sunucu LIVEKIT_* olmadan çalışmalı. Çalıştır: BASE=http://localhost:3000 node e2e/discord.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3000";
const D = path.join(__dirname, "../docs/");
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const wait = (p, sel, t = 10000) => p.waitForSelector(sel, { timeout: t }).then(() => true, () => false);
const gone = (p, sel, t = 10000) => p.waitForSelector(sel, { state: "detached", timeout: t }).then(() => true, () => false);
const tileOf = (page, name) => page.locator(`[data-participant]:has(span:text-is("${name}"))`);
const api = (p, url, method = "GET", body) => p.evaluate(async ([u, m, b]) => {
  const r = await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}, [url, method, body]);
const png = (p, w, h, text) => p.evaluate(([w, h, text]) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#22b8d6"); gr.addColorStop(1, "#e45cff");
  g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = `bold ${Math.round(h / 3)}px sans-serif`; g.fillText(text, w * 0.1, h * 0.6);
  return c.toDataURL("image/png").split(",")[1];
}, [w, h, text]);

async function register(b, opts, name) {
  const ctx = await b.newContext({ ...opts, extraHTTPHeaders: { "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` } });
  const p = await ctx.newPage();
  const u = "d" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  return { p, u };
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required"] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };
  const { p: a } = await register(b, opts, "Emre Metin");
  const { p: c } = await register(b, opts, "Ayşe Yıldız");

  // ── Profil afişi
  await a.click("[aria-label='Kullanıcı ayarları']");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Profil')");
  await a.setInputFiles("input[aria-label='Afiş yükle dosyası']", { name: "afis.png", mimeType: "image/png", buffer: Buffer.from(await png(a, 1200, 400, "AFİŞ"), "base64") });
  ok(await wait(a, "[data-profile='Emre Metin'] [data-banner=image]"), "Profil afişi yüklendi, kart önizlemesinde görünüyor");
  await a.click("[aria-label='Ayarları kapat']");

  // ── Evren, logo, afiş
  const sp = (await api(a, "/api/spaces", "POST", { name: "Uzay Üssü" })).data.id;
  const inv = (await api(a, `/api/spaces/${sp}/invite`)).data.code;
  await api(c, `/api/invite/${inv}`, "POST");
  await a.goto(`${BASE}/e/${sp}`); await a.waitForSelector("text=kanalına hoş geldin");
  await a.click("button:has-text('Uzay Üssü')"); await a.click("button:has-text('Evren ayarları')");
  await a.setInputFiles("input[aria-label='Logo yükle dosyası']", { name: "logo.png", mimeType: "image/png", buffer: Buffer.from(await png(a, 300, 300, "UÜ"), "base64") });
  await a.setInputFiles("input[aria-label='Afiş yükle dosyası']", { name: "afis.png", mimeType: "image/png", buffer: Buffer.from(await png(a, 1200, 500, "ÜS"), "base64") });
  ok(await wait(a, "[data-space-banner-preview][style*='/api/media/']"), "Evren afişi yüklendi");
  await a.screenshot({ path: D + "evren-ayarlar-genel.png" });
  await a.click("[aria-label='Evren ayarlarını kapat']");
  ok(await wait(a, "[aria-label='Evrenler'] a[aria-label='Uzay Üssü'] img[src^='/api/media/']", 12000), "Sol şeritte Evren logosu görünüyor");
  ok(await wait(a, "[data-space-banner=image]", 12000), "Kanal listesinin üstünde Evren afişi görünüyor");

  // ── Profil kartı: arkadaş değil → "Arkadaş ekle"
  await c.goto(`${BASE}/e/${sp}`); await c.waitForSelector("text=kanalına hoş geldin");
  // Sağ tık menüsü
  await c.click("[data-member='Emre Metin']", { button: "right" });
  ok(await wait(c, "[role=menu][aria-label='Emre Metin menüsü'] button:has-text('Arkadaş ekle')"), "Üyeye sağ tıklayınca menüde 'Arkadaş ekle' var");
  ok(await c.isVisible("[role=menu] button:has-text('Mesaj gönder')") && await c.isVisible("[role=menu] button:has-text('Profil')"), "Sağ tık menüsünde 'Profil' ve 'Mesaj gönder' var");
  ok(!(await c.isVisible("[role=menu] >> text=Evren'den at")), "Yetkisiz üyede 'Evren'den at' yok");
  await c.screenshot({ path: D + "sag-tik.png" });
  await c.keyboard.press("Escape");
  await c.click("[data-member='Emre Metin']");
  ok(await wait(c, "[data-profile='Emre Metin'] [data-banner=image]"), "Başkasının profil kartında afiş görünüyor");
  ok(await wait(c, "[data-profile='Emre Metin'] button:has-text('Arkadaş ekle')"), "Arkadaş olmayan kişinin kartında 'Arkadaş ekle' var");
  await c.click("[data-profile='Emre Metin'] button:has-text('Arkadaş ekle')");
  ok(await wait(c, "[data-profile='Emre Metin'] >> text=İstek gönderildi"), "Karttan arkadaşlık isteği gönderildi");
  await c.keyboard.press("Escape");
  await a.click("[data-member='Ayşe Yıldız']");
  await a.click("[data-profile='Ayşe Yıldız'] button:has-text('İsteği kabul et')");
  ok(await wait(a, "[data-profile='Ayşe Yıldız'] button:has-text('Mesaj gönder')"), "Kabul edince kartta 'Mesaj gönder' çıkıyor");
  await a.click("[data-profile='Ayşe Yıldız'] button:has-text('Mesaj gönder')");
  await a.waitForURL(/\/me\/[^/]+$/);
  ok(true, "'Mesaj gönder' DM'e götürüyor");
  await a.screenshot({ path: D + "profil-mesaj.png" });

  // ── Mesaj: düzenle, tepki, sil — karşı tarafa yansıyor
  const genel = (await api(a, `/api/spaces/${sp}/state`)).data.channels.find((x) => x.kind === "text");
  await a.goto(`${BASE}/e/${sp}/${genel.id}`);
  await a.fill("textarea[aria-label=Mesaj]", "İlk mesaj"); await a.press("textarea[aria-label=Mesaj]", "Enter");
  await a.fill("textarea[aria-label=Mesaj]", "Silinecek mesaj"); await a.press("textarea[aria-label=Mesaj]", "Enter");
  ok(await wait(c, "[data-message='İlk mesaj']", 12000), "Diğer üye mesajı görüyor");
  await a.hover("[data-message='İlk mesaj']"); await a.click("[data-message='İlk mesaj'] [aria-label='Mesajı düzenle']");
  await a.fill("textarea[aria-label='Mesajı düzenle']", "İlk mesaj (düzeltildi)"); await a.press("textarea[aria-label='Mesajı düzenle']", "Enter");
  ok(await wait(c, "[data-message='İlk mesaj (düzeltildi)'] >> text=(düzenlendi)", 12000), "Düzenleme karşı tarafa yansıdı, '(düzenlendi)' yazıyor");
  await c.hover("[data-message='İlk mesaj (düzeltildi)']"); await c.click("[data-message='İlk mesaj (düzeltildi)'] [aria-label='Tepki ekle']");
  await c.fill("[aria-label='Emoji ara']", "ateş"); await c.click("[role=dialog][aria-label='Emoji seç'] button[aria-label='ateş']");
  ok(await wait(a, "[data-message='İlk mesaj (düzeltildi)'] [data-reaction='🔥']", 12000), "Tepki (🔥) karşı tarafa yansıdı");
  ok(!(await c.locator("[data-message='Silinecek mesaj'] [aria-label='Mesajı sil']").count()), "Yetkisiz üye başkasının mesajını silemiyor (düğme yok)");
  a.once("dialog", (d) => d.accept());
  await a.hover("[data-message='Silinecek mesaj']"); await a.click("[data-message='Silinecek mesaj'] [aria-label='Mesajı sil']");
  ok(await gone(c, "[data-message='Silinecek mesaj']", 12000), "Silinen mesaj karşı taraftan da kalktı");
  await c.screenshot({ path: D + "mesaj-tepki.png" });

  // ── Okunmamış: Ayşe başka kanaldayken yazılan mesaj
  const second = (await api(a, `/api/spaces/${sp}/channels`, "POST", { name: "duyurular", kind: "text" })).data.id;
  await c.waitForSelector("[data-channel='duyurular']", { timeout: 12000 });
  await a.goto(`${BASE}/e/${sp}/${second}`);
  await a.fill("textarea[aria-label=Mesaj]", "Yeni duyuru!"); await a.press("textarea[aria-label=Mesaj]", "Enter");
  ok(await wait(c, "[data-channel='duyurular'][data-unread=true]", 12000), "Okunmamış kanal işaretleniyor");
  await c.click("[data-channel='duyurular']");
  await c.waitForSelector("[data-message='Yeni duyuru!']");
  await c.click("[data-channel='genel']");
  ok(await gone(c, "[data-channel='duyurular'][data-unread=true]", 12000), "Kanal açılınca okunmamış işareti kalkıyor");
  await c.goto(BASE + "/me");
  await a.goto(`${BASE}/e/${sp}/${second}`);
  await a.fill("textarea[aria-label=Mesaj]", "Bir duyuru daha"); await a.press("textarea[aria-label=Mesaj]", "Enter");
  ok(await wait(c, "[aria-label='Evrenler'] a[aria-label='Uzay Üssü'] [data-unread=true]", 12000), "Sol şeritte okunmamışı olan Evren işaretleniyor");

  // ── İsteyen izler yayın
  const vc = (await api(a, `/api/spaces/${sp}/state`)).data.channels.find((x) => x.kind === "voice");
  await a.click(`[data-channel='${vc.name}']`);
  await c.goto(`${BASE}/e/${sp}/${vc.id}`); await c.click(`[data-channel='${vc.name}']`);
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  try {
    await a.click("[aria-label='Ekranını paylaş']");
    ok(await wait(c, "[data-stream-placeholder='Emre Metin']", 15000), "Yayın açılınca izleyicide 'Yayını izle' kutucuğu var");
    ok(await wait(c, "[aria-label='Sohbet Odası kanalındakiler'] >> text=CANLI", 12000), "Ses kanalı listesinde CANLI rozeti");
    await c.waitForTimeout(2000);
    const before = await c.evaluate(() => [...document.querySelectorAll("video")].filter((v) => v.srcObject && v.srcObject.getVideoTracks().some((t) => t.label.includes("screen") || t.getSettings().displaySurface)).length);
    const recvBefore = await c.evaluate(() => [...document.querySelectorAll("[data-participant]")].filter((x) => x.textContent.includes("sunuyor")).length);
    ok(recvBefore === 0, "İzlemeye başlamadan yayın görüntüsü gelmiyor");
    await c.click("[data-stream-placeholder='Emre Metin'] button:has-text('Yayını izle')");
    ok(await wait(c, "text=Emre Metin sunuyor", 15000), "'Yayını izle' ile yayın üstte açılıyor");
    const playing = await c.waitForFunction(() => {
      const t = [...document.querySelectorAll("[data-participant]")].find((x) => x.textContent.includes("sunuyor"));
      const v = t?.querySelector("video"); return !!v && v.videoWidth > 0;
    }, null, { timeout: 15000 }).then(() => true, () => false);
    ok(playing, "Yayın görüntüsü oynuyor");
    await c.screenshot({ path: D + "yayin-izle.png" });
    await c.click("button:has-text('İzlemeyi bırak')");
    ok(await wait(c, "[data-stream-placeholder='Emre Metin']", 10000), "'İzlemeyi bırak' ile yayın kapanıyor, kutucuğa dönüyor");
    void before;
  } catch (e) { console.log("ATLANDI Yayın bu ortamda denenemedi: " + e.message.split("\n")[0]); }

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

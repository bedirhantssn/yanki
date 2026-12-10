// Sunucusuz (P2P) görüşme testi: LIVEKIT_* tanımlı DEĞİLKEN tarayıcılar birbirine doğrudan bağlanır.
// Önce: pnpm build && LIVEKIT_* olmadan sunucuyu başlat (port 3000).
// Çalıştır: node e2e/p2p.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const D = path.join(__dirname, "../docs/");
const BASE = "http://localhost:3000";
let failed = 0;
const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const tileOf = (page, name) => page.locator(`[data-participant]:has(span:text-is("${name}"))`);
const remoteVideoPlays = (page) =>
  page.waitForFunction(() => [...document.querySelectorAll("[data-participant] video")].some((v) => !v.classList.contains("-scale-x-100") && v.videoWidth > 0 && v.readyState >= 2), null, { timeout: 15000 });

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required", "--use-file-for-fake-audio-capture=" + path.join(__dirname, "konusma.wav")] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };

  // Oda sahibi
  const host = await (await b.newContext(opts)).newPage();
  await host.goto(BASE + "/kayit");
  const u = "p" + Date.now().toString(36);
  await host.fill("input[name=name]", "Emre Metin"); await host.fill("input[name=username]", u);
  await host.fill("input[name=email]", u + "@example.com"); await host.fill("input[name=password]", "gizlisifre123");
  await host.click("button:has-text('Kayıt ol')"); await host.waitForURL(BASE + "/");
  await host.click("button:has-text('Yeni görüşme')"); await host.click("text=Kalıcı oda oluştur");
  await host.fill("input[name=name]", "Proje Toplantısı"); await host.click("[role=dialog] button:has-text('Oluştur')");
  await host.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const roomUrl = host.url();
  await host.click("button:has-text('Şimdi katıl')");
  await host.waitForSelector("text=Görüşmen hazır");
  ok(true, "Oda sahibi görüşmeye girdi (LiveKit yok)");
  const mode = await host.waitForFunction(() => performance.getEntriesByType("resource").some((e) => e.name.includes("/sync")), null, { timeout: 8000 }).then(() => true, () => false);
  ok(mode, "Sunucusuz mod kullanılıyor (/sync nabzı var)");

  // Misafir
  const guest = await (await b.newContext(opts)).newPage();
  await guest.goto(roomUrl);
  await guest.fill("input[placeholder^='Diğerleri']", "Ayşe");
  await guest.click("button:has-text('Şimdi katıl')");
  await guest.waitForSelector("text=Ayşe (Sen)");

  await tileOf(host, "Ayşe").waitFor({ timeout: 15000 });
  await tileOf(guest, "Emre Metin").waitFor({ timeout: 15000 });
  ok(true, "İki taraf da birbirinin kutucuğunu görüyor");
  await remoteVideoPlays(host); await remoteVideoPlays(guest);
  ok(true, "İki taraf da karşısının kamera görüntüsünü alıyor (video oynuyor)");
  ok(!(await host.isVisible("text=Görüşmen hazır")), "İkinci kişi gelince 'Görüşmen hazır' kartı kapanıyor");
  await host.waitForSelector("[role=status]:has-text('Ayşe katıldı')", { timeout: 5000 }).then(() => ok(true, "'Ayşe katıldı' bildirimi çıktı"), () => ok(false, "'Ayşe katıldı' bildirimi çıktı"));

  // Konuşan göstergesi (sahte mikrofon sürekli bip sesi verir)
  try {
    await host.waitForSelector('[data-participant][data-speaking="true"]:has(span:text-is("Ayşe"))', { timeout: 10000 });
    ok(true, "Karşı taraf konuşurken kutucuğunda ışıltı halkası yanıyor");
  } catch { ok(false, "Karşı taraf konuşurken kutucuğunda ışıltı halkası yanıyor"); }
  // Ses gerçekten karşı tarafın tarayıcısına geliyor mu? Gelen ses parçasının seviyesini ölç.
  const remoteAudioLevel = (page) => page.evaluate(async () => {
    const els = [...document.querySelectorAll("audio")].filter((a) => a.srcObject && a.srcObject.getAudioTracks().length);
    if (!els.length) return { elements: 0, level: 0, playing: false };
    const track = els[0].srcObject.getAudioTracks()[0];
    const ctx = new AudioContext();
    const an = ctx.createAnalyser(); an.fftSize = 2048;
    ctx.createMediaStreamSource(new MediaStream([track])).connect(an);
    const buf = new Float32Array(an.fftSize);
    let peak = 0;
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 100)); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
    ctx.close();
    return { elements: els.length, level: Math.round(peak * 1000) / 1000, playing: !els[0].paused, muted: els[0].muted };
  });
  const hostHears = await remoteAudioLevel(host);
  const guestHears = await remoteAudioLevel(guest);
  console.log("     ses ölçümü — sahip duyuyor:", JSON.stringify(hostHears), " misafir duyuyor:", JSON.stringify(guestHears));
  ok(hostHears.elements > 0 && hostHears.playing && !hostHears.muted && hostHears.level > 0.01, "SES: Sahip, misafirin sesini gerçekten alıyor ve çalıyor");
  ok(guestHears.elements > 0 && guestHears.playing && !guestHears.muted && guestHears.level > 0.01, "SES: Misafir, sahibin sesini gerçekten alıyor ve çalıyor");

  await host.waitForTimeout(800);
  await host.screenshot({ path: D + "p2p-iki-kisi.png" });

  // Mikrofonu kapatma karşı tarafa yansıyor
  await host.click("[aria-label^='Mikrofonu kapat']");
  await tileOf(guest, "Emre Metin").locator("[aria-label='Mikrofonu kapalı']").waitFor({ timeout: 8000 });
  ok(true, "Sahibin mikrofonu kapatması misafirin ekranında görünüyor");
  await guest.waitForTimeout(1000);
  const silent = await remoteAudioLevel(guest);
  console.log("     ses ölçümü — sahip susturunca misafir duyuyor:", JSON.stringify(silent));
  ok(silent.level < 0.005, "SES: Sahip mikrofonu kapatınca misafire ses gitmiyor (seviye ~0)");

  // Sohbet
  await guest.click("[aria-label='Mesajlar']");
  await guest.fill("input[aria-label=Mesaj]", "Merhaba Emre, sesin geliyor!");
  await guest.press("input[aria-label=Mesaj]", "Enter");
  await host.waitForSelector("[aria-label='Mesajlar'] span:text-is('1')", { timeout: 8000 });
  ok(true, "Mesaj gelince sahibin Mesajlar butonunda okunmamış sayısı çıkıyor");
  await host.click("[aria-label='Mesajlar']");
  ok(await host.isVisible("text=Merhaba Emre, sesin geliyor!"), "Misafirin mesajı sahibe ulaştı");

  // El kaldırma
  await guest.click("[aria-label='El kaldır']");
  await tileOf(host, "Ayşe").locator("text=Söz istiyor").waitFor({ timeout: 8000 });
  ok(true, "Misafirin el kaldırması sahibin ekranında görünüyor");

  // Ekran paylaşımı
  try {
    await host.click("[aria-label='Ekranını paylaş']");
    await guest.waitForSelector("text=Emre Metin sunuyor", { timeout: 10000 });
    ok(true, "Sahibin ekran paylaşımı misafire ulaştı");
    await guest.waitForTimeout(1000);
    await guest.screenshot({ path: D + "p2p-ekran.png" });
    await host.click("[aria-label='Sunmayı durdur']");
  } catch { console.log("ATLANDI Ekran paylaşımı bu ortamda denenemedi"); }

  // Ayrılma
  await guest.click("[aria-label='Görüşmeden ayrıl']");
  await guest.waitForSelector("text=Görüşmeden ayrıldın");
  await tileOf(host, "Ayşe").waitFor({ state: "detached", timeout: 10000 });
  ok(true, "Misafir ayrılınca sahibin ekranından kutucuğu kalkıyor");
  // ── Sohbet geçmişi: sonradan gelen kişi eski mesajları görür
  await host.click("[aria-label='Mesajlar']").catch(() => {});
  if (!(await host.isVisible("input[aria-label=Mesaj]"))) await host.click("[aria-label='Mesajlar']");
  await host.fill("input[aria-label=Mesaj]", "Toplantı notları: cuma teslim.");
  await host.press("input[aria-label=Mesaj]", "Enter");
  await host.waitForSelector("text=Toplantı notları: cuma teslim.");
  const late = await (await b.newContext(opts)).newPage();
  await late.goto(roomUrl);
  await late.fill("input[placeholder^='Diğerleri']", "Zeynep");
  await late.click("button:has-text('Şimdi katıl')");
  await late.waitForSelector("text=Zeynep (Sen)");
  await late.waitForTimeout(1500);
  ok(!(await late.isVisible("[aria-label='Mesajlar'] span")), "Geçmiş mesajlar sonradan gelene 'okunmamış' olarak sayılmıyor");
  await late.click("[aria-label='Mesajlar']");
  await late.waitForSelector("text=Merhaba Emre, sesin geliyor!", { timeout: 8000 });
  ok(await late.isVisible("text=Toplantı notları: cuma teslim."), "Sonradan katılan kişi önceki mesajları (ayrılmış misafirinki dahil) görüyor");
  ok(await late.isVisible("text=mesajlar saklanır"), "Kalıcı odada 'mesajlar saklanır' notu görünüyor");
  await late.fill("input[aria-label=Mesaj]", "Ben de geldim");
  await late.press("input[aria-label=Mesaj]", "Enter");
  await host.waitForSelector("text=Ben de geldim", { timeout: 8000 });
  ok(true, "Yeni gelenin mesajı anında sahibe ulaşıyor");
  await late.screenshot({ path: D + "p2p-sohbet.png" });

  // ── Güvenlik: anahtarsız / yanlış anahtarla istek
  const code = roomUrl.split("/").pop();
  const noAuth = await late.evaluate(async (c) => (await fetch(`/api/rooms/${c}/messages`)).status, code);
  ok(noAuth === 401, "Anahtarsız geçmiş isteği reddediliyor (401)");
  const forged = await late.evaluate(async (c) => (await fetch(`/api/rooms/${c}/messages`, { method: "POST", headers: { authorization: "Bearer sahte.anahtar.x", "content-type": "application/json" }, body: JSON.stringify({ text: "sahte" }) })).status, code);
  ok(forged === 401, "Sahte anahtarla mesaj gönderilemiyor (401)");
  // ── Moderasyon: sahip birini çıkarır
  await host.click("[aria-label='Kişiler']").catch(() => {});
  if (!(await host.isVisible("[aria-label='Zeynep çıkar']"))) await host.click("[aria-label='Kişiler']");
  host.once("dialog", (d) => d.accept());
  await host.click("[aria-label='Zeynep çıkar']");
  await late.waitForSelector("text=Oda sahibi seni görüşmeden çıkardı", { timeout: 15000 });
  ok(true, "Sahip çıkarınca kişi görüşmeden atılıyor");
  await tileOf(host, "Zeynep").waitFor({ state: "detached", timeout: 10000 });

  await host.click("[aria-label='Görüşmeden ayrıl']");
  await host.waitForSelector("text=Görüşmeden ayrıldın");

  // ── Tek seferlik görüşmede mesaj saklanmaz
  await host.goto(BASE);
  await host.click("button:has-text('Yeni görüşme')"); await host.click("text=Hemen başlat");
  await host.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const instantUrl = host.url();
  await host.click("button:has-text('Şimdi katıl')"); await host.waitForSelector("text=Emre Metin (Sen)");
  await host.click("[aria-label='Mesajlar']");
  await host.fill("input[aria-label=Mesaj]", "Bu kaybolmalı"); await host.press("input[aria-label=Mesaj]", "Enter");
  await host.waitForSelector("text=Bu kaybolmalı");
  await host.click("[aria-label='Görüşmeden ayrıl']"); await host.waitForSelector("text=Görüşmeden ayrıldın");
  await host.goto(instantUrl); await host.click("button:has-text('Şimdi katıl')"); await host.waitForSelector("text=Emre Metin (Sen)");
  await host.click("[aria-label='Mesajlar']"); await host.waitForTimeout(1500);
  ok(!(await host.isVisible("text=Bu kaybolmalı")), "Tek seferlik görüşmede mesajlar saklanmıyor");
  await host.click("[aria-label='Görüşmeden ayrıl']"); await host.waitForSelector("text=Görüşmeden ayrıldın");

  // ── Sahne
  await host.goto(BASE);
  await host.click("button:has-text('Kalıcı oda')");
  await host.fill("input[name=name]", "Cuma Sahnesi");
  await host.click("button:has-text('Sahne')"); await host.click("[role=dialog] button:has-text('Oluştur')");
  await host.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const stageUrl = host.url();
  await host.click("button:has-text('Şimdi katıl')");
  await host.waitForSelector("text=Emre Metin (Sen)");

  const l = await (await b.newContext({ ...opts, permissions: [] })).newPage();
  await l.goto(stageUrl);
  await l.fill("input[placeholder^='Diğerleri']", "Dinleyici Can");
  await l.click("button:has-text('Dinlemeye başla')");
  await l.waitForSelector("[data-testid=listener-count]");
  await host.waitForFunction(() => document.querySelector("[data-testid=listener-count]")?.textContent === "1", null, { timeout: 10000 });
  ok(true, "Dinleyici sahneye katıldı, sahibin ekranında '1 kişi dinliyor'");
  ok(!(await l.isVisible("[aria-label^='Mikrofonu']")), "Dinleyicide mikrofon/kamera butonu yok");
  ok(!(await tileOf(host, "Dinleyici Can").count()), "Dinleyici sahnede kutucuk almıyor");
  await remoteVideoPlays(l);
  ok(true, "Dinleyici konuşmacının görüntüsünü alıyor");

  await l.click("[aria-label='Söz iste']");
  await host.click("[aria-label='Kişiler']");
  await host.waitForSelector("[data-person] :text('Dinleyici Can')");
  await host.click("[aria-label='Dinleyici Can konuşmacı yap']");
  await l.waitForSelector("[aria-label^='Mikrofonu aç']", { timeout: 10000 });
  ok(true, "Sahip söz verince dinleyiciye mikrofon/kamera butonları geldi");
  ok(await l.isVisible("text=Söz verildi"), "Dinleyiciye 'Söz verildi' bildirimi çıktı");
  await tileOf(host, "Dinleyici Can").waitFor({ timeout: 10000 });
  ok(true, "Yeni konuşmacı sahnede kutucuk aldı");
  await host.waitForTimeout(800);
  await host.screenshot({ path: D + "p2p-sahne.png" });

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

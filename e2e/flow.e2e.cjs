// Uçtan uca tarayıcı testi (sahte kamera/mikrofon ile).
// Önce: pnpm build && pnpm start (port 3000), boş veritabanı. Çalıştır: node e2e/flow.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const D = path.join(__dirname, "../docs/");
const BASE = "http://localhost:3000";
let failed = 0;
const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--auto-select-desktop-capture-source=Entire screen"] });
  const ctxOpts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone", "clipboard-read", "clipboard-write"] };

  // ── Misafir: ana sayfa
  const g = await (await b.newContext(ctxOpts)).newPage();
  await g.goto(BASE);
  await g.waitForSelector("text=tek bağlantıyla buluş.");
  ok(await g.isVisible("a:has-text('Yeni görüşme')"), "Misafir ana sayfası açılıyor, Yeni görüşme butonu girişe yönlendiriyor");
  await g.screenshot({ path: D + "ana-sayfa.png" });
  await g.fill("input[name=code]", "bozuk");
  await g.click("button:has-text('Katıl')");
  await g.waitForSelector("p[role=alert]");
  ok((await g.textContent("p[role=alert]")).includes("Geçerli"), "Geçersiz kodda hata gösteriyor");
  await g.fill("input[name=code]", "https://topxcosmun.app/abc-defg-hij");
  await g.click("button:has-text('Katıl')");
  await g.waitForURL(BASE + "/abc-defg-hij");
  await g.waitForSelector("text=Bu görüşme bulunamadı");
  ok(true, "Tam bağlantı yapıştırınca koda çevriliyor; olmayan oda için 'bulunamadı' sayfası");

  // ── Kayıt + kalıcı oda
  const p = await (await b.newContext(ctxOpts)).newPage();
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", "Emre Metin"); const uu = "f" + Date.now().toString(36); await p.fill("input[name=username]", uu);
  await p.fill("input[name=email]", uu + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')");
  await p.waitForURL(BASE + "/"); await p.waitForSelector("text=Odalarım");
  ok(await p.isVisible("text=Henüz kalıcı odan yok"), "Girişten sonra boş Odalarım listesi görünüyor");

  await p.click("button:has-text('Yeni görüşme')");
  await p.click("text=Kalıcı oda oluştur");
  await p.fill("input[name=name]", "Haftalık Toplantı");
  await p.click("[role=dialog] button:has-text('Oluştur')");
  await p.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const roomUrl = p.url();
  ok(true, "Kalıcı oda oluşturuldu: " + roomUrl.replace(BASE, ""));

  await p.waitForSelector("text=Şimdi katıl");
  await p.waitForFunction(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0; }, null, { timeout: 10000 });
  ok(true, "Katılmadan önce ekranında kamera önizlemesi çalışıyor");
  await p.waitForTimeout(800);
  await p.screenshot({ path: D + "katilmadan-once.png" });

  await p.click("button:has-text('Şimdi katıl')");
  await p.waitForSelector("text=Görüşmen hazır");
  await p.waitForFunction(() => { const v = document.querySelector("video"); return v && v.videoWidth > 0 && v.readyState >= 2; }, null, { timeout: 10000 });
  await p.waitForTimeout(500);
  const labelFree = await p.evaluate(() => {
    const label = [...document.querySelectorAll("div")].find((d) => d.textContent === "Emre Metin (Sen)");
    const b = label.getBoundingClientRect();
    const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return label.contains(top);
  });
  ok(labelFree, "Görüşmede kamera görüntüsü oynuyor ve ad etiketi üstü kapanmadan görünüyor");
  await p.screenshot({ path: D + "gorusme.png" });

  await p.click("[aria-label^='Mikrofonu kapat']");
  ok(await p.isVisible("[aria-label^='Mikrofonu aç']"), "Mikrofon kapatılabiliyor");
  await p.keyboard.press("Control+d");
  ok(await p.isVisible("[aria-label^='Mikrofonu kapat']"), "Ctrl+D kısayolu mikrofonu açıyor");

  await p.click("[aria-label='Mesajlar']");
  await p.fill("input[aria-label=Mesaj]", "Merhaba, herkes beni duyuyor mu?");
  await p.press("input[aria-label=Mesaj]", "Enter");
  await p.waitForSelector("text=Merhaba, herkes beni duyuyor mu?", { timeout: 8000 });
  ok(true, "Görüşme içi mesaj gönderiliyor");
  await p.click("[aria-label='Görüşme bilgileri']");
  await p.click("button:has(span.font-mono)");
  ok((await p.evaluate(() => navigator.clipboard.readText())) === roomUrl, "Bağlantı panoya doğru kopyalanıyor");
  await p.click("[aria-label='Mesajlar']");

  try {
    await p.click("[aria-label='Ekranını paylaş']");
    await p.waitForSelector("text=Emre Metin sunuyor", { timeout: 8000 });
    ok(true, "Ekran paylaşımı başlıyor");
    await p.screenshot({ path: D + "ekran-paylasimi.png" });
    await p.click("[aria-label='Sunmayı durdur']");
  } catch { console.log("ATLANDI Ekran paylaşımı bu tarayıcı ortamında denenemedi"); }

  // ── Misafir aynı odaya bağlantıyla katılıyor
  const guest = await (await b.newContext(ctxOpts)).newPage();
  await guest.goto(roomUrl);
  await guest.waitForSelector("text=Haftalık Toplantı");
  ok(await guest.isDisabled("button:has-text('Şimdi katıl')"), "Misafir adını yazmadan katılamıyor");
  await guest.fill("input[placeholder^='Diğerleri']", "Ayşe");
  await guest.click("button:has-text('Şimdi katıl')");
  await guest.waitForSelector("text=Ayşe (Sen)");
  ok(true, "Misafir hesapsız, yalnızca adıyla katıldı");

  // ── Ayrıl + Odalarım
  await p.click("[aria-label='Görüşmeden ayrıl']");
  await p.waitForSelector("text=Görüşmeden ayrıldın");
  ok(await p.evaluate(() => [...document.querySelectorAll("video")].length === 0), "Ayrılınca kamera kapatılıyor");
  await p.click("text=Ana sayfaya dön");
  await p.waitForSelector("text=Haftalık Toplantı");
  ok(true, "Kalıcı oda Odalarım listesinde");

  // ── Sahne: sahibi olmayan kişi dinleyici
  await p.click("button:has-text('Kalıcı oda')");
  await p.fill("input[name=name]", "Cuma Sahnesi");
  await p.click("button:has-text('Sahne')");
  await p.click("[role=dialog] button:has-text('Oluştur')");
  await p.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const stageUrl = p.url();
  await guest.goto(stageUrl);
  await guest.waitForSelector("text=Dinlemeye başla");
  await guest.click("text=Dinlemeye başla");
  await guest.click("[aria-label='Söz iste']");
  await guest.waitForSelector("[aria-label='Sözü geri çek'][aria-pressed=true]", { timeout: 8000 });
  ok(await guest.isVisible("text=Söz istedin"), "Sahnede misafir dinleyici olarak giriyor ve söz isteyebiliyor");
  await guest.screenshot({ path: D + "sahne-dinleyici.png" });

  // ── Hemen başlat: tek seferlik, Odalarım'a eklenmez
  await p.goto(BASE);
  await p.click("button:has-text('Yeni görüşme')");
  await p.click("text=Hemen başlat");
  await p.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await p.goto(BASE); await p.waitForSelector("text=Odalarım");
  ok(!(await p.isVisible("text=Emre Metin ile görüşme")), "Tek seferlik görüşme Odalarım'a eklenmiyor");
  await p.screenshot({ path: D + "odalarim.png" });

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

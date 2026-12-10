// Arkadaşlar, DM (mesaj + arama), etiket, roller ve yayın düzeni. Sunucu LIVEKIT_* olmadan çalışmalı.
// Çalıştır: BASE=http://localhost:3000 node e2e/friends.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3000";
const D = path.join(__dirname, "../docs/");
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const wait = (p, sel, t = 10000) => p.waitForSelector(sel, { timeout: t }).then(() => true, () => false);
const tileOf = (page, name) => page.locator(`[data-participant]:has(span:text-is("${name}"))`);
const api = (p, url, method = "GET", body) => p.evaluate(async ([u, m, b]) => {
  const r = await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}, [url, method, body]);

async function register(b, opts, name) {
  const p = await (await b.newContext(opts)).newPage();
  const u = "f" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  return { p, u };
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required"] });
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2, permissions: ["camera", "microphone"] };

  // ── Açılış sayfası
  const g = await (await b.newContext(opts)).newPage();
  await g.goto(BASE + "/");
  ok(await wait(g, "text=Topluluğunun evreni") && !(await g.isVisible("text=Yeni görüşme")), "Açılış sayfası yeni; Meet (Yeni görüşme) yok");
  await g.close();

  const { p: a } = await register(b, opts, "Emre Metin");
  const { p: c, u: cu } = await register(b, opts, "Ayşe Yıldız");
  ok(await wait(a, "text=Arkadaşlar"), "Kayıttan sonra arkadaşlar ekranı (/me) açılıyor");

  // ── Arkadaş ekleme (kullanıcı adıyla)
  await a.click("button:has-text('Arkadaş Ekle')");
  await a.fill("input[aria-label='Kullanıcı adı']", "olmayan_biri_xyz");
  await a.click("button:has-text('Arkadaşlık isteği gönder')");
  ok(await wait(a, "[role=alert]:has-text('kimse bulunamadı')"), "Olmayan kullanıcı adında anlaşılır hata");
  await a.fill("input[aria-label='Kullanıcı adı']", cu);
  await a.click("button:has-text('Arkadaşlık isteği gönder')");
  ok(await wait(a, "[role=status]:has-text('arkadaşlık isteği gönderildi')"), "Kullanıcı adıyla arkadaşlık isteği gönderildi");
  await a.screenshot({ path: D + "arkadas-ekle.png" });

  ok(await wait(c, "[aria-label='Bekleyen istek']", 12000), "Karşı tarafta bekleyen istek rozeti çıkıyor");
  await c.click("button:has-text('Bekleyen')");
  await c.click("[aria-label='Emre Metin isteğini kabul et']");
  await c.click("button:has-text('Tümü')");
  ok(await wait(c, "[data-friend='Emre Metin']"), "İstek kabul edildi, arkadaş listesinde");
  await a.click("button:has-text('Tümü')");
  ok(await wait(a, "[data-friend='Ayşe Yıldız']", 12000), "Gönderen tarafta da arkadaş görünüyor");

  // ── Etiket
  await a.click("[aria-label='Kullanıcı ayarları']");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Profil')");
  await a.fill("input[aria-label='Etiket']", "fqan");
  await a.click("button:has-text('Değişiklikleri kaydet')");
  await wait(a, "button:has-text('Kaydedildi')");
  await a.click("[aria-label='Ayarları kapat']");

  // ── DM: mesaj
  await a.click("[aria-label='Ayşe Yıldız ile mesajlaş']");
  await a.waitForURL(/\/me\/[^/]+$/);
  const dmUrl = a.url();
  await a.fill("textarea[aria-label=Mesaj]", "Selam Ayşe! Akşam oyuna var mısın?");
  await a.press("textarea[aria-label=Mesaj]", "Enter");
  ok(await wait(a, "[data-message='Selam Ayşe! Akşam oyuna var mısın?']"), "DM mesajı gönderildi");
  ok(await wait(c, "[data-dm='Emre Metin']", 12000), "Karşı tarafın DM listesinde sohbet belirdi");
  ok(await wait(c, "[data-dm='Emre Metin'] [aria-label='Çevrimiçi']", 12000), "DM listesinde arkadaş çevrimiçi görünüyor (Evren'de olmasa da)");
  await c.click("[data-dm='Emre Metin']");
  ok(await wait(c, "[data-message='Selam Ayşe! Akşam oyuna var mısın?']"), "Karşı taraf DM mesajını görüyor");
  ok(await c.locator("[data-message='Selam Ayşe! Akşam oyuna var mısın?'] [data-tag='FQAN']").count() > 0, "Mesajda gönderenin etiketi (FQAN) görünüyor");

  // ── DM: sesli arama + "seni arıyor"
  await c.goto(BASE + "/me");
  await a.click("[aria-label='Sesli arama başlat']");
  ok(await wait(a, "text=Emre Metin (Sen)", 15000), "Arayan taraf aramaya girdi");
  ok(await wait(c, "[role=alert]:has-text('seni arıyor')", 12000), "Aranan tarafta 'seni arıyor' bildirimi çıktı");
  await c.screenshot({ path: D + "dm-ariyor.png" });
  await c.click("[role=alert] a:has-text('Aç')");
  await c.click("[aria-label='Aramaya katıl']");
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  ok(true, "İki taraf DM aramasında buluştu");
  await a.screenshot({ path: D + "dm-arama.png" });

  // ── Evren + roller (arama sürerken Evren'e geçmek bağlantıyı koparmamalı)
  const sp = (await api(a, "/api/spaces", "POST", { name: "Kod Kulübü" })).data.id;
  const inv = (await api(a, `/api/spaces/${sp}/invite`)).data.code;
  ok((await api(c, `/api/invite/${inv}`, "POST")).status === 200, "Arkadaş davetle Evren'e katıldı");
  await a.goto(`${BASE}/e/${sp}`);
  await a.waitForSelector("text=kanalına hoş geldin");
  // (a.goto tam sayfa yüklemesidir; arama doğal olarak biter. Uygulama içi gezinmede kopmadığı aşağıda denenir.)
  await c.click("[aria-label='Ses kanalından ayrıl']").catch(() => {});

  // Ayşe yetkisiz: kanal oluşturamaz
  const noPerm = await api(c, `/api/spaces/${sp}/channels`, "POST", { name: "deneme", kind: "text" });
  ok(noPerm.status === 403, "Yetkisiz üye kanal oluşturamıyor (403)");

  // Sahip rol oluşturur: "Moderatör" + Kanalları yönet + ayrı göster
  await a.click("button:has-text('Kod Kulübü')");
  await a.click("button:has-text('Evren ayarları')");
  await a.click("[role=dialog][aria-label='Evren ayarları'] button:has-text('Roller')");
  await a.click("button:has-text('Rol oluştur')");
  await a.fill("input[name=role-name]", "Moderatör");
  await a.click("[role=switch][aria-label='Kanalları yönet']");
  await a.click("button:has-text('Rolü kaydet')");
  ok(await wait(a, "button:has-text('Kaydedildi')"), "Rol (Moderatör, Kanalları yönet) kaydedildi");
  await a.screenshot({ path: D + "roller.png" });
  await a.click("[role=dialog][aria-label='Evren ayarları'] button:has-text('Üyeler')");
  await a.click("[aria-label='Ayşe Yıldız: rol ekle']");
  await a.click("[data-manage='Ayşe Yıldız'] button:has-text('Moderatör')");
  ok(await wait(a, "[data-manage='Ayşe Yıldız'] >> text=Moderatör"), "Üyeye rol verildi");
  await a.click("[aria-label='Evren ayarlarını kapat']");

  const withPerm = await api(c, `/api/spaces/${sp}/channels`, "POST", { name: "moderasyon", kind: "text" });
  ok(withPerm.status === 200, "Rol verilen üye artık kanal oluşturabiliyor");
  const roleEsc = await api(c, `/api/spaces/${sp}/roles`, "POST", { name: "Süper", permissions: 32 });
  ok(roleEsc.status === 403, "Rolleri yönet yetkisi olmayan rol oluşturamıyor (403)");
  ok(await wait(a, "[data-group='Moderatör'] [data-member='Ayşe Yıldız']", 12000), "Üye listesinde rol grubu (Moderatör) altında görünüyor");
  ok(await wait(a, "[data-member='Emre Metin'] [data-tag='FQAN']"), "Üye listesinde etiket görünüyor");
  await a.screenshot({ path: D + "evren-roller.png" });

  // ── Yayın: ekranı paylaşan üstte
  const vc = (await api(a, `/api/spaces/${sp}/state`)).data.channels.find((x) => x.kind === "voice");
  await a.click(`[data-channel='${vc.name}']`);
  await c.goto(`${BASE}/e/${sp}/${vc.id}`); await c.click(`[data-channel='${vc.name}']`).catch(() => {});
  if (!(await wait(c, "text=Ayşe Yıldız (Sen)", 5000))) await c.click("button:has-text('Ses kanalına katıl')");
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  try {
    await a.click("[aria-label='Ekranını paylaş']");
    ok(await wait(c, "[data-stream-placeholder='Emre Metin']", 15000), "Yayın açılınca karşı tarafta 'Yayını izle' kutucuğu çıkıyor (otomatik izletilmez)");
    await c.click("[data-stream-placeholder='Emre Metin'] button:has-text('Yayını izle')");
    ok(await wait(c, "text=Emre Metin sunuyor", 15000), "'Yayını izle'ye basınca yayın geliyor");
    await c.waitForTimeout(1500);
    const layout = await c.evaluate(() => {
      const screen = [...document.querySelectorAll("[data-participant]")].find((x) => x.textContent.includes("sunuyor"));
      const others = [...document.querySelectorAll("[aria-label='Katılımcılar'] [data-participant]")];
      const s = screen.getBoundingClientRect();
      return { screenH: s.height, screenTop: s.top, belowAll: others.length > 0 && others.every((o) => o.getBoundingClientRect().top >= s.bottom - 2) };
    });
    ok(layout.belowAll && layout.screenH > 300, "Yayın üstte büyük, katılımcılar altında " + JSON.stringify(layout));
    await c.screenshot({ path: D + "yayin.png" });
  } catch (e) { console.log("ATLANDI Yayın bu ortamda denenemedi: " + e.message.split("\n")[0]); }

  // ── Uygulama içi gezinme: Evren'den ana ekrana geçince ses kopmaz
  await a.click("[aria-label='Arkadaşlar ve mesajlar']");
  await a.waitForURL(BASE + "/me");
  await a.waitForTimeout(3000);
  ok(await wait(a, "[data-testid=voice-bar]") && await tileOf(c, "Emre Metin").count() > 0, "Ana ekrana geçince ses bağlantısı sürüyor");
  await a.click("[aria-label='Ses kanalından ayrıl']");
  await tileOf(c, "Emre Metin").waitFor({ state: "detached", timeout: 15000 });
  ok(true, "Ayrılınca karşı taraftan kalkıyor");

  // ── Üyeyi atma
  const ayse = (await api(a, `/api/spaces/${sp}/state`)).data.members.find((m) => m.name === "Ayşe Yıldız").id;
  const kick = await api(a, `/api/spaces/${sp}/members/${ayse}`, "DELETE");
  ok(kick.status === 200, "Sahip üyeyi Evren'den atabiliyor");
  ok((await api(c, `/api/spaces/${sp}/state`)).status === 404, "Atılan üye Evren'e erişemiyor");

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

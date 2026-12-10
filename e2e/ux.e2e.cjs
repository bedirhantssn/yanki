// Giriş sayfası, sohbet (gün ayracı, YENİ, bağlantı, @bahsetme), Ctrl+K, ayarlar (hesap, şifre, cihazlar), kategoriler.
// Sunucu LIVEKIT_* olmadan çalışmalı. Çalıştır: BASE=http://localhost:3000 node e2e/ux.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:3000";
const D = path.join(__dirname, "../docs/");
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
const wait = (p, sel, t = 10000) => p.waitForSelector(sel, { timeout: t }).then(() => true, () => false);
const api = (p, url, method = "GET", body) => p.evaluate(async ([u, m, b]) => {
  const r = await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}, [url, method, body]);
const ip = () => ({ "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` });

async function register(b, opts, name) {
  const p = await (await b.newContext({ ...opts, extraHTTPHeaders: ip() })).newPage();
  const u = "u" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  return { p, u, email: u + "@example.com" };
}

(async () => {
  const b = await chromium.launch();
  const opts = { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 };

  // ── Giriş sayfası
  const g = await (await b.newContext(opts)).newPage();
  await g.goto(BASE + "/giris");
  ok(await wait(g, "text=Tekrar hoş geldin!") && await wait(g, "text=Evrenine dön"), "Giriş sayfası iki sütunlu yeni tasarım");
  await g.fill("input[name=password]", "deneme123");
  await g.click("[aria-label='Şifreyi göster']");
  ok(await g.getAttribute("input[name=password]", "type") === "text", "Şifre göster/gizle çalışıyor");
  await g.click("[aria-label='Şifreyi gizle']");
  await g.screenshot({ path: D + "giris.png" });
  await g.close();

  const A = await register(b, opts, "Emre Metin");
  const C = await register(b, opts, "Ayşe Yıldız");
  const a = A.p, c = C.p;
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  await api(c, `/api/invite/${(await api(a, `/api/spaces/${sp}/invite`)).data.code}`, "POST");
  const genel = (await api(a, `/api/spaces/${sp}/state`)).data.channels.find((x) => x.kind === "text");

  // ── Sohbet: Ayşe kanalı açıp kapatır, sonra Emre yazar → Ayşe açınca YENİ çizgisi
  await c.goto(`${BASE}/e/${sp}/${genel.id}`); await c.waitForSelector("text=kanalına hoş geldin");
  await c.goto(BASE + "/me");
  await api(a, `/api/spaces/${sp}/channels/${genel.id}/messages`, "POST", { text: `Selam @${C.u}! Şuna bak: https://example.com/sayfa.` });
  await c.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(c, "[data-divider=day]") || await wait(c, "[role=separator]"), "Gün ayracı var");
  ok(await wait(c, "[role=separator] >> text=YENİ"), "Okunmamış mesajın üstünde YENİ çizgisi var");
  ok(await wait(c, "[data-mention=true]"), "Kullanıcıdan bahseden mesaj vurgulu");
  const href = await c.getAttribute("[data-mention=true] a[target=_blank]", "href").catch(() => null);
  ok(href === "https://example.com/sayfa", "Bağlantı tıklanabilir (sondaki nokta hariç) " + href);
  await c.screenshot({ path: D + "sohbet-yeni.png" });

  // ── Ctrl+K hızlı geçiş
  await c.goto(BASE + "/me"); await c.waitForSelector("text=Arkadaşlar");
  await c.keyboard.press("Control+k");
  ok(await wait(c, "[role=dialog][aria-label='Nereye gitmek istersin?']"), "Ctrl+K ile 'Nereye gitmek istersin?' açılıyor");
  await c.fill("[aria-label=Ara]", "#gen");
  await c.waitForSelector("[data-switch=genel]");
  await c.screenshot({ path: D + "hizli-gecis.png" });
  await c.keyboard.press("Enter");
  await c.waitForURL(new RegExp(`/e/${sp}/${genel.id}$`));
  ok(true, "Kanal arayıp Enter ile gidildi");

  // ── Kategoriler
  await a.goto(`${BASE}/e/${sp}/${genel.id}`); await a.waitForSelector("text=kanalına hoş geldin");
  await a.click("button:has-text('Galaksi')"); await a.click("button:has-text('Kategori oluştur')");
  await a.fill("input[name=category]", "Oyun");
  await a.click("[role=dialog] button:has-text('Kategori oluştur')");
  ok(await wait(a, "[data-category='Oyun']"), "Kategori oluşturuldu");
  await a.click("[aria-label='Oyun: kanal oluştur']");
  await a.fill("input[name=channel]", "minecraft");
  await a.click("[role=dialog] button:has-text('Kanal oluştur')");
  ok(await wait(a, "[data-category='Oyun'] [data-channel=minecraft]"), "Kategoriye kanal eklendi");
  await a.click("[data-channel=genel]");
  await a.click("[data-category='Oyun'] button[aria-expanded]");
  ok(await a.locator("[data-category='Oyun'] [data-channel=minecraft]").count() === 0, "Kategori daraltılınca kanalları gizleniyor");
  await a.click("[data-category='Oyun'] button[aria-expanded]");
  await a.screenshot({ path: D + "kategoriler.png" });

  // ── Ayarlar: hesap
  await a.click("[aria-label='Kullanıcı ayarları']");
  ok(await wait(a, "text=Giriş yapılan cihazlar"), "Hesabım: güvenlik ve cihazlar bölümü var");
  ok(!(await a.isVisible(`text=${A.email}`)) && await a.isVisible("button:has-text('Göster')"), "E-posta gizli, 'Göster' düğmesi var");
  await a.click("button:has-text('Göster')");
  ok(await a.isVisible(`text=${A.email}`), "'Göster' ile e-posta görünüyor");
  const newU = A.u + "x";
  await a.click("[aria-label='Kullanıcı adını düzenle']");
  await a.fill("[role=dialog][aria-label='Kullanıcı adını değiştir'] input", newU);
  await a.click("[role=dialog][aria-label='Kullanıcı adını değiştir'] button:has-text('Kaydet')");
  ok(await wait(a, `text=@${newU}`), "Kullanıcı adı 'Düzenle' ile değişti");
  await a.screenshot({ path: D + "ayarlar-hesap.png" });

  // İkinci cihaz: aynı hesapla başka tarayıcıdan giriş → cihaz listesinde görünür ve oradan kapatılabilir
  const other = await (await b.newContext({ ...opts, extraHTTPHeaders: ip() })).newPage();
  await other.goto(BASE + "/giris");
  await other.fill("input[name=id]", newU); await other.fill("input[name=password]", "gizlisifre123");
  await other.click("button:has-text('Giriş yap')"); await other.waitForURL(BASE + "/me");
  await a.click("[aria-label='Ayarları kapat']"); await a.click("[aria-label='Kullanıcı ayarları']");
  ok(await wait(a, "[data-session=other]"), "Diğer cihaz listede görünüyor");
  await a.click("[data-session=other] button:has-text('Çıkış yap')");
  await a.waitForTimeout(800);
  const revoked = (await api(other, "/api/me")).status === 401;
  ok(revoked, "Uzaktan 'Çıkış yap' ile diğer cihazın oturumu kapandı");

  // Şifre değiştir
  await a.click("button:has-text('Şifreyi değiştir')");
  await a.fill("input[name=current]", "gizlisifre123"); await a.fill("input[name=new]", "yenisifre456"); await a.fill("input[name=again]", "yenisifre456");
  await a.click("form button:has-text('Şifreyi değiştir')");
  ok(await wait(a, "text=Şifren değişti."), "Şifre değiştirildi");
  const g2 = await (await b.newContext({ ...opts, extraHTTPHeaders: ip() })).newPage();
  await g2.goto(BASE + "/giris");
  await g2.fill("input[name=id]", newU); await g2.fill("input[name=password]", "yenisifre456");
  await g2.click("button:has-text('Giriş yap')");
  ok(await g2.waitForURL(BASE + "/me", { timeout: 10000 }).then(() => true, () => false), "Yeni şifreyle giriş yapılabiliyor");

  // Ayarlar araması ve diğer bölümler
  await a.fill("[aria-label='Ayarlarda ara']", "mikrofon");
  ok(await a.isVisible("[role=dialog][aria-label=Ayarlar] button:has-text('Ses ve Görüntü')") && !(await a.isVisible("[role=dialog][aria-label=Ayarlar] button:has-text('Görünüm')")), "Ayarlarda arama menüyü süzüyor");
  await a.fill("[aria-label='Ayarlarda ara']", "");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Erişilebilirlik')");
  await a.click("[role=switch][aria-label='Animasyonları azalt']");
  ok(await a.evaluate(() => document.documentElement.dataset.motion === "reduce"), "Animasyonları azalt uygulanıyor");
  await a.click("[role=switch][aria-label='Animasyonları azalt']");

  await b.close();
  console.log(failed ? `\n${failed} test KALDI` : "\nTüm testler geçti");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

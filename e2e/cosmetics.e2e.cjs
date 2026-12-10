// Profil süsleri (herkese ücretsiz): avatar çerçevesi, profil efekti, ad stili. Çalıştır: node e2e/cosmetics.e2e.cjs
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
  return { p, u };
}

(async () => {
  const b = await chromium.launch();
  const opts = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const A = await register(b, opts, "Emre Akdeniz");
  const C = await register(b, opts, "Ayşe Yıldız");
  const a = A.p, c = C.p;

  ok((await api(a, "/api/me", "PATCH", { deco: "elmas" })).status === 400, "Listede olmayan süs reddedilir");

  // Ayarlar → Profiller → süsleri seç ve kaydet
  await a.click("[aria-label='Kullanıcı ayarları']");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Profiller')");
  ok(await wait(a, "text=Profil Süsleri") && await wait(a, "text=ÜCRETSİZ"), "Profil Süsleri bölümü herkese açık");
  await a.click("[aria-label='Çerçeve: Alev']");
  await a.click("[aria-label='Efekt: Alevler']");
  await a.click("[aria-label='Ad stili: Kozmik']");
  ok(await wait(a, "[data-profile] [data-deco=alev]") && await wait(a, "[data-profile] [data-effect=alev]") && await wait(a, "[data-profile] [data-name-style=kozmik]"), "Önizleme kartında çerçeve, efekt ve ad stili görünüyor");
  await a.waitForTimeout(800);
  await a.screenshot({ path: D + "profil-susleri.png" });
  // Hareketli avatar (GIF küçültülmeden yüklenir), kendi çerçeven, Cehennem efekti, profil teması
  const gif = path.join(__dirname, "anim.gif");
  await a.setInputFiles("input[aria-label='Resim yükle dosyası']", gif);
  ok(await wait(a, "[data-profile] img[src^='/api/avatar/']"), "GIF profil resmi yüklendi");
  const av = await a.getAttribute("[data-profile] img[src^='/api/avatar/']", "src");
  const avType = await a.evaluate(async (u) => (await fetch(u)).headers.get("content-type"), av);
  ok(avType === "image/gif", "Profil resmi hareketli GIF olarak kaldı: " + avType);
  await a.setInputFiles("input[aria-label='Çerçeve dosyası']", gif);
  ok(await wait(a, "[data-profile] [data-deco=custom] img.deco-img"), "Kendi yüklediğin çerçeve önizlemede");
  await a.click("[aria-label='Efekt: Cehennem']");
  ok(await a.waitForSelector("[data-profile] [data-effect=cehennem] svg filter", { state: "attached", timeout: 5000 }).then(() => true, () => false), "Cehennem efekti (türbülanslı alev) çiziliyor");
  await a.click("[aria-label='Tema #ff3d00,#5a0b2a']");
  ok(await wait(a, "[data-profile][data-theme='#ff3d00,#5a0b2a']"), "Profil teması önizlemede");
  await a.waitForTimeout(1500);
  await a.locator("[data-profile]").first().screenshot({ path: D + "profil-cehennem.png" });
  ok((await api(a, "/api/me", "PATCH", { deco: "/api/media/deco-u-baskasi?v=1" })).status === 400, "Başkasının yüklediği çerçeve seçilemez");
  await a.click("[aria-label='Çerçeve: Alev']");
  await a.click("[aria-label='Efekt: Alevler']");
  await a.click("[aria-label='Tema yok']");
  await a.click("[role=dialog][aria-label=Ayarlar] button:has-text('Kaydet')");
  await a.waitForTimeout(800);
  await a.click("[aria-label='Ayarları kapat']");

  // Aynı Evren'deki Ayşe'nin gözünden bak
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  await api(c, `/api/invite/${(await api(a, `/api/spaces/${sp}/invite`)).data.code}`, "POST");
  const st = (await api(c, `/api/spaces/${sp}/state`)).data;
  const emre = st.members.find((m) => m.name === "Emre Akdeniz");
  ok(emre?.deco === "alev" && emre?.nameStyle === "kozmik", "Süsler kaydedildi ve üyelere gidiyor");
  const prof = (await api(c, `/api/users/${emre.id}`)).data;
  ok(prof.effect === "alev", "Profil efekti profilde");
  const genel = st.channels.find((x) => x.kind === "text");
  await api(a, `/api/spaces/${sp}/channels/${genel.id}/messages`, "POST", { text: "Alevli selam 🔥" });
  await c.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(c, "text=Alevli selam"), "Mesaj göründü");
  ok(await wait(c, "[data-deco=alev]") && await wait(c, "[data-name-style=kozmik]"), "Başkaları da çerçeveyi ve ad stilini görüyor");
  await c.screenshot({ path: D + "profil-sohbet.png" });
  await c.click("[data-member='Emre Akdeniz']");
  ok(await wait(c, "[data-profile='Emre Akdeniz'] [data-effect=alev]"), "Profil penceresinde efekt oynuyor");
  await c.waitForTimeout(1200);
  await c.screenshot({ path: D + "profil-efekt.png" });

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

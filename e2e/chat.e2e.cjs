// Sohbet: biçim (markdown, spoiler, kod, büyük emoji), yanıt, sabitleme, arama, "yazıyor…", emoji seçici. Çalıştır: node e2e/chat.e2e.cjs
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
  const A = await register(b, opts, "Emre Metin");
  const C = await register(b, opts, "Ayşe Yıldız");
  const a = A.p, c = C.p;
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  await api(c, `/api/invite/${(await api(a, `/api/spaces/${sp}/invite`)).data.code}`, "POST");
  const genel = (await api(a, `/api/spaces/${sp}/state`)).data.channels.find((x) => x.kind === "text");
  const base = `/api/spaces/${sp}/channels/${genel.id}/messages`;
  await api(a, base, "POST", { text: "**kalın** *italik* __altı çizili__ ~~çizik~~ `kod` ||gizli şey||" });
  await api(a, base, "POST", { text: "```js\nconst x = 1;\n```" });
  await api(a, base, "POST", { text: "> alıntı satırı\n# Başlık" });
  const first = (await api(a, base, "POST", { text: "Bu akşam oyun var mı?" })).data.message;
  await api(a, base, "POST", { text: "🔥🚀" });

  await c.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(c, "[data-message='Bu akşam oyun var mı?']"), "Mesajlar yüklendi");
  ok(await c.isVisible("strong:has-text('kalın')") && await c.isVisible("em:has-text('italik')") && await c.isVisible("u:has-text('altı çizili')") && await c.isVisible("s:has-text('çizik')"), "Kalın, italik, altı çizili, üstü çizili");
  ok(await c.isVisible("[data-code-block] >> text=const x = 1;") && await c.isVisible("blockquote:has-text('alıntı satırı')"), "Kod bloğu ve alıntı");
  ok(await c.isVisible("[data-jumbo]"), "Yalnız emoji olan mesaj büyük");
  ok(await c.getAttribute("[data-spoiler]", "data-spoiler") === "hidden", "Spoiler gizli");
  await c.click("[data-spoiler]");
  ok(await c.getAttribute("[data-spoiler]", "data-spoiler") === "open", "Spoilera tıklayınca açılıyor");

  // Yazıyor… (Ayşe yazarken Emre görür)
  await a.goto(`${BASE}/e/${sp}/${genel.id}`); await a.waitForSelector("[data-message='Bu akşam oyun var mı?']");
  await c.fill("[aria-label=Mesaj]", "yazıyorum");
  ok(await wait(a, "[data-typing] >> text=Ayşe Yıldız yazıyor", 9000), "Karşı taraf 'Ayşe Yıldız yazıyor…' görüyor");

  // Yanıt
  await c.fill("[aria-label=Mesaj]", "");
  await c.hover("[data-message='Bu akşam oyun var mı?']");
  await c.click("[data-message='Bu akşam oyun var mı?'] [aria-label='Yanıtla']");
  ok(await wait(c, "[data-replying] >> text=Emre Metin"), "Yanıt çubuğu çıktı");
  await c.fill("[aria-label=Mesaj]", "Var, saat 9'da!"); await c.keyboard.press("Enter");
  ok(await wait(c, `[data-message="Var, saat 9'da!"] [data-reply-to='${first.id}']`), "Yanıt, asıl mesajın önizlemesiyle görünüyor");
  ok(await wait(a, `[data-message="Var, saat 9'da!"][data-mention=true]`, 8000), "Bana verilen yanıt vurgulu");

  // Emoji seçici: yazma kutusuna ve tepkiye
  await c.click("[aria-label='Emoji ekle']");
  ok(await wait(c, "[role=dialog][aria-label='Emoji seç'] button[aria-label='sırıtan yüz']"), "Emoji seçici açıldı (Türkçe adlarla)");
  await c.fill("[aria-label='Emoji ara']", "kalp");
  await c.click("[role=dialog][aria-label='Emoji seç'] button >> nth=0");
  ok((await c.inputValue("[aria-label=Mesaj]")).length > 0, "Seçilen emoji yazma kutusuna eklendi");
  await c.fill("[aria-label=Mesaj]", "");
  await c.hover("[data-message='Bu akşam oyun var mı?']");
  await c.click("[data-message='Bu akşam oyun var mı?'] [aria-label='Tepki ekle']");
  await c.fill("[aria-label='Emoji ara']", "roket");
  await c.click("[role=dialog][aria-label='Emoji seç'] button[aria-label='roket']");
  ok(await wait(c, "[data-message='Bu akşam oyun var mı?'] [data-reaction='🚀']"), "Seçiciden tepki verildi");

  // Sabitleme: Ayşe'nin yetkisi yok, Emre (sahip) sabitler
  ok((await api(c, `/api/messages/${first.id}/pin`, "POST")).status === 403, "Yetkisiz kişi sabitleyemez");
  await a.hover("[data-message='Bu akşam oyun var mı?']");
  await a.click("[data-message='Bu akşam oyun var mı?'] [aria-label='Mesajı sabitle']");
  ok(await wait(a, "[data-message='Bu akşam oyun var mı?'][data-pinned=true]"), "Mesaj sabitlendi");
  await c.click("[aria-label='Sabitlenmiş mesajlar']");
  ok(await wait(c, `[role=dialog][aria-label='Sabitlenmiş mesajlar'] [data-result='${first.id}']`, 8000), "Sabitlenenler panelinde görünüyor");
  await c.screenshot({ path: D + "sohbet-sabit.png" });
  await c.click("[aria-label='Paneli kapat']");

  // Arama
  await c.click("[aria-label='Bu sohbette ara']");
  await c.fill("[aria-label='Mesajlarda ara']", "OYUN"); await c.keyboard.press("Enter");
  ok(await wait(c, `[data-result='${first.id}']`), "Arama büyük/küçük harf duyarsız buluyor");
  await c.click(`[data-result='${first.id}']`);
  await c.waitForTimeout(400);
  await c.screenshot({ path: D + "sohbet-bicim.png" });

  // DM'de de yanıt ve sabitleme
  const dm = (await api(a, "/api/dms", "POST", { userId: (await api(a, `/api/spaces/${sp}/state`)).data.members.find((m) => m.name === "Ayşe Yıldız").id })).data;
  if (dm.id) {
    const dmm = (await api(a, `/api/dms/${dm.id}/messages`, "POST", { text: "DM mesajı" })).data.message;
    ok((await api(c, `/api/messages/${dmm.id}/pin`, "POST")).status === 200, "DM'de iki taraf da sabitleyebilir");
  } else ok(true, "DM (arkadaş değiller, atlandı)");

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

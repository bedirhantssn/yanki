// Evren: takma ad, zaman aşımı, yavaş mod, kanal konusu, duyuru ve forum kanalları, süreli davet, yasak, denetim kaydı, etkinlikler.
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
  const X = await register(b, opts, "Kötü Niyetli");
  const Y = await register(b, opts, "Yeni Gelen");
  const a = A.p, c = C.p, x = X.p, y = Y.p;
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  const perm = (await api(a, `/api/spaces/${sp}/invite`)).data.code;
  await api(c, `/api/invite/${perm}`, "POST");
  await api(x, `/api/invite/${perm}`, "POST");
  let st = (await api(a, `/api/spaces/${sp}/state`)).data;
  const genel = st.channels.find((k) => k.kind === "text");
  const aid = st.members.find((m) => m.name === "Ayşe Yıldız").id;
  const xid = st.members.find((m) => m.name === "Kötü Niyetli").id;
  const base = `/api/spaces/${sp}/channels/${genel.id}/messages`;

  // ── Takma ad: Ayşe kendine verir (sağ tık → Takma adı değiştir)
  await c.goto(`${BASE}/e/${sp}/${genel.id}`); await c.waitForSelector("[data-member='Ayşe Yıldız']");
  await c.click("[data-member='Ayşe Yıldız']", { button: "right" });
  await c.click("[role=menu] button:has-text('Takma adı değiştir')");
  await c.fill("[aria-label='Takma ad']", "Yıldız Tozu"); await c.click("[role=dialog] button:has-text('Kaydet')");
  await a.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(a, "[data-member='Ayşe Yıldız'] >> text=Yıldız Tozu", 9000), "Takma ad üye listesinde görünüyor");
  ok((await api(x, `/api/spaces/${sp}/members/${aid}`, "PATCH", { nick: "hack" })).status === 403, "Yetkisiz başkasının takma adını değiştiremez");

  // ── Kanal ayarları: konu + yavaş mod
  await a.hover("[data-channel=genel]"); await a.click("[aria-label='genel kanalını düzenle']");
  await a.fill("[aria-label='Kanal konusu']", "Genel sohbet, saygılı olalım");
  await a.click("[role=dialog] button:has-text('10 sn')"); await a.click("[role=dialog] button:has-text('Kaydet')");
  ok(await wait(a, "[data-topic]:has-text('Genel sohbet, saygılı olalım')"), "Kanal konusu başlıkta");
  ok((await api(c, base, "POST", { text: "bir" })).status === 200 && (await api(c, base, "POST", { text: "iki" })).status === 429, "Yavaş mod: ikinci mesaj beklemeli");
  ok((await api(a, base, "POST", { text: "yönetici 1" })).status === 200 && (await api(a, base, "POST", { text: "yönetici 2" })).status === 200, "Yetkili yavaş moda takılmaz");
  await c.reload(); ok(await wait(c, "[data-slowmode='10']"), "Üyeye yavaş mod göstergesi");

  // ── Zaman aşımı
  await a.click("[data-member='Ayşe Yıldız']", { button: "right" });
  await a.click("[role=menu] button:has-text('Zaman aşımı')");
  await a.click("[role=dialog] button:has-text('60 saniye')"); await a.click("[role=dialog] button:has-text('Zaman aşımı ver')");
  await a.waitForTimeout(500);
  ok((await api(c, base, "POST", { text: "susturuldum mu" })).status === 403, "Zaman aşımındaki üye yazamaz");
  const anyMsg = (await api(a, base)).data.messages[0];
  ok((await api(c, `/api/messages/${anyMsg.id}/reactions`, "POST", { emoji: "👍" })).status === 403, "Zaman aşımındaki üye tepki veremez");
  await c.reload(); ok(await wait(c, "[data-locked]"), "Yazma kutusu yerine zaman aşımı uyarısı");
  ok((await api(a, `/api/spaces/${sp}/members/${aid}/timeout`, "POST", { minutes: 0 })).status === 200, "Zaman aşımı kaldırıldı");

  // ── Duyuru kanalı
  const ann = (await api(a, `/api/spaces/${sp}/channels`, "POST", { name: "Duyurular", kind: "announcement" })).data.id;
  ok((await api(c, `/api/spaces/${sp}/channels/${ann}/messages`, "POST", { text: "ben de yazayım" })).status === 403, "Üye duyuru kanalına yazamaz");
  ok((await api(a, `/api/spaces/${sp}/channels/${ann}/messages`, "POST", { text: "Cumartesi turnuva var! 🎉" })).status === 200, "Yetkili duyuru yazar");
  await c.goto(`${BASE}/e/${sp}/${ann}`);
  ok(await wait(c, "[data-readonly]") && await wait(c, "[data-message='Cumartesi turnuva var! 🎉']"), "Üye duyuruyu görür, yazma kutusu kapalı");

  // ── Forum
  await a.click("button:has-text('Galaksi')"); await a.click("button:has-text('Kanal oluştur')");
  await a.click("[role=dialog] button:has-text('Forum')"); await a.fill("[role=dialog] input[placeholder='yeni-kanal']", "Fikirler");
  await a.click("[role=dialog] button[type=submit], [role=dialog] button:has-text('Oluştur')");
  await a.waitForURL(/\/e\/.+\/.+/); await a.waitForTimeout(800);
  st = (await api(a, `/api/spaces/${sp}/state`)).data;
  const forum = st.channels.find((k) => k.kind === "forum");
  ok(!!forum && forum.name === "fikirler", "Forum kanalı oluşturuldu");
  ok((await api(c, `/api/spaces/${sp}/channels/${forum.id}/messages`, "POST", { text: "başlıksız" })).status === 400, "Forum gönderisi başlık ister");
  await c.goto(`${BASE}/e/${sp}/${forum.id}`);
  await c.click("button:has-text('Yeni gönderi')");
  await c.fill("[aria-label='Gönderi başlığı']", "Karanlık tema önerisi"); await c.fill("[aria-label='Gönderi mesajı']", "Daha koyu bir tema olsa?");
  await c.click("[role=dialog] button:has-text('Gönder')");
  ok(await wait(c, "aside[aria-label=Konu] [data-thread-title]:has-text('Karanlık tema önerisi')"), "Gönderi açıldı (konu paneli)");
  await c.fill("aside[aria-label=Konu] [aria-label=Mesaj]", "+1 bence de"); await c.press("aside[aria-label=Konu] [aria-label=Mesaj]", "Enter");
  await a.goto(`${BASE}/e/${sp}/${forum.id}`);
  ok(await wait(a, "[data-post='Karanlık tema önerisi'] >> text=1", 8000), "Forum kartında gönderi ve yanıt sayısı");
  await a.screenshot({ path: D + "evren-forum.png" });

  // ── Süreli/sınırlı davet
  const inv = (await api(c, `/api/spaces/${sp}/invites`, "POST", { hours: 1, maxUses: 1 })).data.code;
  ok(!!inv, "Üye 1 kullanımlık davet oluşturdu");
  ok((await api(y, `/api/invite/${inv}`, "POST")).status === 200, "Yeni kişi davetle katıldı");
  const Z = await register(b, opts, "Geç Kalan");
  ok((await api(Z.p, `/api/invite/${inv}`, "POST")).status === 404, "Kullanım sınırı dolan davet çalışmaz");
  ok((await api(c, `/api/spaces/${sp}/invites`, "POST", { hours: 3, maxUses: 1 })).status === 400, "Geçersiz süre reddedilir");

  // ── Yasak
  await a.goto(`${BASE}/e/${sp}/${genel.id}`); await a.waitForSelector("[data-member='Kötü Niyetli']");
  await a.click("[data-member='Kötü Niyetli']", { button: "right" });
  await a.click("[role=menu] button:has-text('Yasakla')");
  await a.fill("[aria-label='Yasak nedeni']", "Spam"); await a.click("[role=dialog] button:has-text('Yasakla')");
  ok(await a.waitForSelector("[data-member='Kötü Niyetli']", { state: "detached", timeout: 8000 }).then(() => true, () => false), "Yasaklanan üye listeden çıktı");
  ok((await api(x, `/api/invite/${perm}`, "POST")).status === 403, "Yasaklı kişi davetle geri giremez");
  ok((await api(c, `/api/spaces/${sp}/bans`, "POST", { userId: aid })).status === 403, "Yetkisiz kişi yasaklayamaz");

  // ── Ayarlar: yasaklar ve denetim kaydı
  await a.click("button:has-text('Galaksi')"); await a.click("button:has-text('Evren ayarları')");
  await a.click("[role=dialog] button:text-is('Yasaklar')");
  ok(await wait(a, "[data-ban='Kötü Niyetli'] >> text=Spam"), "Yasaklar sekmesinde neden ile görünüyor");
  await a.click("[role=dialog] button:text-is('Denetim kaydı')");
  ok(await wait(a, "[data-audit=ban]") && await wait(a, "[data-audit=timeout]") && await wait(a, "[data-audit=channel_update]") && await wait(a, "[data-audit=channel_create]"), "Denetim kaydında yasak, zaman aşımı ve kanal işlemleri");
  await a.screenshot({ path: D + "evren-denetim.png" });
  await a.click("[role=dialog] button:text-is('Yasaklar')");
  await a.click("[data-ban='Kötü Niyetli'] button:has-text('Yasağı kaldır')");
  ok(await a.waitForSelector("[data-ban='Kötü Niyetli']", { state: "detached", timeout: 5000 }).then(() => true, () => false), "Yasak kaldırıldı");
  ok((await api(x, `/api/invite/${perm}`, "POST")).status === 200, "Yasağı kalkan geri katılabilir");
  await a.click("[aria-label='Evren ayarlarını kapat']");

  // ── Etkinlik
  await a.click("[aria-label=Etkinlikler]"); await a.click("button:has-text('Etkinlik oluştur')");
  await a.fill("[aria-label='Etkinlik adı']", "Film gecesi");
  await a.fill("[aria-label=Açıklama]", "Hep birlikte izliyoruz 🍿");
  await a.click("[role=dialog] button:has-text('Oluştur')");
  ok(await wait(a, "[data-event='Film gecesi']"), "Etkinlik oluşturuldu");
  ok((await api(c, `/api/spaces/${sp}/events`, "POST", { name: "x", startAt: Date.now() + 3600_000, location: "y" })).status === 403, "Yetkisiz etkinlik oluşturamaz");
  await c.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(c, "[data-event-count='1']", 8000), "Üye etkinlik sayısını görüyor");
  await c.click("[aria-label=Etkinlikler]");
  await c.click("[data-event='Film gecesi'] button:has-text('İlgileniyorum')");
  ok(await wait(c, "[data-event='Film gecesi'] button[aria-pressed=true]:has-text('2')", 8000), "İlgileniyorum: 2 kişi");
  await c.screenshot({ path: D + "evren-etkinlik.png" });

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

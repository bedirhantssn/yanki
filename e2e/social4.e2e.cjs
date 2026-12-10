// Grup DM, etkinlik durumu ("Oynuyor"), ses panosu (grup aramasında herkese çalar, Evren sesi yükleme).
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

async function befriend(x, y, yu) {
  await api(x, "/api/friends", "POST", { username: yu });
  const req = (await api(y, "/api/home")).data.incoming[0];
  await api(y, `/api/friends/${req.id}`, "POST");
  return req.id;
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const opts = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
  const A = await register(b, opts, "Emre Metin");
  const C = await register(b, opts, "Ayşe Yıldız");
  const E = await register(b, opts, "Deniz Kaya");
  const S = await register(b, opts, "Yabancı Biri");
  const a = A.p, c = C.p, e = E.p, s = S.p;
  await befriend(c, a, A.u);
  await befriend(e, a, A.u);
  const aid = (await api(c, "/api/home")).data.friends[0].id;
  const cid = (await api(a, "/api/home")).data.friends.find((f) => f.name === "Ayşe Yıldız").id;
  const eid = (await api(a, "/api/home")).data.friends.find((f) => f.name === "Deniz Kaya").id;

  // ── Grup DM oluştur (arayüzden)
  await a.goto(BASE + "/me"); await a.waitForSelector("text=Arkadaşlar");
  await a.click("[aria-label='Grup DM oluştur']");
  await a.click("[data-pick='Ayşe Yıldız']"); await a.click("[data-pick='Deniz Kaya']");
  await a.click("[role=dialog] button:has-text('Grup oluştur')");
  await a.waitForURL(/\/me\/g\//);
  ok(await wait(a, "[data-group-title]:has-text('Ayşe Yıldız, Deniz Kaya')"), "Grup oluştu; adı üyelerden");
  const gid = a.url().split("/me/g/")[1];
  await a.fill("[aria-label=Mesaj]", "Herkese selam 👋"); await a.keyboard.press("Enter");
  await c.goto(BASE + "/me");
  ok(await wait(c, "[data-group][data-unread=true]", 10000), "Grup karşı tarafın listesinde, okunmamış");
  await c.click("[data-group]");
  ok(await wait(c, "[data-message='Herkese selam 👋']"), "Grup mesajı görünüyor");
  ok((await api(s, `/api/groups/${gid}/messages`)).status === 404, "Grupta olmayan mesajları göremez");
  ok((await api(a, "/api/groups", "POST", { userIds: [cid, (await api(s, "/api/home")).data.friends.length ? "x" : "y"] })).status === 400, "Arkadaş olmayan gruba eklenemez");

  // Ad değiştir, ayrıl, geri ekle
  ok((await api(c, `/api/groups/${gid}`, "PATCH", { name: "Oyun Ekibi 🎮" })).status === 200, "Üye grubun adını değiştirdi");
  await a.reload(); ok(await wait(a, "[data-group-title]:has-text('Oyun Ekibi 🎮')"), "Yeni ad görünüyor");
  ok((await api(c, `/api/groups/${gid}/members/${eid}`, "DELETE")).status === 403, "Sahip olmayan üye çıkaramaz");
  ok((await api(e, `/api/groups/${gid}`, "DELETE")).status === 200, "Deniz gruptan ayrıldı");
  ok((await api(e, `/api/groups/${gid}/messages`)).status === 404, "Ayrılan artık göremez");
  ok((await api(a, `/api/groups/${gid}/members`, "POST", { userIds: [eid] })).status === 200, "Sahip Deniz'i geri ekledi");

  // ── Etkinlik durumu: Ayşe "Oynuyor: Valorant"
  await c.click("[aria-label='Kullanıcı ayarları']");
  await c.click("[role=dialog][aria-label=Ayarlar] button:has-text('Profiller')");
  await c.fill("[aria-label='Etkinlik adı']", "Valorant"); await c.fill("[aria-label='Etkinlik ayrıntısı']", "Rekabetçi · Bind");
  await c.click("button:has-text('Etkinliği göster')");
  ok(await wait(c, "[data-current-activity]:has-text('Oynuyor: Valorant')"), "Etkinlik kaydedildi");
  ok(await wait(c, "[data-profile] [data-activity-box=Valorant]"), "Önizleme kartında 'Oynuyor' kutusu");
  await c.click("[aria-label='Ayarları kapat']");
  await a.goto(BASE + "/me");
  ok(await wait(a, "[data-friend='Ayşe Yıldız'] >> text=Oynuyor: Valorant", 10000), "Arkadaş listesinde 'Oynuyor: Valorant'");
  ok((await api(a, "/api/me", "PATCH", { activity: { type: "hacking", name: "x" } })).status === 400, "Geçersiz etkinlik türü reddedilir");

  // ── Ses panosu: grup aramasında Emre "Tada" çalar, Ayşe duyar (bildirim)
  await a.goto(`${BASE}/me/g/${gid}`); await a.waitForSelector("[data-group-title]");
  await a.click("[aria-label='Grup araması başlat']");
  ok(await wait(a, "text=Emre Metin (Sen)", 15000), "Grup aramasına girildi");
  await c.goto(`${BASE}/me/g/${gid}`);
  ok(await wait(c, "[aria-label='Aramaya katıl']", 12000), "Diğer üyeye 'Aramaya katıl'");
  await c.click("[aria-label='Aramaya katıl']");
  ok(await wait(c, "text=Ayşe Yıldız (Sen)", 15000), "Ayşe de aramada");
  await a.click("[aria-label='Ses panosu']");
  ok(await wait(a, "[role=dialog][aria-label='Ses panosu'] [aria-label='Ses: Tada']"), "Ses panosu açıldı, hazır sesler var");
  await a.click("[aria-label='Ses: Tada']");
  ok(await wait(c, "[role=status]:has-text('Emre Metin: 🎉 Tada')", 12000), "Diğer kişide ses çaldı (bildirim)");
  await a.screenshot({ path: D + "ses-panosu.png" });
  const tok = "geçersiz";
  ok((await api(s, `/api/rooms/xxxx/sounds`, "POST", { token: tok, sound: "b:ding" })).status === 404, "Görüşmede olmayan ses çalamaz");

  // ── Evren sesi yükle (WAV)
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  const wav = (() => { const n = 8000, buf = Buffer.alloc(44 + n); buf.write("RIFF", 0); buf.writeUInt32LE(36 + n, 4); buf.write("WAVE", 8); buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(8000, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34); buf.write("data", 36); buf.writeUInt32LE(n, 40); for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(60 * Math.sin(i / 4)); return buf.toString("base64"); })();
  const up = await a.evaluate(async ([u, b64]) => (await fetch(u, { method: "POST", headers: { "x-name": "Bip", "x-emoji": encodeURIComponent("🤖") }, body: Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)) })).status, [`/api/spaces/${sp}/sounds`, wav]);
  ok(up === 200, "Evren'e WAV ses yüklendi");
  const bad = await a.evaluate(async (u) => (await fetch(u, { method: "POST", headers: { "x-name": "kötü" }, body: "<html>" })).status, `/api/spaces/${sp}/sounds`);
  ok(bad === 415, "Ses olmayan dosya reddedilir");
  ok((await api(a, `/api/spaces/${sp}/sounds`)).data.items[0]?.name === "Bip", "Evren sesleri listeleniyor");

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

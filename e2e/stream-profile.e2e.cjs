// İsteyen izler yayın (bildirim, izleyici sayısı, CANLI rozetinden izleme) ve her yerde isme tıklayınca profil.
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

const tileOf = (p, name) => p.locator("[data-participant]", { hasText: name }).first();

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required"] });
  const opts = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
  const A = await register(b, opts, "Emre Metin");
  const C = await register(b, opts, "Ayşe Yıldız");
  const E = await register(b, opts, "Deniz Kaya");
  const a = A.p, c = C.p, e = E.p;
  const sp = (await api(a, "/api/spaces", "POST", { name: "Galaksi" })).data.id;
  const code = (await api(a, `/api/spaces/${sp}/invite`)).data.code;
  await api(c, `/api/invite/${code}`, "POST"); await api(e, `/api/invite/${code}`, "POST");
  const st = (await api(a, `/api/spaces/${sp}/state`)).data;
  const genel = st.channels.find((k) => k.kind === "text");
  const vc = st.channels.find((k) => k.kind === "voice");
  await api(c, `/api/spaces/${sp}/channels/${genel.id}/messages`, "POST", { text: `Selam @${A.u}, bakar mısın?` });

  // ── Profil: mesajdaki isim, avatar, @bahsetme
  await a.goto(`${BASE}/e/${sp}/${genel.id}`); await a.waitForSelector("[data-message]");
  await a.click("[data-message] [data-profile-trigger] >> text=Ayşe Yıldız");
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Ayşe Yıldız']"), "Mesajdaki isme tıklayınca profil açılıyor");
  await a.keyboard.press("Escape");
  await a.click("[data-message] span[role=button][aria-label='Profili aç']");
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Ayşe Yıldız']"), "Avatara tıklayınca profil açılıyor");
  await a.keyboard.press("Escape");
  await a.click(`[data-mention-user='${A.u}']`);
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Emre Metin']"), "@bahsetmeye tıklayınca profil açılıyor");
  await a.keyboard.press("Escape");

  // ── Yayın: Emre ve Ayşe seste, Ayşe yayın açar
  await a.click(`[data-channel='${vc.name}']`);
  await c.goto(`${BASE}/e/${sp}/${vc.id}`); await c.click(`[data-channel='${vc.name}']`);
  await tileOf(a, "Ayşe Yıldız").waitFor({ timeout: 15000 });
  try {
    await c.click("[aria-label='Ekranını paylaş']");
    ok(await wait(c, "[data-my-viewers='0']", 10000), "Yayın yapan: 'Henüz izleyen yok'");
    ok(await wait(a, "[data-stream-offer='Ayşe Yıldız'] >> text=Yayını izle", 15000), "İzleyicide 'Ayşe ekranını paylaşıyor · Yayını izle' bildirimi (otomatik açılmadı)");
    ok(!(await a.isVisible("text=Ayşe Yıldız sunuyor")), "İzlemeyi seçmeden yayın görüntüsü yok");
    await a.screenshot({ path: D + "yayin-bildirim.png" });
    await a.click("[data-stream-offer='Ayşe Yıldız'] button:has-text('Yayını izle')");
    ok(await wait(a, "text=Ayşe Yıldız sunuyor", 15000), "İzle deyince yayın açıldı");
    ok(await wait(c, "[data-my-viewers='1'] >> text=Emre Metin", 12000), "Yayın yapan kim izlediğini görüyor (1 kişi: Emre)");
    await a.click("button:has-text('İzlemeyi bırak')");
    ok(await wait(c, "[data-my-viewers='0']", 12000), "İzlemeyi bırakınca izleyici sayısı düştü");

    // ── Deniz seste değil: kanal listesindeki CANLI rozetine tıklar → katılır ve izler
    await e.goto(`${BASE}/e/${sp}/${genel.id}`);
    await e.click("[data-watch-live='Ayşe Yıldız']", { timeout: 15000 });
    ok(await wait(e, "text=Ayşe Yıldız sunuyor", 20000), "CANLI rozetine tıklayan kanala katılıp doğrudan yayını izliyor");
    ok(await wait(c, "[data-my-viewers='1'] >> text=Deniz Kaya", 12000), "Yayın yapan Deniz'in izlediğini görüyor");
    await e.screenshot({ path: D + "yayin-canli-rozet.png" });
  } catch (err) { console.log("ATLANDI Yayın bu ortamda denenemedi: " + err.message.split("\n")[0]); failed++; }

  // ── Profil: görüşme kutucuğundaki isim ve kanal listesindeki seslideki kişi
  await a.click("[data-participant] [data-profile-trigger] >> text=Ayşe Yıldız");
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Ayşe Yıldız']"), "Görüşme kutucuğundaki isme tıklayınca profil");
  await a.keyboard.press("Escape");
  await a.click("[data-occupant='Ayşe Yıldız']");
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Ayşe Yıldız']"), "Kanal listesinde sesteki kişiye tıklayınca profil");
  await a.keyboard.press("Escape");
  await a.click("[data-member='Deniz Kaya']");
  ok(await wait(a, "[role=dialog][aria-label=Profil] [data-profile='Deniz Kaya']"), "Üye listesinden profil");

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

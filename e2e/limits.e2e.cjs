// Hız sınırları ve günlük temizlik testi. Sunucu NODE_ENV=production ve CRON_SECRET=yerel-cron-test ile çalışmalı.
// Çalıştır: node e2e/limits.e2e.cjs
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
(async () => {
  // Temizlik görevi
  const c1 = await fetch(BASE + "/api/cron/cleanup"); ok(c1.status === 401, "Temizlik: anahtarsız çağrı reddediliyor (401)");
  const c2 = await fetch(BASE + "/api/cron/cleanup", { headers: { authorization: "Bearer yanlis" } }); ok(c2.status === 401, "Temizlik: yanlış anahtar reddediliyor");
  const c3 = await fetch(BASE + "/api/cron/cleanup", { headers: { authorization: "Bearer yerel-cron-test" } });
  const d3 = await c3.json(); ok(c3.status === 200 && d3.ok, "Temizlik: doğru anahtarla çalışıyor " + JSON.stringify(d3.deleted));

  // Giriş denemesi sınırı (Better Auth, veritabanında)
  const codes = [];
  for (let i = 0; i < 6; i++) {
    const r = await fetch(BASE + "/api/auth/sign-in/email", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.9", origin: BASE }, body: JSON.stringify({ email: "yok@example.com", password: "yanlissifre" }) });
    codes.push(r.status);
  }
  ok(codes.includes(429), "Giriş: art arda yanlış denemeler 429 ile durduruluyor " + codes.join(","));

  // Sohbet sınırı: tarayıcıyla odaya girip 10 mesaj gönder
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const p = await (await b.newContext({ permissions: ["camera", "microphone"] })).newPage();
  const u = "r" + Date.now().toString(36);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", "Hız Test"); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/");
  await p.click("button:has-text('Yeni görüşme')"); await p.click("text=Hemen başlat");
  await p.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const code = p.url().split("/").pop();
  const tok = await p.evaluate(async (c) => (await (await fetch(`/api/rooms/${c}/token`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json()).token, code);
  const st = await p.evaluate(async ([c, t]) => {
    const out = [];
    for (let i = 0; i < 10; i++) out.push((await fetch(`/api/rooms/${c}/messages`, { method: "POST", headers: { authorization: "Bearer " + t, "content-type": "application/json" }, body: JSON.stringify({ text: "m" + i }) })).status);
    return out;
  }, [code, tok]);
  ok(st.slice(0, 8).every((s) => s === 200) && st.slice(8).every((s) => s === 429), "Sohbet: 10 saniyede 8 mesajdan sonrası 429 " + st.join(","));

  // Kilitli oda: katılma isteği sınırı (IP başına dakikada 5)
  await p.evaluate(async (c) => fetch(`/api/rooms/${c}/lock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ locked: true }) }), code);
  const rq = [];
  for (let i = 0; i < 7; i++) rq.push((await fetch(`${BASE}/api/rooms/${code}/requests`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.7.7.7" }, body: JSON.stringify({ name: "Spam" + i }) })).status);
  ok(rq.slice(0, 5).every((s) => s === 200) && rq.slice(5).every((s) => s === 429), "Bekleme odası: dakikada 5 istekten sonrası 429 " + rq.join(","));
  const other = await fetch(`${BASE}/api/rooms/${code}/requests`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.8.8.8" }, body: JSON.stringify({ name: "Başkası" }) });
  ok(other.status === 200, "Bekleme odası: başka IP'den gelen etkilenmiyor");
  await b.close();
  console.log(failed ? `${failed} KALDI` : "Tüm testler geçti"); process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

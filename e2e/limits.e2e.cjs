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
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  // Evren kanalına 10 mesaj
  const st = await p.evaluate(async () => {
    const j = (r) => r.json();
    const id = (await j(await fetch("/api/spaces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Hız" }) }))).id;
    const ch = (await j(await fetch(`/api/spaces/${id}/state`))).channels.find((c) => c.kind === "text").id;
    const out = [];
    for (let i = 0; i < 10; i++) out.push((await fetch(`/api/spaces/${id}/channels/${ch}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "m" + i }) })).status);
    return out;
  });
  ok(st.slice(0, 8).every((s) => s === 200) && st.slice(8).every((s) => s === 429), "Sohbet: 10 saniyede 8 mesajdan sonrası 429 " + st.join(","));

  // Arkadaşlık isteği sınırı: 10 dakikada 20
  const fr = await p.evaluate(async () => {
    const out = [];
    for (let i = 0; i < 22; i++) out.push((await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "yok_" + i }) })).status);
    return out;
  });
  ok(fr.slice(0, 20).every((s) => s === 400) && fr.slice(20).every((s) => s === 429), "Arkadaşlık isteği: 20'den sonrası 429 " + fr.join(","));
  await b.close();
  console.log(failed ? `${failed} KALDI` : "Tüm testler geçti"); process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

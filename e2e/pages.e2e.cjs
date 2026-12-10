// Hata/404 sayfaları, e-posta servisi yokken şifre sıfırlama, paylaşım kartı ve /sync boyut sınırı.
// Sunucu RESEND_API_KEY olmadan çalışmalı. Çalıştır: node e2e/pages.e2e.cjs
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();

  const r404 = await p.goto(BASE + "/olmayan/bir/sayfa");
  ok(r404.status() === 404 && await p.isVisible("text=Sayfa bulunamadı"), "Olmayan sayfada Türkçe 404 ekranı");
  await p.screenshot({ path: "docs/404.png" });

  await p.goto(BASE + "/sifremi-unuttum");
  await p.waitForSelector("text=E-posta gönderimi bu sitede henüz açılmadı");
  ok(!(await p.isVisible("button:has-text('Bağlantı gönder')")), "E-posta servisi yokken şifre sıfırlama dürüstçe 'gönderemiyoruz' diyor");

  await p.goto(BASE + "/davet/Abcdefgh");
  const og = await p.evaluate(() => ({
    image: document.querySelector("meta[property='og:image']")?.content,
    title: document.querySelector("meta[property='og:title']")?.content,
  }));
  ok(!!og.image && og.image.startsWith("http") && og.title === "Bir Evren'e davet edildin — TopXCosmun", "Davet bağlantısında paylaşım kartı var " + JSON.stringify(og));
  const img = await fetch(og.image.replace(/^https?:\/\/[^/]+/, BASE));
  ok(img.status === 200 && img.headers.get("content-type") === "image/png", "Paylaşım görseli üretiliyor (PNG)");
  require("fs").writeFileSync("docs/paylasim-karti.png", Buffer.from(await img.arrayBuffer()));

  const big = await fetch(BASE + "/api/rooms/abc-defg-hij/sync", { method: "POST", body: "x".repeat(300_000) });
  ok(big.status === 404 || big.status === 413, "Olmayan odaya /sync reddediliyor");
  await b.close();
  console.log(failed ? `${failed} KALDI` : "Tüm testler geçti"); process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

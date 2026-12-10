// Konular (thread) ve bağlantı önizlemeleri (YouTube oynatıcı, SSRF koruması). Çalıştır: node e2e/thread.e2e.cjs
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
  const root = (await api(a, base, "POST", { text: "Cumartesi turnuvası planı" })).data.message;
  await api(a, base, "POST", { text: "Şu videoya bakın: https://www.youtube.com/watch?v=dQw4w9WgXcQ" });

  // SSRF: iç adresler önizlenmez
  for (const u of ["http://127.0.0.1:3000/", "http://localhost:5432/", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "file:///etc/passwd"]) {
    const r = await api(a, `/api/preview?url=${encodeURIComponent(u)}`);
    ok(r.data.preview === null, `İç adres önizlenmez: ${u}`);
  }

  await c.goto(`${BASE}/e/${sp}/${genel.id}`);
  ok(await wait(c, "[data-embed=youtube]"), "YouTube bağlantısı oynatıcı kartı oldu");
  await c.click("[aria-label='Videoyu oynat']");
  ok(await wait(c, "iframe[src^='https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ']"), "Tıklayınca video oynatıcı açıldı (çerezsiz)");

  // Konu oluştur
  await c.hover("[data-message='Cumartesi turnuvası planı']");
  await c.click("[data-message='Cumartesi turnuvası planı'] [aria-label='Konu oluştur']");
  ok(await wait(c, "aside[aria-label=Konu] [data-thread-title]:has-text('Cumartesi turnuvası planı')"), "Konu paneli açıldı, adı mesajın başı");
  ok(await wait(c, "aside[aria-label=Konu] [data-thread-parent] >> text=Cumartesi turnuvası planı"), "Panelde başlangıç mesajı görünüyor");
  await c.fill("aside[aria-label=Konu] [aria-label=Mesaj]", "Ben varım, takım kuralım");
  await c.press("aside[aria-label=Konu] [aria-label=Mesaj]", "Enter");
  ok(await wait(c, "aside[aria-label=Konu] [data-message='Ben varım, takım kuralım']"), "Konuya mesaj gönderildi");
  await c.waitForTimeout(3000);
  ok(await c.locator("[data-message='Ben varım, takım kuralım']").count() === 1, "Konu mesajı ana akışa düşmedi (yalnızca panelde)");
  const mainMsgs = (await api(c, base)).data.messages.map((m) => m.text);
  ok(!mainMsgs.includes("Ben varım, takım kuralım"), "Ana akış API'sinde konu mesajı yok");
  ok(await wait(c, `[data-thread-summary='Cumartesi turnuvası planı'] >> text=1 mesaj`, 8000), "Ana akışta konu özeti: 1 mesaj");

  // Emre özetten konuyu açar ve yanıtlar
  await a.goto(`${BASE}/e/${sp}/${genel.id}`);
  await a.click("[data-thread-summary='Cumartesi turnuvası planı']");
  ok(await wait(a, "aside[aria-label=Konu] [data-message='Ben varım, takım kuralım']"), "Diğer kişi de konuyu açıp görüyor");
  await a.fill("aside[aria-label=Konu] [aria-label=Mesaj]", "Süper, saat 8'de");
  await a.press("aside[aria-label=Konu] [aria-label=Mesaj]", "Enter");
  ok(await wait(c, `aside[aria-label=Konu] [data-message="Süper, saat 8'de"]`, 8000), "Konu mesajı karşı tarafa canlı geldi");
  ok(await wait(c, `[data-thread-summary='Cumartesi turnuvası planı'] >> text=2 mesaj`, 8000), "Özet 2 mesaja çıktı");
  await c.waitForTimeout(400);
  await c.screenshot({ path: D + "sohbet-konu.png" });

  // Konunun içinde konu açılamaz; ad değiştirme yetkisi
  const inner = (await api(c, `${base}?thread=${root.id}`)).data.messages[0];
  ok((await api(c, `/api/messages/${inner.id}/thread`, "POST", {})).status === 400, "Konu içinde konu açılamaz");
  ok((await api(c, `/api/messages/${root.id}/thread`, "POST", { name: "Başka ad" })).status === 403, "Başkası konu adını değiştiremez");
  ok((await api(a, `/api/messages/${root.id}/thread`, "POST", { name: "Turnuva 🏆" })).status === 200, "Açan kişi konu adını değiştirebilir");

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

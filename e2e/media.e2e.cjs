// Ekler (resim, dosya, sürükle-bırak), GIF seçici, evren emojisi ve çıkartma. Çalıştır: node e2e/media.e2e.cjs
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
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

  ok((await api(a, base, "POST", { text: "x", attachments: [{ url: "https://kotu.example.com/a.png", name: "a", size: 1, mime: "image/png" }] })).status === 400, "Başka siteden ek kabul edilmez");
  ok((await api(a, "/api/upload")).data.mode === "db", "Blob bağlı değilken dosyalar veritabanına gider");

  // Ataçla resim + metin dosyası
  await a.goto(`${BASE}/e/${sp}/${genel.id}`); await a.waitForSelector("text=kanalına hoş geldin");
  await a.setInputFiles("[aria-label='Eklenecek dosyalar']", [{ name: "mor.png", mimeType: "image/png", buffer: fs.readFileSync(path.join(__dirname, "mor.png")) }, { name: "notlar.txt", mimeType: "text/plain", buffer: Buffer.from("<script>alert(1)</script> merhaba") }]);
  ok(await wait(a, "[data-pending-files='2']"), "İki dosya yazma kutusunun üstünde bekliyor");
  await a.waitForFunction(() => !document.querySelector("[data-pending-files] .bg-primary.transition-all"), null, { timeout: 10000 }).catch(() => {});
  await a.fill("[aria-label=Mesaj]", "Ekran görüntüsü ve notlar"); await a.keyboard.press("Enter");
  ok(await wait(a, "[data-message='Ekran görüntüsü ve notlar'] img[data-attachment=image]") && await wait(a, "[data-message='Ekran görüntüsü ve notlar'] [data-attachment=file] >> text=notlar.txt"), "Resim ve dosya kartı mesajda");
  const fileUrl = await a.getAttribute("[data-attachment=file]", "href");
  const h = await a.evaluate(async (u) => { const r = await fetch(u); return { t: r.headers.get("content-type"), d: r.headers.get("content-disposition"), csp: r.headers.get("content-security-policy") }; }, fileUrl);
  ok(h.t === "application/octet-stream" && h.d.startsWith("attachment") && h.d.includes("notlar.txt") && h.csp.includes("sandbox"), "Dosya güvenli indiriliyor (çalıştırılamaz)");
  await a.click("[data-attachment=image] >> xpath=..");
  ok(await wait(a, "[role=dialog][aria-label=Resim]"), "Resme tıklayınca büyüyor");
  await a.keyboard.press("Escape");

  // Sürükle-bırak
  await a.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["merhaba"], "birakilan.txt", { type: "text/plain" }));
    const el = document.querySelector("[aria-label=Mesaj]");
    el.dispatchEvent(new DragEvent("dragover", { bubbles: true, dataTransfer: dt, cancelable: true }));
    el.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt, cancelable: true }));
  });
  ok(await wait(a, "[data-pending-files='1']"), "Sürükle-bırak ile dosya eklendi");
  await a.waitForTimeout(800);
  await a.keyboard.press("Enter"); await a.click("[aria-label=Gönder]").catch(() => {});
  ok(await wait(a, "[data-attachment=file] >> text=birakilan.txt"), "Yalnızca dosya (metinsiz) gönderilebiliyor");

  // GIF seçici (GIPHY anahtarı yok)
  await a.click("[aria-label='GIF gönder']");
  ok(await wait(a, "[role=dialog][aria-label='GIF seç'] >> text=GIF araması henüz açılmadı"), "GIPHY anahtarı yokken GIF seçici açıklama gösteriyor");
  await a.keyboard.press("Escape");

  // Evren emojisi: ayarlardan yükle
  await a.click("button:has-text('Galaksi')"); await a.click("button:has-text('Evren ayarları')");
  await a.click("[aria-label='Evren ayarları'] button:has-text('Emoji'), [role=dialog] button:text-is('Emoji')");
  await a.fill("[aria-label='Emoji adı']", "alev_halka");
  await a.setInputFiles("[aria-label='Emoji dosyası']", path.join(__dirname, "anim.gif"));
  ok(await wait(a, "[data-asset=alev_halka]"), "Evren emojisi yüklendi (hareketli GIF)");
  await a.click("[aria-label='Evren ayarlarını kapat']");
  const st = (await api(a, `/api/spaces/${sp}/state`)).data;
  ok(st.emojis?.[0]?.animated === true, "Hareketli emoji olarak işaretlendi");
  ok((await api(c, `/api/spaces/${sp}/emojis`, "POST")).status === 403, "Yetkisiz üye emoji ekleyemez");

  // Çıkartma (API ile)
  const stk = await a.evaluate(async ([u, b64]) => {
    const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const r = await fetch(u, { method: "POST", headers: { "content-type": "image/png", "x-name": "mor_kare" }, body: bin });
    return r.status;
  }, [`/api/spaces/${sp}/stickers`, fs.readFileSync(path.join(__dirname, "mor.png")).toString("base64")]);
  ok(stk === 200, "Çıkartma yüklendi");

  // Ayşe: emoji ile mesaj, emoji tepkisi, çıkartma
  await c.goto(`${BASE}/e/${sp}/${genel.id}`); await c.waitForSelector("[data-attachment=image]");
  await c.click("[aria-label='Emoji ekle']");
  await c.click("[role=dialog][aria-label='Emoji seç'] [aria-label=':alev_halka:'] >> nth=0");
  ok((await c.inputValue("[aria-label=Mesaj]")).trim() === ":alev_halka:", "Yazma kutusunda :alev_halka: görünüyor");
  await c.click("[aria-label=Mesaj]"); await c.keyboard.press("Enter");
  ok(await wait(c, "[data-jumbo] img[data-custom-emoji=alev_halka]"), "Evren emojisi mesajda (yalnız emoji → büyük)");
  await c.hover("[data-message='Ekran görüntüsü ve notlar']");
  await c.click("[data-message='Ekran görüntüsü ve notlar'] [aria-label='Tepki ekle']");
  await c.fill("[aria-label='Emoji ara']", "alev_h");
  await c.click("[role=dialog][aria-label='Emoji seç'] [aria-label=':alev_halka:']");
  ok(await wait(c, "[data-message='Ekran görüntüsü ve notlar'] [data-reaction^='<a:alev_halka:'] img"), "Evren emojisiyle tepki");
  await c.click("[aria-label='Çıkartma gönder']");
  await c.click("[aria-label='Çıkartma: mor_kare']");
  ok(await wait(c, "img[data-sticker=mor_kare]"), "Çıkartma gönderildi");
  await c.waitForTimeout(500);
  await c.screenshot({ path: D + "sohbet-ekler.png" });

  // Mesaj silinince dosya da silinir
  const msgs = (await api(a, base)).data.messages;
  const withFile = msgs.find((m) => m.text === "Ekran görüntüsü ve notlar");
  await api(a, `/api/messages/${withFile.id}`, "DELETE");
  const gone = await a.evaluate(async (u) => (await fetch(u.split("?")[0] + "?v=0")).status, fileUrl);
  ok(gone === 404, "Mesaj silinince eki de silindi");

  await b.close();
  console.log(failed ? `${failed} test kaldı` : "Tüm testler geçti");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

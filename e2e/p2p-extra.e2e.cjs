// Sunucusuz modun ek testleri (Evren ses kanalında): kalabalıkta kalite düşürme ve kurulamayan bağlantı uyarısı.
// Sunucu LIVEKIT_* olmadan çalışmalı. Çalıştır: node e2e/p2p-extra.e2e.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };

async function user(b, opts, name, init) {
  // Her kişi ayrı bir IP'den geliyormuş gibi (gerçekte öyle; aynı IP'den art arda kayıt hız sınırına takılır)
  const ctx = await b.newContext({ ...opts, extraHTTPHeaders: { "x-forwarded-for": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}` } });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const u = "x" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", name); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/me");
  return p;
}
const json = (p, url, method = "GET", body) => p.evaluate(async ([u, m, b]) => (await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined })).json(), [url, method, body]);

/** Sahip bir Evren kurar; döner: Evren, davet kodu ve ses kanalı. */
async function space(owner) {
  const sp = (await json(owner, "/api/spaces", "POST", { name: "Test Evreni" })).id;
  const inv = (await json(owner, `/api/spaces/${sp}/invite`)).code;
  const vc = (await json(owner, `/api/spaces/${sp}/state`)).channels.find((c) => c.kind === "voice");
  return { sp, inv, vc };
}
async function enterVoice(p, s, name) {
  await p.goto(`${BASE}/e/${s.sp}/${s.vc.id}`);
  await p.click(`[data-channel='${s.vc.name}']`);
  await p.waitForSelector(`text=${name} (Sen)`, { timeout: 20000 });
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const opts = { viewport: { width: 1280, height: 800 }, permissions: ["camera", "microphone"] };

  // ── Kurulamayan bağlantı: iki taraf da karşının ağ adaylarını yok sayar → doğrudan bağlantı kurulamaz
  const block = () => { RTCPeerConnection.prototype.addIceCandidate = async function () {}; };
  const h1 = await user(b, opts, "Sahip", block);
  const s1 = await space(h1);
  const g1 = await user(b, opts, "Engelli", block);
  await json(g1, `/api/invite/${s1.inv}`, "POST");
  await enterVoice(h1, s1, "Sahip");
  await enterVoice(g1, s1, "Engelli");
  const shown = await h1.waitForSelector("[data-link=failed]", { timeout: 45000 }).then(() => true, () => false);
  ok(shown, "Bağlantı kurulamayınca kutucukta 'Bağlantı kurulamadı' uyarısı çıkıyor");
  await g1.context().close(); await h1.context().close();

  // ── Kalabalık ses kanalı: 7 kişi, hepsi kamerası açık
  const track = () => {
    const Orig = window.RTCPeerConnection;
    window.__topxPcs = [];
    window.RTCPeerConnection = function (...a) { const pc = new Orig(...a); window.__topxPcs.push(pc); return pc; };
    window.RTCPeerConnection.prototype = Orig.prototype;
  };
  const host = await user(b, opts, "Sahip", track);
  const s = await space(host);
  await enterVoice(host, s, "Sahip");
  await host.click("[aria-label^='Kamerayı aç']");
  const guests = [];
  for (let i = 1; i <= 6; i++) {
    const g = await user(b, opts, "Kişi " + i);
    await json(g, `/api/invite/${s.inv}`, "POST");
    await enterVoice(g, s, "Kişi " + i);
    await g.click("[aria-label^='Kamerayı aç']");
    guests.push(g);
  }
  const playing = await host.waitForFunction(() =>
    [...document.querySelectorAll("[data-participant] video")].filter((v) => !v.classList.contains("-scale-x-100") && v.videoWidth > 0).length >= 6,
    null, { timeout: 40000 }).then(() => true, () => false);
  ok(playing, "7 kişilik ses kanalında sahip diğer 6 kişinin görüntüsünü alıyor");
  ok(await host.isVisible("text=Odada çok kişi var"), "Kalabalık uyarısı çıkıyor");
  const params = await host.evaluate(async () => {
    const out = [];
    for (const pc of window.__topxPcs ?? []) for (const s of pc.getSenders()) if (s.track?.kind === "video") out.push(s.getParameters().encodings?.[0] ?? {});
    return out;
  });
  ok(params.length >= 6 && params.every((e) => e.scaleResolutionDownBy === 2 && e.maxBitrate <= 300000),
    "Kalabalıkta her kişiye giden görüntü küçültülüyor " + JSON.stringify(params[0] ?? null));
  await host.screenshot({ path: "docs/p2p-kalabalik.png" });
  await b.close();
  console.log(failed ? `${failed} KALDI` : "Tüm testler geçti"); process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

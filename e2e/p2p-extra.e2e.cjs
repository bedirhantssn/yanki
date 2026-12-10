// Sunucusuz modun ek testleri: kalabalıkta kalite düşürme ve kurulamayan bağlantı uyarısı.
// Sunucu LIVEKIT_* olmadan çalışmalı. Çalıştır: node e2e/p2p-extra.e2e.cjs
const { chromium } = require("playwright");
const BASE = "http://localhost:3000";
let failed = 0; const ok = (c, m) => { console.log((c ? "GEÇTİ " : "KALDI ") + m); if (!c) failed++; };

async function owner(b, opts, init) {
  const ctx = await b.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const u = "x" + Date.now().toString(36);
  await p.goto(BASE + "/kayit");
  await p.fill("input[name=name]", "Sahip"); await p.fill("input[name=username]", u);
  await p.fill("input[name=email]", u + "@example.com"); await p.fill("input[name=password]", "gizlisifre123");
  await p.click("button:has-text('Kayıt ol')"); await p.waitForURL(BASE + "/");
  await p.click("button:has-text('Yeni görüşme')"); await p.click("text=Hemen başlat");
  await p.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  return p;
}
async function guest(b, opts, url, name, init) {
  const ctx = await b.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const g = await ctx.newPage();
  await g.goto(url);
  await g.fill("input[placeholder^='Diğerleri']", name);
  await g.click("button:has-text('Şimdi katıl')");
  await g.waitForSelector(`text=${name} (Sen)`);
  return g;
}

(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const opts = { viewport: { width: 1280, height: 800 }, permissions: ["camera", "microphone"] };

  // ── Kurulamayan bağlantı: iki taraf da karşının ağ adaylarını yok sayar → doğrudan bağlantı kurulamaz
  const block = () => { RTCPeerConnection.prototype.addIceCandidate = async function () {}; };
  const h1 = await owner(b, opts, block);
  await h1.click("button:has-text('Şimdi katıl')"); await h1.waitForSelector("text=Sahip (Sen)");
  const g1 = await guest(b, opts, h1.url(), "Engelli", block);
  const shown = await h1.waitForSelector("[data-link=failed]", { timeout: 45000 }).then(() => true, () => false);
  ok(shown, "Bağlantı kurulamayınca kutucukta 'Bağlantı kurulamadı' uyarısı çıkıyor");
  await g1.context().close(); await h1.context().close();

  // ── Kalabalık oda: 7 kişi
  // Testin bağlantıları görebilmesi için oluşturulan RTCPeerConnection'ları kaydet
  const track = () => {
    const Orig = window.RTCPeerConnection;
    window.__yankiPcs = [];
    window.RTCPeerConnection = function (...a) { const pc = new Orig(...a); window.__yankiPcs.push(pc); return pc; };
    window.RTCPeerConnection.prototype = Orig.prototype;
  };
  const host = await owner(b, opts, track);
  await host.click("button:has-text('Şimdi katıl')"); await host.waitForSelector("text=Sahip (Sen)");
  const url = host.url();
  const guests = [];
  for (let i = 1; i <= 6; i++) guests.push(await guest(b, opts, url, "Kişi " + i));
  await host.waitForFunction(() => document.querySelectorAll("[data-participant] video").length >= 7, null, { timeout: 30000 });
  // Herkesin görüntüsü sahibe ulaşıyor mu?
  const playing = await host.waitForFunction(() =>
    [...document.querySelectorAll("[data-participant] video")].filter((v) => !v.classList.contains("-scale-x-100") && v.videoWidth > 0).length >= 6,
    null, { timeout: 30000 }).then(() => true, () => false);
  ok(playing, "7 kişilik odada sahip diğer 6 kişinin görüntüsünü alıyor");
  ok(await host.isVisible("text=Odada çok kişi var"), "Kalabalık oda uyarısı çıkıyor");
  // Gönderilen görüntü küçültüldü mü? (sahibin bağlantılarındaki gönderici ayarları)
  const params = await host.evaluate(async () => {
    const out = [];
    for (const pc of window.__yankiPcs ?? []) for (const s of pc.getSenders()) if (s.track?.kind === "video") out.push(s.getParameters().encodings?.[0] ?? {});
    return out;
  });
  ok(params.length >= 6 && params.every((e) => e.scaleResolutionDownBy === 2 && e.maxBitrate <= 300000),
    "Kalabalıkta her kişiye giden görüntü küçültülüyor " + JSON.stringify(params[0] ?? null));
  await host.screenshot({ path: "docs/p2p-kalabalik.png" });
  await b.close();
  console.log(failed ? `${failed} KALDI` : "Tüm testler geçti"); process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });

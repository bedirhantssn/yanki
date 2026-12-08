// Giriş akışı uçtan uca testi. Önce: pnpm build && pnpm start (port 3000), boş veritabanı.
// Çalıştır: node e2e/auth.e2e.cjs
const { chromium } = require('playwright');
const ok = (c, m) => { console.log((c ? 'GEÇTİ ' : 'KALDI ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const D = require('path').join(__dirname,'../../../docs/');
  await p.goto('http://localhost:3000/');
  ok(p.url().endsWith('/giris'), 'Girişsiz ana sayfa /giris sayfasına yönlendiriyor');
  await p.screenshot({ path: D + 'giris.png' });
  await p.click('text=Kayıt ol');
  await p.fill('input[name=name]', 'Emre Test');
  await p.fill('input[name=username]', 'emre_test');
  await p.fill('input[name=email]', 'emre@example.com');
  await p.fill('input[name=password]', 'gizlisifre123');
  await p.screenshot({ path: D + 'kayit.png' });
  await p.click('button:has-text("Kayıt ol")');
  await p.waitForURL('http://localhost:3000/', { timeout: 15000 });
  await p.waitForSelector('text=Emre Test');
  ok(await p.isVisible('text=@emre_test'), 'Kayıttan sonra ana uygulamada gerçek ad ve @kullanıcı adı görünüyor');
  await p.click('[title=Profil]');
  await p.fill('dialog input, [role=dialog] input >> nth=0', 'Emre Yankı');
  await p.click('button:has-text("Kaydet")');
  await p.waitForSelector('text=Emre Yankı');
  await p.reload(); await p.waitForSelector('text=Emre Yankı');
  ok(true, 'Profil adı değişti ve sayfa yenilense de kalıcı (veritabanında)');
  await p.click('[title="Çıkış yap"]');
  await p.waitForURL('**/giris');
  ok(true, 'Çıkış yapınca giriş sayfasına dönüyor');
  await p.fill('input[name=id]', 'emre_test');
  await p.fill('input[name=password]', 'yanlissifre1');
  await p.click('button:has-text("Giriş yap")');
  await p.waitForSelector('p[role=alert]');
  ok((await p.textContent('p[role=alert]')).includes('hatalı'), 'Yanlış şifrede Türkçe hata mesajı: ' + await p.textContent('p[role=alert]'));
  await p.fill('input[name=password]', 'gizlisifre123');
  await p.click('button:has-text("Giriş yap")');
  await p.waitForURL('http://localhost:3000/');
  await p.waitForSelector('text=Emre Yankı'); ok(true, 'Kullanıcı adı ile giriş çalışıyor');
  await p.screenshot({ path: D + 'uygulama.png' });
  // aynı kullanıcı adıyla ikinci kayıt
  const p2 = await (await b.newContext()).newPage();
  await p2.goto('http://localhost:3000/kayit');
  await p2.fill('input[name=name]', 'Başka'); await p2.fill('input[name=username]', 'emre_test');
  await p2.fill('input[name=email]', 'baska@example.com'); await p2.fill('input[name=password]', 'gizlisifre123');
  await p2.click('button:has-text("Kayıt ol")'); await p2.waitForSelector('p[role=alert]');
  ok((await p2.textContent('p[role=alert]')).includes('alınmış'), 'Alınmış kullanıcı adı reddediliyor: ' + await p2.textContent('p[role=alert]'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });

import "server-only";
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export type Preview = { title?: string; description?: string; image?: string; site?: string; color?: string };

const DAY = 24 * 3600_000;
const MAX = 512 * 1024;

/** İç ağ / özel adres mi? (Sunucudan iç servislere istek atılmasın — SSRF.) */
export function privateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || a >= 224 || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("ff");
}

/** Bağlanırken çözülen adresi denetleyen lookup (DNS yeniden bağlama hilesine karşı da). */
const safeLookup: net.LookupFunction = (host, opts, cb) => {
  dns.lookup(host, { all: true }, (err, addrs) => {
    if (err) return cb(err, "", 4);
    const list = addrs as dns.LookupAddress[];
    const bad = list.find((a) => privateIp(a.address));
    if (bad || !list.length) return cb(new Error("Özel adres"), "", 4);
    if ((opts as { all?: boolean }).all) return (cb as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    cb(null, list[0].address, list[0].family);
  });
};

function get(url: URL, hops = 0): Promise<{ body: string; url: URL; type: string }> {
  return new Promise((resolve, reject) => {
    if (!/^https?:$/.test(url.protocol) || (url.port && !["80", "443"].includes(url.port))) return reject(new Error("İzin yok"));
    if (net.isIP(url.hostname) && privateIp(url.hostname)) return reject(new Error("Özel adres"));
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.get(url, { lookup: safeLookup, timeout: 4000, headers: { "user-agent": "Mozilla/5.0 (compatible; TopXCosmunBot/1.0; +bağlantı önizlemesi)", accept: "text/html,application/xhtml+xml", "accept-language": "tr,en;q=0.8" } }, (res) => {
      const loc = res.headers.location;
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && loc) {
        res.resume();
        if (hops >= 3) return reject(new Error("Çok fazla yönlendirme"));
        return get(new URL(loc, url), hops + 1).then(resolve, reject);
      }
      const type = String(res.headers["content-type"] ?? "");
      if ((res.statusCode ?? 0) >= 400 || !/text\/html|application\/xhtml/.test(type)) { res.resume(); return reject(new Error("HTML değil")); }
      let size = 0; const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => { size += c.length; chunks.push(c); if (size > MAX) res.destroy(); });
      res.on("close", () => resolve({ body: Buffer.concat(chunks).toString("utf8"), url, type }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("Zaman aşımı")));
    req.on("error", reject);
  });
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

function parse(html: string, base: URL): Preview | null {
  const head = html.slice(0, 200_000);
  const meta = (k: string) => {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*>`, "i");
    const tag = re.exec(head)?.[0];
    const c = tag && /content=["']([^"']*)["']/i.exec(tag)?.[1];
    return c ? decode(c).trim() : undefined;
  };
  const title = meta("og:title") ?? meta("twitter:title") ?? (/<title[^>]*>([^<]{1,300})<\/title>/i.exec(head)?.[1] && decode(/<title[^>]*>([^<]{1,300})<\/title>/i.exec(head)![1]).trim());
  if (!title) return null;
  let image = meta("og:image") ?? meta("twitter:image");
  try { image = image ? new URL(image, base).toString() : undefined; } catch { image = undefined; }
  if (image && !/^https:\/\//.test(image)) image = undefined; // yalnızca https resim
  const color = meta("theme-color");
  return {
    title: title.slice(0, 200), description: (meta("og:description") ?? meta("description") ?? meta("twitter:description"))?.slice(0, 350),
    image, site: (meta("og:site_name") ?? base.hostname).slice(0, 80), color: color && /^#[0-9a-f]{3,8}$/i.test(color) ? color : undefined,
  };
}

/** Önizleme (1 gün önbellekli). Getirilemezse null. */
export async function linkPreview(raw: string): Promise<Preview | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  url.hash = "";
  const key = url.toString().slice(0, 1000);
  const [c] = await db.select().from(schema.linkPreview).where(eq(schema.linkPreview.url, key)).limit(1);
  if (c && Date.now() - c.fetchedAt.getTime() < DAY) return c.data;
  let data: Preview | null = null;
  try { const r = await get(url); data = parse(r.body, r.url); } catch { data = null; }
  await db.insert(schema.linkPreview).values({ url: key, data, fetchedAt: new Date() })
    .onConflictDoUpdate({ target: schema.linkPreview.url, set: { data, fetchedAt: new Date() } });
  return data;
}

import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Role } from "./livekit";

const { roomPeer, roomSignal } = schema;

/** LiveKit anahtarlarının üçü de varsa LiveKit, yoksa sunucusuz doğrudan bağlantı. */
export function mediaMode(): "livekit" | "p2p" {
  return process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET ? "livekit" : "p2p";
}

/** Bu süre boyunca haber vermeyen kişi odadan ayrılmış sayılır. */
const ALIVE_MS = 20_000;
const SIGNAL_KINDS = new Set(["sdp", "ice"]);
const MAX_OUT = 60;
const MAX_DATA = 64_000;

function secret() {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET tanımlı değil");
  return s;
}
const sign = (peerId: string) => createHmac("sha256", secret()).update(`p2p:${peerId}`).digest("base64url");

/** Tarayıcıların STUN/TURN sunucuları. TURN tanımlıysa (TURN_URL…) zor ağlarda da bağlantı kurulur. */
export function iceServers(): RTCIceServer[] {
  const list: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  if (process.env.TURN_URL) {
    list.push({
      urls: process.env.TURN_URL.split(",").map((s) => s.trim()),
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return list;
}

export type Peer = typeof roomPeer.$inferSelect;

/** Odaya yeni bir kişi ekler; tarayıcı sonraki isteklerde bu anahtarı gösterir. */
export async function createPeer(opts: { roomId: string; identity: string; name: string; role: Role }) {
  const id = randomUUID();
  await db.insert(roomPeer).values({ id, ...opts });
  // Kişi yalnızca katıldıktan sonraki mesajları alır
  const [last] = await db.select({ id: roomSignal.id }).from(roomSignal).where(eq(roomSignal.roomId, opts.roomId)).orderBy(desc(roomSignal.id)).limit(1);
  return { peerId: id, token: `${id}.${sign(id)}`, cursor: last?.id ?? 0 };
}

/** Anahtarı doğrular ve kişinin kaydını döndürür (çıkarılmış olsa da; çağıran kontrol eder). */
export async function peerFromToken(token: unknown, roomId: string): Promise<Peer | null> {
  if (typeof token !== "string") return null;
  const [id, sig] = token.split(".");
  if (!id || !sig) return null;
  const want = Buffer.from(sign(id));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const [p] = await db.select().from(roomPeer).where(and(eq(roomPeer.id, id), eq(roomPeer.roomId, roomId))).limit(1);
  return p ?? null;
}

export type Outgoing = { to: string; kind: string; data: unknown };

/**
 * Tarayıcının düzenli "nabız" isteği: kendi durumunu yazar, giden mesajları bırakır,
 * odadaki kişileri ve kendisine gelen yeni mesajları alır.
 */
export async function syncPeer(peer: Peer, body: { after?: unknown; state?: unknown; out?: unknown }) {
  const now = new Date();
  const state = body.state && typeof body.state === "object" ? sanitizeState(body.state as Record<string, unknown>) : peer.state;
  await db.update(roomPeer).set({ lastSeen: now, state }).where(eq(roomPeer.id, peer.id));

  const out = Array.isArray(body.out) ? (body.out as Outgoing[]).slice(0, MAX_OUT) : [];
  const valid = out.filter((m) => m && typeof m.to === "string" && SIGNAL_KINDS.has(m.kind) && JSON.stringify(m.data ?? null).length < MAX_DATA);
  if (valid.length) {
    await db.insert(roomSignal).values(valid.map((m) => ({ roomId: peer.roomId, fromPeer: peer.id, toPeer: m.to, kind: m.kind, data: m.data ?? null })));
  }

  const after = typeof body.after === "number" && Number.isFinite(body.after) ? body.after : 0;
  const [peers, signals] = await Promise.all([
    db.select().from(roomPeer).where(and(
      eq(roomPeer.roomId, peer.roomId), eq(roomPeer.kicked, false), gt(roomPeer.lastSeen, new Date(now.getTime() - ALIVE_MS)),
    )),
    db.select().from(roomSignal).where(and(
      eq(roomSignal.roomId, peer.roomId), gt(roomSignal.id, after),
      or(eq(roomSignal.toPeer, peer.id), isNull(roomSignal.toPeer)),
    )).orderBy(asc(roomSignal.id)).limit(500),
  ]);

  // Ara sıra eski kayıtları temizle (ayrı bir zamanlanmış iş gerekmesin)
  if (Math.random() < 0.03) void cleanup().catch(() => {});

  const [last] = signals.length ? [signals[signals.length - 1]] : [];
  return {
    me: { role: peer.role },
    peers: peers.filter((p) => p.id !== peer.id).map(publicPeer),
    signals: signals.map((s) => ({ id: s.id, from: s.fromPeer, kind: s.kind, data: s.data })),
    cursor: last?.id ?? after,
  };
}

const publicPeer = (p: Peer) => ({ id: p.id, identity: p.identity, name: p.name, role: p.role, state: p.state });

function sanitizeState(s: Record<string, unknown>) {
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 100) : undefined);
  return {
    mic: s.mic === true, cam: s.cam === true, screen: s.screen === true, hand: s.hand === true,
    camStream: str(s.camStream), screenStream: str(s.screenStream),
    watching: Array.isArray(s.watching) ? s.watching.filter((x): x is string => typeof x === "string").slice(0, 25).map((x) => x.slice(0, 64)) : [],
  };
}

export async function leavePeer(peer: Peer) {
  await db.delete(roomPeer).where(eq(roomPeer.id, peer.id));
}

async function cleanup() {
  await db.delete(roomSignal).where(lt(roomSignal.createdAt, new Date(Date.now() - 5 * 60_000)));
  await db.delete(roomPeer).where(lt(roomPeer.lastSeen, new Date(Date.now() - 60 * 60_000)));
}

/** Odadaki herkese giden mesaj (sohbet, sunucu bildirimleri). */
export async function broadcast(roomId: string, kind: string, data: unknown) {
  await db.insert(roomSignal).values({ roomId, fromPeer: "server", toPeer: null, kind, data });
}

/** Oda sahibinin işlemleri: kişi kimliği (peer id) ile. */
export async function p2pModerate(roomId: string, peerId: string, action: "kick" | "mute", ownerId: string) {
  const [p] = await db.select().from(roomPeer).where(and(eq(roomPeer.id, peerId), eq(roomPeer.roomId, roomId))).limit(1);
  if (!p) throw new Error("yok");
  if (p.identity === ownerId) return null; // sahip kendine uygulayamaz
  if (action === "kick") {
    await db.update(roomPeer).set({ kicked: true }).where(eq(roomPeer.id, peerId));
  } else {
    await db.insert(roomSignal).values({ roomId, fromPeer: "server", toPeer: peerId, kind: "mute", data: null });
  }
  return p;
}

export async function p2pSetSpeaker(roomId: string, peerId: string, speaker: boolean) {
  const rows = await db.update(roomPeer)
    .set({ role: speaker ? "speaker" : "listener" })
    .where(and(eq(roomPeer.id, peerId), eq(roomPeer.roomId, roomId), sql`${roomPeer.role} <> 'owner'`))
    .returning({ id: roomPeer.id });
  if (!rows.length) throw new Error("yok");
}


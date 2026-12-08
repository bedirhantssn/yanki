import "server-only";
import { CHAT_TOPIC } from "./chat-types";
import { AccessToken, DataPacket_Kind, RoomServiceClient, TokenVerifier, TrackSource, type VideoGrant } from "livekit-server-sdk";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} tanımlı değil (.env.local)`);
  return v;
}

/** Tarayıcının bağlanacağı adres (ws:// veya wss://). */
export const livekitUrl = () => env("LIVEKIT_URL");

const httpUrl = () => livekitUrl().replace(/^ws/, "http");

export type Role = "owner" | "speaker" | "listener";

/** Rol → LiveKit izinleri. Dinleyici yayın yapamaz ama sohbet ve el kaldırma yapabilir. */
export function grantFor(roomName: string, role: Role): VideoGrant {
  const canSpeak = role !== "listener";
  return {
    room: roomName,
    roomJoin: true,
    canSubscribe: true,
    canPublish: canSpeak,
    canPublishSources: canSpeak
      ? [TrackSource.MICROPHONE, TrackSource.CAMERA, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO]
      : [],
    canPublishData: true,           // sohbet
    canUpdateOwnMetadata: true,     // el kaldırma (katılımcı özniteliği)
    roomAdmin: role === "owner",
  };
}

export async function createToken(opts: { roomName: string; identity: string; name: string; role: Role; guest: boolean }) {
  const at = new AccessToken(env("LIVEKIT_API_KEY"), env("LIVEKIT_API_SECRET"), {
    identity: opts.identity,
    name: opts.name,
    ttl: "4h",
    metadata: JSON.stringify({ role: opts.role, guest: opts.guest }),
  });
  at.addGrant(grantFor(opts.roomName, opts.role));
  return at.toJwt();
}

export const roomService = () => new RoomServiceClient(httpUrl(), env("LIVEKIT_API_KEY"), env("LIVEKIT_API_SECRET"));

/** Sahnede bir katılımcıyı konuşmacı yapar veya dinleyiciye alır. */
export async function setSpeaker(roomName: string, identity: string, speaker: boolean) {
  const svc = roomService();
  const role: Role = speaker ? "speaker" : "listener";
  const g = grantFor(roomName, role);
  await svc.updateParticipant(roomName, identity, {
    metadata: JSON.stringify({ role, guest: identity.startsWith("guest_") }),
    permission: {
      canSubscribe: true,
      canPublish: g.canPublish,
      canPublishData: true,
      canPublishSources: g.canPublishSources,
      canUpdateMetadata: true,
    },
  });
}

/**
 * Tarayıcının gönderdiği LiveKit anahtarını doğrular: kim olduğunu ve hangi odaya katılabildiğini döndürür.
 * Anahtar yalnızca o katılımcıda olduğundan başkası adına istek yapılamaz.
 */
export async function verifyParticipant(token: string | null, roomName: string) {
  if (!token) return null;
  try {
    const claims = await new TokenVerifier(env("LIVEKIT_API_KEY"), env("LIVEKIT_API_SECRET")).verify(token);
    if (claims.video?.room !== roomName || !claims.video?.roomJoin || !claims.sub) return null;
    return { identity: claims.sub, name: claims.name ?? "Katılımcı" };
  } catch {
    return null;
  }
}


export async function broadcastChat(roomName: string, payload: unknown) {
  await roomService().sendData(roomName, new TextEncoder().encode(JSON.stringify(payload)), DataPacket_Kind.RELIABLE, { topic: CHAT_TOPIC });
}

/** Oda sahibinin moderasyonu: birini çıkar ya da mikrofonunu kapat. */
export async function moderate(roomName: string, identity: string, action: "kick" | "mute") {
  const svc = roomService();
  if (action === "kick") return svc.removeParticipant(roomName, identity);
  const p = await svc.getParticipant(roomName, identity);
  const mic = p.tracks.find((t) => t.source === TrackSource.MICROPHONE && !t.muted);
  if (mic) await svc.mutePublishedTrack(roomName, identity, mic.sid, true);
}

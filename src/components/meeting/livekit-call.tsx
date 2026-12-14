"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LiveKitRoom, RoomAudioRenderer, useConnectionState, useLocalParticipant, useLocalParticipantPermissions,
  useParticipantAttributes, useParticipants, useRoomContext, useSpeakingParticipants, useTracks, type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { ConnectionState, DisconnectReason, RoomEvent, Track, type Participant, type TrackPublication } from "livekit-client";
import { ParticipantTile } from "./participant-tile";
import { CallUI, StreamPlaceholder, useToast, type CallModel, type Join, type LeaveReason, type Person, type Role, type TileItem } from "./call-ui";
import type { MeetingRoom } from "./meeting";
import { CHAT_TOPIC, type ChatMessage } from "@/lib/chat-types";
import { registerCall, unregisterCall, useVoice } from "@/lib/voice-store";
import { audioConstraints, getPrefs, usePrefs, videoConstraints } from "@/lib/prefs";

type LkJoin = Extract<Join, { mode: "livekit" }>;

/** LiveKit sunucusu üzerinden görüşme (LIVEKIT_* tanımlıysa). */
export function LiveKitCall({ room, join, onLeave }: { room: MeetingRoom; join: LkJoin; onLeave: (reason: LeaveReason) => void }) {
  const left = useRef(false);
  const { deafened } = useVoice();
  const p = getPrefs();
  return (
    <LiveKitRoom
      serverUrl={join.url}
      token={join.token}
      connect
      audio={join.mic ? { deviceId: join.micId, ...pick(audioConstraints(p)) } : false}
      video={join.cam ? { deviceId: join.camId ?? (videoConstraints(p).deviceId as { ideal?: string } | undefined)?.ideal, resolution: { width: 1280, height: 720 } } : false}
      // adaptiveStream: ekranda görünmeyen/küçük kutucukların görüntüsü alınmaz veya düşük çözünürlükte alınır
      // dynacast: kimsenin izlemediği katmanlar gönderilmez. Kalabalık odaların anahtarı bu ikisi.
      options={{ adaptiveStream: true, dynacast: true, publishDefaults: { simulcast: true } }}
      onDisconnected={(reason) => onLeave(left.current ? "left" : reason === DisconnectReason.PARTICIPANT_REMOVED ? "kicked" : "lost")}
      className="h-full"
    >
      <Inner room={room} join={join} onLeaveClick={() => { left.current = true; }} />
      <RoomAudioRenderer muted={deafened} />
    </LiveKitRoom>
  );
}

/** Ses profili ayarlarını LiveKit'in seçenek biçimine çevir. */
const pick = (c: MediaTrackConstraints) => ({
  echoCancellation: c.echoCancellation as boolean, noiseSuppression: c.noiseSuppression as boolean, autoGainControl: c.autoGainControl as boolean,
});

const roleOf = (p: Participant): Role => {
  try { return JSON.parse(p.metadata || "{}").role ?? "speaker"; } catch { return "speaker"; }
};

function Inner({ room, join, onLeaveClick }: { room: MeetingRoom; join: LkJoin; onLeaveClick: () => void }) {
  const lkRoom = useRoomContext();
  const state = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const perms = useLocalParticipantPermissions();
  const canSpeak = !!perms?.canPublish;
  const participants = useParticipants();
  const speakingList = useSpeakingParticipants();
  const { attributes } = useParticipantAttributes({ participant: localParticipant });
  const hand = attributes?.hand === "1";
  const { toast, flash } = useToast();

  // Biri (oda sahibi) mikrofonumu kapattıysa haber ver
  const selfMuting = useRef(false);
  useEffect(() => {
    const onMuted = (pub: TrackPublication, p: Participant) => {
      if (p.isLocal && pub.source === Track.Source.Microphone && !selfMuting.current) flash("Oda sahibi mikrofonunu kapattı");
    };
    lkRoom.on(RoomEvent.TrackMuted, onMuted);
    return () => { lkRoom.off(RoomEvent.TrackMuted, onMuted); };
  }, [lkRoom, flash]);

  // Alt paneldeki düğmeler bu görüşmeyi kontrol edebilsin
  const { speakerId } = usePrefs();
  useEffect(() => { if (speakerId) void lkRoom.switchActiveDevice("audiooutput", speakerId).catch(() => {}); }, [lkRoom, speakerId]);
  useEffect(() => () => unregisterCall(), []);

  const subscribeChat = useCallback((cb: (m: ChatMessage) => void) => {
    const on = (payload: Uint8Array, _p?: Participant, _k?: unknown, topic?: string) => {
      if (topic !== CHAT_TOPIC) return;
      try { cb(JSON.parse(new TextDecoder().decode(payload)) as ChatMessage); } catch { /* bozuk paket */ }
    };
    lkRoom.on(RoomEvent.DataReceived, on);
    return () => { lkRoom.off(RoomEvent.DataReceived, on); };
  }, [lkRoom]);

  // Karşı tarafın izinleri istemciye gelmez; rolü sunucunun yazdığı metadata'dan okuruz.
  const toPerson = useCallback((p: Participant): Person => ({
    id: p.identity, name: p.name || "Katılımcı", seed: p.identity.startsWith("guest_") ? p.name || "" : p.identity,
    guest: p.identity.startsWith("guest_"), isLocal: p.isLocal,
    role: p.isLocal ? (join.role === "owner" ? "owner" : canSpeak ? "speaker" : "listener") : roleOf(p),
    hand: p.attributes?.hand === "1", mic: p.isMicrophoneEnabled,
  }), [canSpeak, join.role]);
  const people = useMemo(() => participants.map(toPerson), [participants, toPerson]);

  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const screenTracks = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
  // Yayın yalnızca izleyene iner: izlemediğim yayınlara abone olma (LiveKit sunucusu bana göndermez)
  const [watching, setWatching] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const on = (e: Event) => setWatching((w) => new Set(w).add((e as CustomEvent<string>).detail));
    window.addEventListener("topx:watch", on);
    return () => window.removeEventListener("topx:watch", on);
  }, []);
  useEffect(() => {
    for (const t of screenTracks) {
      if (t.participant.isLocal || !t.publication) continue;
      const pub = t.publication as unknown as { setSubscribed?: (v: boolean) => void; isSubscribed?: boolean };
      const want = watching.has(t.participant.identity);
      if (pub.setSubscribed && pub.isSubscribed !== want) pub.setSubscribed(want);
    }
  }, [screenTracks, watching]);
  const refs = new Map<string, TrackReferenceOrPlaceholder>();
  const speakingIds = new Set(speakingList.map((p) => p.identity));
  const toTile = (t: TrackReferenceOrPlaceholder): TileItem => {
    const key = `${t.participant.identity}:${t.source}`;
    refs.set(key, t);
    return { key, person: toPerson(t.participant), screen: t.source === Track.Source.ScreenShare, speaking: speakingIds.has(t.participant.identity) };
  };

  const toggleMic = async () => {
    selfMuting.current = true;
    await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => flash("Mikrofona erişilemedi"));
    setTimeout(() => { selfMuting.current = false; }, 500);
  };

  const model: CallModel = {
    status: state === ConnectionState.Connected ? "connected"
      : state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting ? "reconnecting" : "connecting",
    token: join.token,
    myIdentity: localParticipant.identity,
    canSpeak, mic: isMicrophoneEnabled, cam: isCameraEnabled, screen: isScreenShareEnabled, hand,
    people,
    cameraTiles: cameraTracks.map(toTile),
    screenTiles: screenTracks.map((t) => ({ ...toTile(t), watched: t.participant.isLocal || watching.has(t.participant.identity) })),
    renderTile: (t, size) => {
      if (t.screen && !t.watched) return <StreamPlaceholder name={t.person.name} onWatch={() => setWatching((w) => new Set(w).add(t.person.id))} />;
      const ref = refs.get(t.key);
      return ref ? <ParticipantTile trackRef={ref} size={size} /> : null;
    },
    toggleMic: () => { void toggleMic(); },
    toggleCam: () => { localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => flash("Kameraya erişilemedi")); },
    toggleScreen: () => { localParticipant.setScreenShareEnabled(!isScreenShareEnabled, {
      // En fazla 1080p/15: yazılar net, hat ve işlemci rahat
      audio: true, contentHint: "detail", resolution: { width: 1920, height: 1080, frameRate: 15 },
    }).catch(() => {}); },
    setHand: (v) => { void localParticipant.setAttributes({ hand: v ? "1" : "" }); },
    myViewers: [],
    watchScreen: (id, on) => setWatching((w) => { const n = new Set(w); if (on) n.add(id); else n.delete(id); return n; }),
    leave: () => { onLeaveClick(); void lkRoom.disconnect(); },
    subscribeChat,
  };

  // Yalnızca durum değişince kaydet (her çizimde kaydetmek, depoyu dinleyen üst bileşenle döngü kurar)
  const controls = useRef(model);
  useEffect(() => { controls.current = model; });
  useEffect(() => {
    registerCall({
      mic: isMicrophoneEnabled, cam: isCameraEnabled, screen: isScreenShareEnabled,
      toggleMic: () => controls.current.toggleMic(), toggleCam: () => controls.current.toggleCam(),
      toggleScreen: () => controls.current.toggleScreen(), leave: () => controls.current.leave(),
    });
  }, [isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled]);

  return <CallUI room={room} role={join.role} model={model} toast={toast} flash={flash} />;
}

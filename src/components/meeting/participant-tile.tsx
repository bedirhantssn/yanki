"use client";

import { ProfileTrigger } from "../profile-host";
import {
  VideoTrack, isTrackReference, useIsMuted, useIsSpeaking, useParticipantAttributes, type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { Hand, MicOff } from "lucide-react";
import { Avatar } from "../avatar";

/** Bir katılımcının kutucuğu: görüntü varsa görüntü, yoksa baş harfler; konuşurken ışıltı halkası. */
export function ParticipantTile({ trackRef, size = "lg" }: { trackRef: TrackReferenceOrPlaceholder; size?: "lg" | "sm" }) {
  const p = trackRef.participant;
  const speaking = useIsSpeaking(p);
  const micMuted = useIsMuted({ participant: p, source: Track.Source.Microphone });
  const { attributes } = useParticipantAttributes({ participant: p });
  const hand = attributes?.hand === "1";
  const screen = trackRef.source === Track.Source.ScreenShare;
  const hasVideo = isTrackReference(trackRef) && !!trackRef.publication && !trackRef.publication.isMuted;
  const name = p.name || "Katılımcı";
  const label = screen ? `${name} sunuyor` : p.isLocal ? `${name} (Sen)` : name;

  return (
    <div
      data-participant={p.identity}
      data-speaking={speaking && !screen ? "true" : undefined}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface-2 ${speaking && !screen ? "speaking" : ""}`}
    >
      {hasVideo && isTrackReference(trackRef) ? (
        <VideoTrack
          trackRef={trackRef}
          className={`absolute inset-0 h-full w-full ${screen ? "bg-black object-contain" : "object-cover"} ${p.isLocal && !screen ? "-scale-x-100" : ""}`}
        />
      ) : (
        <Avatar name={name} seed={p.identity.startsWith("guest_") ? name : p.identity} size={size === "lg" ? 88 : 44} />
      )}
      <div className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-xs text-white backdrop-blur">
        {!screen && micMuted && <MicOff size={12} className="shrink-0 text-danger" aria-label="Mikrofonu kapalı" />}
        {!p.identity.startsWith("guest_") && !screen ? <ProfileTrigger id={p.identity} className="truncate hover:underline">{label}</ProfileTrigger> : <span className="truncate">{label}</span>}
      </div>
      {hand && !screen && (
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-warning px-2 py-1 text-xs font-medium text-black">
          <Hand size={12} /> Söz istiyor
        </div>
      )}
    </div>
  );
}

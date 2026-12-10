"use client";

import { useEffect, useRef } from "react";
import { MicOff, Hand } from "lucide-react";
import { Avatar } from "../avatar";

export function VideoTile({
  stream, name, seed, camOn, micOn, speaking = false, mirror = false, label, hand = false, contain = false, size = "lg",
}: {
  stream: MediaStream | null; name: string; seed?: string; camOn: boolean; micOn: boolean;
  speaking?: boolean; mirror?: boolean; label?: string; hand?: boolean; contain?: boolean; size?: "lg" | "sm";
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  const showVideo = camOn && stream && stream.getVideoTracks().length > 0;

  return (
    <div className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface-2 transition-shadow ${speaking ? "speaking" : ""}`}>
      <video
        ref={ref}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 h-full w-full ${contain ? "object-contain bg-black" : "object-cover"} ${mirror ? "-scale-x-100" : ""} ${showVideo ? "" : "invisible"}`}
      />
      {!showVideo && <Avatar name={name} seed={seed} size={size === "lg" ? 96 : 48} />}
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-xs text-white backdrop-blur">
        {!micOn && <MicOff size={12} className="text-danger" />}
        {label ?? name}
      </div>
      {hand && (
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-warning px-2 py-1 text-xs font-medium text-black">
          <Hand size={12} /> Söz istiyor
        </div>
      )}
    </div>
  );
}

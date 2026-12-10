"use client";

import dynamic from "next/dynamic";
import type { Join, LeaveReason } from "./call-ui";
import type { MeetingRoom } from "./meeting";

export type { Join, LeaveReason } from "./call-ui";

// Yalnızca kullanılan altyapının kodu indirilir (LiveKit kütüphanesi büyük).
const LiveKitCall = dynamic(() => import("./livekit-call").then((m) => m.LiveKitCall));
const P2PCall = dynamic(() => import("./p2p-call").then((m) => m.P2PCall));

export function Call({ room, join, onLeave }: { room: MeetingRoom; join: Join; onLeave: (reason: LeaveReason) => void }) {
  return join.mode === "livekit"
    ? <LiveKitCall room={room} join={join} onLeave={onLeave} />
    : <P2PCall room={room} join={join} onLeave={onLeave} />;
}

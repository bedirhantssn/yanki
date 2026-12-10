/** Etkinlik durumu ("Oynuyor: Valorant"). Web uygulaması oyunu kendisi göremez; kişi elle ayarlar. */
export type Activity = { type: "playing" | "listening" | "watching" | "streaming" | "competing"; name: string; details?: string | null; since: number };
export const ACTIVITY_TYPES: { id: Activity["type"]; label: string; verb: string; emoji: string }[] = [
  { id: "playing", label: "Oynuyor", verb: "oynuyor", emoji: "🎮" },
  { id: "listening", label: "Dinliyor", verb: "dinliyor", emoji: "🎧" },
  { id: "watching", label: "İzliyor", verb: "izliyor", emoji: "📺" },
  { id: "streaming", label: "Yayında", verb: "yayında", emoji: "🔴" },
  { id: "competing", label: "Yarışıyor", verb: "yarışıyor", emoji: "🏆" },
];
export const activityText = (a?: Activity | null) => {
  if (!a) return null;
  const t = ACTIVITY_TYPES.find((x) => x.id === a.type);
  return t ? `${t.label}: ${a.name}` : null;
};
export const elapsed = (since: number, now: number) => {
  const m = Math.max(0, Math.floor((now - since) / 60000));
  return m < 1 ? "az önce başladı" : m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`;
};

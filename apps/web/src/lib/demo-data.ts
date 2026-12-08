// Arka uç bağlanana kadar arayüzü göstermek için örnek veri.

export type Member = { id: string; name: string; color: string; status: "online" | "idle" | "offline" };
export type Channel = { id: string; name: string; kind: "text" | "voice" | "stage"; members?: string[]; listeners?: number };
export type Message = { id: string; author: string; time: string; text: string };

export const members: Member[] = [
  { id: "u1", name: "Emre", color: "#22d3c5", status: "online" },
  { id: "u2", name: "Deniz", color: "#7c5cff", status: "online" },
  { id: "u3", name: "Ada", color: "#ffb547", status: "idle" },
  { id: "u4", name: "Kaan", color: "#ff5a6e", status: "online" },
  { id: "u5", name: "Selin", color: "#3ddc97", status: "online" },
  { id: "u6", name: "Mert", color: "#5fa8ff", status: "offline" },
];

export const servers = [
  { id: "s1", name: "Yankı Topluluğu", short: "YT" },
  { id: "s2", name: "Oyun Gecesi", short: "OG" },
  { id: "s3", name: "Tasarım Atölyesi", short: "TA" },
];

export const channels: Channel[] = [
  { id: "c1", name: "genel", kind: "text" },
  { id: "c2", name: "duyurular", kind: "text" },
  { id: "c3", name: "tasarım", kind: "text" },
  { id: "v1", name: "Sohbet Odası", kind: "voice", members: ["u1", "u2", "u4", "u5"] },
  { id: "v2", name: "Oyun", kind: "voice", members: ["u3"] },
  { id: "st1", name: "Haftalık Sahne", kind: "stage", members: ["u2", "u1"], listeners: 12480 },
];

export const messages: Message[] = [
  { id: "m1", author: "u2", time: "20:41", text: "Selam herkese! Yankı'nın yeni sesli odasını deniyoruz 🎧" },
  { id: "m2", author: "u4", time: "20:42", text: "Ses çok net geliyor, gecikme neredeyse yok." },
  { id: "m3", author: "u1", time: "20:43", text: "Sahne kanalında sınırsız dinleyici testi yapalım mı? Şu an 12 bin kişi var 😄" },
  { id: "m4", author: "u5", time: "20:44", text: "Ekran paylaşımını da açıyorum, tasarımları göstereyim." },
];

export const byId = (id: string) => members.find((m) => m.id === id)!;

/** Evren yetkileri (rollere bit olarak verilir). Evren sahibi her zaman hepsine sahiptir. */
export const PERM = {
  MANAGE_CHANNELS: 1,  // kanal oluştur / sil
  MANAGE_ROLES: 2,     // rol oluştur, düzenle, üyelere ata (kendi en yüksek rolünün altındakileri)
  KICK_MEMBERS: 4,     // üyeyi Evren'den çıkar
  MUTE_MEMBERS: 8,     // ses kanalında birinin mikrofonunu kapat / kanaldan at
  MANAGE_SPACE: 16,    // Evren adını değiştir, davet bağlantısını yenile
  ADMIN: 32,           // hepsi
  MANAGE_MESSAGES: 64, // başkalarının mesajlarını sil
} as const;

export const ALL_PERMS = Object.values(PERM).reduce((a, b) => a | b, 0);

export const PERM_INFO: { bit: number; name: string; desc: string }[] = [
  { bit: PERM.ADMIN, name: "Yönetici", desc: "Bütün yetkiler. Dikkatli ver." },
  { bit: PERM.MANAGE_SPACE, name: "Evren'i yönet", desc: "Evren adını değiştirir, davet bağlantısını yeniler." },
  { bit: PERM.MANAGE_CHANNELS, name: "Kanalları yönet", desc: "Kanal oluşturur ve siler." },
  { bit: PERM.MANAGE_ROLES, name: "Rolleri yönet", desc: "Kendi rolünün altındaki rolleri düzenler ve üyelere verir." },
  { bit: PERM.MANAGE_MESSAGES, name: "Mesajları yönet", desc: "Başkalarının mesajlarını siler." },
  { bit: PERM.KICK_MEMBERS, name: "Üyeleri at", desc: "Bir üyeyi Evren'den çıkarır." },
  { bit: PERM.MUTE_MEMBERS, name: "Üyeleri sustur", desc: "Ses kanalında birinin mikrofonunu kapatır veya kanaldan atar." },
];

export const has = (perms: number, bit: number) => (perms & PERM.ADMIN) !== 0 || (perms & bit) !== 0;

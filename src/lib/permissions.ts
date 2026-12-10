/** Evren yetkileri (rollere bit olarak verilir). Evren sahibi her zaman hepsine sahiptir. */
export const PERM = {
  MANAGE_CHANNELS: 1,  // kanal oluştur / sil
  MANAGE_ROLES: 2,     // rol oluştur, düzenle, üyelere ata (kendi en yüksek rolünün altındakileri)
  KICK_MEMBERS: 4,     // üyeyi Evren'den çıkar
  MUTE_MEMBERS: 8,     // ses kanalında birinin mikrofonunu kapat / kanaldan at
  MANAGE_SPACE: 16,    // Evren adını değiştir, davet bağlantısını yenile
  ADMIN: 32,           // hepsi
  MANAGE_MESSAGES: 64, // başkalarının mesajlarını sil, sabitle; yavaş moda takılmaz
  BAN_MEMBERS: 128,     // yasakla / yasağı kaldır
  MODERATE_MEMBERS: 256, // zaman aşımı ver
  MANAGE_NICKNAMES: 512, // başkalarının takma adını değiştir
  MANAGE_EVENTS: 1024,   // etkinlik oluştur / sil
  VIEW_AUDIT_LOG: 2048,  // denetim kaydını gör
} as const;

export const ALL_PERMS = Object.values(PERM).reduce((a, b) => a | b, 0);

export const PERM_INFO: { bit: number; name: string; desc: string }[] = [
  { bit: PERM.ADMIN, name: "Yönetici", desc: "Bütün yetkiler. Dikkatli ver." },
  { bit: PERM.MANAGE_SPACE, name: "Evren'i yönet", desc: "Evren adını değiştirir, davet bağlantısını yeniler." },
  { bit: PERM.MANAGE_CHANNELS, name: "Kanalları yönet", desc: "Kanal oluşturur ve siler." },
  { bit: PERM.MANAGE_ROLES, name: "Rolleri yönet", desc: "Kendi rolünün altındaki rolleri düzenler ve üyelere verir." },
  { bit: PERM.MANAGE_MESSAGES, name: "Mesajları yönet", desc: "Başkalarının mesajlarını siler, sabitler; duyuru kanalına yazar; yavaş moda takılmaz." },
  { bit: PERM.KICK_MEMBERS, name: "Üyeleri at", desc: "Bir üyeyi Evren'den çıkarır." },
  { bit: PERM.MUTE_MEMBERS, name: "Üyeleri sustur", desc: "Ses kanalında birinin mikrofonunu kapatır veya kanaldan atar." },
  { bit: PERM.BAN_MEMBERS, name: "Üyeleri yasakla", desc: "Bir üyeyi yasaklar; davetle geri giremez. Yasakları kaldırır." },
  { bit: PERM.MODERATE_MEMBERS, name: "Zaman aşımı ver", desc: "Bir üyeyi belli bir süre yazamaz ve tepki veremez hale getirir." },
  { bit: PERM.MANAGE_NICKNAMES, name: "Takma adları yönet", desc: "Başkalarının bu Evren'deki takma adını değiştirir." },
  { bit: PERM.MANAGE_EVENTS, name: "Etkinlikleri yönet", desc: "Etkinlik oluşturur ve siler." },
  { bit: PERM.VIEW_AUDIT_LOG, name: "Denetim kaydını gör", desc: "Evren'de kimin ne yaptığını görür." },
];

export const has = (perms: number, bit: number) => (perms & PERM.ADMIN) !== 0 || (perms & bit) !== 0;

import { ALL_PERMS, has, PERM } from "./permissions";

export type RoleInput = { name: string; color: string | null; permissions: number; hoist: boolean };

/** Rol girdisini doğrula. Kimse kendinde olmayan yetkiyi veremez (sahip ve Yönetici hariç). */
export function parseRole(b: Partial<RoleInput>, myPerms: number, owner: boolean): RoleInput | string {
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 32) : "";
  if (!name) return "Rol adı gerekli";
  const color = b.color === null || b.color === undefined ? null : String(b.color);
  if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) return "Geçersiz renk";
  const permissions = Number(b.permissions ?? 0) & ALL_PERMS;
  if (!owner && !has(myPerms, PERM.ADMIN) && (permissions & ~myPerms) !== 0) return "Kendinde olmayan bir yetkiyi veremezsin";
  return { name, color, permissions, hoist: b.hoist !== false };
}


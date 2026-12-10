/** Giriş yapmış kullanıcının arayüzde kullanılan bilgileri. (Profil düzenleme: settings/settings-modal.tsx) */
export type Me = { id: string; name: string; username: string | null; email: string; image: string | null; emailVerified?: boolean; deco?: string | null; nameStyle?: string | null };

/** Yazılı kanal türleri (mesaj akışı olanlar): yazı, forum, duyuru. Ses türleri: ses, sahne. */
export type Kind = "text" | "voice" | "stage" | "forum" | "announcement";
export const isTextKind = (k: string): k is "text" | "forum" | "announcement" => k === "text" || k === "forum" || k === "announcement";
export const KIND_LABEL: Record<Kind, string> = { text: "Yazı", voice: "Ses", stage: "Sahne", forum: "Forum", announcement: "Duyuru" };

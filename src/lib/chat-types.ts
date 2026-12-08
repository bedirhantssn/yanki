/** Sunucu ile tarayıcı arasında paylaşılan sohbet mesajı biçimi. */
export type ChatMessage = { id: string; identity: string; name: string; text: string; ts: number };
export const CHAT_TOPIC = "yanki-chat";

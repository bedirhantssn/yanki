"use client";

import { createPortal } from "react-dom";

/**
 * Pencereleri <body>'ye çizer. Cam efekti (backdrop-filter) ya da kaydırma (transform) olan bir kutunun
 * içindeki "fixed" öğe o kutuya hapsolur; pencereler bu yüzden doğrudan sayfaya çizilmeli.
 * Yalnızca kullanıcı etkileşimiyle açılan pencerelerde kullanılır (sunucu çiziminde yer almaz).
 */
export function Portal({ children }: { children: React.ReactNode }) {
  return typeof document === "undefined" ? null : createPortal(children, document.body);
}

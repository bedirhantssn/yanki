import "server-only";

/**
 * E-posta gönderimi. RESEND_API_KEY tanımlıysa Resend (resend.com) üzerinden gönderir;
 * değilse geliştirme kolaylığı için bağlantıyı sunucu kaydına yazar.
 */
/** E-posta servisi (Resend) ayarlı mı? Değilse şifre sıfırlama ve doğrulama e-postaları gönderilemez. */
export const mailEnabled = () => Boolean(process.env.RESEND_API_KEY);

export async function sendMail(to: string, subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[e-posta] (RESEND_API_KEY yok, gönderilmedi) Kime: ${to} | Konu: ${subject}\n${text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM ?? "TopXCosmun <onboarding@resend.dev>", to, subject, html, text }),
  });
  if (!res.ok) console.error(`[e-posta] gönderilemedi (${res.status}): ${await res.text().catch(() => "")}`);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Basit, marka renklerinde e-posta şablonu. */
export function mailTemplate(o: { title: string; intro: string; button: string; url: string; note: string }) {
  const html = `<!doctype html><html lang="tr"><body style="margin:0;background:#0b0e14;font-family:Arial,sans-serif;color:#e8ecf4">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#11151f;border-radius:20px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;padding-bottom:16px">yankı</td></tr>
<tr><td style="font-size:22px;font-weight:bold;padding-bottom:8px">${esc(o.title)}</td></tr>
<tr><td style="font-size:15px;line-height:1.5;color:#8a93a6;padding-bottom:24px">${esc(o.intro)}</td></tr>
<tr><td><a href="${esc(o.url)}" style="display:inline-block;background:linear-gradient(135deg,#4c8dff,#9b5cff);background-color:#4c8dff;color:#fff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px">${esc(o.button)}</a></td></tr>
<tr><td style="font-size:12px;color:#8a93a6;padding-top:24px">${esc(o.note)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${o.title}\n\n${o.intro}\n\n${o.button}: ${o.url}\n\n${o.note}`;
  return { html, text };
}

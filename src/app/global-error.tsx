"use client";

/**
 * Sitenin iskeleti (layout) bile çizilemezse gösterilen son çare ekranı.
 * Kendi <html>'ini çizer ve genel stilleri almaz; bu yüzden stiller satır içinde.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#05060f", color: "#e8ecf4", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <title>Bir şeyler ters gitti — TopXCosmun</title>
        <div>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Bir şeyler ters gitti</h1>
          <p style={{ color: "#8b93a7", margin: "0 0 24px" }}>TopXCosmun şu an yüklenemedi. Birkaç saniye sonra tekrar dene.</p>
          <button onClick={() => retry()} style={{ border: 0, borderRadius: 999, padding: "10px 24px", fontWeight: 600, color: "#fff", cursor: "pointer", background: "linear-gradient(135deg, #4C8DFF, #9B5CFF)" }}>
            Tekrar dene
          </button>
        </div>
      </body>
    </html>
  );
}

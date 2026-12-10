import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getSession } from "@/lib/session";
import { rateLimited } from "@/lib/rate-limit";
import { saveMedia } from "@/lib/media";
import { BLOB_MAX, DB_MAX, blobEnabled } from "@/lib/uploads";

/** Yükleme yolu: Vercel Blob (tarayıcı doğrudan yükler) ya da veritabanı. */
export async function GET() {
  return NextResponse.json(blobEnabled() ? { mode: "blob", max: BLOB_MAX } : { mode: "db", max: DB_MAX });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Giriş yapmalısın" }, { status: 401 });
  if (await rateLimited(`upload:${session.user.id}`, 60, 3600)) return NextResponse.json({ error: "Çok fazla dosya yükledin, biraz bekle" }, { status: 429 });

  if (blobEnabled()) {
    // Tarayıcı için kısa ömürlü yükleme izni üret (dosya sunucumuzdan geçmez)
    try {
      const body = (await req.json()) as HandleUploadBody;
      const json = await handleUpload({
        body, request: req,
        onBeforeGenerateToken: async () => ({ maximumSizeInBytes: BLOB_MAX, addRandomSuffix: true, tokenPayload: session.user.id }),
      });
      return NextResponse.json(json);
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Yüklenemedi" }, { status: 400 });
    }
  }

  // Veritabanı: gövde dosyanın kendisi, adı x-file-name başlığında
  const mime = (req.headers.get("content-type") ?? "application/octet-stream").split(";")[0].toLowerCase();
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) return NextResponse.json({ error: "Boş dosya" }, { status: 400 });
  if (buf.length > DB_MAX) return NextResponse.json({ error: "Dosya en fazla 4 MB olabilir" }, { status: 413 });
  const name = decodeURIComponent(req.headers.get("x-file-name") ?? "dosya").slice(0, 120);
  const url = await saveMedia(`f-${randomUUID()}`, buf, /^[a-z]+\/[a-z0-9.+-]{1,80}$/.test(mime) ? mime : "application/octet-stream");
  return NextResponse.json({ url, name, size: buf.length, mime });
}

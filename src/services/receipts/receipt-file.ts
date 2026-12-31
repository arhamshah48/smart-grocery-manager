import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { failure } from "@/lib/errors";
import { MAX_RECEIPT_BYTES } from "@/lib/validation/purchases";

export interface ReceiptFile {
  type: "image/jpeg" | "application/pdf";
  bytes: Buffer;
  /** Of the file as it arrived, so sending it again is noticed. */
  contentHash: string;
}

const MAX_SIDE = 3200;
/** A small file can unpack into an enormous picture. This stops it before that happens. */
const MAX_PIXELS = 60_000_000;

/** What the first bytes of each kind of file spell. */
const SIGNATURES = {
  pdf: /^%PDF-/,
  image: /^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF[^]{4}WEBP)/,
};

/**
 * Decides what a file is from its contents, never its name. Photos are drawn again as a new
 * JPEG, which leaves behind the location, the camera details and anything hidden in the file.
 */
export async function prepareReceiptFile(upload: Uint8Array) {
  if (upload.byteLength === 0) return failure("file_unreadable");
  if (upload.byteLength > MAX_RECEIPT_BYTES) return failure("file_too_large");

  const original = Buffer.from(upload);
  const contentHash = createHash("sha256").update(original).digest("hex");
  const start = original.subarray(0, 12).toString("latin1");
  if (SIGNATURES.pdf.test(start)) {
    return prepared({ type: "application/pdf", bytes: original, contentHash });
  }
  // The image library can open many more kinds, but nothing else gets that far.
  if (!SIGNATURES.image.test(start)) return failure("file_type");

  try {
    const bytes = await sharp(original, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
    // Vercel can't send back more than 4.5 MB, so a bigger picture could never be shown.
    if (bytes.byteLength > MAX_RECEIPT_BYTES) return failure("file_too_large");
    return prepared({ type: "image/jpeg", bytes, contentHash });
  } catch {
    return failure("file_unreadable");
  }
}

const prepared = (data: ReceiptFile) => ({ ok: true, data }) as const;

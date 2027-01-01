import "server-only";
import type { TextLine } from "./parse-receipt";
import { readPdf } from "./read-pdf";
import { textReader } from "./text-reader";

/** The text of a photo or a PDF. */
export function readLines(fileType: string, bytes: Buffer): Promise<TextLine[]> {
  const reader = textReader();
  return fileType === "application/pdf" ? readPdf(bytes, reader) : reader.read(bytes);
}

import "server-only";
import type { TextLine } from "./parse-receipt";
import { tesseractReader } from "./tesseract-reader";

/**
 * Turns a picture of text into lines, top to bottom. To use another service, write one of these
 * for it and return it below. Everything after this point only sees lines of text.
 */
export interface TextReader {
  read(image: Buffer): Promise<TextLine[]>;
}

export function textReader(): TextReader {
  return tesseractReader;
}

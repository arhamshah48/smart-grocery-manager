import "server-only";
import sharp from "sharp";
import { extractImages, getDocumentProxy } from "unpdf";
import type { TextLine } from "./parse-receipt";
import type { TextReader } from "./text-reader";

const MAX_PAGES = 5;
const MAX_IMAGE_PIXELS = 60_000_000;

/**
 * Receipts from online shops are real text, which can be copied out exactly. A scanned one is
 * a picture on a page, so the picture goes to the reader.
 */
export async function readPdf(bytes: Buffer, reader: TextReader): Promise<TextLine[]> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { maxImageSize: MAX_IMAGE_PIXELS });
  try {
    const lines: TextLine[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent();
      const text = joinLines(items.filter((item) => "str" in item));
      if (text.length > 0) {
        lines.push(...text.map((line) => ({ text: line, confidence: 100 })));
        continue;
      }
      const [largest] = (await extractImages(pdf, number)).sort(
        (a, b) => b.width * b.height - a.width * a.height,
      );
      if (!largest) continue;
      const { data, width, height } = largest;
      const image = await sharp(data, { raw: { width, height, channels: 4 } })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();
      lines.push(...(await reader.read(image)));
    }
    return lines;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

interface PlacedText {
  str: string;
  width: number;
  height: number;
  /** The last two numbers are how far right and how far up it is. */
  transform: number[];
}

/** A PDF holds words at positions, in any order. Words at the same height are one line. */
function joinLines(items: PlacedText[]): string[] {
  const rows: { y: number; words: { x: number; end: number; text: string }[] }[] = [];
  for (const { str, width, height, transform } of items) {
    if (!str.trim()) continue;
    const [x = 0, y = 0] = transform.slice(4);
    let row = rows.find((candidate) => Math.abs(candidate.y - y) < Math.max(height, 4) / 2);
    if (!row) rows.push((row = { y, words: [] }));
    row.words.push({ x, end: x + width, text: str });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map(({ words }) =>
      words
        .sort((a, b) => a.x - b.x)
        .reduce((line, { x, text }, index) => {
          const gap = index > 0 ? x - words[index - 1]!.end : 0;
          return `${line}${gap > 1 ? " " : ""}${text}`;
        }, "")
        .replace(/\s+/g, " ")
        .trim(),
    );
}

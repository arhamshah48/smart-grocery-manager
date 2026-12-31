import "server-only";
import path from "node:path";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import type { TextReader } from "./text-reader";

/**
 * Tesseract, running inside this app: no account, no cost, and receipts never leave the server.
 * It does well with a flat, well-lit photo and less well with creases, shadows and faded ink.
 */
const LANGUAGE_FILES = path.join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int");
const TIMEOUT_MS = 40_000;

/** One at a time, because each one needs over 100 MB of memory while it runs. */
let queue: Promise<unknown> = Promise.resolve();

export const tesseractReader: TextReader = {
  read(image) {
    const job = queue.then(() => recognise(image));
    queue = job.catch(() => undefined);
    return job;
  },
};

async function recognise(photo: Buffer) {
  const image = await sharp(photo)
    // Letters about 30 pixels tall are what it reads best.
    .resize({ width: 1600, height: 6000, fit: "inside" })
    .grayscale()
    .normalise()
    .png()
    .toBuffer();

  const worker = await createWorker("eng", 1, {
    langPath: LANGUAGE_FILES,
    gzip: true,
    cacheMethod: "none",
    // Without this, a failure inside the worker is thrown where nothing can catch it.
    errorHandler: () => undefined,
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    // One block of text: otherwise the prices are taken for a column of their own.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    const { data } = await Promise.race([
      worker.recognize(image, {}, { blocks: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Reading the receipt took too long")), TIMEOUT_MS);
      }),
    ]);
    return (data.blocks ?? [])
      .flatMap(({ paragraphs }) => paragraphs.flatMap(({ lines }) => lines))
      .map(({ text, confidence }) => ({ text: text.trim(), confidence }))
      .filter(({ text }) => text !== "");
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

// After a build: does every page that reads photos ship with the files the reader needs?
// Copies only those files to an empty folder and reads a picture there, as a server would.
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const PAGES = ["inventory/receipts/[receiptId]", "expenses/splits/new"];
const root = process.cwd();
const photo = path.join(root, "tests/fixtures/receipt-photo.jpg");

const READ = `
const { createWorker, OEM } = require("tesseract.js");
(async () => {
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    langPath: require("node:path").join(__dirname, "node_modules/@tesseract.js-data/eng/4.0.0_best_int"),
    cacheMethod: "none",
  });
  const { data } = await worker.recognize(process.argv[2]);
  await worker.terminate();
  if (!/total/i.test(data.text)) throw new Error("It read nothing useful");
})().catch((error) => { console.error(error); process.exit(1); });
`;

for (const page of PAGES) {
  const trace = path.join(root, ".next/server/app/(dashboard)", page, "page.js.nft.json");
  const { files } = JSON.parse(await readFile(trace, "utf8"));
  const folder = await mkdtemp(path.join(tmpdir(), "reader-"));
  try {
    for (const file of files) {
      const from = path.relative(root, path.resolve(path.dirname(trace), file));
      if (from.startsWith("node_modules")) await cp(path.join(root, from), path.join(folder, from));
    }
    await writeFile(path.join(folder, "read.cjs"), READ);
    execFileSync(process.execPath, ["read.cjs", photo], { cwd: folder, stdio: "pipe", timeout: 60_000 });
    console.log(`ok  ${page}`);
  } catch (error) {
    console.error(`FAILED  ${page}\n${String(error.stderr ?? error).slice(0, 600)}`);
    process.exitCode = 1;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

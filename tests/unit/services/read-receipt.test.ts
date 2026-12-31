// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp, { type Create } from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_RECEIPT_BYTES } from "@/lib/validation/purchases";
import { parseReceipt, type TextLine } from "@/services/receipts/parse-receipt";
import { readPdf } from "@/services/receipts/read-pdf";
import { prepareReceiptFile } from "@/services/receipts/receipt-file";
import { textReader } from "@/services/receipts/text-reader";

// The receipts in tests/fixtures are drawn, not real: the stores and purchases are made up.
const fixture = (name: string) => readFileSync(`tests/fixtures/${name}`);
const blank = (options: Partial<Create> = {}) =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: "#ffffff", ...options } });

async function prepare(bytes: Uint8Array) {
  const result = await prepareReceiptFile(bytes);
  return result.ok ? result.data : result.code;
}

const summarise = (lines: TextLine[]) => {
  const { items, ...receipt } = parseReceipt(lines, { today: "2026-12-31", dateOrder: "mdy" });
  return { ...receipt, items: items.map(({ name, lineTotal }) => [name, lineTotal]) };
};

describe("prepareReceiptFile", () => {
  it("saves a photo again as an upright JPEG, without where it was taken", async () => {
    const photo = await blank()
      .withExif({ IFD0: { Make: "Phone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "43/1 39/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .png()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const file = await prepare(photo);
    if (typeof file === "string") throw new Error(file);
    const saved = await sharp(file.bytes).metadata();
    expect(file.type).toBe("image/jpeg");
    expect(saved).toMatchObject({ format: "jpeg", width: 20, height: 40 });
    expect(saved.exif).toBeUndefined();
    expect(file.contentHash).toBe(createHash("sha256").update(photo).digest("hex"));
  });

  it("makes a huge photo smaller", async () => {
    const file = await prepare(await blank({ width: 6000, height: 3000 }).jpeg().toBuffer());
    if (typeof file === "string") throw new Error(file);
    expect(await sharp(file.bytes).metadata()).toMatchObject({ width: 3200, height: 1600 });
  });

  it("goes by what a file contains, not what it says it is", async () => {
    await expect(prepare(Buffer.from("<html><script>alert(1)</script></html>"))).resolves.toBe("file_type");
    await expect(prepare(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).resolves.toBe(
      "file_type",
    );
    await expect(prepare(await blank().gif().toBuffer())).resolves.toBe("file_type");
    await expect(prepare(new Uint8Array())).resolves.toBe("file_unreadable");
    await expect(prepare(fixture("receipt-photo.jpg").subarray(0, 5000))).resolves.toBe("file_unreadable");
    await expect(prepare(new Uint8Array(MAX_RECEIPT_BYTES + 1))).resolves.toBe("file_too_large");
  });

  it("refuses a small file that unpacks into an enormous picture", async () => {
    const bomb = await blank({ width: 12_000, height: 12_000 }).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.byteLength).toBeLessThan(MAX_RECEIPT_BYTES);
    await expect(prepare(bomb)).resolves.toBe("file_unreadable");
  });
});

describe("reading", () => {
  const shop = {
    storeName: "Maple Market",
    purchasedOn: "2026-12-28",
    total: 27.01,
    taxes: [{ label: "HST", amount: 0.65 }],
    items: [
      ["Sourdough loaf", 5.49],
      ["Large eggs 12", 4.29],
      ["Apples honeycrisp", 4],
      ["Cheddar old", 8.99],
      ["Sparkling water", 4.99],
      ["Deposit", 0.6],
    ],
  };

  it("reads a photo of a receipt", { timeout: 40_000 }, async () => {
    expect(summarise(await textReader().read(fixture("receipt-photo.jpg")))).toMatchObject(shop);
  });

  it("reads a scanned PDF", { timeout: 40_000 }, async () => {
    expect(summarise(await readPdf(fixture("receipt-scanned.pdf"), textReader()))).toMatchObject(shop);
  });

  it("copies the text of a PDF exactly, without the reader", async () => {
    const reader = { read: () => Promise.reject(new Error("There was no need to read a picture")) };
    expect(summarise(await readPdf(fixture("receipt-online.pdf"), reader))).toMatchObject({
      storeName: "Maple Market Online",
      total: 15.76,
      items: [
        ["Sourdough loaf", 5.49],
        ["Cheddar old", 8.99],
        ["Bananas", 1.28],
      ],
    });
  });

  it("finds nothing in an empty picture, and survives a broken file", { timeout: 40_000 }, async () => {
    const empty = await blank({ width: 600, height: 800 }).jpeg().toBuffer();
    await expect(textReader().read(empty)).resolves.toEqual([]);
    await expect(textReader().read(Buffer.from("not a picture"))).rejects.toThrow();
    await expect(readPdf(Buffer.from("%PDF-1.7 nothing here"), textReader())).rejects.toThrow();
  });
});

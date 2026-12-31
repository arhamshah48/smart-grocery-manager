import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const LEFT = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" ");
const FIRST_DIGIT = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(" ");
const invert = (bits: string) => bits.replace(/\d/g, (bit) => (bit === "0" ? "1" : "0"));

/** The bars of an EAN-13, as ones and zeros. */
function bars(barcode: string): string {
  const digits = [...barcode].map(Number);
  const sides = FIRST_DIGIT[digits[0]!]!;
  const left = digits.slice(1, 7).map((digit, index) => {
    const code = LEFT[digit]!;
    return sides[index] === "L" ? code : [...invert(code)].reverse().join("");
  });
  const right = digits.slice(7).map((digit) => invert(LEFT[digit]!));
  return `101${left.join("")}01010${right.join("")}101`;
}

const WIDTH = 640;
const HEIGHT = 480;

/** Films a package lying still, in the uncompressed format Chromium accepts as a pretend camera. */
export function filmBarcode(barcode: string): string {
  const light = Buffer.alloc(WIDTH * HEIGHT, 210);
  const paint = (x: number, y: number, width: number, height: number, shade: number) => {
    for (let row = y; row < y + height; row += 1) {
      light.fill(shade, row * WIDTH + x, row * WIDTH + x + width);
    }
  };
  paint(130, 130, 380, 220, 235);
  [...bars(barcode)].forEach((bit, index) => {
    if (bit === "1") paint(178 + index * 3, 170, 3, 140, 16);
  });
  const noColour = Buffer.alloc((WIDTH * HEIGHT) / 2, 128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), light, noColour]);

  const folder = path.resolve("node_modules/.cache/camera");
  mkdirSync(folder, { recursive: true });
  // Named after the process, so tests running side by side don't share a half-written film.
  const file = path.join(folder, `${barcode}-${process.pid}.y4m`);
  writeFileSync(
    file,
    Buffer.concat([Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F15:1 Ip A1:1 C420jpeg\n`), frame, frame]),
  );
  return file;
}

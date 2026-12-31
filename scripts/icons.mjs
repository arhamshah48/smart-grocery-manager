// Draws the installable-app icons from public/icon.svg. Run it after changing the logo:
//   node scripts/icons.mjs
// It uses the copy of sharp that Next.js installs.
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile("public/icon.svg", "utf8");
// Phones crop these to their own shape, so the colour fills the square and the jar sits further in.
const fullBleed = svg
  .replace('viewBox="0 0 32 32"', 'viewBox="-4 -4 40 40"')
  .replace('<rect width="32" height="32" rx="7"', '<rect x="-4" y="-4" width="40" height="40"');

const draw = (source, size, file) =>
  sharp(Buffer.from(source), { density: 1200 }).resize(size, size).png().toFile(`public/${file}`);

await Promise.all([
  draw(svg, 192, "icon-192.png"),
  draw(svg, 512, "icon-512.png"),
  draw(fullBleed, 512, "icon-maskable-512.png"),
  draw(fullBleed, 180, "apple-touch-icon.png"),
]);

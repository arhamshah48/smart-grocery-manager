// Draws the installable-app icons from public/icon.svg. Run it after changing the logo:
//   node scripts/icons.mjs
// It uses the copy of sharp that Next.js installs.
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile("public/icon.svg", "utf8");
const roundedTile = '<rect x="104" y="109" width="1020" height="1020" rx="220"';
if (!svg.includes(roundedTile))
  throw new Error("The white tile in public/icon.svg has changed. Update this script.");

/** Phones crop these to their own shape, so white fills the square, with `margin` more around the logo. */
const fullBleed = (margin) => {
  const box = [104 - margin, 109 - margin, 1020 + 2 * margin, 1020 + 2 * margin];
  return svg
    .replace('viewBox="104 109 1020 1020"', `viewBox="${box.join(" ")}"`)
    .replace(roundedTile, `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"`);
};

const draw = (source, size, file) =>
  sharp(Buffer.from(source)).resize(size, size).png().toFile(`public/${file}`);

await Promise.all([
  draw(svg, 192, "icon-192.png"),
  draw(svg, 512, "icon-512.png"),
  // Android may crop to a circle four-fifths as wide as the icon.
  draw(fullBleed(270), 512, "icon-maskable-512.png"),
  draw(fullBleed(40), 180, "apple-touch-icon.png"),
]);

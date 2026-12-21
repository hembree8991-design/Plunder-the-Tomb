// Measures the ink width (px) of every prop sprite and prints a JS table
// literal for PROP_INK_WIDTHS in src/world/TombGenerator.js. Run this whenever
// prop artwork changes so floor-prop footprint validation stays accurate:
//
//   node scripts/measure-prop-widths.mjs
//
// Widths drive canSupportFloorProp: a prop is only placed where every tile
// under its drawn footprint (inkWidth × scale) is supported, so props never
// hang off ledges or sit half-on small platforms.
import sharp from "sharp";
import { readdir } from "node:fs/promises";
import path from "node:path";

const dirs = ["public/assets/sprites/props", "public/assets/sprites"];
const entries = [];
for (const dir of dirs) {
  const files = (await readdir(dir)).filter(
    (f) => f.endsWith(".webp") && (f.startsWith("prop_") || f.startsWith("tomb_")),
  );
  for (const f of files) {
    try {
      const meta = await sharp(path.join(dir, f)).trim().metadata();
      entries.push([f.replace(/\.webp$/, ""), meta.width]);
    } catch {
      // Not alpha-trimmable (no transparent margin) — full width is the ink.
      const meta = await sharp(path.join(dir, f)).metadata();
      entries.push([f.replace(/\.webp$/, ""), meta.width]);
    }
  }
}
entries.sort((a, b) => a[0].localeCompare(b[0]));
for (const [key, w] of entries) {
  console.log(`  ${key}: ${w},`);
}
console.log(`// ${entries.length} prop sprites measured`);

// Static cross-check for Stage 5 assets & sheet wiring.
import { readFileSync, readdirSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const gen = read("../src/world/TombGenerator.js");
const scarab = read("../src/entities/Scarab.js");
const atlas = read("../src/render/SpriteAtlas.js");
const world = read("../src/render/WorldRenderer.js");
const ent = read("../src/render/EntityRenderer.js");

let problems = 0;

// 1) prop_s5_* keys emitted by the generator must have packed files.
const propKeys = new Set(
  [...gen.matchAll(/"prop_s5_[a-z_]+"/g)].map((m) => m[0].slice(1, -1)),
);
const propFiles = readdirSync(new URL("../public/assets/sprites/props/", import.meta.url));
const missingProps = [...propKeys].filter((k) => !propFiles.includes(`${k}.webp`));
console.log(`generator prop_s5 keys (${propKeys.size}):`, [...propKeys].join(", "));
if (missingProps.length) {
  problems++;
  console.error("  !! missing packed prop files:", missingProps.join(", "));
}

// 2) every enemy sheet used by ENEMY_DEFS must be loaded via an atlas manifest entry.
const sheets = new Set(
  [...scarab.matchAll(/sheet:\s*"([a-z0-9_]+)"/g)].map((m) => m[1]),
);
// Sheets referenced directly in renderers (hazards, vfx).
for (const src of [world, ent]) {
  for (const m of src.matchAll(/(?:isSheetReady\(|drawAnim\(\s*ctx,\s*)"([a-z0-9_]+)"/g)) {
    sheets.add(m[1]);
  }
}
console.log("sheets used:", [...sheets].sort().join(", "));

// Build the full packed-file index (any subdir).
const packed = new Set();
for (const dir of ["enemies", "vfx", "props", "platforms"]) {
  const base = new URL(`../public/assets/sprites/${dir}/`, import.meta.url);
  if (!existsSync(base)) continue;
  for (const f of readdirSync(base)) packed.add(f.replace(/\.webp$/, ""));
}
const missingSheets = [...sheets].filter(
  (s) => !packed.has(s) && !atlas.includes(`${s}:`) && !atlas.includes(`"${s}"`),
);
if (missingSheets.length) {
  problems++;
  console.error("  !! sheets used but never referenced/loaded:", missingSheets.join(", "));
}

// 3) platform piece keys used by WorldRenderer must be in PLATFORM_FILES.
const pieceKeys = new Set(
  [...world.matchAll(/getImage\("(hull_[a-z0-9_]+)"\)/g)].map((m) => m[1]),
);
const missingPieces = [...pieceKeys].filter((k) => !atlas.includes(`${k}:`));
console.log("hull platform pieces used:", [...pieceKeys].join(", "));
if (missingPieces.length) {
  problems++;
  console.error("  !! platform pieces missing from SpriteAtlas:", missingPieces.join(", "));
}

console.log(problems === 0 ? "ASSET WIRING OK" : `ASSET WIRING PROBLEMS (${problems})`);
process.exit(problems === 0 ? 0 : 1);
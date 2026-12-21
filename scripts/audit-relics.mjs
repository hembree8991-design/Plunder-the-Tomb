// Audit the 52 Batch-1 relics: every relic must have all of its effect keys
// registered in PlayerStats.IMPLEMENTED_EFFECT_KEYS (so it leaves the Antiquities
// Buyer bulk "treasure" group) AND its id must be referenced by at least one
// gameplay hook file (so it is actually wired into play).
//
// Usage: node scripts/audit-relics.mjs [--json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const data = JSON.parse(read("src/data/relics_batch1.json"));
const relics = data.relics || data;

const statsSrc = read("src/systems/PlayerStats.js");
const setMatch = statsSrc.match(/IMPLEMENTED_EFFECT_KEYS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
if (!setMatch) {
  console.error("Could not find IMPLEMENTED_EFFECT_KEYS in src/systems/PlayerStats.js");
  process.exit(2);
}
const implemented = new Set([...setMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));

// Gameplay hook files (PlayerStats excluded: its set literal would self-satisfy).
const hookFiles = [
  "src/scenes/Game.js",
  "src/entities/Player.js",
  "src/entities/Scarab.js",
  "src/entities/Flare.js",
  "src/systems/RelicHooks.js",
  "src/systems/StatusEffects.js",
  "src/systems/DiveTimer.js",
  "src/ui/Modals.js",
  "src/render/EntityRenderer.js",
];
const hookSrc = hookFiles.map((f) => read(f)).join("\n");

const rows = [];
let errors = 0;
let warnings = 0;
for (const relic of relics) {
  const id = relic.id;
  const keys = Object.keys(relic.effect || {});
  const missingKeys = keys.filter((k) => !implemented.has(k));
  const idReferenced = new RegExp(`["'\`]${id}["'\`]`).test(hookSrc);
  const unreferencedKeys = keys.filter(
    (k) => !new RegExp(`\\b${k}\\b`).test(hookSrc),
  );
  const wired = missingKeys.length === 0 && idReferenced;
  if (!wired) errors += 1;
  if (unreferencedKeys.length) warnings += 1;
  rows.push({ id, boundItem: relic.boundItem, wired, missingKeys, idReferenced, unreferencedKeys });
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ total: relics.length, wired: rows.filter((r) => r.wired).length, rows }, null, 2));
  process.exit(errors ? 1 : 0);
}

const pad = (s, n) => String(s).padEnd(n);
console.log(`Batch-1 relic audit — ${rows.filter((r) => r.wired).length}/${rows.length} WIRED\n`);
let group = null;
for (const r of rows) {
  if (r.boundItem !== group) {
    group = r.boundItem;
    console.log(`\n[${group}]`);
  }
  const tag = r.wired ? "WIRED  " : "MISSING";
  const notes = [];
  if (r.missingKeys.length) notes.push(`keys not in IMPLEMENTED_EFFECT_KEYS: ${r.missingKeys.join(", ")}`);
  if (!r.idReferenced) notes.push("relic id not referenced in gameplay hooks");
  if (r.unreferencedKeys.length) notes.push(`(warn) effect keys not read in hooks: ${r.unreferencedKeys.join(", ")}`);
  console.log(`  ${tag} ${pad(r.id, 30)} ${notes.join(" | ")}`);
}
console.log(`\n${rows.length - errors}/${rows.length} wired, ${errors} missing, ${warnings} warnings.`);
process.exit(errors ? 1 : 0);

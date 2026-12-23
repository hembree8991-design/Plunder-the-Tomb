// Audit relic rosters:
//  - Batch 1 (relics_batch1.json, 52 relics): every relic must have all of its
//    effect keys registered in PlayerStats.IMPLEMENTED_EFFECT_KEYS (so it leaves
//    the Antiquities Buyer bulk "treasure" group) AND its id must be referenced
//    by at least one gameplay hook file (so it is actually wired into play).
//  - Batch 2 (relics_batch2.json, 44 relics): art-reference validation (icon/vfx
//    sheet+cell/row must resolve in relic_sheets_manifest.json, ids/rarity/
//    boundItem sane) PLUS the same wiring checks as Batch 1 — the Batch-2 hook
//    session landed 2026-12-22, so the old `hooksPending` exemption is gone.
//
// Usage: node scripts/audit-relics.mjs [--json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

// ============ Legacy roster guard ============
// The legacy 75-relic table (src/data/relics.json) was deleted on 2026-12-21
// and fully replaced by relics_batch1.json. This guard fails the audit if the
// legacy file reappears or if any legacy relic id leaks back into src/.
const LEGACY_ROSTER_IDS = [
  "architects_plumb_bob", "gilded_scarab_stamp", "sand_dial_of_thoth", "soapstone_wash_basin",
  "reed_basket_of_offerings", "masons_chalk_line", "copper_sieve", "linen_ledger_ribbon",
  "clay_lamp_wick", "brass_weight_stone", "tea_merchants_kettle", "papyrus_shipping_tag",
  "sandstone_wedge", "sandstone_metronome", "guards_copper_whistle", "bronze_counterweight",
  "appraisers_monocle", "jackals_warning_bell", "scribes_forged_seal", "watchmans_brass_horn",
  "sluice_masters_valve", "gilded_tally_board", "scribes_pattern_slate", "surveyors_oil_lamp",
  "embalmers_natron_jar", "archivists_magnifier", "bazaar_hagglers_ring", "rope_makers_spool",
  "cobra_skin_bookmark", "ivory_abacus", "nobles_banquet_seal", "sunken_lock_key",
  "midass_clay_mold", "anubiss_incense_censer", "cairo_harbor_ledger", "pharaohs_tax_stamp",
  "alabaster_key_tile", "high_priests_chisel", "royal_cartouche_die", "star_chart_astrolabe",
  "gilded_hourglass_frame", "barge_captains_manifest", "temple_wardens_seal", "alabaster_salt_bowl",
  "viziers_signet", "pharaohs_blueprint", "cursed_relic_crucible", "eclipse_sundial",
  "merchants_priority_token", "exorcists_brass_bell", "crown_of_the_two_lands", "scales_of_maat",
  "solar_barge_anchor", "library_of_alexandria_scroll", "thoths_cipher_ring", "royal_mint_press",
  "chronicle_of_the_nile", "master_artisans_loupe", "tomb_robbers_master_key", "golden_scarab_heart",
  "heart_of_apophis", "mask_of_the_nameless_pharaoh", "sets_storm_ledger",
  "canopic_jar_of_the_hollow_king", "eye_of_the_duat", "obsidian_executioners_seal",
  "avarices_bottomless_urn", "shattered_sundial_of_chaos", "labyrinthine_floor_seal",
  "cursed_scribes_palette", "blood_gold_ingot", "jackal_kings_leash", "plague_bearers_amphora",
  "idol_of_the_hurried_nile", "mirror_of_the_underworld",
];
const legacyErrors = [];
if (fs.existsSync(path.join(root, "src/data/relics.json"))) {
  legacyErrors.push("src/data/relics.json exists again — the legacy roster must stay deleted");
}
const walkSrc = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkSrc(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
for (const file of walkSrc(path.join(root, "src"))) {
  if (!/\.(js|json|html|css)$/.test(file)) continue;
  const src = fs.readFileSync(file, "utf8");
  for (const id of LEGACY_ROSTER_IDS) {
    if (src.includes(`"${id}"`) || src.includes(`'${id}'`) || src.includes(`\`${id}\``)) {
      legacyErrors.push(`legacy relic id "${id}" referenced in ${path.relative(root, file)}`);
    }
  }
}
if (legacyErrors.length) {
  console.error("LEGACY RELIC GUARD FAILED:");
  for (const e of legacyErrors) console.error(`  !! ${e}`);
  process.exit(1);
}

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

// Wiring check shared by both rosters: every effect key must be registered in
// IMPLEMENTED_EFFECT_KEYS, and the relic id must be referenced by a hook file.
const auditWiring = (relicList) => {
  const rows = [];
  let errors = 0;
  let warnings = 0;
  for (const relic of relicList) {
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
  return { rows, errors, warnings };
};

const b1Audit = auditWiring(relics);
const rows = b1Audit.rows;
const errors = b1Audit.errors;
const warnings = b1Audit.warnings;

// ============ Batch-2 art + data + wiring validation ============
const VALID_RARITIES = new Set(["common", "gilded", "royal", "mythic", "cursed"]);
const VALID_BOUND = new Set(["scepter", "shotgun", "pistol", "flare", "grapple", "boots", "vest", "pickaxe", "universal"]);
const batch2 = { total: 0, errors: [], wired: 0 };
const b2data = JSON.parse(read("src/data/relics_batch2.json"));
const b2relics = b2data.relics || [];
const sheetManifest = JSON.parse(read("src/data/relic_sheets_manifest.json"));
const seenIds = new Set(relics.map((r) => r.id));
batch2.total = b2relics.length;
for (const relic of b2relics) {
  const id = relic.id;
  const fail = (msg) => batch2.errors.push(`${id}: ${msg}`);
  if (seenIds.has(id)) fail(`duplicate id (also in Batch 1)`);
  seenIds.add(id);
  if (!VALID_RARITIES.has(relic.rarity)) fail(`bad rarity "${relic.rarity}"`);
  if (!VALID_BOUND.has(relic.boundItem)) fail(`bad boundItem "${relic.boundItem}"`);
  const iconSheet = sheetManifest.sheets[relic.icon?.sheet];
  if (!iconSheet) fail(`unknown icon sheet "${relic.icon?.sheet}"`);
  else if (iconSheet.kind !== "icon") fail(`icon sheet "${relic.icon.sheet}" is kind "${iconSheet.kind}"`);
  else if (!(relic.icon.cell >= 0 && relic.icon.cell < iconSheet.cols * iconSheet.rows)) fail(`icon cell ${relic.icon.cell} out of range`);
  if (relic.vfx) {
    const vfxSheet = sheetManifest.sheets[relic.vfx.sheet];
    if (!vfxSheet) fail(`unknown vfx sheet "${relic.vfx.sheet}"`);
    else if (vfxSheet.kind !== "vfx") fail(`vfx sheet "${relic.vfx.sheet}" is kind "${vfxSheet.kind}"`);
    else if (!(relic.vfx.row >= 0 && relic.vfx.row < vfxSheet.rows)) fail(`vfx row ${relic.vfx.row} out of range`);
  }
  const packed = relic.icon?.sheet && sheetManifest.sheets[relic.icon.sheet]?.packedFile;
  if (packed && !fs.existsSync(path.join(root, "public/assets/relic_icons", packed))) {
    fail(`packed file ${packed} missing — run npm run pack-relic-art`);
  }
  if (relic.builtInCurse && !relic.curseEffect) fail("builtInCurse without curseEffect");
}

// Batch-2 wiring audit — same checks Batch 1 has always had (the hook session
// landed 2026-12-22, so unwired Batch-2 relics now fail the audit).
const b2Audit = auditWiring(b2relics);
batch2.wired = b2relics.length - b2Audit.errors;
for (const r of b2Audit.rows) {
  if (!r.wired) {
    const notes = [];
    if (r.missingKeys.length) notes.push(`keys not in IMPLEMENTED_EFFECT_KEYS: ${r.missingKeys.join(", ")}`);
    if (!r.idReferenced) notes.push("relic id not referenced in gameplay hooks");
    batch2.errors.push(`${r.id}: not wired (${notes.join(" | ")})`);
  }
}

// ============ Treasure (jewelry) roster validation ============
// Treasure defs are pure-jewelry sell-only drops: treasure flag on, NO
// effect, NO boundItem/slots (never socketable), quick clean time, sane
// rarity/gold, and unique ids across all three rosters.
const treasure = { total: 0, errors: [] };
const tdata = JSON.parse(read("src/data/relics_treasure.json"));
const treasures = tdata.relics || [];
treasure.total = treasures.length;
for (const relic of treasures) {
  const id = relic.id;
  const fail = (msg) => treasure.errors.push(`${id}: ${msg}`);
  if (seenIds.has(id)) fail(`duplicate id (also in an effect roster)`);
  seenIds.add(id);
  if (relic.treasure !== true) fail("missing treasure: true flag");
  if (relic.effect) fail("treasure must not carry an effect payload");
  if (relic.boundItem) fail("treasure must not bind to a gear piece");
  if (relic.slots !== undefined) fail("treasure must not define slots");
  if (relic.cleanTime !== "quick") fail(`cleanTime "${relic.cleanTime}" — treasure cleans fast (quick)`);
  if (!VALID_RARITIES.has(relic.rarity) || relic.rarity === "cursed")
    fail(`bad rarity "${relic.rarity}"`);
  if (!(relic.baseGold > 0)) fail("baseGold must be a positive number");
  if (![1, 2, 3].includes(relic.level)) fail(`bad level "${relic.level}"`);
}

if (process.argv.includes("--json")) {
  console.log(
    JSON.stringify(
      {
        total: relics.length,
        wired: rows.filter((r) => r.wired).length,
        rows,
        batch2,
        treasure,
      },
      null,
      2,
    ),
  );
  process.exit(errors || batch2.errors.length || treasure.errors.length ? 1 : 0);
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

console.log(
  `\nBatch-2 relic audit — ${batch2.wired}/${batch2.total} WIRED, ` +
    `${batch2.total - batch2.errors.length}/${batch2.total} total checks passed ` +
    `(art refs + effect keys + hook wiring)`,
);
for (const e of batch2.errors) console.log(`  !! ${e}`);

console.log(
  `\nTreasure (jewelry) audit — ${treasure.total - treasure.errors.length}/${treasure.total} checks passed ` +
    `(no effect/binding/slots, quick clean, unique ids)`,
);
for (const e of treasure.errors) console.log(`  !! ${e}`);

process.exit(
  errors || batch2.errors.length || treasure.errors.length ? 1 : 0,
);

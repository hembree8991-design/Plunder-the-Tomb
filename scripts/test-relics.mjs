// Node unit tests for the Batch-1 + Batch-2 relic plumbing:
//   src/systems/StatusEffects.js, src/systems/RelicHooks.js,
//   src/systems/DiveTimer.js, src/systems/PlayerStats.js,
//   src/systems/Economy.js, src/systems/Inventory.js (shop hooks)
// Run: node scripts/test-relics.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  applyBurn,
  applyScar,
  applyVenom,
  applyBrittle,
  addBrittleStack,
  clearBrittle,
  applyExposed,
  applyScorch,
  applyDamp,
  applyBleed,
  applyShockStack,
  getShockStacks,
  clearPrimers,
  getBrittleAmp,
  hasVenom,
  isScorched,
  isDamp,
  consumeExposedAmp,
  tickStatuses,
} from "../src/systems/StatusEffects.js";
import {
  PISTOL_CRIT_BASE_MULT,
  PISTOL_CRIT_CHANCE,
  relicFx,
  hasRelic,
  everyNth,
  rollCrit,
  pistolCritChance,
  pistolCritMultiplier,
  enemyGoldValue,
  shotgunFalloffMult,
  isOnBeat,
  flashStunDuration,
  computeEnemyHit,
  fmtDmg,
  pointBlank,
  findRoomAt,
  nearestEnemies,
  expressRunStacks,
  arcTargets,
  sunLanceScarTotal,
  overchargeBoltDamage,
  frenzyFlareDamage,
  tryJamTrigger,
  TRAP_JAM_REACH_PX,
  TRAP_JAM_SINK_PX,
  isEnemyCCd,
  addKickbackMomentum,
  perfectReloadSecondsSinceShot,
  bargainDiscount,
} from "../src/systems/RelicHooks.js";
import { DiveTimer } from "../src/systems/DiveTimer.js";
import { Economy } from "../src/systems/Economy.js";
import { GrappleHook } from "../src/entities/GrappleHook.js";
import {
  PlayerStats,
  IMPLEMENTED_EFFECT_KEYS,
} from "../src/systems/PlayerStats.js";
import relicsBatch1Defs from "../src/data/relics_batch1.json" with { type: "json" };
import relicsBatch2Defs from "../src/data/relics_batch2.json" with { type: "json" };
import relicsTreasureDefs from "../src/data/relics_treasure.json" with { type: "json" };
import gearData from "../src/data/gear.json" with { type: "json" };
import levelsData from "../src/data/levels.json" with { type: "json" };
import { Inventory, TREASURE_DROP_CHANCE } from "../src/systems/Inventory.js";

// Deterministic LCG so drop-pool regression tests never flake.
function makeLcg(seed = 123456789) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeTestInventory() {
  return new Inventory(relicsBatch1Defs, gearData, levelsData);
}

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}\n  ${err.message}`);
  }
}

function makeEnemy(overrides = {}) {
  return {
    id: overrides.id ?? 1,
    alive: true,
    hp: overrides.hp ?? 10,
    maxHp: overrides.maxHp ?? 10,
    cx: 0,
    cy: 0,
    x: 0,
    y: 0,
    h: 20,
    w: 20,
    hitPlayer: false,
    isElite: false,
    knockResist: 1,
    lastDot: 0,
    takeDotDamage(amount) {
      if (!this.alive) return false;
      this.hp -= amount;
      this.lastDot = amount;
      if (this.hp <= 0) {
        this.hp = 0;
        this.alive = false;
        return true;
      }
      return false;
    },
    ...overrides,
  };
}

function statsWith(...relics) {
  return new PlayerStats({ upgrades: [] }).compute({
    enchantments: relics.map(([id, effect]) => ({ defId: id, id, effect })),
  });
}

// ---------------------------------------------------------------- StatusEffects
test("burn ticks dps over time and expires", () => {
  const enemy = makeEnemy();
  applyBurn(enemy, 2.5, { dps: 0.4 });
  let dmg = 0;
  for (let i = 0; i < 55; i++) {
    const before = enemy.hp;
    tickStatuses(enemy, 0.05);
    dmg += before - enemy.hp;
  }
  assert.ok(Math.abs(dmg - 1.0) < 0.05, `burn total ${dmg}`);
  assert.equal(enemy.statuses.burn, null);
});

test("sun-lance scar deals its total damage over its duration", () => {
  const enemy = makeEnemy({ hp: 20, maxHp: 20 });
  applyScar(enemy, 3.0, 1.5);
  let total = 0;
  for (let i = 0; i < 31; i++) {
    const before = enemy.hp;
    tickStatuses(enemy, 0.05);
    total += before - enemy.hp;
  }
  assert.ok(Math.abs(total - 3.0) < 0.2, `scar total ${total}`);
  assert.equal(enemy.statuses.scar, null);
});

test("venom stacks cap and kill reports diedFromVenom", () => {
  const enemy = makeEnemy({ hp: 0.2, maxHp: 10 });
  applyVenom(enemy, 1, { duration: 3, maxStacks: 3 });
  applyVenom(enemy, 1, { duration: 3, maxStacks: 3 });
  applyVenom(enemy, 1, { duration: 3, maxStacks: 3 });
  applyVenom(enemy, 1, { duration: 3, maxStacks: 3 });
  assert.equal(enemy.statuses.venom.stacks, 3);
  assert.ok(hasVenom(enemy));
  let killed = false;
  for (let i = 0; i < 20 && !killed; i++) {
    const res = tickStatuses(enemy, 0.1);
    killed = res.died;
    if (res.dot > 0) assert.ok(Number.isFinite(res.dot), "venom DoT must be finite");
    if (res.diedFromVenom) assert.ok(res.died);
  }
  assert.ok(killed, "venom should kill a 0.2 HP enemy");
  assert.equal(enemy.alive, false);
});

test("brittle stacks cap at max and shatter clears them", () => {
  const enemy = makeEnemy();
  const opts = { maxStacks: 3, ampPerStack: 0.15, duration: 4 };
  assert.deepEqual(addBrittleStack(enemy, opts), { stacks: 1, shattered: false });
  addBrittleStack(enemy, opts);
  addBrittleStack(enemy, opts);
  assert.equal(enemy.statuses.brittle.stacks, 3);
  assert.ok(Math.abs(getBrittleAmp(enemy) - 0.45) < 1e-9);
  const res = addBrittleStack(enemy, opts);
  assert.equal(res.shattered, true);
  assert.equal(enemy.statuses.brittle, null);
  applyBrittle(enemy, 2, opts);
  clearBrittle(enemy);
  assert.equal(getBrittleAmp(enemy), 0);
});

test("exposed is consumed once by consumeExposedAmp", () => {
  const enemy = makeEnemy();
  applyExposed(enemy, { duration: 4, amp: 0.2 });
  assert.equal(consumeExposedAmp(enemy), 0.2);
  assert.equal(consumeExposedAmp(enemy), 0);
  applyExposed(enemy, { duration: 0.2, amp: 0.2 });
  tickStatuses(enemy, 0.3);
  assert.equal(enemy.statuses.exposed, null);
});

test("scorch + damp primers apply and expire", () => {
  const enemy = makeEnemy();
  applyScorch(enemy, 2);
  applyDamp(enemy, 2);
  assert.ok(isScorched(enemy));
  assert.ok(isDamp(enemy));
  tickStatuses(enemy, 1);
  assert.ok(isScorched(enemy));
  clearPrimers(enemy);
  assert.ok(!isScorched(enemy) && !isDamp(enemy));
});

// ------------------------------------------------------------------ RelicHooks
test("everyNth, rollCrit and pistol crit helpers", () => {
  assert.equal(everyNth(4, 4), true);
  assert.equal(everyNth(8, 4), true);
  assert.equal(everyNth(3, 4), false);
  assert.equal(everyNth(4, 0), false);
  assert.equal(PISTOL_CRIT_CHANCE, 0.2);
  assert.equal(rollCrit(() => 0.1, 0.2), true);
  assert.equal(rollCrit(() => 0.99, 0.2), false);
  assert.equal(pistolCritChance(), 0.2);
  assert.equal(pistolCritMultiplier(statsWith()), PISTOL_CRIT_BASE_MULT);
  const brass = statsWith(["hollow_point_brass", { critDamagePct: 0.35, piercePenaltyTiles: 1 }]);
  assert.equal(pistolCritMultiplier(brass), 1.85);
});

test("shotgunFalloffMult tapers with distance and choke extends range", () => {
  assert.equal(shotgunFalloffMult(100, null), 1);
  const far = shotgunFalloffMult(400, null);
  assert.ok(far < 1 && far >= 0.7, `far ${far}`);
  const choke = statsWith(["grave_iron_choke", { spreadRangePct: 0.25 }]);
  const fx = relicFx(choke, "grave_iron_choke");
  assert.ok(shotgunFalloffMult(250, fx) > shotgunFalloffMult(250, null));
  assert.equal(shotgunFalloffMult(170 * 1.25, fx), 1);
});

test("isOnBeat windows around beats", () => {
  assert.equal(isOnBeat(0), true);
  assert.equal(isOnBeat(0.05), true);
  assert.equal(isOnBeat(0.3), false);
  assert.equal(isOnBeat(0.55), true); // near next beat at 0.6
  assert.equal(isOnBeat(1.25, { period: 0.6, window: 0.1 }), true);
});

test("flashStunDuration halves for elites", () => {
  const fx = { flashStunDuration: 1.2 };
  assert.equal(flashStunDuration({ isElite: false }, fx), 1.2);
  assert.equal(flashStunDuration({ isElite: true }, fx), 0.6);
});

test("enemyGoldValue scales with HP and elite flag", () => {
  assert.equal(enemyGoldValue({ maxHp: 4 }), 60);
  assert.equal(enemyGoldValue({ maxHp: 4, isElite: true }), 120);
});

test("computeEnemyHit: brittle, exposed, venom barrel, yank amp", () => {
  const barrel = statsWith(["venom_etched_barrel", { venomSynergyAmpPct: 0.2 }]);
  const enemy = makeEnemy();
  applyBrittle(enemy, 2, { maxStacks: 3, ampPerStack: 0.15 });
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: barrel, source: "pistol" }) - 1.3) < 1e-9);
  applyExposed(enemy, { amp: 0.2 });
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: barrel, source: "pistol" }) - 1.56) < 1e-9);
  // Venom synergy only applies to pistol shots.
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: barrel, source: "shotgun" }) - 1.56) < 1e-9);
  applyVenom(enemy, 1);
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: barrel, source: "pistol" }) - 1.872) < 1e-9);
  // Yank amp only with tether_curse_hook socketed.
  enemy.yankAmpTimer = 2;
  const curse = statsWith(["tether_curse_hook", { yankAmpPct: 0.25, yankAmpDuration: 3 }]);
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: curse, source: "other" }) - 1.56 * 1.25) < 1e-9);
});

test("computeEnemyHit: mask breaker, pickaxe executioner, shatter cleaver", () => {
  const breaker = statsWith(["mask_breaker_choke", { effigyAmpPct: 0.6, maskShardDamagePct: 0.4 }]);
  const elite = makeEnemy({ isElite: true });
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: elite, stats: breaker, source: "other" }) - 1.6) < 1e-9);
  const plain = makeEnemy();
  assert.equal(computeEnemyHit({ base: 1, target: plain, stats: breaker, source: "other" }), 1);

  const picks = statsWith(
    ["executioners_pick", { executeThresholdHpPct: 0.3, executeAmpPct: 1 }],
    ["shatter_cleaver_pick", { brittleSlashAmpPct: 0.5 }],
  );
  const weak = makeEnemy({ hp: 2, maxHp: 10 });
  applyBrittle(weak, 1, { maxStacks: 3, ampPerStack: 0.15 });
  const expected = 1 * 1.15 * 1.5 * 2;
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: weak, stats: picks, source: "pickaxe" }) - expected) < 1e-9);
  // Shotgun shots are not boosted by pick relics.
  assert.ok(Math.abs(computeEnemyHit({ base: 1, target: weak, stats: picks, source: "shotgun" }) - 1.15) < 1e-9);
});

test("utility helpers: fmtDmg, pointBlank, findRoomAt, nearestEnemies, expressRunStacks, arcTargets", () => {
  assert.equal(fmtDmg(2), "2");
  assert.equal(fmtDmg(1.5), "1.5");
  assert.equal(fmtDmg(0.25), "0.25");
  assert.equal(pointBlank(100), true);
  assert.equal(pointBlank(111), false);
  const tomb = { rooms: [{ id: "r1", x: 0, y: 0, w: 100, h: 100 }] };
  assert.equal(findRoomAt(tomb, 50, 50)?.id, "r1");
  assert.equal(findRoomAt(tomb, 150, 50), null);
  const list = [
    { id: 1, alive: true, cx: 10, cy: 0 },
    { id: 2, alive: true, cx: 40, cy: 0 },
    { id: 3, alive: true, cx: 20, cy: 0 },
    { id: 4, alive: false, cx: 1, cy: 0 },
  ];
  const near = nearestEnemies(list, 0, 0, { count: 2, maxDist: 100 });
  assert.deepEqual(near.map((n) => n.enemy.id), [1, 3]);
  const excl = nearestEnemies(list, 0, 0, { count: 2, excludeIds: new Set([1]) });
  assert.deepEqual(excl.map((n) => n.enemy.id), [3, 2]);
  assert.equal(expressRunStacks(0), 0);
  assert.equal(expressRunStacks(5.1), 1);
  assert.equal(expressRunStacks(99), 3);
  assert.equal(arcTargets({ arcTargets: 2 }), 2);
  assert.equal(arcTargets(null), 2);
});

test("scepter/flare number helpers", () => {
  assert.ok(Math.abs(sunLanceScarTotal(2, { scarDamagePct: 0.6 }) - 1.2) < 1e-9);
  assert.ok(Math.abs(overchargeBoltDamage(2, { overchargeDamageMult: 1.5 }) - 3) < 1e-9);
  const f = frenzyFlareDamage({ flareDamagePct: 0.5, frenzyShockwavePct: 0.6 });
  assert.equal(f.inner, 1.5);
  assert.equal(f.outer, 0.6);
});

// ------------------------------------------------------------- Trap-Trigger Bolt
// Regression suite for the 2026-12-22 fix: the original Game.js jam check used
// a ±26px/±24px hitbox centered on the floor surface and ran AFTER the
// bullet's wall-collision step, so pistol shots (muzzle height = 26px above
// the floor) could never connect. These tests pin the reachable geometry.

function makePlate(overrides = {}) {
  return { id: "plate_0", x: 400, floorY: 640, triggerTimer: 0, animTime: 0, cooldownTimer: 0, ...overrides };
}
function makePad(kind = "arrow", overrides = {}) {
  return {
    id: "trap_0", kind, padX: 400, padY: 640, emitterX: 300, emitterY: 600,
    dir: 1, revealed: false, litTimer: 0, cooldownTimer: 0, fireFlashTimer: 0, playerOnPad: false, ...overrides,
  };
}

test("trap jam: horizontal shot at muzzle height (floorY-26) jams a curse plate", () => {
  // The exact case that was broken: a flat pistol shot flies 26px above the
  // floor; the old |p.y - floorY| <= 26 window sat exactly on that boundary.
  const plate = makePlate();
  const r = tryJamTrigger({ x: 390, y: 640 - 26, radius: 3, cursePlates: [plate], arrowTraps: [] });
  assert.equal(r.jammed, true);
  assert.equal(r.target, plate);
  assert.equal(r.kind, "plate");
});

test("trap jam: muzzle-height shot jams arrow AND wave pads (old ±24px could not)", () => {
  for (const kind of ["arrow", "wave"]) {
    const pad = makePad(kind);
    const r = tryJamTrigger({ x: 410, y: 640 - 26, radius: 3, cursePlates: [], arrowTraps: [pad] });
    assert.equal(r.jammed, true, `${kind} pad`);
    assert.equal(r.target, pad);
    assert.equal(r.kind, kind);
  }
});

test("trap jam: shot dropping into the recessed pad tile still jams (pre-wall-check case)", () => {
  // A bullet one substep inside the floor tile must still count — Game.js now
  // runs the jam check BEFORE hitWall deletes the bullet.
  const pad = makePad("wave");
  const r = tryJamTrigger({ x: 400, y: 640 + 8, radius: 3, cursePlates: [], arrowTraps: [pad] });
  assert.equal(r.jammed, true);
  assert.ok(8 <= TRAP_JAM_SINK_PX);
});

test("trap jam: shots too high or too far away do not jam", () => {
  const plate = makePlate();
  const pad = makePad();
  assert.equal(tryJamTrigger({ x: 400, y: 640 - 60, radius: 3, cursePlates: [plate], arrowTraps: [] }).jammed, false);
  assert.equal(tryJamTrigger({ x: 400 + 60, y: 640 - 26, radius: 3, cursePlates: [plate], arrowTraps: [] }).jammed, false);
  assert.equal(tryJamTrigger({ x: 400, y: 640 + TRAP_JAM_SINK_PX + 4, radius: 3, cursePlates: [], arrowTraps: [pad] }).jammed, false);
});

test("trap jam: ICD is per-plate — a jammed plate is skipped, other plates still jam", () => {
  const jammed = makePlate({ id: "plate_a", x: 400, jamIcdTimer: 5 });
  const fresh = makePlate({ id: "plate_b", x: 500 });
  // Shot over the jammed plate: skipped...
  assert.equal(tryJamTrigger({ x: 400, y: 640 - 26, radius: 3, cursePlates: [jammed], arrowTraps: [] }).jammed, false);
  // ...but the same shot line over a fresh plate 100px away still jams it.
  const r = tryJamTrigger({ x: 500, y: 640 - 26, radius: 3, cursePlates: [jammed, fresh], arrowTraps: [] });
  assert.equal(r.jammed, true);
  assert.equal(r.target, fresh);
  // Once the ICD expires the first plate is jamable again.
  jammed.jamIcdTimer = 0;
  assert.equal(tryJamTrigger({ x: 400, y: 640 - 26, radius: 3, cursePlates: [jammed], arrowTraps: [] }).jammed, true);
});

test("trap jam: full flight simulation (980 px/s, 2 substeps) jams a pad 200px away", () => {
  // Mirrors Game._updateTomb's projectile stepping: 2 substeps per 1/60s
  // frame, jam check runs at every substep position. A flat shot from the
  // left at muzzle height must connect with a pad 200px down the corridor.
  const pad = makePad("arrow", { padX: 500 });
  const speed = 980;
  const dt = 1 / 60;
  const steps = 2;
  let x = 300 - 18; // muzzle spawns 18px in front of the shooter
  const y = 640 - 26;
  let jammed = false;
  for (let f = 0; f < 60 && !jammed; f++) {
    for (let s = 0; s < steps && !jammed; s++) {
      x += speed * (dt / steps);
      const r = tryJamTrigger({ x, y, radius: 3, cursePlates: [], arrowTraps: [pad] });
      if (r.jammed) jammed = true;
    }
  }
  assert.equal(jammed, true, `bullet ended at x=${x}`);
});

// -------------------------------------------------------------------- DiveTimer
test("DiveTimer.slowEscalation slows elapsed time while active", () => {
  const timer = new DiveTimer();
  timer.start({}, { baseSeconds: 100 });
  timer.update(1);
  const normal = timer.elapsed;

  const slow = new DiveTimer();
  slow.start({}, { baseSeconds: 100 });
  slow.update(1);
  slow.slowEscalation(0.5, 2);
  slow.update(1);
  assert.ok(Math.abs(slow.elapsed - (normal + 0.5)) < 1e-9, `elapsed ${slow.elapsed}`);
  // After the slow expires, full speed returns: 0.5s at half + 1.0s normal.
  slow.update(1.5);
  assert.ok(Math.abs(slow.elapsed - (normal + 0.25 + 1.0)) < 1e-9, `elapsed ${slow.elapsed}`);
});

// ------------------------------------------------------------------ PlayerStats
test("PlayerStats.compute exposes activeRelics, hasRelic, relicFx without maxStacks collision", () => {
  const stats = statsWith(
    ["overclocked_chamber", { stackedFireRatePct: 0.04, maxStacks: 6, decaySeconds: 3 }],
    ["express_runner_boots", { stackedMoveSpeedPct: 0.1, maxStacks: 3, stackInterval: 5 }],
    ["grate_quencher_coil", { fireDamageReductionPct: 0.3, grateDormantBonus: 2 }],
    ["sun_lance_focusing_crystal", { sunLanceEveryShots: 4, scarDamagePct: 0.6, scarDuration: 1.5 }],
  );
  assert.equal(hasRelic(stats, "sun_lance_focusing_crystal"), true);
  assert.equal(hasRelic(stats, "dragon_breath_wadding"), false);
  assert.equal(stats.relicFx("overclocked_chamber").maxStacks, 6);
  assert.equal(stats.relicFx("express_runner_boots").maxStacks, 3);
  assert.equal(stats.flameDormantBonus, 2);
  assert.equal(relicFx(stats, "nope"), null);
});

test("every Batch-1 effect key is registered in IMPLEMENTED_EFFECT_KEYS", () => {
  const data = JSON.parse(readFileSync(new URL("../src/data/relics_batch1.json", import.meta.url), "utf8"));
  const relics = data.relics || data;
  assert.equal(relics.length, 52);
  for (const r of relics) {
    for (const key of Object.keys(r.effect || {})) {
      assert.ok(IMPLEMENTED_EFFECT_KEYS.has(key), `${r.id}: ${key} missing from IMPLEMENTED_EFFECT_KEYS`);
    }
  }
});

test("Batch-2 roster is structurally valid (art refs, rarities, keys, no id clashes)", () => {
  // The Batch-2 hook session landed 2026-12-22, so effect keys are now checked
  // against IMPLEMENTED_EFFECT_KEYS just like Batch 1.
  const b2 = JSON.parse(readFileSync(new URL("../src/data/relics_batch2.json", import.meta.url), "utf8"));
  const b1 = JSON.parse(readFileSync(new URL("../src/data/relics_batch1.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(readFileSync(new URL("../src/data/relic_sheets_manifest.json", import.meta.url), "utf8"));
  const relics = b2.relics || [];
  assert.equal(relics.length, 44);
  const rarities = new Set(["common", "gilded", "royal", "mythic", "cursed"]);
  const bounds = new Set(["scepter", "shotgun", "pistol", "flare", "grapple", "boots", "vest", "pickaxe", "universal"]);
  const b1Ids = new Set((b1.relics || []).map((r) => r.id));
  const seen = new Set();
  for (const r of relics) {
    assert.ok(!b1Ids.has(r.id), `${r.id} clashes with a Batch-1 id`);
    assert.ok(!seen.has(r.id), `${r.id} duplicated within Batch 2`);
    seen.add(r.id);
    assert.ok(rarities.has(r.rarity), `${r.id}: bad rarity ${r.rarity}`);
    assert.ok(bounds.has(r.boundItem), `${r.id}: bad boundItem ${r.boundItem}`);
    for (const key of Object.keys(r.effect || {})) {
      assert.ok(IMPLEMENTED_EFFECT_KEYS.has(key), `${r.id}: ${key} missing from IMPLEMENTED_EFFECT_KEYS`);
    }
    const iconSheet = manifest.sheets[r.icon?.sheet];
    assert.ok(iconSheet && iconSheet.kind === "icon", `${r.id}: bad icon sheet ${r.icon?.sheet}`);
    assert.ok(r.icon.cell >= 0 && r.icon.cell < iconSheet.cols * iconSheet.rows, `${r.id}: icon cell out of range`);
    if (r.vfx) {
      const vfxSheet = manifest.sheets[r.vfx.sheet];
      assert.ok(vfxSheet && vfxSheet.kind === "vfx", `${r.id}: bad vfx sheet ${r.vfx.sheet}`);
      assert.ok(r.vfx.row >= 0 && r.vfx.row < vfxSheet.rows, `${r.id}: vfx row out of range`);
    }
    if (r.builtInCurse) {
      assert.ok(r.curseName && r.curseEffect, `${r.id}: builtInCurse missing curseName/curseEffect`);
    }
  }
});

// ------------------------------------------------ Grapple tether-latch regression
// pitch_dipped_grapple / plague_tether_reel / tether_curse_hook were DEAD because
// Game.js hardcoded hitEnemies:false, so onLatchEnemy (and thus every tether
// effect) could never fire. These lock in both sides of the gate.

test("grapple hook latches an enemy mid-flight when tether relics enable hitEnemies", () => {
  const enemy = makeEnemy({ cx: 150, cy: 0, x: 140, y: 10 });
  let latched = null;
  const hook = new GrappleHook(0, 0, 1, 0, 400, {
    hitEnemies: true,
    enemies: [enemy],
    onLatchEnemy: (e) => {
      latched = e;
    },
  });
  const tileMap = { raycastSolid: () => null };
  const player = { cx: 0, cy: 0 };
  for (let i = 0; i < 30 && !hook.dead; i++) {
    hook.update(1 / 60, tileMap, player, [], () => {}, () => {});
  }
  assert.equal(latched, enemy, "onLatchEnemy must fire when an enemy blocks the flight path");
  assert.ok(hook.dead, "hook ends on enemy latch");
});

test("vanilla grapple (hitEnemies:false) flies past enemies and only latches tiles", () => {
  const enemy = makeEnemy({ cx: 150, cy: 0, x: 140, y: 10 });
  let latched = null;
  let tileLatched = false;
  const hook = new GrappleHook(0, 0, 1, 0, 400, {
    hitEnemies: false,
    enemies: [enemy],
    onLatchEnemy: (e) => {
      latched = e;
    },
  });
  const wallX = 300;
  const tileMap = {
    raycastSolid: (_x, _y, nx, ny) => (nx >= wallX ? { x: wallX, y: ny } : null),
  };
  const player = { cx: 0, cy: 0 };
  for (let i = 0; i < 60 && !hook.dead; i++) {
    hook.update(1 / 60, tileMap, player, [], () => {
      tileLatched = true;
    }, () => {});
  }
  assert.equal(latched, null, "enemy latch must stay off for vanilla grappling");
  assert.ok(tileLatched && hook.dead, "hook latches the wall tile instead");
});

// ==================== Batch-2 event drop-pool regression (2026-12-22) ====================
// Before the fix, getBatch1Pool() returned only the 52 Batch-1 defs, so event
// rooms / hard events / tide vaults / gauntlets / speed brackets could NEVER
// drop a Batch-2 relic. Every roll path must draw the merged 96-def roster.

test("event relic pool merges Batch-1 + Batch-2 (96 unique defs)", () => {
  const inv = makeTestInventory();
  const pool = inv.getEventRelicPool();
  assert.equal(pool.length, 96, "pool must hold both batches");
  assert.equal(
    new Set(pool.map((r) => r.id)).size,
    96,
    "pool ids must be unique",
  );
});

test("rollBatch1Loot can actually roll Batch-2 relics", () => {
  const inv = makeTestInventory();
  const batch2Ids = new Set(relicsBatch2Defs.relics.map((r) => r.id));
  const rng = makeLcg(987654321);
  let sawBatch2 = false;
  for (let i = 0; i < 300 && !sawBatch2; i++) {
    const relic = inv.rollBatch1Loot("outer_sand", { rng });
    if (batch2Ids.has(relic.defId)) sawBatch2 = true;
  }
  assert.ok(
    sawBatch2,
    "300 event-room rolls must include at least one Batch-2 def",
  );
});

test("rollHardEventLoot includes Batch-2 defs at the Gilded floor", () => {
  const inv = makeTestInventory();
  const batch2Ids = new Set(relicsBatch2Defs.relics.map((r) => r.id));
  const rng = makeLcg(24680);
  let sawBatch2 = false;
  for (let i = 0; i < 200 && !sawBatch2; i++) {
    const relic = inv.rollHardEventLoot("outer_sand", rng);
    if (batch2Ids.has(relic.defId)) sawBatch2 = true;
  }
  assert.ok(
    sawBatch2,
    "hard-event rolls (Gilded+ floor) must include Batch-2 defs",
  );
});

test("swift speed-bracket bonus rolls from the merged non-cursed pool", () => {
  const inv = makeTestInventory();
  const batch2Ids = new Set(relicsBatch2Defs.relics.map((r) => r.id));
  const rng = makeLcg(13579);
  let sawBatch2 = false;
  for (let i = 0; i < 200 && !sawBatch2; i++) {
    const res = inv.rollSpeedBracketBonus("outer_sand", 10, rng);
    assert.equal(res.bracket, "swift");
    assert.ok(res.relic, "swift bracket always grants a relic");
    assert.notEqual(res.relic.rarity, "cursed", "swift bonus is never cursed");
    if (batch2Ids.has(res.relic.defId)) sawBatch2 = true;
  }
  assert.ok(
    sawBatch2,
    "swift-bracket rolls must include Batch-2 defs",
  );
});

test("fast speed-bracket bonus grants a clean revealed event-drop instance", () => {
  const inv = makeTestInventory();
  const rng = makeLcg(86421);
  const res = inv.rollSpeedBracketBonus("outer_sand", 90, rng); // 75 < 90 <= 110 → fast
  assert.equal(res.bracket, "fast");
  assert.ok(res.relic);
  assert.equal(res.relic.state, "revealed");
  assert.equal(res.relic.source, "batch1", "marker covers both batches");
  assert.equal(res.relic.cleanProgress, 1);
});

test("shop stock includes Batch-2 and can sell one", () => {
  const inv = makeTestInventory();
  const batch2Ids = new Set(relicsBatch2Defs.relics.map((r) => r.id));
  const shop = inv.getShopRelicDefs();
  assert.ok(
    shop.some((r) => batch2Ids.has(r.id)),
    "Antiquities Buyer must stock Batch-2 defs",
  );
  assert.equal(shop.length, 86, "96 defs minus 10 built-in curses");
  // The shelf is limited stock (one relic per gear piece), so restock until a
  // Batch-2 def lands on it, then buy that shelf entry.
  let stocked2 = inv.shopStock.find((r) => batch2Ids.has(r.id));
  for (let i = 0; i < 50 && !stocked2; i++) {
    inv.restockShop();
    stocked2 = inv.shopStock.find((r) => batch2Ids.has(r.id));
  }
  assert.ok(stocked2, "Batch-2 defs must reach the shelf on restock");
  const before = inv.shopStock.length;
  const res = inv.buyShopRelic(stocked2.id, { spend: () => true });
  assert.ok(res.ok, "Batch-2 relic must be purchasable");
  assert.equal(inv.revealedVault.at(-1).defId, stocked2.id);
  assert.equal(inv.shopStock.length, before - 1, "sold relic leaves the shelf");
});

// ==================== Batch-2 hook behavior tests (2026-12-22) ====================
// The Batch-2 combat/economy hooks landed alongside these tests. They lock in
// the pure-logic halves (StatusEffects DoTs, computeEnemyHit amps, helper
// math, shop discounts) so future refactors can't silently unwind the wiring.

test("Batch-2: bleed ticks DoT to total then expires", () => {
  const enemy = makeEnemy();
  applyBleed(enemy, 2.0, 2); // 2 damage over 2s (0.5s tick)
  let dmg = 0;
  for (let i = 0; i < 45; i++) {
    const before = enemy.hp;
    tickStatuses(enemy, 0.05);
    dmg += before - enemy.hp;
  }
  assert.ok(Math.abs(dmg - 2.0) < 0.1, `bleed total ${dmg}`);
  assert.equal(enemy.statuses.bleed, null);
});

test("Batch-2: shock stacks cap, expire, and amp scepter hits per stack", () => {
  const enemy = makeEnemy();
  const opts = { duration: 4, maxStacks: 3 };
  assert.equal(applyShockStack(enemy, opts).stacks, 1);
  applyShockStack(enemy, opts);
  applyShockStack(enemy, opts);
  assert.equal(getShockStacks(enemy), 3);
  applyShockStack(enemy, opts); // over cap — stays at 3
  assert.equal(getShockStacks(enemy), 3);
  tickStatuses(enemy, 4.1);
  assert.equal(enemy.statuses.shock, null);

  // Amber-Coil Cartridge: +10% scepter damage per Shock stack, shotgun unaffected.
  const coil = statsWith(["amber_coil_cartridge", { shockScepterAmpPct: 0.1 }]);
  applyShockStack(enemy, opts); // 1 stack
  assert.ok(
    Math.abs(computeEnemyHit({ base: 1, target: enemy, stats: coil, source: "scepter" }) - 1.1) < 1e-9,
  );
  assert.equal(computeEnemyHit({ base: 1, target: enemy, stats: coil, source: "shotgun" }), 1);
});

test("computeEnemyHit: Batch-2 amps (abyss lens, silt plug, tether vault, pylon/greed retarget)", () => {
  // Abyss-Lens Scepter: +45% scepter damage, other sources untouched.
  const lens = statsWith(["abyss_lens_scepter", { abyssScepterAmpPct: 0.45, diveEscalationPct: 0.1 }]);
  assert.ok(
    Math.abs(computeEnemyHit({ base: 1, target: makeEnemy(), stats: lens, source: "scepter" }) - 1.45) < 1e-9,
  );
  assert.equal(computeEnemyHit({ base: 1, target: makeEnemy(), stats: lens, source: "pistol" }), 1);

  // Silt-Plug Barrel: +15% shotgun damage only against CC'd enemies.
  const plug = statsWith(["silt_plug_barrel", { ccSynergyShotgunAmpPct: 0.15 }]);
  assert.equal(computeEnemyHit({ base: 1, target: makeEnemy(), stats: plug, source: "shotgun" }), 1);
  const cc = makeEnemy({ slowTimer: 1 });
  assert.ok(
    Math.abs(computeEnemyHit({ base: 1, target: cc, stats: plug, source: "shotgun" }) - 1.15) < 1e-9,
  );

  // Tether-Vault Stock: +30% shotgun damage only against tethered enemies.
  const vault = statsWith(["tether_vault_stock", { tetherShotgunAmpPct: 0.3 }]);
  const tethered = makeEnemy({ tetheredTimer: 0.2 });
  assert.ok(
    Math.abs(computeEnemyHit({ base: 1, target: tethered, stats: vault, source: "shotgun" }) - 1.3) < 1e-9,
  );
  assert.equal(computeEnemyHit({ base: 1, target: makeEnemy(), stats: vault, source: "shotgun" }), 1);

  // Pylon-Breaker & Greed-Edged were retargeted to elites (the tomb's
  // "shield-bearers" / "Gold-carrying" enemies — no shield/gold-carrier system exists).
  const picks = statsWith(
    ["pylon_breaker_pick", { pylonShieldAmpPct: 0.75 }],
    ["greed_edged_pick", { goldCarrierPickAmpPct: 0.8, greedBonusGold: 5 }],
  );
  const elite = makeEnemy({ isElite: true });
  const plain = makeEnemy();
  const expectedElite = 1 * 1.75 * 1.8;
  assert.ok(
    Math.abs(computeEnemyHit({ base: 1, target: elite, stats: picks, source: "pickaxe" }) - expectedElite) < 1e-9,
  );
  assert.equal(computeEnemyHit({ base: 1, target: plain, stats: picks, source: "pickaxe" }), 1);
});

test("Batch-2 helpers: isEnemyCCd, addKickbackMomentum, perfectReloadSecondsSinceShot, bargainDiscount", () => {
  assert.equal(isEnemyCCd(makeEnemy()), false);
  assert.equal(isEnemyCCd(null), false);
  assert.equal(isEnemyCCd({ slowTimer: 0.5 }), true);
  assert.equal(isEnemyCCd({ stunTimer: 0.5 }), true);
  assert.equal(isEnemyCCd({ tetheredTimer: 0.2 }), true);

  const kick = { kickbackMomentumPerShot: 0.08, kickbackMomentumCap: 0.24 };
  assert.equal(addKickbackMomentum(0, kick), 0.08);
  assert.equal(addKickbackMomentum(0.08, kick), 0.16);
  assert.equal(addKickbackMomentum(0.16, kick), 0.24);
  assert.equal(addKickbackMomentum(0.24, kick), 0.24, "kickback momentum caps");
  assert.equal(addKickbackMomentum(0.5, null), 0.5);

  assert.equal(perfectReloadSecondsSinceShot(0.2, { perfectWindow: 0.3 }), true);
  assert.equal(perfectReloadSecondsSinceShot(0.4, { perfectWindow: 0.3 }), false);
  assert.equal(perfectReloadSecondsSinceShot(0.1, null), false);

  const bargain = { bargainPerSpend: 0.02, bargainCap: 0.1 };
  assert.equal(bargainDiscount(0, bargain), 0);
  assert.ok(Math.abs(bargainDiscount(25, bargain) - 0.04) < 1e-9, "2 steps of 10g");
  assert.equal(bargainDiscount(100, bargain), 0.1, "cap at 10%");
  assert.equal(bargainDiscount(500, bargain), 0.1);
  assert.equal(bargainDiscount(50, null), 0);
});

test("chain_zip_reel reel speed folds into the grappleSpeed aggregation", () => {
  assert.equal(statsWith().grappleSpeed, 780);
  const reel = statsWith(["chain_zip_reel", { reelSpeedPct: 0.5, swingPullInPct: 0.25 }]);
  assert.equal(reel.grappleSpeed, Math.round(780 * 1.5));
});

test("Batch-2 shop economy: haggle counter, discount math, shopBought flag", () => {
  const eco = new Economy(100);
  eco.spend(30);
  assert.equal(eco.gold, 70);
  assert.equal(eco.bargainGoldSpent, 30, "spending feeds the haggle counter");
  eco.earn(50);
  assert.equal(eco.bargainGoldSpent, 30, "earning gold does not touch haggle progress");

  const inv = makeTestInventory();
  const def = inv.getShopRelicDefs()[0];
  const base = inv.getShopRelicCost(def);
  const discounted = inv.getShopRelicCost(def, 0.1);
  assert.ok(discounted < base, "10% discount must lower the price");
  assert.ok(discounted >= 5, "price floor holds");
  // Discounts clamp at 50% — deeper ratios behave identically.
  assert.equal(inv.getShopRelicCost(def, 0.9), inv.getShopRelicCost(def, 0.5));

  const richEco = new Economy(100000);
  // buyShopRelic only sells what's on the current shelf — buy a shelf entry.
  const res = inv.buyShopRelic(inv.shopStock[0].id, richEco, 0.1);
  assert.ok(res.ok, "discounted purchase succeeds");
  assert.equal(res.relic.shopBought, true, "shop-bought relics skip the cleaning station");
});

// ==================== Treasure (jewelry) rework tests (2026-12-22) ====================
// Jewelry drops: flat 40% of every roll, unclean by default (the extraction
// speed-bracket bonus is the ONLY clean-&-revealed source), auto-reveal on
// cleaning completion, never socketable, never shop-stocked, sell-only.

test("treasure roster is structurally valid (23 jewelry defs, no effect/slots/binding)", () => {
  const treasures = relicsTreasureDefs.relics || [];
  assert.equal(treasures.length, 23);
  const rarities = new Set(["common", "gilded", "royal", "mythic"]);
  const effectIds = new Set([
    ...relicsBatch1Defs.relics.map((r) => r.id),
    ...relicsBatch2Defs.relics.map((r) => r.id),
  ]);
  const seen = new Set();
  for (const r of treasures) {
    assert.ok(!seen.has(r.id), `${r.id} duplicated within treasure roster`);
    seen.add(r.id);
    assert.ok(!effectIds.has(r.id), `${r.id} clashes with an effect roster id`);
    assert.equal(r.treasure, true, `${r.id}: missing treasure flag`);
    assert.equal(r.effect, undefined, `${r.id}: treasure must not carry an effect`);
    assert.equal(r.boundItem, undefined, `${r.id}: treasure must not bind`);
    assert.equal(r.slots, undefined, `${r.id}: treasure must not define slots`);
    assert.equal(r.cleanTime, "quick", `${r.id}: treasure cleans fast`);
    assert.ok(rarities.has(r.rarity), `${r.id}: bad rarity ${r.rarity}`);
    assert.ok(r.baseGold > 0, `${r.id}: baseGold must be positive`);
    assert.equal(r.icon, undefined, `${r.id}: treasure uses generic silhouettes (no sheet)`);
  }
});

test("flat 40% treasure chance applies across drop stages", () => {
  assert.equal(TREASURE_DROP_CHANCE, 0.4);
  const inv = makeTestInventory();
  const treasureIds = new Set(relicsTreasureDefs.relics.map((r) => r.id));
  for (const [name, roll] of [
    ["rollRandomLoot (floor pickups)", (rng) => inv.rollRandomLoot("outer_sand", { rng })],
    ["rollBatch1Loot (event rooms)", (rng) => inv.rollBatch1Loot("outer_sand", { rng })],
  ]) {
    const rng = makeLcg(0x7ea5e0);
    let treasureCount = 0;
    const rolls = 2000;
    for (let i = 0; i < rolls; i++) {
      if (treasureIds.has(roll(rng).defId)) treasureCount++;
    }
    const share = treasureCount / rolls;
    assert.ok(
      Math.abs(share - TREASURE_DROP_CHANCE) < 0.04,
      `${name}: treasure share ${share.toFixed(3)} should sit near ${TREASURE_DROP_CHANCE}`,
    );
  }
});

test("treasure never rolls from a forced-cursed plinth", () => {
  const inv = makeTestInventory();
  const treasureIds = new Set(relicsTreasureDefs.relics.map((r) => r.id));
  const rng = makeLcg(0xc15eed);
  for (let i = 0; i < 100; i++) {
    const relic = inv.rollRandomLoot("outer_sand", { forceCursed: true, rng });
    assert.equal(relic.rarity, "cursed");
    assert.ok(!treasureIds.has(relic.defId), `${relic.defId} must not be treasure`);
    assert.equal(relic.treasure, false);
  }
});

test("all non-bracket drops arrive unclean (dirty), bracket bonus stays clean", () => {
  const inv = makeTestInventory();
  const rng = makeLcg(97531);
  const floor = inv.rollRandomLoot("outer_sand", { rng });
  assert.equal(floor.state, "dirty");
  assert.equal(floor.treasure !== undefined, true, "instances must stamp the treasure flag");

  const event = inv.rollBatch1Loot("outer_sand", { rng });
  assert.equal(event.state, "dirty");

  // The fast extraction bonus is still the ONE clean & revealed source.
  const fast = inv.rollSpeedBracketBonus("outer_sand", 90, makeLcg(0x9a8b7c));
  assert.equal(fast.bracket, "fast");
  assert.equal(fast.relic.state, "revealed");
  assert.equal(fast.relic.source, "batch1");
});

test("cleaning auto-reveals treasure straight into the revealed vault", () => {
  const inv = makeTestInventory();
  const treasureDef = relicsTreasureDefs.relics[0];
  const relic = inv.createRelicInstance(treasureDef, inv.getLevelDef("outer_sand"));
  assert.equal(relic.state, "dirty");
  assert.equal(relic.treasure, true);
  assert.equal(relic.cleanSeconds, 6, "quick clean duration (new in the treasure rework)");

  inv.dirtyVault.push(relic);
  inv.startCleaningBatch();
  const res = inv.advanceCleaningBatch(10); // long past the 6s quick clean
  assert.equal(res.completed, true);
  assert.equal(res.relic.state, "revealed");
  assert.equal(res.relic.cleanProgress, 1);
  assert.ok(inv.revealedVault.includes(res.relic), "jewelry banks straight to the revealed vault");
  assert.equal(inv.cleanedReady.length, 0, "treasure skips the Identifier Desk");
  assert.ok(inv.discoveredRelics.has(treasureDef.id));

  // Non-treasure cleaning is unchanged: cleaned -> unknown -> Identifier Desk.
  const plainDef = relicsBatch1Defs.relics[0];
  const plain = inv.createRelicInstance(plainDef, inv.getLevelDef("outer_sand"));
  inv.dirtyVault.push(plain);
  inv.startCleaningBatch();
  const res2 = inv.advanceCleaningBatch(20); // past the 14s "fast" clean
  assert.equal(res2.completed, true);
  assert.equal(res2.relic.state, "unknown");
  assert.ok(inv.cleanedReady.includes(res2.relic));
  assert.ok(!inv.revealedVault.includes(plain));
});

test("treasure is sell-only: isGoldOnlyRelic true, socketEnchantment rejects it", () => {
  const inv = makeTestInventory();
  const relic = inv.createRelicInstance(relicsTreasureDefs.relics[0], inv.getLevelDef("outer_sand"));
  assert.equal(inv.isGoldOnlyRelic(relic), true);

  relic.state = "revealed";
  inv.revealedVault.push(relic);
  const res = inv.socketEnchantment("scepter", relic.uid);
  assert.equal(res.ok, false);
  assert.equal(res.reason, "treasure");
  assert.ok(inv.revealedVault.includes(relic), "rejected treasure stays in the vault");
  assert.equal(inv.getSocketedCount(), 0);
});

test("shop never stocks treasure; getRelicDef still resolves treasure ids", () => {
  const inv = makeTestInventory();
  const treasureIds = new Set(relicsTreasureDefs.relics.map((r) => r.id));
  const shopDefs = inv.getShopRelicDefs();
  assert.equal(
    shopDefs.some((r) => treasureIds.has(r.id)),
    false,
    "Antiquities Buyer catalog must exclude jewelry",
  );
  // Shelf restock loop: jewelry must never land on the shelf.
  for (let i = 0; i < 60; i++) {
    inv.restockShop();
    for (const r of inv.shopStock) {
      assert.ok(!treasureIds.has(r.id), `shelf stocked treasure ${r.id}`);
    }
  }
  // Def lookup still works for both rosters (cleaning/UI rely on it).
  const tDef = relicsTreasureDefs.relics[0];
  assert.equal(inv.getRelicDef(tDef.id)?.treasure, true);
  assert.ok(inv.getRelicDef(relicsBatch1Defs.relics[0].id));
  assert.ok(inv.getTreasurePool().length === 23);
});

test("treasure sells for more gold than same-tier effect relics (base value)", () => {
  // The design contract: jewelry is priced ~1.3-1.5x its tier so selling
  // treasure beats hoarding it. Check every treasure def out-values the
  // median same-rarity effect def at pristine condition (x1 mult).
  const effect = [...relicsBatch1Defs.relics, ...relicsBatch2Defs.relics];
  for (const t of relicsTreasureDefs.relics) {
    const sameTier = effect.filter((r) => r.rarity === t.rarity && !r.builtInCurse);
    assert.ok(sameTier.length > 0, `no effect relics in tier ${t.rarity}`);
    const avg = sameTier.reduce((s, r) => s + r.baseGold, 0) / sameTier.length;
    assert.ok(
      t.baseGold > avg,
      `${t.id} (${t.baseGold}g) must out-value its tier average (${Math.round(avg)}g)`,
    );
  }
});

console.log(`relic tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

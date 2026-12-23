import { TombGenerator } from "../src/world/TombGenerator.js";
import { ENEMY_DEFS } from "../src/entities/Scarab.js";
import { TILE, TILES } from "../src/world/Constants.js";
import { readFileSync } from "node:fs";

const levels = JSON.parse(readFileSync(new URL("../src/data/levels.json", import.meta.url), "utf8"));
const cfg5 = levels.levels.find((l) => l.index === 5).tileConfig;

const STAGE5_KINDS = new Set([
  "weld_skitter",
  "optic_orb",
  "aegis_automaton",
  "grav_mine",
  "rail_cutter",
  "blink_sentinel",
  "pulse_pylon",
  // Stat-scaled recurrence of the Stage 3 gauntlet lurker — the Treasure
  // Gauntlet carryover event only, never in regular Stage 5 combat.
  "phase_bastet_dancer",
]);

let failures = 0;
for (let i = 0; i < 12; i++) {
  const seed = 2000 + i * 7919;
  const tomb = TombGenerator.generate({ seed, level: 5, upgradeTierCount: i % 3, tileConfig: cfg5 });
  const gatekeepers = (tomb.laserSweeps || []).filter((l) => l.gatekeeper);
  // maxLaserSweeps caps AMBIENT sweeps only — gatekeeper beams that guard
  // descent shafts are deliberately outside that budget.
  const lasers = (tomb.laserSweeps?.length ?? 0) - gatekeepers.length;
  const vents = tomb.gravVents?.length ?? 0;
  const spikes = tomb.ceilingSpikes?.length ?? 0;
  const starGate = tomb.starGate ? 1 : 0;
  const arrowTraps = tomb.arrowTraps?.length ?? 0;
  const plates = tomb.cursePlates?.length ?? 0;
  const masks = tomb.weepingMasks?.length ?? 0;
  const s5props = (tomb.props || []).filter((p) => p.key.startsWith("prop_s5_")).length;
  const foreignProps = (tomb.props || []).filter((p) => !p.key.startsWith("prop_s5_"));
  const ceilingProps = (tomb.props || []).filter(
    (p) => p.key.startsWith("prop_s5_") && p.anchor === "top",
  ).length;
  const rooms = tomb.rooms.length;
  const kinds = new Set(tomb.scarabSpawns.map((s) => s.kind));
  const foreignSpawns = [...kinds].filter((k) => !STAGE5_KINDS.has(k) && k !== "scarab");
  const flyerSpawns = tomb.scarabSpawns.filter(
    (s) => s.kind === "optic_orb" || s.kind === "rail_cutter",
  ).length;
  const events = {
    puzzle: tomb.puzzleRooms?.length ?? 0,
    locked: tomb.lockedTombs?.length ?? 0,
    gauntlet: tomb.plinthGauntlets?.length ?? 0,
  };
  const corridors = tomb.rooms.filter((r) => r.type === "CORRIDOR");
  const pads = tomb.speedPlatforms || [];
  console.log(
    `seed ${seed}: rooms=${rooms} lasers=${lasers} gatekeepers=${gatekeepers.length} pads=${pads.length} corridors=${corridors.length} vents=${vents} spikes=${spikes} starGate=${starGate} arrowTraps=${arrowTraps} plates=${plates} masks=${masks} s5props=${s5props} ceilingProps=${ceilingProps} flyerSpawns=${flyerSpawns} events=${JSON.stringify(events)}`,
  );
  if (arrowTraps !== 0 || plates !== 0 || masks !== 0) {
    failures++;
    console.error("  !! Earlier-stage hazards leaked into Level 5");
  }
  if (foreignProps.length > 0) {
    failures++;
    console.error(
      `  !! Foreign props in Level 5: ${[...new Set(foreignProps.map((p) => p.key))].join(", ")}`,
    );
  }
  if (foreignSpawns.length > 0) {
    failures++;
    console.error(`  !! Foreign enemy kinds in Level 5: ${foreignSpawns.join(", ")}`);
  }
  if (lasers > (cfg5.maxLaserSweeps ?? 6) || vents > (cfg5.maxGravVents ?? 12)) {
    failures++;
    console.error("  !! Stage 5 ambient hazard caps exceeded");
  }
  if (lasers + vents === 0) {
    failures++;
    console.error("  !! No Stage 5 hazards placed");
  }
  // Every vent run must be paired with an overhead threat (spike strip
  // overlapping the run, or a pairedVent flyer above it) — the launch
  // mechanic has no teeth without them.
  const runs = [];
  for (const v of tomb.gravVents || []) {
    const vtx = Math.round(v.x / 32 - 0.5);
    const prev = runs.find(
      (run) => run.floorY === v.floorY && Math.abs(run.txEnd + 1 - vtx) <= 1,
    );
    if (prev) prev.txEnd = vtx;
    else runs.push({ floorY: v.floorY, tx0: vtx, txEnd: vtx });
  }
  const pairedFloaters = (tomb.scarabSpawns || []).filter((s) => s.pairedVent);
  let unpairedRuns = 0;
  for (const run of runs) {
    const rx0 = run.tx0 * 32;
    const rx1 = (run.txEnd + 1) * 32;
    const spikeHit = (tomb.ceilingSpikes || []).some(
      (sp) => sp.x0 < rx1 && sp.x1 > rx0 && Math.abs(sp.y - run.floorY) < 12 * 32,
    );
    const floaterHit = pairedFloaters.some(
      (f) => f.x > rx0 - 32 && f.x < rx1 + 32 && f.y < run.floorY - 48,
    );
    if (!spikeHit && !floaterHit) unpairedRuns++;
  }
  if (unpairedRuns > 0) {
    failures++;
    console.error(`  !! ${unpairedRuns}/${runs.length} vent runs have no overhead threat`);
  }
  if (!tomb.starGate) {
    failures++;
    console.error("  !! Star-Gate portal missing");
  }

  // --- Speed pads: the long narrow hull hallways are the reason speed pads
  // exist, so every corridor must carry at least one, and every pad must sit
  // on a fully validated footprint (solid floor + 2 tiles headroom across all
  // pad tiles + 1 tile of empty margin on each end) so a pad can never merge
  // into a neighbouring raised platform or wall.
  for (const r of corridors) {
    if (!pads.some((p) => p.roomId === r.id)) {
      failures++;
      console.error(`  !! corridor ${r.id} has no speed pad`);
    }
  }
  const map = tomb.tileMap;
  for (const p of pads) {
    const startTx = Math.round(p.x / TILE - p.tiles / 2);
    const floorTy = Math.round(p.floorY / TILE);
    let ok = true;
    for (let dx = 0; dx < p.tiles; dx++) {
      const t = map.get(startTx + dx, floorTy);
      if (t !== TILES.SOLID && t !== TILES.BEDROCK) ok = false;
      if (map.get(startTx + dx, floorTy - 1) !== TILES.EMPTY) ok = false;
      if (map.get(startTx + dx, floorTy - 2) !== TILES.EMPTY) ok = false;
    }
    if (map.get(startTx - 1, floorTy - 1) !== TILES.EMPTY) ok = false;
    if (map.get(startTx + p.tiles, floorTy - 1) !== TILES.EMPTY) ok = false;
    if (!ok) {
      failures++;
      console.error(`  !! pad ${p.id} footprint obstructed (tx=${startTx}, floorTy=${floorTy})`);
    }
  }

  // --- Gatekeeper lasers: every descent shaft mouth on a walkable floor must
  // be guarded by at least one gatekeeper beam, forcing the player through.
  let guardedShafts = 0;
  for (const s of tomb.shafts) {
    const onWalkableFloor = map.isSolid(s.x - 1, s.y) || map.isSolid(s.x + s.w, s.y);
    if (!onWalkableFloor) continue;
    guardedShafts++;
    // Emitters mount inside the passage: at a mouth-edge wall face, one of
    // the passage depth rows below the floor, beam spanning the doorway.
    const covered = gatekeepers.some(
      (l) =>
        l.floorY === s.y * TILE &&
        Math.min(
          Math.abs(l.x - s.x * TILE),
          Math.abs(l.x - (s.x + s.w) * TILE),
        ) < TILE * 7 &&
        l.y > s.y * TILE &&
        l.y < s.y * TILE + TILE * 4,
    );
    if (!covered) {
      failures++;
      console.error(`  !! shaft at (${s.x},${s.y}) -> ${s.toRoomId} has no gatekeeper laser`);
    }
  }
  if (gatekeepers.length < guardedShafts) {
    failures++;
    console.error(`  !! ${gatekeepers.length} gatekeepers for ${guardedShafts} walkable shafts`);
  }

  // Doorway invariants: every gatekeeper emitter must be bolted flush INSIDE
  // a doorway — a solid wall tile directly behind it at the beam row, mounted
  // exactly at a mouth edge, beam spanning the doorway exactly (never
  // piercing the far wall, never floating in open air).
  for (const l of gatekeepers) {
    const row = Math.floor(l.y / TILE);
    const col = l.dir > 0 ? Math.floor(l.x / TILE) - 1 : Math.floor(l.x / TILE);
    if (!map.isSolid(col, row)) {
      failures++;
      console.error(`  !! gatekeeper ${l.id} at (${l.x},${l.y}) has no wall behind it`);
    }
    const host = tomb.shafts.find(
      (s) =>
        l.floorY === s.y * TILE &&
        (Math.abs(l.x - s.x * TILE) < 1 ||
          Math.abs(l.x - (s.x + s.w) * TILE) < 1),
    );
    if (!host) {
      failures++;
      console.error(`  !! gatekeeper ${l.id} at (${l.x},${l.y}) is not at a mouth edge`);
    } else if (Math.abs(l.span - host.w * TILE) > 0.5) {
      failures++;
      console.error(
        `  !! gatekeeper ${l.id} span ${l.span} != doorway width ${host.w * TILE}`,
      );
    }
  }
}

// Enemy defs sanity — every Stage 5 kind exists with a sheet & required fields
for (const kind of [...STAGE5_KINDS, "elite_aegis_automaton", "gate_arbiter"]) {
  const def = ENEMY_DEFS[kind];
  if (!def || !def.sheet || !def.hp || !def.drawH) {
    failures++;
    console.error(`  !! ENEMY_DEFS.${kind} missing or incomplete`);
  }
}

console.log(failures === 0 ? "SMOKE TEST PASSED" : `SMOKE TEST FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
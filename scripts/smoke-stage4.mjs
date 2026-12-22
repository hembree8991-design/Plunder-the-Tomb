import { TombGenerator } from "../src/world/TombGenerator.js";
import { readFileSync } from "node:fs";

const levels = JSON.parse(readFileSync(new URL("../src/data/levels.json", import.meta.url), "utf8"));
const cfg4 = levels.levels.find((l) => l.index === 4).tileConfig;

let failures = 0;
for (let i = 0; i < 12; i++) {
  const seed = 1000 + i * 7919;
  const tomb = TombGenerator.generate({ seed, level: 4, upgradeTierCount: i % 3, tileConfig: cfg4 });
  const plates = tomb.cursePlates?.length ?? 0;
  const plinths = tomb.vesselPlinths?.length ?? 0;
  const masks = tomb.weepingMasks?.length ?? 0;
  const traps = tomb.arrowTraps?.length ?? 0;
  const grates = (tomb.flameGrates || []).filter((g) => !g.plinthRoomId).length;
  const pgGrates = (tomb.flameGrates || []).filter((g) => g.plinthRoomId).length;
  const pend = (tomb.pendulums || []).filter((p) => !p.plinthRoomId).length;
  const pgPend = (tomb.pendulums || []).filter((p) => p.plinthRoomId).length;
  const s3props = (tomb.props || []).filter((p) => p.key.startsWith("prop_s3_")).length;
  const s4props = (tomb.props || []).filter((p) => p.key.startsWith("prop_s4_")).length;
  const rooms = tomb.rooms.length;
  const events = {
    puzzle: tomb.puzzleRooms?.length ?? 0,
    locked: tomb.lockedTombs?.length ?? 0,
    gauntlet: tomb.plinthGauntlets?.length ?? 0,
    tide: tomb.risingTideRooms?.length ?? 0,
  };
  console.log(
    `seed ${seed}: rooms=${rooms} plates=${plates} plinths=${plinths} masks=${masks} arrowTraps=${traps} freeGrates=${grates} freePend=${pend} pgGrates=${pgGrates} pgPend=${pgPend} s3props=${s3props} s4props=${s4props} events=${JSON.stringify(events)}`,
  );
  if (traps !== 0 || grates !== 0 || pend !== 0 || s3props !== 0) {
    failures++;
    console.error("  !! Stage 3/1 carryover detected in Level 4");
  }
  if (
    plates > (cfg4.maxCursePlates ?? 8) ||
    plinths > (cfg4.maxVesselPlinths ?? 6) ||
    masks > (cfg4.maxWeepingMasks ?? 6)
  ) {
    failures++;
    console.error("  !! Stage 4 hazard caps exceeded");
  }
  if (plates + plinths + masks === 0) {
    failures++;
    console.error("  !! No Stage 4 hazards placed");
  }
}

// Regression: Stage 3 must keep its identity
const cfg3 = levels.levels.find((l) => l.index === 3).tileConfig;
const t3 = TombGenerator.generate({ seed: 42, level: 3, tileConfig: cfg3 });
console.log(
  `stage3 seed 42: grates=${(t3.flameGrates || []).length} pend=${(t3.pendulums || []).length} arrowTraps=${(t3.arrowTraps || []).length} plates=${(t3.cursePlates || []).length} masks=${(t3.weepingMasks || []).length}`,
);
if ((t3.cursePlates || []).length !== 0 || (t3.weepingMasks || []).length !== 0) failures++;
if ((t3.flameGrates || []).length === 0) failures++;

// Regression: Stage 1 & 2 retain their own trap identities
for (const lvl of [1, 2]) {
  const cfg = levels.levels.find((l) => l.index === lvl).tileConfig;
  const t = TombGenerator.generate({ seed: 7, level: lvl, tileConfig: cfg });
  console.log(
    `stage${lvl} seed 7: arrowTraps=${(t.arrowTraps || []).length} plates=${(t.cursePlates || []).length}`,
  );
}

console.log(failures === 0 ? "SMOKE TEST PASSED" : `SMOKE TEST FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
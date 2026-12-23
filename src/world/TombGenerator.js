import { ROOM_TYPES, TILE, TILES } from "./Constants.js";
import { TileMap } from "./TileMap.js";
import {
  ENTRY_LINE,
  EXTRACTION_LINE,
  FIGHT_LINES,
  getLinesForLevel,
  parseLine,
} from "./RoomLines.js";

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1000000) / 1000000;
  };
}

function shuffle(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickOne(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

const STAGE2_ENEMY_CYCLE = ["spearcroc", "snake", "damp_mummy", "toad", "croc"];

function pickStage2Enemy(rng, tier = 1) {
  const spearChance = tier >= 3 ? 0.28 : 0.20;
  const roll = rng();
  if (roll < spearChance) return "spearcroc";
  if (roll < spearChance + 0.22) return "snake";
  if (roll < spearChance + 0.42) return "toad";
  if (roll < spearChance + 0.60) return "damp_mummy";
  return "croc";
}

const STAGE3_ENEMY_CYCLE = [
  "gilded_sphinx",
  "censer_mummy",
  "bastet_dancer",
  "painted_ushabti",
  "brazier_beetle",
];

function pickStage3Enemy(rng, tier = 1) {
  const sphinxChance = tier >= 3 ? 0.22 : 0.16;
  const roll = rng();
  if (roll < sphinxChance) return "gilded_sphinx";
  if (roll < sphinxChance + 0.22) return "censer_mummy";
  if (roll < sphinxChance + 0.44) return "bastet_dancer";
  if (roll < sphinxChance + 0.66) return "painted_ushabti";
  return "brazier_beetle";
}

const STAGE4_ENEMY_CYCLE = [
  "husked_pharaoh",
  "crowned_wraith",
  "crown_amalgam",
  "split_mask_cantor",
  "ossuary_wheel",
  "weeping_stele",
];

function pickStage4Enemy(rng, tier = 1) {
  const pharaohChance = tier >= 3 ? 0.22 : 0.16;
  const roll = rng();
  if (roll < pharaohChance) return "husked_pharaoh";
  if (roll < pharaohChance + 0.2) return "crowned_wraith";
  if (roll < pharaohChance + 0.4) return "crown_amalgam";
  if (roll < pharaohChance + 0.58) return "split_mask_cantor";
  if (roll < pharaohChance + 0.78) return "ossuary_wheel";
  return "weeping_stele";
}

const STAGE5_ENEMY_CYCLE = [
  "weld_skitter",
  "optic_orb",
  "aegis_automaton",
  "grav_mine",
  "rail_cutter",
  "blink_sentinel",
  "pulse_pylon",
];

function pickStage5Enemy(rng, tier = 1) {
  // Aegis Automaton is the heavyweight anchor; flyers & specialists fill out
  // the rest. Deeper tiers lean harder on the heavy.
  const heavyChance = tier >= 3 ? 0.2 : 0.14;
  const roll = rng();
  if (roll < heavyChance) return "aegis_automaton";
  if (roll < heavyChance + 0.18) return "optic_orb";
  if (roll < heavyChance + 0.36) return "rail_cutter";
  if (roll < heavyChance + 0.52) return "blink_sentinel";
  if (roll < heavyChance + 0.64) return "grav_mine";
  if (roll < heavyChance + 0.78) return "pulse_pylon";
  return "weld_skitter";
}

// Measured ink widths (px) of every floor-prop sprite, keyed by prop key.
// Regenerate with `node scripts/measure-prop-widths.mjs` when prop art
// changes. Lets canSupportFloorProp reject placements whose drawn footprint
// (width × scale, centered on the prop) would overhang a ledge or platform.
const PROP_INK_WIDTHS = {
  // Legacy Stage 1 tomb sprites
  tomb_pots: 78,
  tomb_crates: 120,
  tomb_sarcophagus: 65,
  tomb_mummy_niche: 88,
  tomb_canopic: 110,
  tomb_torch: 50,
  // Legacy / shared props
  prop_anubis_sarcophagus: 67,
  prop_anubis_statue: 75,
  prop_banner: 96,
  prop_broken_pillar: 108,
  prop_broken_pot: 120,
  prop_canopic_chest: 140,
  prop_canteens: 86,
  prop_chains: 68,
  prop_chair: 126,
  prop_chest_large: 150,
  prop_chest_small: 120,
  prop_cobweb_beam: 160,
  prop_coiled_rope: 62,
  prop_cot: 170,
  prop_gold_pile: 150,
  prop_hoist_bucket: 111,
  prop_horus_statue: 108,
  prop_mummy_statue: 67,
  prop_obelisk: 84,
  prop_portcullis: 125,
  prop_pots_cluster: 150,
  prop_rope_ladder: 56,
  prop_rubble_blocks: 160,
  prop_sifter: 123,
  prop_skeleton: 150,
  prop_sphinx: 200,
  prop_stone_table: 170,
  prop_supply_sacks: 150,
  prop_surveyor: 83,
  prop_tent: 220,
  prop_tool_basket: 114,
  prop_wall_lantern: 75,
  prop_wall_sconce: 59,
  prop_wheelbarrow: 170,
  prop_wood_ladder: 69,
  prop_work_table: 180,
  // Stage 2 flora
  prop_s2_cattail: 86,
  prop_s2_fern: 200,
  prop_s2_grass_clump: 200,
  prop_s2_leaf_bush: 200,
  prop_s2_lotus: 200,
  prop_s2_marsh_patch: 200,
  prop_s2_moss_bush: 200,
  prop_s2_moss_rocks: 200,
  prop_s2_papyrus: 114,
  prop_s2_reed_clump: 199,
  prop_s2_reed_pair: 111,
  prop_s2_reed_tall: 96,
  prop_s2_tree_stump: 200,
  prop_s2_vines_a: 200,
  prop_s2_vines_b: 200,
  prop_s2_vine_bush: 200,
  // Stage 3 noble decor
  prop_s3_banquet_table: 200,
  prop_s3_brazier_stand: 118,
  prop_s3_broken_amphorae: 200,
  prop_s3_canopic_trio: 200,
  prop_s3_chandelier: 171,
  prop_s3_chests_baskets: 200,
  prop_s3_crimson_drape: 200,
  prop_s3_gold_chains: 200,
  prop_s3_lotus_sconce: 88,
  prop_s3_royal_banner: 147,
  prop_s3_royal_stool: 200,
  prop_s3_weapon_rack: 178,
  // Stage 4 Hollowed Court decor
  prop_s4_banner: 239,
  prop_s4_broken_bolt: 240,
  prop_s4_broken_canopic: 280,
  prop_s4_door_ring_plate: 150,
  prop_s4_drape: 300,
  prop_s4_hanging_bell: 149,
  prop_s4_hanging_chains: 225,
  prop_s4_incense_bracket: 92,
  prop_s4_pharaoh_bust: 203,
  prop_s4_rubble_corner: 280,
  prop_s4_shrouded_sarcophagus: 320,
  // Stage 5 Uncharted Hull decor
  prop_s5_arch_truss: 340,
  prop_s5_cable_bundle: 300,
  prop_s5_ceiling_light: 320,
  prop_s5_ceiling_rail: 320,
  prop_s5_claw_arm: 248,
  prop_s5_hatch_round: 300,
  prop_s5_incubator_pod: 242,
  prop_s5_nav_console: 239,
  prop_s5_pipe_bundle: 320,
  prop_s5_piston_actuator: 95,
  prop_s5_signal_strip: 70,
  prop_s5_supply_crate: 320,
  prop_s5_workbench: 320,
};

// Pixels of per-side slack ignored when computing the footprint — a few px
// of transparent edge never reads as "sticking off", and demanding a whole
// extra supported tile for them would gut prop density.
const PROP_EDGE_SLACK = 8;

// `prop` is { key, scale, wide }: the floor prop must have EVERY tile under
// its drawn footprint supported (solid or platform) with clear headroom, so
// props never hang off a ledge or sit half-on a small platform. Unmeasured
// keys fall back to the legacy center ± wide check. `centerPx` overrides the
// assumed tile-center x for hand-placed props at arbitrary offsets.
function canSupportFloorProp(tileMap, tx, floorTy, prop = {}, centerPx = null) {
  const { key, scale = 0.5, wide = false } = prop || {};
  const supported = (x, y) => tileMap.isSolid(x, y) || tileMap.isPlatform(x, y);
  const clearAbove = (x) =>
    !tileMap.isSolid(x, floorTy - 1) && !tileMap.isWaterPit(x, floorTy - 1);
  if (!supported(tx, floorTy) || !clearAbove(tx)) return false;

  let halfPx;
  const ink = PROP_INK_WIDTHS[key];
  if (ink) {
    halfPx = Math.max(0, (ink * scale) / 2 - PROP_EDGE_SLACK);
  } else {
    halfPx = wide ? TILE : 0;
  }
  const cx = centerPx ?? (tx + 0.5) * TILE;
  const txL = Math.floor((cx - halfPx) / TILE);
  const txR = Math.floor((cx + halfPx) / TILE);
  for (let x = txL; x <= txR; x++) {
    if (x === tx) continue;
    if (!supported(x, floorTy) || !clearAbove(x)) return false;
  }
  return true;
}

function randomizeRoomPlatforms(r, tileMap, roomLoot, roomScarabs, attachedDoors, rng) {
  const isNearShaft = (tx, ty) => {
    if (
      r.entryShaftX !== null &&
      tx >= r.entryShaftX &&
      tx < r.entryShaftX + 4 &&
      ty >= r.y &&
      ty <= r.y + 2
    ) {
      return true;
    }
    if (
      r.exitShaftX !== null &&
      tx >= r.exitShaftX &&
      tx < r.exitShaftX + 4 &&
      ty >= r.y + r.h - 2 &&
      ty <= r.y + r.h
    ) {
      return true;
    }
    return false;
  };

  const isNearDoor = (tx, ty) =>
    attachedDoors.some(
      (d) =>
        Math.abs(tx - d.doorX) <= 2 &&
        ty >= d.doorY - 1 &&
        ty <= d.doorY + d.doorH,
    );

  const canPlaceSpan = (nx0, ny, len, checkSpacing = false) => {
    const nx1 = nx0 + len - 1;
    if (nx0 < r.x + 1 || nx1 > r.x + r.w - 2 || ny < r.y + 2 || ny > r.y + r.h - 2) {
      return false;
    }
    let airBelow = 0;
    for (let tx = nx0; tx <= nx1; tx++) {
      if (tileMap.get(tx, ny) !== TILES.EMPTY) return false;
      if (tileMap.get(tx, ny - 1) !== TILES.EMPTY) return false;
      if (tileMap.get(tx, ny - 2) === TILES.SOLID) return false;
      if (isNearShaft(tx, ny) || isNearDoor(tx, ny)) return false;
      if (tileMap.get(tx, ny + 1) === TILES.EMPTY) airBelow++;
      if (checkSpacing) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (tileMap.get(tx + dx, ny + dy) === TILES.PLATFORM) return false;
          }
        }
      }
    }
    if (airBelow < Math.ceil(len * 0.5)) return false;

    // Ensure reachable by a normal jump from solid ground or another platform within 1..3 tiles below
    let reachable = false;
    for (let dy = 1; dy <= 3 && !reachable; dy++) {
      const checkY = ny + dy;
      if (checkY > r.y + r.h) break;
      for (let tx = nx0 - 2; tx <= nx1 + 2; tx++) {
        const t = tileMap.get(tx, checkY);
        if (t === TILES.SOLID || t === TILES.PLATFORM) {
          reachable = true;
          break;
        }
      }
    }
    return reachable;
  };

  // Pass A: collect contiguous platform spans and perturb them
  const spans = [];
  for (let ty = r.y + 1; ty < r.y + r.h - 1; ty++) {
    let start = -1;
    for (let tx = r.x; tx <= r.x + r.w; tx++) {
      const isPlat = tx < r.x + r.w && tileMap.get(tx, ty) === TILES.PLATFORM;
      if (isPlat && start === -1) {
        start = tx;
      } else if (!isPlat && start !== -1) {
        spans.push({ ty, x0: start, x1: tx - 1, len: tx - start });
        start = -1;
      }
    }
  }

  // Track entities resting on each span before moving
  const spanAttachments = spans.map((sp) => {
    const loot = roomLoot.filter((l) => {
      const ltx = Math.floor(l.x / TILE);
      const lty = Math.floor((l.y - 1) / TILE);
      return lty === sp.ty - 1 && ltx >= sp.x0 && ltx <= sp.x1;
    });
    const enemies = roomScarabs.filter((e) => {
      const etx = Math.floor(e.x / TILE);
      const ety = Math.floor((e.y - 1) / TILE);
      return ety === sp.ty - 1 && etx >= sp.x0 && etx <= sp.x1;
    });
    return { sp, loot, enemies };
  });

  const shuffledIndices = shuffle(
    spans.map((_, idx) => idx),
    rng,
  );
  const dxs = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  const dys = [-1, 0, 1];
  const dLens = [-1, 0, 1];

  for (const idx of shuffledIndices) {
    const { sp, loot, enemies } = spanAttachments[idx];
    for (let tx = sp.x0; tx <= sp.x1; tx++) {
      tileMap.set(tx, sp.ty, TILES.EMPTY);
    }

    const candidates = [];
    for (const dx of dxs) {
      for (const dy of dys) {
        for (const dLen of dLens) {
          if (dx === 0 && dy === 0 && dLen === 0) continue;
          const newLen = Math.max(2, sp.len + dLen);
          candidates.push({ nx0: sp.x0 + dx, ny: sp.ty + dy, len: newLen, dx });
        }
      }
    }
    const ordered = shuffle(candidates, rng);
    ordered.push({ nx0: sp.x0, ny: sp.ty, len: sp.len, dx: 0 });

    let chosen = { nx0: sp.x0, ny: sp.ty, len: sp.len, dx: 0 };
    for (const cand of ordered) {
      if (canPlaceSpan(cand.nx0, cand.ny, cand.len, false)) {
        chosen = cand;
        break;
      }
    }

    const nx1 = chosen.nx0 + chosen.len - 1;
    for (let tx = chosen.nx0; tx <= nx1; tx++) {
      tileMap.set(tx, chosen.ny, TILES.PLATFORM);
    }

    const minX = (chosen.nx0 + 0.5) * TILE;
    const maxX = (nx1 + 0.5) * TILE;
    for (const l of loot) {
      l.x = Math.max(minX, Math.min(maxX, l.x + chosen.dx * TILE));
      l.y = chosen.ny * TILE;
    }
    for (const e of enemies) {
      e.x = Math.max(minX, Math.min(maxX, e.x + chosen.dx * TILE));
      e.y = chosen.ny * TILE;
    }
  }

  // Pass B: sprinkle 1-2 extra random platforms in wide CHAMBERS
  if (r.type === ROOM_TYPES.CHAMBER && r.w >= 20 && r.h >= 8) {
    const targetExtra = rng() < 0.5 ? 1 : 2;
    let placed = 0;
    for (let attempt = 0; attempt < 24 && placed < targetExtra; attempt++) {
      const len = 3 + Math.floor(rng() * 3);
      const maxTx = r.x + r.w - len - 2;
      const minTx = r.x + 2;
      const minTy = r.y + 3;
      const maxTy = r.y + r.h - 3;
      if (maxTx < minTx || maxTy < minTy) break;
      const nx0 = minTx + Math.floor(rng() * (maxTx - minTx + 1));
      const ny = minTy + Math.floor(rng() * (maxTy - minTy + 1));
      if (canPlaceSpan(nx0, ny, len, true)) {
        for (let tx = nx0; tx < nx0 + len; tx++) {
          tileMap.set(tx, ny, TILES.PLATFORM);
        }
        placed++;
      }
    }
  }
}

function randomizeRoomFloorHazards(
  r,
  tileMap,
  pendingWaterPits,
  flameGrates,
  grateStartIdx,
  attachedDoors,
  isStage2,
  hasFlameGrates,
  rng,
) {
  if (r.type !== ROOM_TYPES.CHAMBER || r.lineId === "sunken_aqueduct") return;

  const isHazardTileSafe = (tx, ty) => {
    if (tx < r.x + 2 || tx > r.x + r.w - 3) return false;
    if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) return false;
    if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) return false;
    if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) return false;
    if (tileMap.get(tx, ty) !== TILES.EMPTY) return false;
    if (tileMap.get(tx, ty - 1) !== TILES.EMPTY) return false;
    if (tileMap.get(tx, ty + 1) !== TILES.SOLID) return false;
    if (isStage2 && tileMap.get(tx, ty + 2) === TILES.EMPTY) return false;
    return true;
  };

  const buildValidSlots = (runLen, targetTy = null) => {
    const slots = [];
    const yStart = targetTy !== null ? targetTy : r.y + 2;
    const yEnd = targetTy !== null ? targetTy : r.y + r.h - 1;
    for (let ty = yStart; ty <= yEnd; ty++) {
      for (let tx = r.x + 2; tx <= r.x + r.w - 2 - runLen; tx++) {
        let ok = true;
        for (let k = 0; k < runLen; k++) {
          if (!isHazardTileSafe(tx + k, ty)) {
            ok = false;
            break;
          }
        }
        if (ok) slots.push({ tx, ty, len: runLen });
      }
    }
    return shuffle(slots, rng);
  };

  if (hasFlameGrates) {
    const placedXs = [];
    for (let i = grateStartIdx; i < flameGrates.length; i++) {
      const g = flameGrates[i];
      const ty = Math.floor(g.floorY / TILE) - 1;
      const slots = buildValidSlots(1, ty);
      const chosen = slots.find(
        (s) => placedXs.every((px) => Math.abs(px - s.tx) >= 4 || Math.abs(ty - Math.floor(g.floorY / TILE) + 1) > 0),
      );
      if (chosen) {
        g.x = (chosen.tx + 0.5) * TILE;
        placedXs.push(chosen.tx);
      } else {
        placedXs.push(Math.floor(g.x / TILE));
      }
    }
    return;
  }

  if (isStage2) {
    if (pendingWaterPits.length === 0) return;
    // Group contiguous water pits on the same row
    pendingWaterPits.sort((a, b) => a.ty - b.ty || a.tx - b.tx);
    const runs = [];
    for (const wp of pendingWaterPits) {
      const last = runs[runs.length - 1];
      if (last && last.ty === wp.ty && last.x1 + 1 === wp.tx) {
        last.x1 = wp.tx;
        last.len++;
      } else {
        runs.push({ ty: wp.ty, x0: wp.tx, x1: wp.tx, len: 1 });
      }
    }
    const relocated = [];
    const nextPits = [];
    for (const run of runs) {
      const slots = buildValidSlots(run.len, run.ty);
      const chosen = slots.find((s) =>
        relocated.every((p) => p.ty !== s.ty || Math.abs(p.tx - s.tx) >= 4),
      );
      if (chosen) {
        relocated.push(chosen);
        for (let k = 0; k < run.len; k++) {
          nextPits.push({ tx: chosen.tx + k, ty: chosen.ty });
        }
      } else {
        relocated.push({ tx: run.x0, ty: run.ty });
        for (let k = 0; k < run.len; k++) {
          nextPits.push({ tx: run.x0 + k, ty: run.ty });
        }
      }
    }
    pendingWaterPits.length = 0;
    pendingWaterPits.push(...nextPits);
    return;
  }

  // Stage 1: relocate SPIKE runs along valid solid floor spans in the room
  const runs = [];
  for (let ty = r.y + 1; ty < r.y + r.h; ty++) {
    let start = -1;
    for (let tx = r.x; tx <= r.x + r.w; tx++) {
      const isSpike =
        tx < r.x + r.w &&
        tileMap.get(tx, ty) === TILES.SPIKE &&
        tileMap.get(tx, ty + 1) === TILES.SOLID;
      if (isSpike && start === -1) {
        start = tx;
      } else if (!isSpike && start !== -1) {
        runs.push({ ty, x0: start, x1: tx - 1, len: tx - start });
        start = -1;
      }
    }
  }
  if (runs.length === 0) return;
  for (const run of runs) {
    for (let tx = run.x0; tx <= run.x1; tx++) {
      tileMap.set(tx, run.ty, TILES.EMPTY);
    }
  }
  const relocated = [];
  for (const run of runs) {
    const slots = buildValidSlots(run.len, run.ty);
    const chosen = slots.find((s) =>
      relocated.every((p) => p.ty !== s.ty || Math.abs(p.tx - s.tx) >= 4),
    );
    const dest = chosen || { tx: run.x0, ty: run.ty };
    relocated.push(dest);
    for (let k = 0; k < run.len; k++) {
      tileMap.set(dest.tx + k, dest.ty, TILES.SPIKE);
    }
  }
}

function buildRisingTideInterior(
  r,
  tileMap,
  lootSpawns,
  props,
  braziers,
  rng,
  hasFlameGrates = false,
  isStage4 = false,
  isStage5 = false,
) {
  const pw = r.w;
  const ph = r.h;
  const fromLeft = r.side === "right";
  const toWorldTx = (cx) => (fromLeft ? r.x + cx : r.x + pw - 1 - cx);

  const setLocal = (cx, cy, tileId) => {
    tileMap.set(toWorldTx(cx), r.y + cy, tileId);
  };

  // Entry balcony inside Rising-Tide vault (aligned with door floor at r.doorY + r.doorH)
  for (let cx = 0; cx <= 3; cx++) {
    setLocal(cx, 6, TILES.SOLID);
  }

  // Tiered sunken plinths descending toward the bottom drain floor (max 2-tile vertical steps)
  const plinthSpecs = [
    { x0: 5, x1: 8, topCy: 8, loot: { gildedChance: 0.5 } },
    { x0: 11, x1: 14, topCy: 10, loot: { guaranteedGilded: true } },
    { x0: 6, x1: 9, topCy: 12, loot: { minRarity: "royal" } },
    { x0: 13, x1: 16, topCy: 14, loot: { minRarity: "mythic" } },
  ];

  const plinthRects = [];
  for (const p of plinthSpecs) {
    for (let cx = p.x0; cx <= p.x1; cx++) {
      for (let cy = p.topCy; cy < ph; cy++) {
        setLocal(cx, cy, TILES.SOLID);
      }
    }
    const midCx = (p.x0 + p.x1) * 0.5;
    const worldX = fromLeft
      ? (r.x + midCx + 0.5) * TILE
      : (r.x + pw - 1 - midCx + 0.5) * TILE;
    lootSpawns.push({
      x: worldX,
      y: (r.y + p.topCy) * TILE,
      guaranteedGilded: Boolean(p.loot.guaranteedGilded),
      gildedChance: p.loot.gildedChance ?? 1 / 7,
      minRarity: p.loot.minRarity || null,
      risingTideRoomId: r.id,
    });
    const wx0 = Math.min(toWorldTx(p.x0), toWorldTx(p.x1)) * TILE;
    const wx1 = (Math.max(toWorldTx(p.x0), toWorldTx(p.x1)) + 1) * TILE;
    plinthRects.push({
      x: wx0,
      y: (r.y + p.topCy) * TILE,
      w: wx1 - wx0,
      h: (ph - p.topCy) * TILE,
    });
  }

  // Escape stepping platforms so dropping down and climbing back up are always <= 2-tile hops
  const escapeLedges = [
    { x0: 10, x1: 12, cy: 14 },
    { x0: 15, x1: 18, cy: 12 },
    { x0: 4, x1: 6, cy: 10 },
    { x0: 10, x1: 12, cy: 8 },
  ];
  for (const ledge of escapeLedges) {
    for (let cx = ledge.x0; cx <= ledge.x1; cx++) {
      setLocal(cx, ledge.cy, TILES.PLATFORM);
    }
  }

  // Wall braziers & native-level accents (Stage 2 flora vs Stage 3 noble decor)
  braziers.push({ x: (r.x + 3) * TILE, y: (r.y + 3) * TILE });
  braziers.push({ x: (r.x + pw - 3) * TILE, y: (r.y + 3) * TILE });
  braziers.push({ x: (r.x + Math.floor(pw * 0.5)) * TILE, y: (r.y + 7) * TILE });

  if (isStage5) {
    // Uncharted Hull: the flooded vault reads as a sunken cargo hold — hang
    // hull rails/cables/pipes from the ceiling & stage crates & a workbench
    // on the plinths (no swamp flora may bleed into the hull).
    const ceilingKeys = [
      "prop_s5_ceiling_rail",
      "prop_s5_cable_bundle",
      "prop_s5_pipe_bundle",
    ];
    for (const cx of [5, 11, 17]) {
      props.push({
        key: pickOne(ceilingKeys, rng),
        x: (toWorldTx(cx) + 0.5) * TILE,
        topY: r.y * TILE,
        anchor: "top",
        scale: 0.38,
      });
    }
    props.push({
      key: "prop_s5_supply_crate",
      x: (toWorldTx(2) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: false,
    });
    props.push({
      key: "prop_s5_workbench",
      x: (toWorldTx(19) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: true,
    });
  } else if (isStage4) {
    // Hollowed Court: pharaoh bust & shrouded sarcophagus flank the flooded vault
    props.push({
      key: "prop_s4_pharaoh_bust",
      x: (toWorldTx(2) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: false,
    });
    props.push({
      key: "prop_s4_shrouded_sarcophagus",
      x: (toWorldTx(19) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.42,
      sinkY: 1,
      wide: true,
    });
    props.push({
      key: "prop_s4_broken_canopic",
      x: (toWorldTx(11) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: false,
    });
  } else if (hasFlameGrates) {
    const ceilingKeys = [
      "prop_s3_gold_chains",
      "prop_s3_chandelier",
      "prop_s3_royal_banner",
    ];
    for (const cx of [5, 11, 17]) {
      props.push({
        key: pickOne(ceilingKeys, rng),
        x: (toWorldTx(cx) + 0.5) * TILE,
        topY: r.y * TILE,
        anchor: "top",
        scale: 0.38,
      });
    }
    props.push({
      key: "prop_s3_canopic_trio",
      x: (toWorldTx(2) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.34,
      sinkY: 1,
      wide: false,
    });
    props.push({
      key: "prop_s3_chests_baskets",
      x: (toWorldTx(19) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.36,
      sinkY: 1,
      wide: true,
    });
  } else {
    const vineKeys = ["prop_s2_vines_a", "prop_s2_vines_b"];
    for (const cx of [5, 11, 17]) {
      props.push({
        key: pickOne(vineKeys, rng),
        x: (toWorldTx(cx) + 0.5) * TILE,
        topY: r.y * TILE,
        anchor: "top",
        scale: 0.38,
      });
    }
    props.push({
      key: "prop_s2_lotus",
      x: (toWorldTx(2) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.34,
      sinkY: 2,
      wide: true,
    });
    props.push({
      key: "prop_s2_moss_rocks",
      x: (toWorldTx(19) + 0.5) * TILE,
      bottomY: (r.y + ph) * TILE,
      scale: 0.36,
      sinkY: 2,
      wide: true,
    });
  }

  const drains = [4, 17].map((cx) => ({
    x: (toWorldTx(cx) + 0.5) * TILE,
    y: (r.y + ph) * TILE,
  }));

  return {
    id: r.id,
    x: r.x * TILE,
    y: r.y * TILE,
    w: r.w * TILE,
    h: r.h * TILE,
    state: "idle", // idle | flooding | flooded
    waterY: (r.y + ph) * TILE,
    floorY: (r.y + ph) * TILE,
    minWaterY: (r.y + 1.2) * TILE,
    riseSpeed: 28,
    drownTimer: 0,
    plinths: plinthRects,
    drains,
  };
}

function buildPlinthGauntletRoom(
  r,
  tileMap,
  lootSpawns,
  scarabSpawns,
  flameGrates,
  pendulums,
  props,
  braziers,
  rng,
  isStage4,
  isStage5,
) {
  // Carve hollow interior; floor is solid row at r.y + r.h, ceiling at r.y - 1
  tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
  const floorTy = r.y + r.h;
  for (let tx = r.x; tx < r.x + r.w; tx++) {
    tileMap.set(tx, floorTy, TILES.SOLID);
  }

  // Upper rafter platform where Enhanced Bastet-Dancer perches motionless
  const rafterCy = 3;
  for (let cx = 14; cx <= 17; cx++) {
    tileMap.set(r.x + cx, r.y + rafterCy, TILES.PLATFORM);
  }

  // Three gilded pressure pedestals: Rare (0), Mythic (1), Cursed (2)
  const plinthDefs = [
    {
      index: 0,
      cx: 9,
      tier: "rare",
      label: "RARE",
      color: "#5dade2",
      loot: { minRarity: "royal", forbidCursed: true },
    },
    {
      index: 1,
      cx: 13,
      tier: "mythic",
      label: "MYTHIC",
      color: "#f2c94c",
      loot: { minRarity: "mythic", forbidCursed: true },
    },
    {
      index: 2,
      cx: 17,
      tier: "cursed",
      label: "CURSED",
      color: "#e74c3c",
      loot: { minRarity: "mythic", forceCursed: true },
    },
  ];

  const plinths = plinthDefs.map((pd) => {
    const px = (r.x + pd.cx + 0.5) * TILE;
    const floorY = floorTy * TILE;
    const plinthTopY = floorY - 26;
    lootSpawns.push({
      x: px,
      y: plinthTopY - 2,
      minRarity: pd.loot.minRarity,
      forceCursed: Boolean(pd.loot.forceCursed),
      forbidCursed: Boolean(pd.loot.forbidCursed),
      plinthRoomId: r.id,
      plinthTier: pd.tier,
      plinthIndex: pd.index,
    });
    return {
      index: pd.index,
      tier: pd.tier,
      label: pd.label,
      color: pd.color,
      x: px,
      floorY,
      topY: plinthTopY,
      locked: false,
      chosen: false,
      cageAnim: 0,
      lockedRelic: null,
    };
  });

  // 8 Enhanced Brazier Flame-Grates covering the entire escape floor path (alternating wave)
  const grateCols = [20, 22, 24, 26, 28, 30, 32, 34];
  grateCols.forEach((cx, i) => {
    flameGrates.push({
      id: `pg_${r.id}_grate_${i}`,
      x: (r.x + cx + 0.5) * TILE,
      floorY: floorTy * TILE,
      w: 40,
      h: 76,
      dormant: true,
      enhanced: true,
      plinthRoomId: r.id,
      waveGroup: i % 2,
      telegraphDuration: 0.3,
      activeDuration: 1.2,
      dormantDuration: 0.8,
      phase: 0,
      state: "dormant", // dormant | telegraph | active | cooldown
      emberTimer: 0,
    });
  });

  // 3 Latched Bronze Pendulums hanging over the mid-air jump lane above the flame-grates
  const pendCols = [23, 28, 33];
  pendCols.forEach((cx, i) => {
    pendulums.push({
      id: `pg_${r.id}_pend_${i}`,
      pivotX: (r.x + cx + 0.5) * TILE,
      pivotY: r.y * TILE,
      length: 176,
      bladeRadius: 34,
      maxArc: 1.18,
      speed: 3.1,
      phase: i * 1.1,
      angle: -1.18,
      bladeX: (r.x + cx + 0.5) * TILE - Math.sin(1.18) * 176,
      bladeY: r.y * TILE + Math.cos(1.18) * 176,
      latched: true,
      enhanced: true,
      plinthRoomId: r.id,
      snapFlash: 0,
      startPhase: i * 1.25,
    });
  });

  // Rafter lurker perched motionless above the treasure (triggers on Cursed
  // only): Stage 4/3 gets an Enhanced Bastet-Dancer; Stage 5's recurrence of
  // the event brings back a stat-scaled Phase Bastet (gauntlet-only — Stage 5
  // regular combat keeps its own hull roster).
  scarabSpawns.push({
    x: (r.x + 15.5) * TILE,
    y: (r.y + rafterCy) * TILE,
    roomId: null,
    plinthRoomId: r.id,
    kind: isStage5 ? "phase_bastet_dancer" : "enhanced_bastet_dancer",
  });

  // Decorate the Treasure Gauntlet chamber: Stage 3 gets noble banners &
  // chandeliers; Stage 4 (Hollowed Court) pharaoh busts; Stage 5 (Uncharted
  // Hull) machinery rails, signal strips & crates.
  braziers.push({ x: (r.x + 7) * TILE, y: (r.y + 4) * TILE });
  braziers.push({ x: (r.x + 19) * TILE, y: (r.y + 4) * TILE });
  braziers.push({ x: (r.x + 35) * TILE, y: (r.y + 4) * TILE });

  if (isStage5) {
    const ceilingDecor = [
      { cx: 8, key: "prop_s5_ceiling_rail", scale: 0.4 },
      { cx: 14, key: "prop_s5_signal_strip", scale: 0.42 },
      { cx: 21, key: "prop_s5_pipe_bundle", scale: 0.4 },
      { cx: 27, key: "prop_s5_ceiling_light", scale: 0.38 },
      { cx: 31, key: "prop_s5_signal_strip", scale: 0.42 },
      { cx: 38, key: "prop_s5_arch_truss", scale: 0.42 },
    ];
    for (const cd of ceilingDecor) {
      props.push({
        key: cd.key,
        x: (r.x + cd.cx + 0.5) * TILE,
        topY: r.y * TILE,
        anchor: "top",
        scale: cd.scale,
      });
    }
    props.push({
      key: "prop_s5_supply_crate",
      x: (r.x + 6.5) * TILE,
      bottomY: floorTy * TILE,
      scale: 0.36,
      sinkY: 1,
      wide: false,
    });
    props.push({
      key: "prop_s5_claw_arm",
      x: (r.x + r.w - 6.5) * TILE,
      bottomY: floorTy * TILE,
      scale: 0.38,
      sinkY: 1,
      wide: false,
    });
  } else if (isStage4) {
    props.push({
      key: "prop_s4_pharaoh_bust",
      x: (r.x + 6.5) * TILE,
      bottomY: floorTy * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: false,
    });
    props.push({
      key: "prop_s4_pharaoh_bust",
      x: (r.x + r.w - 6.5) * TILE,
      bottomY: floorTy * TILE,
      scale: 0.4,
      sinkY: 1,
      wide: false,
    });
  } else {
    const ceilingDecor = [
      { cx: 8, key: "prop_s3_royal_banner", scale: 0.42 },
      { cx: 12, key: "prop_s3_crimson_drape", scale: 0.44 },
      { cx: 16, key: "prop_s3_royal_banner", scale: 0.42 },
      { cx: 21, key: "prop_s3_gold_chains", scale: 0.36 },
      { cx: 31, key: "prop_s3_gold_chains", scale: 0.36 },
      { cx: 38, key: "prop_s3_chandelier", scale: 0.44 },
    ];
    for (const cd of ceilingDecor) {
      props.push({
        key: cd.key,
        x: (r.x + cd.cx + 0.5) * TILE,
        topY: r.y * TILE,
        anchor: "top",
        scale: cd.scale,
      });
    }
    props.push({
      key: rng() < 0.5 ? "prop_s3_canopic_trio" : "prop_s3_brazier_stand",
      x: (r.x + 6.5) * TILE,
      bottomY: floorTy * TILE,
      scale: 0.36,
      sinkY: 1,
      wide: false,
    });
  }

  return {
    id: r.id,
    x: r.x * TILE,
    y: r.y * TILE,
    w: r.w * TILE,
    h: r.h * TILE,
    plinths,
    triggered: false,
    chosenTier: null,
    chosenIndex: -1,
    exitShaftX: r.exitShaftX * TILE,
    exitShaftW: 4 * TILE,
  };
}

function generateWebStageLayout({
  level,
  rng,
  levelPool,
  rows,
  centerRows,
  gauntletRowIndex = -1,
}) {
  const usedIds = new Set();

  const pickLine = (predicate) => {
    let cands = levelPool.filter((l) => !usedIds.has(l.id) && predicate(l));
    if (cands.length === 0) cands = levelPool.filter((l) => predicate(l));
    if (cands.length === 0) cands = levelPool.filter((l) => !usedIds.has(l.id));
    if (cands.length === 0) cands = levelPool;
    const picked = pickOne(cands, rng);
    usedIds.add(picked.id);
    return picked;
  };

  const fightLine = pickOne(FIGHT_LINES, rng);
  usedIds.add(fightLine.id);

  // Web-map floors: each descent floor is a horizontal band of rooms.
  // Most floors have only left/right rooms so you can't drop straight down the center;
  // a couple of floors add a center drop room.
  const laneCenter = { L: -52, C: 0, R: 52 };
  const slots = [];
  const rowsSlots = [];

  for (let fr = 0; fr < rows; fr++) {
    const lanes = centerRows.has(fr) ? ["L", "C", "R"] : ["L", "R"];
    const rowSlots = lanes.map((lane) => {
      const slot = {
        floor: fr + 1,
        rowIndex: fr,
        lane,
        key: `${fr + 1}_${lane}`,
        id: `room_${fr + 1}_${lane}`,
        type: ROOM_TYPES.CHAMBER,
        line: null,
        sideRoom: null,
        special: false,
        isGauntlet: false,
        isFight: false,
        centerDrop: false,
      };
      if (lane === "C") {
        if (gauntletRowIndex >= 0 && fr === gauntletRowIndex) {
          slot.type = ROOM_TYPES.PLINTH_GAUNTLET;
          slot.isGauntlet = true;
          slot.special = true;
        } else {
          slot.centerDrop = true;
          slot.special = true;
        }
      }
      slots.push(slot);
      return slot;
    });
    rowsSlots.push(rowSlots);
  }

  // Rising-Tide Treasury (introduced in Stage 2) is a side vault on the final floor;
  // room types carry over into every subsequent level, so it also appears in Stage 3+.
  {
    const lastRow = rowsSlots[rows - 1];
    // Keep the side vault on an outer room. Shorter webs can have a center
    // drop on the final row, and a drop chute is not a side-vault host.
    const outerSlots = lastRow.filter((slot) => slot.lane !== "C");
    const rtSlot = outerSlots[Math.floor(rng() * outerSlots.length)];
    rtSlot.sideRoom = ROOM_TYPES.RISING_TIDE;
    rtSlot.special = true;
  }

  const takeOuterSlot = () => {
    const cands = slots.filter((s) => s.lane !== "C" && !s.special);
    if (cands.length === 0) return null;
    const picked = pickOne(cands, rng);
    picked.special = true;
    return picked;
  };

  const fightSlot = takeOuterSlot();
  if (fightSlot) {
    fightSlot.type = ROOM_TYPES.FIGHT;
    fightSlot.isFight = true;
  }
  const puzzleSlot = takeOuterSlot();
  if (puzzleSlot) puzzleSlot.sideRoom = ROOM_TYPES.PUZZLE;
  const tombSlot = takeOuterSlot();
  if (tombSlot) tombSlot.sideRoom = ROOM_TYPES.LOCKED_TOMB;

  // Assign room lines: side-room hosts / fights first, then center drop rooms, then outer chambers
  for (const slot of slots) {
    if (slot.isGauntlet) continue;
    if (slot.isFight) {
      slot.line = fightLine;
    } else if (slot.sideRoom) {
      slot.line = pickLine((l) => Boolean(l.puzzleDoor));
    } else if (slot.centerDrop) {
      slot.line = pickLine((l) => l.category === "drop");
    }
  }
  for (const slot of slots) {
    if (slot.isGauntlet || slot.line) continue;
    slot.line = pickLine(
      (l) => l.category === "sprint" || l.category === "gauntlet" || l.category === "chamber",
    );
  }

  const rooms = [];
  const shafts = [];
  const lineIds = [];

  const placeRoom = (id, tier, type, line, cxTarget, yTop, mirrorFlag) => {
    const parsed = parseLine(line, { mirror: mirrorFlag });
    lineIds.push(`${parsed.id}${parsed.mirrored ? ":m" : ""}`);
    const x = Math.round(cxTarget - parsed.w * 0.5);
    const entryX = x + parsed.eCol;
    const exitX = parsed.xCol !== null ? x + parsed.xCol : x + Math.floor(parsed.w * 0.5);
    const room = {
      id,
      tier,
      type,
      lineId: parsed.id,
      category: parsed.category,
      x,
      y: yTop,
      w: parsed.w,
      h: parsed.h,
      entryX,
      exitX,
      entryShaftX: entryX - 2,
      exitShaftX: exitX - 2,
      parsed,
    };
    rooms.push(room);
    return room;
  };

  const makeCorridor = (id, tier, yTop, leftLim, rightLim, shaftXs) => {
    const minS = Math.min(...shaftXs);
    const maxS = Math.max(...shaftXs);
    const cx0 = Math.max(leftLim, minS - 2);
    const cx1 = Math.min(rightLim, maxS + 6);
    const corr = {
      id,
      tier,
      type: ROOM_TYPES.CORRIDOR,
      category: "sprint",
      x: cx0,
      y: yTop,
      w: Math.max(12, cx1 - cx0),
      h: 4,
      entryX: null,
      exitX: null,
      entryShaftX: null,
      exitShaftX: null,
    };
    rooms.push(corr);
    return corr;
  };

  // Tier 0: Entry Hall centered at cx = 0
  const entryRoom = placeRoom("room_0", 0, ROOM_TYPES.ENTRY, ENTRY_LINE, 0, 0, rng() < 0.5);

  let prevRowRooms = [entryRoom];
  let prevBottom = entryRoom.y + entryRoom.h;

  for (let fr = 0; fr < rows; fr++) {
    const corrY = prevBottom + 2;
    const rowY = corrY + 6;
    const rowRooms = [];

    for (const slot of rowsSlots[fr]) {
      if (slot.isGauntlet) {
        const pgW = 42;
        const pgH = 11;
        const pgX = Math.round(-pgW * 0.5);
        const pg = {
          id: "plinth_gauntlet_0",
          tier: slot.floor,
          type: ROOM_TYPES.PLINTH_GAUNTLET,
          category: "gauntlet",
          x: pgX,
          y: rowY,
          w: pgW,
          h: pgH,
          entryX: pgX + 4,
          exitX: pgX + 38,
          entryShaftX: pgX + 2,
          exitShaftX: pgX + 36,
        };
        rooms.push(pg);
        lineIds.push("plinth_gauntlet");
        slot.room = pg;
      } else {
        slot.room = placeRoom(
          slot.id,
          slot.floor,
          slot.type,
          slot.line,
          laneCenter[slot.lane],
          rowY,
          rng() < 0.5,
        );
      }
      rowRooms.push(slot.room);
    }

    const corridor = makeCorridor(
      fr === 0 ? "corr_split" : `corr_${fr}`,
      Math.max(1, fr),
      corrY,
      Math.min(...prevRowRooms.map((r) => r.x), ...rowRooms.map((r) => r.x)),
      Math.max(...prevRowRooms.map((r) => r.x + r.w), ...rowRooms.map((r) => r.x + r.w)),
      [...prevRowRooms.map((r) => r.exitShaftX), ...rowRooms.map((r) => r.entryShaftX)],
    );

    for (const prev of prevRowRooms) {
      shafts.push({
        x: prev.exitShaftX,
        y: prev.y + prev.h,
        w: 4,
        h: corrY - (prev.y + prev.h),
        fromRoomId: prev.id,
        toRoomId: corridor.id,
      });
    }
    for (const next of rowRooms) {
      shafts.push({
        x: next.entryShaftX,
        y: corrY + corridor.h,
        w: 4,
        h: next.y - (corrY + corridor.h),
        fromRoomId: corridor.id,
        toRoomId: next.id,
      });
    }

    prevRowRooms = rowRooms;
    prevBottom = rowY + Math.max(...rowRooms.map((r) => r.h));
  }

  // Lower Convergence Corridor -> Single Extraction Sanctuary
  const botCorrY = prevBottom + 2;
  const extY = botCorrY + 6;
  const extRoom = placeRoom(
    "room_ext",
    rows + 1,
    ROOM_TYPES.EXTRACTION,
    EXTRACTION_LINE,
    0,
    extY,
    rng() < 0.5,
  );
  const botCorr = makeCorridor(
    "corr_converge",
    rows,
    botCorrY,
    Math.min(...prevRowRooms.map((r) => r.x), extRoom.x),
    Math.max(...prevRowRooms.map((r) => r.x + r.w), extRoom.x + extRoom.w),
    [...prevRowRooms.map((r) => r.exitShaftX), extRoom.entryShaftX],
  );
  for (const prev of prevRowRooms) {
    shafts.push({
      x: prev.exitShaftX,
      y: prev.y + prev.h,
      w: 4,
      h: botCorrY - (prev.y + prev.h),
      fromRoomId: prev.id,
      toRoomId: botCorr.id,
    });
  }
  shafts.push({
    x: extRoom.entryShaftX,
    y: botCorrY + botCorr.h,
    w: 4,
    h: extRoom.y - (botCorrY + botCorr.h),
    fromRoomId: botCorr.id,
    toRoomId: extRoom.id,
  });

  // Attach side rooms (Puzzle, Locked Tomb, Rising-Tide Treasury)
  for (const slot of slots) {
    const srType = slot.sideRoom;
    if (!srType) continue;
    const parent = slot.room;
    const side = slot.lane === "L" ? "left" : "right";
    const isRising = srType === ROOM_TYPES.RISING_TIDE;
    const isTomb = srType === ROOM_TYPES.LOCKED_TOMB;
    const pw = isRising ? 22 : isTomb ? 20 : 16;
    const ph = isRising ? 16 : isTomb ? 9 : 8;
    const doorY = parent.y + parent.h - 4;
    const py = isRising ? doorY - 2 : parent.y + parent.h - ph;
    const px = side === "right" ? parent.x + parent.w + 1 : parent.x - pw - 1;
    const doorX = side === "right" ? parent.x + parent.w : px + pw;

    rooms.push({
      id: isRising
        ? `rising_tide_${slot.key}`
        : isTomb
          ? `locked_tomb_${slot.key}`
          : `puzzle_${slot.key}`,
      tier: parent.tier,
      type: srType,
      x: px,
      y: py,
      w: pw,
      h: ph,
      side,
      doorX,
      doorY,
      doorH: 4,
      parentRoomId: parent.id,
    });
  }

  return { rooms, shafts, lineIds };
}

// Stage 2 — 6 descent floors (Stage 1 has 5; +1 floor). Two center drop rooms on floors 3 & 6.
const STAGE2_WEB_ROWS = 6;
const STAGE2_WEB_CENTER_ROWS = new Set([2, 5]);

function generateStage2Layout({ rng, levelPool }) {
  return generateWebStageLayout({
    level: 2,
    rng,
    levelPool,
    rows: STAGE2_WEB_ROWS,
    centerRows: STAGE2_WEB_CENTER_ROWS,
  });
}

// Stage 3 — 7 descent floors (+1 floor over Stage 2). Center floors: 2 (drop), 5 (Plinth Gauntlet), 7 (drop).
const STAGE3_WEB_ROWS = 7;
const STAGE3_WEB_CENTER_ROWS = new Set([1, 4, 6]);
const STAGE3_GAUNTLET_ROW = 4;

function generateStage3Layout({ rng, levelPool }) {
  return generateWebStageLayout({
    level: 3,
    rng,
    levelPool,
    rows: STAGE3_WEB_ROWS,
    centerRows: STAGE3_WEB_CENTER_ROWS,
    gauntletRowIndex: STAGE3_GAUNTLET_ROW,
  });
}

// Stage 4 — 8 descent floors (+1 floor over Stage 3). Center floors: 2 (drop), 5 (Plinth Gauntlet), 8 (drop).
const STAGE4_WEB_ROWS = 8;
const STAGE4_WEB_CENTER_ROWS = new Set([1, 4, 7]);
const STAGE4_GAUNTLET_ROW = 4;

function generateStage4Layout({ rng, levelPool }) {
  return generateWebStageLayout({
    level: 4,
    rng,
    levelPool,
    rows: STAGE4_WEB_ROWS,
    centerRows: STAGE4_WEB_CENTER_ROWS,
    gauntletRowIndex: STAGE4_GAUNTLET_ROW,
  });
}

// Stage 5 — The Uncharted Hull: 9 descent floors (+1 over Stage 4).
// Center floors: 2 (drop), 5 (Plinth Gauntlet), 9 (drop).
const STAGE5_WEB_ROWS = 9;
const STAGE5_WEB_CENTER_ROWS = new Set([1, 4, 8]);
const STAGE5_GAUNTLET_ROW = 4;

function generateStage5Layout({ rng, levelPool }) {
  return generateWebStageLayout({
    level: 5,
    rng,
    levelPool,
    rows: STAGE5_WEB_ROWS,
    centerRows: STAGE5_WEB_CENTER_ROWS,
    gauntletRowIndex: STAGE5_GAUNTLET_ROW,
  });
}

export class TombGenerator {
  static generate({ seed = Date.now(), level = 1, upgradeTierCount = 0, tileConfig = null } = {}) {
    const rng = createRng(seed);
    const maxArrowTraps = tileConfig?.maxArrowTraps ?? 7;
    // Deterministic event-room glyph counts: 3 tiles (Level 1), 4 (Level 2), 5 (Level 3).
    // Each glyph is stepped exactly once; only the order varies.
    const puzzleLength = tileConfig?.puzzleLength ?? Math.min(5, 2 + level);
    const tombSteps = tileConfig?.tombSteps ?? Math.min(5, 2 + level);
    const tombWindow = tileConfig?.tombWindow ?? 1.65;

    const isStage2 = level === 2;
    const isStage3 = level === 3;
    const isStage4 = level === 4;
    const isStage5 = level === 5;
    // Flame-grates & swinging pendulums are Stage 3 hazards. Stage 4 keeps only
    // the carried-over event rooms and gets its own hazard identity instead:
    // curse trigger plates, detonating vessel plinths & weeping-mask effigies.
    const hasFlameGrates = isStage3;
    const maxCursePlates = tileConfig?.maxCursePlates ?? 8;
    const maxVesselPlinths = tileConfig?.maxVesselPlinths ?? 6;
    const maxWeepingMasks = tileConfig?.maxWeepingMasks ?? 6;
    // Stage 5 — The Uncharted Hull hazards: wall-mounted laser sweeps and
    // floor-mounted grav-flux vents.
    const maxLaserSweeps = tileConfig?.maxLaserSweeps ?? 6;
    const maxGravVents = tileConfig?.maxGravVents ?? 12;
    let levelPool = getLinesForLevel(level);
    if (!levelPool || levelPool.length === 0) {
      levelPool = getLinesForLevel(1);
    }

    const rooms = [];
    const shafts = [];
    const lineIds = [];

    if (isStage5) {
      const s5 = generateStage5Layout({ rng, levelPool });
      rooms.push(...s5.rooms);
      shafts.push(...s5.shafts);
      lineIds.push(...s5.lineIds);
    } else if (isStage4) {
      const s4 = generateStage4Layout({ rng, levelPool });
      rooms.push(...s4.rooms);
      shafts.push(...s4.shafts);
      lineIds.push(...s4.lineIds);
    } else if (isStage3) {
      const s3 = generateStage3Layout({ rng, levelPool });
      rooms.push(...s3.rooms);
      shafts.push(...s3.shafts);
      lineIds.push(...s3.lineIds);
    } else if (isStage2) {
      const s2 = generateStage2Layout({ rng, levelPool });
      rooms.push(...s2.rooms);
      shafts.push(...s2.shafts);
      lineIds.push(...s2.lineIds);
    } else {
      const usedIds = new Set();
      const runDir = rng() < 0.5 ? 1 : -1;

      // Pick 1 sculpted Fight Arena
      const fightLine = pickOne(FIGHT_LINES, rng);
      usedIds.add(fightLine.id);

      // Pick 2 distinct chambers compatible with horizontal side rooms (Puzzle + Locked Tomb)
      const puzzleCandidates = levelPool.filter(
        (l) => l.puzzleDoor && !usedIds.has(l.id),
      );
      const puzzleLine = pickOne(puzzleCandidates, rng);
      usedIds.add(puzzleLine.id);

      const lockedTombCandidates = levelPool.filter(
        (l) => l.puzzleDoor && !usedIds.has(l.id),
      );
      const lockedTombLine = pickOne(lockedTombCandidates, rng);
      usedIds.add(lockedTombLine.id);

      // Pick 2 wide horizontal speedrun lines for a sideways-sweeping delve
      const speedSlots = [];
      const sprintCandidates = levelPool.filter(
        (l) => l.category === "sprint" && !usedIds.has(l.id),
      );
      if (sprintCandidates.length > 0) {
        const picked = pickOne(sprintCandidates, rng);
        usedIds.add(picked.id);
        speedSlots.push({
          type: ROOM_TYPES.CHAMBER,
          line: picked,
          isPuzzlePair: false,
          isLockedTombPair: false,
        });
      }

      const wideCandidates = levelPool.filter((l) => {
        if (usedIds.has(l.id)) return false;
        if (l.category === "sprint") return true;
        if (l.category !== "gauntlet") return false;
        const p = parseLine(l, { mirror: false });
        return p.xCol !== null && Math.abs(p.xCol - p.eCol) >= 20;
      });
      if (wideCandidates.length > 0) {
        const picked = pickOne(wideCandidates, rng);
        usedIds.add(picked.id);
        speedSlots.push({
          type: ROOM_TYPES.CHAMBER,
          line: picked,
          isPuzzlePair: false,
          isLockedTombPair: false,
        });
      }

      while (speedSlots.length < 2) {
        const fallback = levelPool.filter((l) => !usedIds.has(l.id));
        if (fallback.length === 0) break;
        const picked = pickOne(fallback, rng);
        usedIds.add(picked.id);
        speedSlots.push({
          type: ROOM_TYPES.CHAMBER,
          line: picked,
          isPuzzlePair: false,
          isLockedTombPair: false,
        });
      }

      const midSlots = shuffle(
        [
          {
            type: ROOM_TYPES.CHAMBER,
            line: puzzleLine,
            isPuzzlePair: true,
            isLockedTombPair: false,
          },
          {
            type: ROOM_TYPES.CHAMBER,
            line: lockedTombLine,
            isPuzzlePair: false,
            isLockedTombPair: true,
          },
          {
            type: ROOM_TYPES.FIGHT,
            line: fightLine,
            isPuzzlePair: false,
            isLockedTombPair: false,
          },
          ...speedSlots,
        ],
        rng,
      );

      const tierSpecs = [
        {
          type: ROOM_TYPES.ENTRY,
          line: ENTRY_LINE,
          isPuzzlePair: false,
          isLockedTombPair: false,
        },
        ...midSlots,
        {
          type: ROOM_TYPES.EXTRACTION,
          line: EXTRACTION_LINE,
          isPuzzlePair: false,
          isLockedTombPair: false,
        },
      ];

      let currentY = 6;
      let prevExitX = 24;
      let prevMainRoom = null;

      for (let t = 0; t < tierSpecs.length; t++) {
        const spec = tierSpecs[t];
        let parsed = parseLine(spec.line, { mirror: false });
        if (spec.line.mirrorable !== false) {
          if (parsed.xCol !== null && parsed.xCol !== parsed.eCol) {
            if (Math.sign(parsed.xCol - parsed.eCol) !== runDir) {
              parsed = parseLine(spec.line, { mirror: true });
            }
          } else if (rng() < 0.5) {
            parsed = parseLine(spec.line, { mirror: true });
          }
        }
        lineIds.push(`${parsed.id}${parsed.mirrored ? ":m" : ""}`);

        if (
          t > 0 &&
          prevMainRoom &&
          prevMainRoom.type !== ROOM_TYPES.FIGHT &&
          spec.type !== ROOM_TYPES.FIGHT &&
          t % 2 === 1
        ) {
          const corrW = 16;
          const corrH = 4;
          const corrY = currentY;
          const corrX = runDir === 1 ? prevExitX - 3 : prevExitX - 13;
          const corrExitX = runDir === 1 ? corrX + 13 : corrX + 3;
          const corridor = {
            id: `corr_${t}`,
            tier: t,
            type: ROOM_TYPES.CORRIDOR,
            category: "sprint",
            x: corrX,
            y: corrY,
            w: corrW,
            h: corrH,
            entryX: prevExitX,
            exitX: corrExitX,
            entryShaftX: prevExitX - 2,
            exitShaftX: corrExitX - 2,
          };
          shafts.push({
            x: prevExitX - 2,
            y: corrY - 2,
            w: 4,
            h: 2,
            fromRoomId: prevMainRoom.id,
            toRoomId: corridor.id,
          });
          rooms.push(corridor);
          prevExitX = corrExitX;
          prevMainRoom = corridor;
          currentY += corrH + 2;
        }

        const x = t === 0 ? 10 : prevExitX - parsed.eCol;
        const entryX = x + parsed.eCol;
        const exitX = parsed.xCol !== null ? x + parsed.xCol : null;

        const room = {
          id: `room_${t}`,
          tier: t,
          type: spec.type,
          lineId: parsed.id,
          category: parsed.category,
          x,
          y: currentY,
          w: parsed.w,
          h: parsed.h,
          entryX,
          exitX,
          entryShaftX: t > 0 ? entryX - 2 : null,
          exitShaftX: exitX !== null ? exitX - 2 : null,
          parsed,
        };
        rooms.push(room);

        if (t > 0 && prevMainRoom) {
          shafts.push({
            x: entryX - 2,
            y: currentY - 2,
            w: 4,
            h: 2,
            fromRoomId: prevMainRoom.id,
            toRoomId: room.id,
          });
        }

        // Attach horizontal side room (Simon Says Puzzle Room or Locked Tomb)
        if (spec.isPuzzlePair || spec.isLockedTombPair) {
          let side = runDir === 1 ? "right" : "left";
          if (parsed.puzzleDoor === "left") side = "left";
          else if (parsed.puzzleDoor === "right") side = "right";

          const isTomb = spec.isLockedTombPair;
          const pw = isTomb ? 20 : 16;
          const ph = isTomb ? 9 : 8;
          const py = room.y + room.h - ph;
          const px = side === "right" ? room.x + room.w + 1 : room.x - pw - 1;
          const doorX = side === "right" ? room.x + room.w : px + pw;

          rooms.push({
            id: isTomb ? `locked_tomb_${t}` : `puzzle_${t}`,
            tier: t,
            type: isTomb ? ROOM_TYPES.LOCKED_TOMB : ROOM_TYPES.PUZZLE,
            x: px,
            y: py,
            w: pw,
            h: ph,
            side,
            doorX,
            doorY: py + ph - 4,
            doorH: 4,
            parentRoomId: room.id,
          });
        }

        if (exitX !== null) {
          prevExitX = exitX;
        }
        currentY += parsed.h + 2;
        prevMainRoom = room;
      }
    }

    // Normalize coordinates so minX >= 6 and minY >= 6
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of rooms) {
      if (r.x < minX) minX = r.x;
      if (r.y < minY) minY = r.y;
      if (r.x + r.w > maxX) maxX = r.x + r.w;
      if (r.y + r.h > maxY) maxY = r.y + r.h;
    }

    const offsetX = 6 - minX;
    const offsetY = 6 - minY;

    for (const r of rooms) {
      r.x += offsetX;
      r.y += offsetY;
      if (r.entryX !== undefined && r.entryX !== null) r.entryX += offsetX;
      if (r.exitX !== undefined && r.exitX !== null) r.exitX += offsetX;
      if (r.entryShaftX !== undefined && r.entryShaftX !== null)
        r.entryShaftX += offsetX;
      if (r.exitShaftX !== undefined && r.exitShaftX !== null)
        r.exitShaftX += offsetX;
      if (r.doorX !== undefined) r.doorX += offsetX;
      if (r.doorY !== undefined) r.doorY += offsetY;
    }
    for (const s of shafts) {
      s.x += offsetX;
      s.y += offsetY;
    }

    const mapWidth = maxX + offsetX + 6;
    const mapHeight = maxY + offsetY + 6;
    const tileMap = new TileMap(mapWidth, mapHeight, TILES.SOLID);

    // Outer 2-tile bedrock border
    for (let tx = 0; tx < mapWidth; tx++) {
      tileMap.set(tx, 0, TILES.BEDROCK);
      tileMap.set(tx, 1, TILES.BEDROCK);
      tileMap.set(tx, mapHeight - 1, TILES.BEDROCK);
      tileMap.set(tx, mapHeight - 2, TILES.BEDROCK);
    }
    for (let ty = 0; ty < mapHeight; ty++) {
      tileMap.set(0, ty, TILES.BEDROCK);
      tileMap.set(1, ty, TILES.BEDROCK);
      tileMap.set(mapWidth - 1, ty, TILES.BEDROCK);
      tileMap.set(mapWidth - 2, ty, TILES.BEDROCK);
    }

    const scarabSpawns = [];
    const lootSpawns = [];
    const braziers = [];
    const pillars = [];
    const props = [];
    const fightRooms = [];
    const puzzleRooms = [];
    const lockedTombs = [];
    const risingTideRooms = [];
    const plinthGauntlets = [];
    const arrowTraps = [];
    const waterPitRows = [];
    const flameGrates = [];
    const pendulums = [];
    const cursePlates = [];
    const vesselPlinths = [];
    const weepingMasks = [];
    const laserSweeps = [];
    const gravVents = [];
    const ceilingSpikes = [];
    const speedPlatforms = [];
    let starGate = null;

    let spawn = { x: 0, y: 0 };
    let extractionRope = { x: 0, topY: 0, bottomY: 0 };

    // Stage 5: alien starship hull props (input/stage5/stage5_props_sheet.jpeg).
    // Ceiling-mounted pieces (truss/rail/light/cable) use anchor "top".
    const propChoices = isStage5
      ? [
          { key: "prop_s5_supply_crate", scale: 0.4, sinkY: 1, wide: false },
          { key: "prop_s5_workbench", scale: 0.4, sinkY: 1, wide: true },
          { key: "prop_s5_nav_console", scale: 0.4, sinkY: 1, wide: false },
          { key: "prop_s5_incubator_pod", scale: 0.42, sinkY: 1, wide: false },
          { key: "prop_s5_claw_arm", scale: 0.4, sinkY: 1, wide: false },
          { key: "prop_s5_hatch_round", scale: 0.4, sinkY: 1, wide: false },
        ]
      // Stage 4: dedicated Hollowed Court decor, sliced from the combined
      // prop sheet (input/stage4/stage4_props_sheet.jpeg). Vessel/plinth
      // silhouettes are intentionally absent — they'd be confused with the
      // detonating vessel hazard.
      : isStage4
      ? [
          { key: "prop_s4_shrouded_sarcophagus", scale: 0.4, sinkY: 1, wide: true },
          { key: "prop_s4_broken_canopic", scale: 0.4, sinkY: 1, wide: false },
          { key: "prop_s4_pharaoh_bust", scale: 0.38, sinkY: 1, wide: false },
          { key: "prop_s4_door_ring_plate", scale: 0.4, sinkY: 1, wide: false },
          { key: "prop_s4_incense_bracket", scale: 0.38, sinkY: 1, wide: false },
          { key: "prop_s4_broken_bolt", scale: 0.4, sinkY: 1, wide: false },
        ]
      : isStage3
      ? [
          { key: "prop_s3_banquet_table", scale: 0.36, sinkY: 1, wide: true },
          { key: "prop_s3_canopic_trio", scale: 0.34, sinkY: 1, wide: false },
          { key: "prop_s3_brazier_stand", scale: 0.36, sinkY: 1, wide: false },
          { key: "prop_s3_chests_baskets", scale: 0.36, sinkY: 1, wide: true },
          { key: "prop_s3_royal_stool", scale: 0.30, sinkY: 1, wide: false },
          { key: "prop_s3_broken_amphorae", scale: 0.34, sinkY: 1, wide: true },
          { key: "prop_s3_weapon_rack", scale: 0.38, sinkY: 1, wide: false },
        ]
      : isStage2
      ? [
          { key: "prop_s2_cattail", scale: 0.34, sinkY: 2, wide: false },
          { key: "prop_s2_reed_tall", scale: 0.34, sinkY: 2, wide: false },
          { key: "prop_s2_papyrus", scale: 0.36, sinkY: 2, wide: false },
          { key: "prop_s2_reed_pair", scale: 0.34, sinkY: 2, wide: false },
          { key: "prop_s2_moss_bush", scale: 0.36, sinkY: 2, wide: true },
          { key: "prop_s2_leaf_bush", scale: 0.36, sinkY: 2, wide: true },
          { key: "prop_s2_fern", scale: 0.36, sinkY: 7, wide: true },
          { key: "prop_s2_vine_bush", scale: 0.36, sinkY: 11, wide: true },
          { key: "prop_s2_grass_clump", scale: 0.34, sinkY: 2, wide: true },
          { key: "prop_s2_lotus", scale: 0.34, sinkY: 2, wide: true },
          { key: "prop_s2_reed_clump", scale: 0.34, sinkY: 2, wide: true },
          { key: "prop_s2_marsh_patch", scale: 0.36, sinkY: 2, wide: true },
          { key: "prop_s2_moss_rocks", scale: 0.36, sinkY: 2, wide: true },
          { key: "prop_s2_tree_stump", scale: 0.36, sinkY: 2, wide: true },
        ]
      : [
          { key: "tomb_pots", scale: 0.56 },
          { key: "tomb_crates", scale: 0.56 },
          { key: "tomb_sarcophagus", scale: 0.62 },
          { key: "tomb_mummy_niche", scale: 0.6 },
          { key: "prop_anubis_statue", scale: 0.44 },
          { key: "prop_horus_statue", scale: 0.44 },
          { key: "prop_mummy_statue", scale: 0.44 },
          { key: "prop_anubis_sarcophagus", scale: 0.44 },
          { key: "prop_sphinx", scale: 0.42 },
          { key: "prop_obelisk", scale: 0.44 },
          { key: "prop_broken_pillar", scale: 0.42 },
          { key: "prop_hoist_bucket", scale: 0.42 },
          { key: "prop_pots_cluster", scale: 0.42 },
          { key: "prop_broken_pot", scale: 0.40 },
          { key: "prop_rubble_blocks", scale: 0.40 },
          { key: "prop_chest_large", scale: 0.42 },
          { key: "prop_chest_small", scale: 0.40 },
          { key: "prop_canopic_chest", scale: 0.40 },
          { key: "prop_stone_table", scale: 0.40 },
          { key: "prop_work_table", scale: 0.40 },
          { key: "prop_gold_pile", scale: 0.38 },
          { key: "prop_tool_basket", scale: 0.40 },
          { key: "prop_supply_sacks", scale: 0.40 },
          { key: "prop_wheelbarrow", scale: 0.40 },
          { key: "prop_sifter", scale: 0.40 },
          { key: "prop_chair", scale: 0.38 },
          { key: "prop_cot", scale: 0.40 },
          { key: "prop_skeleton", scale: 0.38 },
          { key: "prop_wood_ladder", scale: 0.44 },
          { key: "prop_rope_ladder", scale: 0.44 },
        ];

    // Pre-index attached side-room doorways so platform, hazard, and trap randomizers keep them clear
    const doorInfoByParent = new Map();
    for (const r of rooms) {
      if (r.parentRoomId && r.doorX !== undefined) {
        if (!doorInfoByParent.has(r.parentRoomId)) {
          doorInfoByParent.set(r.parentRoomId, []);
        }
        doorInfoByParent.get(r.parentRoomId).push({
          doorX: r.doorX,
          doorY: r.doorY ?? r.y,
          doorH: r.doorH ?? 3,
        });
      }
    }

    // Stamp blueprints and carve corridors, puzzle rooms, locked tombs, rising tide vaults + connecting shafts
    for (const r of rooms) {
      if (r.type === ROOM_TYPES.CORRIDOR) {
        tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
        if (isStage2 || isStage3 || isStage4) {
          for (let bx = r.x + 4; bx <= r.x + r.w - 4; bx += 12) {
            braziers.push({ x: bx * TILE, y: (r.y + 1.5) * TILE });
          }
        } else {
          braziers.push({ x: (r.x + 4) * TILE, y: (r.y + 1.5) * TILE });
          braziers.push({ x: (r.x + r.w - 4) * TILE, y: (r.y + 1.5) * TILE });
        }
        continue;
      }

      if (r.type === ROOM_TYPES.PLINTH_GAUNTLET) {
        plinthGauntlets.push(
          buildPlinthGauntletRoom(
            r,
            tileMap,
            lootSpawns,
            scarabSpawns,
            flameGrates,
            pendulums,
            props,
            braziers,
            rng,
            isStage4,
            isStage5,
          ),
        );
        continue;
      }

      if (
        r.type === ROOM_TYPES.PUZZLE ||
        r.type === ROOM_TYPES.LOCKED_TOMB ||
        r.type === ROOM_TYPES.RISING_TIDE
      ) {
        tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
        tileMap.fillRect(r.doorX, r.doorY, 1, r.doorH, TILES.EMPTY);
        // Clear 2 tiles inside parent room at doorway height so transition is unobstructed
        const parentClearX = r.side === "right" ? r.doorX - 2 : r.doorX + 1;
        for (let py = r.doorY; py < r.doorY + r.doorH; py++) {
          for (let px = parentClearX; px < parentClearX + 2; px++) {
            const t = tileMap.get(px, py);
            if (t === TILES.SOLID || t === TILES.SPIKE || t === TILES.WATER_PIT) {
              tileMap.set(px, py, TILES.EMPTY);
            }
          }
        }
        if (r.type === ROOM_TYPES.RISING_TIDE) {
          risingTideRooms.push(
            buildRisingTideInterior(
              r,
              tileMap,
              lootSpawns,
              props,
              braziers,
              rng,
              hasFlameGrates,
              isStage4,
              isStage5,
            ),
          );
        }
        continue;
      }

      const { rows } = r.parsed;
      const localScarabs = [];
      const localProps = [];
      const pendingWaterPits = [];
      const roomLootStartIdx = lootSpawns.length;
      const roomGrateStartIdx = flameGrates.length;
      let fightReward = null;

      for (let cy = 0; cy < r.h; cy++) {
        const rowStr = rows[cy];
        const ty = r.y + cy;
        for (let cx = 0; cx < r.w; cx++) {
          const ch = rowStr[cx];
          const tx = r.x + cx;

          if (ch === "#") {
            tileMap.set(tx, ty, TILES.SOLID);
          } else if (ch === "-") {
            tileMap.set(tx, ty, TILES.PLATFORM);
          } else if (ch === "^") {
            if (isStage2) {
              tileMap.set(tx, ty, TILES.EMPTY);
              pendingWaterPits.push({ tx, ty });
            } else if (hasFlameGrates) {
              tileMap.set(tx, ty, TILES.EMPTY);
              flameGrates.push({
                id: `grate_${flameGrates.length}`,
                x: (tx + 0.5) * TILE,
                floorY: (ty + 1) * TILE,
                w: 38,
                h: 68,
                dormant: false,
                enhanced: false,
                plinthRoomId: null,
                waveGroup: 0,
                telegraphDuration: 0.55,
                activeDuration: 1.4,
                dormantDuration: 1.5,
                phase: rng() * 3.45,
                state: "dormant",
                emberTimer: 0,
              });
            } else if (isStage4) {
              // Level 4: hollow the glyph tile; curse trigger plates are placed
              // by the dedicated hazard pass below (spacing + cap enforced there).
              tileMap.set(tx, ty, TILES.EMPTY);
            } else {
              tileMap.set(tx, ty, TILES.SPIKE);
            }
          } else {
            tileMap.set(tx, ty, TILES.EMPTY);
            if (ch === "L") {
              lootSpawns.push({
                x: (tx + 0.5) * TILE,
                y: (ty + 1) * TILE,
                guaranteedGilded: false,
                gildedChance: 1 / 7,
              });
            } else if (ch === "G") {
              lootSpawns.push({
                x: (tx + 0.5) * TILE,
                y: (ty + 1) * TILE,
                guaranteedGilded: false,
                gildedChance: 1 / 7,
              });
            } else if (ch === "S") {
              localScarabs.push({ x: (tx + 0.5) * TILE, y: (ty + 1) * TILE });
            } else if (ch === "B") {
              braziers.push({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
            } else if (ch === "C") {
              localProps.push({ tx, ty });
            } else if (ch === "R") {
              fightReward = { x: (tx + 0.5) * TILE, y: (ty + 1) * TILE };
            }
          }
        }
      }

      // Safety pass: ensure entry/exit 4-wide shaft openings & drop lane have no solid blocks or hazards
      const clearedPitCols = new Set();
      if (r.entryShaftX !== null) {
        for (let sx = r.entryShaftX; sx < r.entryShaftX + 4; sx++) {
          for (let sy = r.y; sy <= r.y + 1 && sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.SPIKE || t === TILES.WATER_PIT) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
          }
          for (let sy = r.y; sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.PLATFORM) break;
            if (t === TILES.SPIKE || t === TILES.WATER_PIT) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
            clearedPitCols.add(`${sx},${sy}`);
          }
        }
      }
      if (r.exitShaftX !== null) {
        for (let sx = r.exitShaftX; sx < r.exitShaftX + 4; sx++) {
          for (let sy = Math.max(r.y, r.y + r.h - 2); sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.SPIKE || t === TILES.WATER_PIT) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
            clearedPitCols.add(`${sx},${sy}`);
          }
        }
      }

      // Randomize platforms and floor hazards safely per run
      const roomLoot = lootSpawns.slice(roomLootStartIdx);
      const attachedDoors = doorInfoByParent.get(r.id) || [];
      if (
        r.type === ROOM_TYPES.ENTRY ||
        r.type === ROOM_TYPES.CHAMBER ||
        r.type === ROOM_TYPES.FIGHT ||
        r.type === ROOM_TYPES.EXTRACTION
      ) {
        randomizeRoomPlatforms(r, tileMap, roomLoot, localScarabs, attachedDoors, rng);
      }
      if (r.type === ROOM_TYPES.CHAMBER) {
        randomizeRoomFloorHazards(
          r,
          tileMap,
          pendingWaterPits,
          flameGrates,
          roomGrateStartIdx,
          attachedDoors,
          isStage2,
          hasFlameGrates,
          rng,
        );
      }

      // Recess Stage 2 water pits into the solid ground tile directly underneath
      for (const wp of pendingWaterPits) {
        if (clearedPitCols.has(`${wp.tx},${wp.ty}`)) continue;
        if (
          tileMap.get(wp.tx, wp.ty + 1) === TILES.SOLID &&
          tileMap.get(wp.tx, wp.ty + 2) !== TILES.EMPTY
        ) {
          tileMap.set(wp.tx, wp.ty + 1, TILES.WATER_PIT);
        }
      }

      // Register enemy spawns
      if (r.type === ROOM_TYPES.FIGHT) {
        const fightLineup = isStage5
          ? STAGE5_ENEMY_CYCLE
          : isStage4
            ? STAGE4_ENEMY_CYCLE
            : isStage3
              ? STAGE3_ENEMY_CYCLE
              : isStage2
                ? STAGE2_ENEMY_CYCLE
                : ["anubis", "scorpion", "mummy", "scarab"];
        const count =
          isStage4 || isStage5
            ? Math.min(localScarabs.length, upgradeTierCount >= 2 ? 7 : 6)
            : isStage2 || isStage3
              ? Math.min(localScarabs.length, upgradeTierCount >= 2 ? 6 : 5)
              : Math.min(localScarabs.length, upgradeTierCount >= 2 ? 4 : 3);
        for (let i = 0; i < count; i++) {
          scarabSpawns.push({
            x: localScarabs[i].x,
            y: localScarabs[i].y,
            roomId: r.id,
            kind: fightLineup[i % fightLineup.length],
          });
        }
      } else {
        const anubisChance = r.tier >= 4 ? 0.2 : 0.1;
        for (const sp of localScarabs) {
          let kind;
          if (isStage5) {
            kind = pickStage5Enemy(rng, r.tier);
          } else if (isStage4) {
            kind = pickStage4Enemy(rng, r.tier);
          } else if (isStage3) {
            kind = pickStage3Enemy(rng, r.tier);
          } else if (isStage2) {
            kind = pickStage2Enemy(rng, r.tier);
          } else {
            const roll = rng();
            kind =
              roll < anubisChance
                ? "anubis"
                : roll < anubisChance + 0.25
                  ? "scorpion"
                  : roll < anubisChance + 0.5
                    ? "mummy"
                    : "scarab";
          }
          // Stage 5 flyers hover from their ceiling altitude, not the floor.
          let spawnY = sp.y;
          if (isStage5 && (kind === "optic_orb" || kind === "rail_cutter")) {
            const tx = Math.floor(sp.x / TILE);
            let ty = Math.floor(sp.y / TILE);
            let guard = 0;
            while (ty > 2 && !tileMap.isSolid(tx, ty - 1) && guard < 14) {
              ty--;
              guard++;
            }
            spawnY = (ty + 4) * TILE;
          }
          scarabSpawns.push({ x: sp.x, y: spawnY, roomId: null, kind });
        }
      }

      // Place decorative props resting on nearest floor/platform below marker
      for (const lp of localProps) {
        let floorTy = r.y + r.h;
        for (let scanY = lp.ty + 1; scanY < r.y + r.h; scanY++) {
          if (tileMap.isSolid(lp.tx, scanY) || tileMap.isPlatform(lp.tx, scanY)) {
            floorTy = scanY;
            break;
          }
        }
        const chosen = pickOne(propChoices, rng);
        // Only rest the prop where its full drawn footprint is supported —
        // small platforms & ledge edges get no prop rather than an
        // overhanging one.
        if (!canSupportFloorProp(tileMap, lp.tx, floorTy, chosen)) continue;
        props.push({
          key: chosen.key,
          x: (lp.tx + 0.5) * TILE,
          bottomY: floorTy * TILE,
          scale: chosen.scale,
          sinkY: chosen.sinkY || 0,
          wide: Boolean(chosen.wide),
        });
      }

      const floorY = r.y + r.h;

      if (r.type === ROOM_TYPES.ENTRY) {
        spawn = {
          x: r.entryX * TILE,
          y: (r.y + 2) * TILE,
        };
      } else if (r.type === ROOM_TYPES.FIGHT) {
        const doorTiles = [];
        if (r.entryShaftX !== null) {
          for (let dx = 0; dx < 4; dx++) {
            doorTiles.push({ tx: r.entryShaftX + dx, ty: r.y - 1 });
            doorTiles.push({ tx: r.entryShaftX + dx, ty: r.y - 2 });
          }
        }
        if (r.exitShaftX !== null) {
          for (let dx = 0; dx < 4; dx++) {
            doorTiles.push({ tx: r.exitShaftX + dx, ty: floorY });
            doorTiles.push({ tx: r.exitShaftX + dx, ty: floorY + 1 });
          }
        }
        fightRooms.push({
          id: r.id,
          x: r.x * TILE,
          y: r.y * TILE,
          w: r.w * TILE,
          h: r.h * TILE,
          triggerRect: {
            x: (r.x + 1.2) * TILE,
            y: (r.y + 2.2) * TILE,
            w: (r.w - 2.4) * TILE,
            h: (r.h - 2.6) * TILE,
          },
          doorTiles,
          rewardPos: fightReward || {
            x: (r.x + Math.floor(r.w / 2)) * TILE,
            y: (floorY - 1.5) * TILE,
          },
          locked: false,
          cleared: false,
        });
      } else if (r.type === ROOM_TYPES.EXTRACTION) {
        const ropeTx = r.x + Math.floor(r.w / 2);
        extractionRope = {
          x: ropeTx * TILE,
          topY: (r.y + 0.5) * TILE,
          bottomY: floorY * TILE,
        };
        // Stage 5: the extraction rope is replaced by the Star-Gate portal
        // (same interact/respawn zone, different art — see WorldRenderer).
        if (isStage5) {
          starGate = {
            x: (ropeTx + 0.5) * TILE,
            floorY: floorY * TILE,
            roomId: r.id,
          };
        }
        pillars.push({ x: (r.x + 4) * TILE, topY: r.y * TILE, bottomY: floorY * TILE });
        pillars.push({
          x: (r.x + r.w - 4) * TILE,
          topY: r.y * TILE,
          bottomY: floorY * TILE,
        });
      }
    }

    // Carve connecting vertical shafts
    for (const s of shafts) {
      tileMap.fillRect(s.x, s.y, s.w, s.h, TILES.EMPTY);
    }

    // In Stage 2, recess stackable water pit rows into wide corridor & big
    // chamber floors (away from shafts). Flood zones are the stage signature,
    // so they are dense: corridors >=18 wide carry up to 3 pools spaced ~8
    // tiles apart, and every large chamber gets one mid-floor pool.
    if (isStage2) {
      for (const r of rooms) {
        const isWideCorridor = r.type === ROOM_TYPES.CORRIDOR && r.w >= 18;
        const isBigChamber = r.type === ROOM_TYPES.CHAMBER && r.w >= 16;
        if (!isWideCorridor && !isBigChamber) continue;
        const floorTy = r.y + r.h;
        const isNearShaft = (tx) =>
          shafts.some(
            (s) =>
              tx >= s.x - 2 &&
              tx <= s.x + s.w + 1 &&
              s.y + s.h >= r.y - 1 &&
              s.y <= r.y + r.h + 1,
          );
        const step = isWideCorridor ? 8 : 11;
        const maxRows = isWideCorridor ? 3 : 1;
        const candidates = [];
        for (let tx = r.x + 5; tx <= r.x + r.w - 8; tx += step) {
          if (!isNearShaft(tx) && !isNearShaft(tx + 1) && !isNearShaft(tx + 2)) {
            candidates.push(tx);
          }
        }
        for (let i = 0; i < Math.min(maxRows, candidates.length); i++) {
          const startTx = candidates[i];
          const len = 3;
          for (let dx = 0; dx < len; dx++) {
            if (
              tileMap.get(startTx + dx, floorTy) === TILES.SOLID &&
              tileMap.get(startTx + dx, floorTy + 1) !== TILES.EMPTY
            ) {
              tileMap.set(startTx + dx, floorTy, TILES.WATER_PIT);
            }
          }
        }
      }
    }

    // Stage 3 flame-grate density pass: beyond the hand-placed template
    // grates, every regular chamber/corridor gets 1-2 extra grates on
    // validated floor spans (solid ground, 2 tiles of headroom, clear of
    // shafts, doors and other grates by 4 tiles). Flame fields are the
    // stage signature hazard.
    if (isStage3) {
      for (const r of rooms) {
        if (r.type !== ROOM_TYPES.CHAMBER && r.type !== ROOM_TYPES.CORRIDOR) continue;
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        const spots = [];
        for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
          if (!tileMap.isSolid(tx, floorTy)) continue;
          if (tileMap.get(tx, floorTy - 1) !== TILES.EMPTY) continue;
          if (tileMap.get(tx, floorTy - 2) !== TILES.EMPTY) continue;
          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) continue;
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) continue;
          if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) continue;
          spots.push(tx);
        }
        shuffle(spots, rng);
        const target = r.type === ROOM_TYPES.CHAMBER ? (rng() < 0.5 ? 1 : 2) : 1;
        let placed = 0;
        for (const tx of spots) {
          if (placed >= target) break;
          const gx = (tx + 0.5) * TILE;
          const floorYPx = floorTy * TILE;
          // Keep a 4-tile breathing gap from every existing grate (template,
          // gauntlet or freshly placed) so columns never wall off a lane.
          if (
            flameGrates.some(
              (g) =>
                Math.abs(g.x - gx) < TILE * 4 &&
                Math.abs(g.floorY - floorYPx) < TILE * 1.5,
            )
          ) {
            continue;
          }
          flameGrates.push({
            id: `grate_${flameGrates.length}`,
            x: gx,
            floorY: floorYPx,
            w: 38,
            h: 68,
            dormant: false,
            enhanced: false,
            plinthRoomId: null,
            waveGroup: 0,
            telegraphDuration: 0.55,
            activeDuration: 1.4,
            dormantDuration: 1.5,
            phase: rng() * 3.45,
            state: "dormant",
            emberTimer: 0,
          });
          placed++;
        }
      }
    }

    if (isStage2) {
      // Light extra pass of Stage 2 flora props along flat floor tiles
      for (const r of rooms) {
        if (
          r.type === ROOM_TYPES.PUZZLE ||
          r.type === ROOM_TYPES.LOCKED_TOMB ||
          r.type === ROOM_TYPES.RISING_TIDE ||
          r.type === ROOM_TYPES.ENTRY
        ) {
          continue;
        }
        const floorTy = r.y + r.h;
        for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx += 9) {
          if (rng() > 0.55) continue;
          const chosen = pickOne(propChoices, rng);
          if (canSupportFloorProp(tileMap, tx, floorTy, chosen)) {
            props.push({
              key: chosen.key,
              x: (tx + 0.5) * TILE,
              bottomY: floorTy * TILE,
              scale: chosen.scale,
              sinkY: chosen.sinkY || 0,
              wide: Boolean(chosen.wide),
            });
          }
        }
      }

      // Boost Stage 2 enemy density across Fight Rooms, Chambers, and Weave Corridors
      for (const r of rooms) {
        if (r.type === ROOM_TYPES.FIGHT) {
          const targetFight = upgradeTierCount >= 2 ? 6 : 5;
          const existing = scarabSpawns.filter((s) => s.roomId === r.id);
          const fightSpots = [];
          for (let ty = r.y + 3; ty <= r.y + r.h; ty++) {
            for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
              if (
                r.entryShaftX !== null &&
                Math.abs(tx - (r.entryShaftX + 1.5)) < 4
              ) {
                continue;
              }
              if (
                (tileMap.isSolid(tx, ty) || tileMap.isPlatform(tx, ty)) &&
                tileMap.get(tx, ty - 1) === TILES.EMPTY &&
                tileMap.get(tx, ty - 2) === TILES.EMPTY
              ) {
                fightSpots.push({ tx, ty });
              }
            }
          }
          const shuffledFight = shuffle(fightSpots, rng);
          let nextIdx = existing.length;
          for (const spot of shuffledFight) {
            if (existing.length >= targetFight) break;
            const wx = (spot.tx + 0.5) * TILE;
            const wy = spot.ty * TILE;
            if (
              existing.some(
                (e) =>
                  Math.abs(e.x - wx) < TILE * 3.5 &&
                  Math.abs(e.y - wy) < TILE * 2,
              )
            ) {
              continue;
            }
            const added = {
              x: wx,
              y: wy,
              roomId: r.id,
              kind: STAGE2_ENEMY_CYCLE[nextIdx % STAGE2_ENEMY_CYCLE.length],
            };
            existing.push(added);
            scarabSpawns.push(added);
            nextIdx++;
          }
        } else if (r.type === ROOM_TYPES.CORRIDOR) {
          const floorTy = r.y + r.h;
          const isNearShaft = (tx) =>
            shafts.some(
              (s) =>
                tx >= s.x - 3 &&
                tx <= s.x + s.w + 2 &&
                s.y + s.h >= r.y - 1 &&
                s.y <= r.y + r.h + 1,
            );
          for (let tx = r.x + 5; tx <= r.x + r.w - 6; tx += 17) {
            const jx = Math.min(
              r.x + r.w - 4,
              Math.max(r.x + 4, tx + Math.floor((rng() - 0.5) * 4)),
            );
            if (isNearShaft(jx)) continue;
            if (
              tileMap.isSolid(jx, floorTy) &&
              tileMap.get(jx, floorTy - 1) === TILES.EMPTY &&
              tileMap.get(jx, floorTy - 2) === TILES.EMPTY
            ) {
              scarabSpawns.push({
                x: (jx + 0.5) * TILE,
                y: floorTy * TILE,
                roomId: null,
                kind: pickStage2Enemy(rng, r.tier),
              });
            }
          }
        } else if (r.type === ROOM_TYPES.CHAMBER) {
          const roomMinX = r.x * TILE;
          const roomMaxX = (r.x + r.w) * TILE;
          const roomMinY = r.y * TILE;
          const roomMaxY = (r.y + r.h) * TILE;
          const existing = scarabSpawns.filter(
            (s) =>
              s.x >= roomMinX &&
              s.x <= roomMaxX &&
              s.y >= roomMinY &&
              s.y <= roomMaxY,
          );
          const spots = [];
          for (let ty = r.y + 3; ty <= r.y + r.h; ty++) {
            for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
              if (
                r.entryShaftX !== null &&
                Math.abs(tx - (r.entryShaftX + 1.5)) < 4
              ) {
                continue;
              }
              if (
                r.exitShaftX !== null &&
                Math.abs(tx - (r.exitShaftX + 1.5)) < 4
              ) {
                continue;
              }
              const solidFloor = tileMap.isSolid(tx, ty);
              const widePlatform =
                tileMap.isPlatform(tx, ty) &&
                tileMap.isPlatform(tx - 1, ty) &&
                tileMap.isPlatform(tx + 1, ty);
              if (
                (solidFloor || widePlatform) &&
                tileMap.get(tx, ty - 1) === TILES.EMPTY &&
                tileMap.get(tx, ty - 2) === TILES.EMPTY
              ) {
                spots.push({ tx, ty });
              }
            }
          }
          const shuffledSpots = shuffle(spots, rng);
          let addedCount = 0;
          for (const spot of shuffledSpots) {
            if (addedCount >= 3) break;
            const wx = (spot.tx + 0.5) * TILE;
            const wy = spot.ty * TILE;
            if (
              existing.some(
                (e) =>
                  Math.abs(e.x - wx) < TILE * 4.5 &&
                  Math.abs(e.y - wy) < TILE * 2,
              )
            ) {
              continue;
            }
            const sp = {
              x: wx,
              y: wy,
              roomId: null,
              kind: pickStage2Enemy(rng, r.tier),
            };
            existing.push(sp);
            scarabSpawns.push(sp);
            addedCount++;
          }
        }
      }
    }

    // Group contiguous horizontal WATER_PIT tiles into animated waterPitRows
    for (let ty = 0; ty < mapHeight; ty++) {
      let tx = 0;
      while (tx < mapWidth) {
        if (tileMap.isWaterPit(tx, ty)) {
          const txStart = tx;
          while (tx < mapWidth && tileMap.isWaterPit(tx, ty)) {
            tx++;
          }
          waterPitRows.push({
            txStart,
            txEnd: tx - 1,
            ty,
            phase: rng() * 3.6,
            period: 3.6,
            telegraphStart: 1.8,
            gushStart: 2.55,
            gushEnd: 3.15,
            isTelegraph: false,
            isGushing: false,
            splashTimer: 0,
          });
        } else {
          tx++;
        }
      }
    }

    // Populate Puzzle Room obelisks & floor glyphs
    for (const r of rooms) {
      if (r.type !== ROOM_TYPES.PUZZLE) continue;
      const floorY = r.y + r.h;
      const fromLeft = r.side === "right";
      const obeliskTx = fromLeft ? r.x + 3 : r.x + r.w - 4;
      // Spread the level's glyph count evenly between obelisk & reward.
      const firstTx = fromLeft ? r.x + 6 : r.x + r.w - 13;
      const lastTx = fromLeft ? r.x + 13 : r.x + r.w - 6;
      const tileXs = [];
      for (let i = 0; i < puzzleLength; i++) {
        tileXs.push(
          puzzleLength > 1 ? firstTx + ((lastTx - firstTx) * i) / (puzzleLength - 1) : firstTx,
        );
      }
      const rewardTx = fromLeft ? r.x + r.w - 2.5 : r.x + 2.5;

      const glyphDefs = [
        { name: "Sun Ankh", color: "#e5a23c" },
        { name: "Verdigris Eye", color: "#4db6ac" },
        { name: "Royal Scarab", color: "#f2c94c" },
        { name: "Jackal Sigil", color: "#a569bd" },
        { name: "Nile Moon", color: "#5dade2" },
      ];
      const glyphs = glyphDefs.slice(0, puzzleLength).map((def, index) => ({
        index,
        name: def.name,
        color: def.color,
        x: tileXs[index] * TILE,
        y: floorY * TILE,
        litTimer: 0,
      }));

      // Every glyph lights exactly once — fixed count per level, shuffled order.
      const sequence = glyphs.map((g) => g.index);
      for (let i = sequence.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
      }

      puzzleRooms.push({
        id: r.id,
        x: r.x * TILE,
        y: r.y * TILE,
        w: r.w * TILE,
        h: r.h * TILE,
        obelisk: {
          x: (obeliskTx + 0.5) * TILE,
          y: floorY * TILE,
        },
        glyphs,
        sequence,
        state: "idle", // idle | showing | input | solved | failed
        showStep: 0,
        showTimer: 0,
        inputIndex: 0,
        lastSteppedIndex: -1,
        rewardPos: {
          x: rewardTx * TILE,
          y: (floorY - 1.5) * TILE,
        },
      });
    }

    // Populate Locked Tomb quick-reaction trial rooms
    for (const r of rooms) {
      if (r.type !== ROOM_TYPES.LOCKED_TOMB) continue;
      const floorY = r.y + r.h;
      const centerTx = r.x + r.w * 0.5;
      const centerX = centerTx * TILE;
      // Same deterministic scaling as the Obelisk puzzle: 3/4/5 glyphs by level,
      // each stepped exactly once. Odd counts shift half a spacing off the
      // sarcophagus so no glyph hides beneath it.
      const cryptSpread = 2.3;
      const cryptShift =
        tombSteps % 2 === 1 ? (r.side === "right" ? cryptSpread / 2 : -cryptSpread / 2) : 0;
      const offsets = Array.from(
        { length: tombSteps },
        (_, i) => (i - (tombSteps - 1) / 2) * cryptSpread + cryptShift,
      );
      const glyphs = offsets.map((off, index) => ({
        index,
        color: "#c39bd3",
        x: (centerTx + off) * TILE,
        y: floorY * TILE,
        litTimer: 0,
      }));

      // Every glyph lights exactly once — fixed count per level, shuffled order.
      const sequence = glyphs.map((g) => g.index);
      for (let i = sequence.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
      }

      braziers.push({ x: (r.x + 3) * TILE, y: (r.y + 3) * TILE });
      braziers.push({ x: (r.x + r.w - 3) * TILE, y: (r.y + 3) * TILE });

      const doorTiles = [];
      if (r.doorX !== undefined && r.doorY !== undefined) {
        for (let dy = 0; dy < (r.doorH || 4); dy++) {
          doorTiles.push({ tx: r.doorX, ty: r.doorY + dy });
        }
      }

      lockedTombs.push({
        id: r.id,
        x: r.x * TILE,
        y: r.y * TILE,
        w: r.w * TILE,
        h: r.h * TILE,
        sarcophagus: { x: centerX, y: floorY * TILE },
        glyphs,
        sequence,
        baseWindow: tombWindow,
        doorTiles,
        locked: false,
        guardian: null,
        lastSteppedIndex: -1,
        state: "sealed", // sealed | active | opened | failed
        stepIndex: 0,
        activeTileIndex: -1,
        stepTimer: 0,
        stepDuration: 0,
        lidOffset: 0,
        openAnimTime: 0,
      });

      // Flank the Locked Tomb sarcophagus with themed statues/stumps (far wall)
      // & a companion prop. Stage 4 uses dedicated Hollowed Court decor; Stage 5
      // uses dedicated Uncharted Hull machinery.
      const farWallTx = r.side === "right" ? r.x + r.w - 2 : r.x + 2;
      props.push({
        key: isStage5
          ? "prop_s5_incubator_pod"
          : isStage4
            ? "prop_s4_pharaoh_bust"
            : isStage3
              ? "prop_s3_brazier_stand"
              : isStage2
                ? "prop_s2_tree_stump"
                : "prop_anubis_statue",
        x: farWallTx * TILE,
        bottomY: floorY * TILE,
        scale: isStage5 ? 0.42 : isStage4 ? 0.4 : isStage3 ? 0.42 : isStage2 ? 0.42 : 0.46,
        sinkY: isStage2 ? 2 : isStage4 || isStage5 ? 1 : 0,
        wide: isStage2,
      });
      props.push({
        key: isStage5
          ? "prop_s5_supply_crate"
          : isStage4
            ? "prop_s4_broken_canopic"
            : isStage3
              ? "prop_s3_canopic_trio"
              : isStage2
                ? "prop_s2_lotus"
                : "prop_gold_pile",
        x: centerX + (r.side === "right" ? 56 : -56),
        bottomY: floorY * TILE,
        scale: isStage5 ? 0.4 : isStage4 ? 0.4 : isStage3 ? 0.36 : isStage2 ? 0.34 : 0.38,
        sinkY: isStage2 ? 2 : isStage4 || isStage5 ? 1 : 0,
        wide: isStage2,
      });
    }

    // Ceiling & wall-hanging props in corridors, fight arenas, chambers (Stage 2+)
    // & locked tombs. Level 4 hangs chains, bells, drapes, banners & crumbled
    // masonry corners from the Hollowed Court prop sheet; Level 5 hangs only
    // Uncharted Hull machinery (no Stage 1 decor may bleed into the hull).
    const ceilingChoices = isStage5
      ? [
          { key: "prop_s5_arch_truss", scale: 0.42 },
          { key: "prop_s5_ceiling_rail", scale: 0.4 },
          { key: "prop_s5_ceiling_light", scale: 0.38 },
          { key: "prop_s5_cable_bundle", scale: 0.4 },
          { key: "prop_s5_pipe_bundle", scale: 0.4 },
        ]
      : isStage4
      ? [
          { key: "prop_s4_hanging_chains", scale: 0.4 },
          { key: "prop_s4_hanging_bell", scale: 0.38 },
          { key: "prop_s4_drape", scale: 0.44 },
          { key: "prop_s4_banner", scale: 0.4 },
          { key: "prop_s4_rubble_corner", scale: 0.42 },
        ]
      : isStage3
        ? [
            { key: "prop_s3_chandelier", scale: 0.42 },
            { key: "prop_s3_gold_chains", scale: 0.38 },
            { key: "prop_s3_crimson_drape", scale: 0.42 },
            { key: "prop_s3_royal_banner", scale: 0.40 },
          ]
        : isStage2
          ? [
              { key: "prop_s2_vines_a", scale: 0.40 },
              { key: "prop_s2_vines_b", scale: 0.40 },
            ]
          : [
              { key: "prop_banner", scale: 0.42 },
              { key: "prop_chains", scale: 0.40 },
              { key: "prop_cobweb_beam", scale: 0.44 },
              { key: "prop_coiled_rope", scale: 0.38 },
              { key: "prop_canteens", scale: 0.38 },
            ];
    if (ceilingChoices.length > 0)
    for (const r of rooms) {
      if (
        r.type !== ROOM_TYPES.CORRIDOR &&
        r.type !== ROOM_TYPES.FIGHT &&
        r.type !== ROOM_TYPES.LOCKED_TOMB &&
        !((isStage2 || isStage3 || isStage4 || isStage5) && r.type === ROOM_TYPES.CHAMBER)
      ) {
        continue;
      }
      const skipEntry = r.entryShaftX ?? -999;
      const candidateTxs = [];
      for (let tx = r.x + 2; tx <= r.x + r.w - 3; tx += 4) {
        if (tx >= skipEntry - 1 && tx <= skipEntry + 4) continue;
        if (
          tileMap.get(tx, r.y - 1) === TILES.SOLID &&
          tileMap.get(tx, r.y) === TILES.EMPTY &&
          tileMap.get(tx, r.y + 1) === TILES.EMPTY
        ) {
          candidateTxs.push(tx);
        }
      }
      if (candidateTxs.length === 0) continue;
      // Corridors are low & narrow — a single hanging prop keeps them readable
      // instead of curtain-ing the whole lane.
      const maxHang = r.type === ROOM_TYPES.CORRIDOR ? 1 : 2;
      const count = Math.min(maxHang, candidateTxs.length);
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(((i + 0.5) * candidateTxs.length) / count);
        const tx = candidateTxs[idx];
        const chosen = pickOne(ceilingChoices, rng);
        props.push({
          key: chosen.key,
          x: (tx + 0.5) * TILE,
          topY: r.y * TILE,
          anchor: "top",
          scale: chosen.scale,
          // Clamp how far hanging art may droop (corridors are ~4 tiles tall,
          // so a full-size bell would reach the floor and read as a floor prop).
          maxDrop: Math.round(r.h * TILE * 0.55),
        });
      }
    }

    // Populate red-telegraphed Arrow / Wave Trap sensors across shuffled Rooms & Corridors
    const trapEligibleRooms = shuffle(
      rooms.filter((r) => r.type === ROOM_TYPES.CHAMBER || r.type === ROOM_TYPES.CORRIDOR),
      rng,
    );
    const pickedByRoomId = new Map();

    const collectRoomTrapCandidates = (r) => {
      const attachedDoors = doorInfoByParent.get(r.id) || [];
      const candidates = [];

      for (let floorTy = r.y + 2; floorTy <= r.y + r.h; floorTy++) {
        const ty = floorTy - 1;
        for (let tx = r.x + 1; tx < r.x + r.w - 1; tx++) {
          const floorTile = tileMap.get(tx, floorTy);
          const validFloor = isStage2
            ? floorTile === TILES.SOLID || floorTile === TILES.BEDROCK
            : floorTile === TILES.SOLID ||
              floorTile === TILES.BEDROCK ||
              floorTile === TILES.PLATFORM;
          if (!validFloor) continue;
          if (tileMap.get(tx, ty) !== TILES.EMPTY) continue;
          if (tileMap.get(tx, floorTy - 2) !== TILES.EMPTY) continue;

          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) {
            continue;
          }
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) {
            continue;
          }
          if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) {
            continue;
          }
          if (
            tileMap.isSpike(tx - 1, ty) ||
            tileMap.isSpike(tx + 1, ty) ||
            tileMap.isWaterPit(tx - 1, floorTy) ||
            tileMap.isWaterPit(tx + 1, floorTy)
          ) {
            continue;
          }
          if (
            hasFlameGrates &&
            flameGrates.some(
              (g) =>
                Math.abs(g.x - (tx + 0.5) * TILE) < TILE * 1.5 &&
                Math.abs(g.floorY - floorTy * TILE) < TILE * 1.2,
            )
          ) {
            continue;
          }

          // Cast both left and right up to 20 tiles so sensors can appear across room middles too
          const validWalls = [];
          for (const d of [-1, 1]) {
            for (let dist = 1; dist <= 20; dist++) {
              const cx = tx + d * dist;
              const t = tileMap.get(cx, ty);
              if (t === TILES.SOLID || t === TILES.BEDROCK) {
                if (dist >= 3 && cx >= r.x - 1 && cx <= r.x + r.w) {
                  validWalls.push({ wallTx: cx, dir: -d, dist });
                }
                break;
              }
              if (t !== TILES.EMPTY) break;
            }
          }

          if (validWalls.length > 0) {
            const wall = pickOne(validWalls, rng);
            candidates.push({
              tx,
              floorTy,
              wallTx: wall.wallTx,
              dir: wall.dir,
            });
          }
        }
      }

      return shuffle(candidates, rng);
    };

    const placeTrapsFromPass = (roomList, capFn) => {
      for (const r of roomList) {
        if (arrowTraps.length >= maxArrowTraps) break;
        const pickedInRoom = pickedByRoomId.get(r.id) || [];
        const roomCap = capFn(r);
        if (pickedInRoom.length >= roomCap) continue;

        const shuffled = collectRoomTrapCandidates(r);
        for (const c of shuffled) {
          if (arrowTraps.length >= maxArrowTraps || pickedInRoom.length >= roomCap) {
            break;
          }
          if (
            pickedInRoom.some(
              (p) => Math.abs(p.tx - c.tx) < 6 && Math.abs(p.floorTy - c.floorTy) <= 2,
            )
          ) {
            continue;
          }
          pickedInRoom.push(c);
          const emitterX = c.dir === 1 ? (c.wallTx + 1) * TILE : c.wallTx * TILE;
          arrowTraps.push({
            id: `trap_${arrowTraps.length}`,
            kind: isStage2 ? "wave" : "arrow",
            padX: (c.tx + 0.5) * TILE,
            padY: c.floorTy * TILE,
            emitterX,
            emitterY: (c.floorTy - 1) * TILE + 12,
            dir: c.dir,
            revealed: false,
            litTimer: 0,
            cooldownTimer: 0,
            fireFlashTimer: 0,
            playerOnPad: false,
          });
        }
        pickedByRoomId.set(r.id, pickedInRoom);
      }
    };

    // Pass 1: spread traps across shuffled rooms with varied caps
    placeTrapsFromPass(trapEligibleRooms, (r) =>
      r.type === ROOM_TYPES.CORRIDOR ? 1 : rng() < 0.55 ? 2 : 1,
    );
    // Pass 2: if still under maxArrowTraps, allow remaining chambers up to cap 2
    if (arrowTraps.length < maxArrowTraps) {
      placeTrapsFromPass(
        shuffle(
          trapEligibleRooms.filter((r) => r.type === ROOM_TYPES.CHAMBER),
          rng,
        ),
        () => 2,
      );
    }

    // Stage 3 & 4: floor props + extra enemy patrols. Flame-grates & pendulums
    // are Stage 3 only; Level 4 gets its dedicated hazard pass further down.
    if (isStage3 || isStage4) {
      const hazardCycle = isStage4 ? STAGE4_ENEMY_CYCLE : STAGE3_ENEMY_CYCLE;
      const pickHazardStageEnemy = (tier) =>
        isStage4 ? pickStage4Enemy(rng, tier) : pickStage3Enemy(rng, tier);
      for (const r of rooms) {
        if (
          r.type === ROOM_TYPES.PUZZLE ||
          r.type === ROOM_TYPES.LOCKED_TOMB ||
          r.type === ROOM_TYPES.PLINTH_GAUNTLET ||
          r.type === ROOM_TYPES.ENTRY
        ) {
          continue;
        }
        // Level 4 corridors are speedrun lanes — decor stays sparse (wide
        // spacing, low odds) instead of carpeting the lane like Stage 3.
        const isCorridor = r.type === ROOM_TYPES.CORRIDOR;
        const step = isStage4 && isCorridor ? 16 : 10;
        const placeOdds = isStage4 ? (isCorridor ? 0.3 : 0.5) : 0.55;
        const floorTy = r.y + r.h;
        for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx += step) {
          if (rng() > placeOdds) continue;
          const chosen = pickOne(propChoices, rng);
          if (canSupportFloorProp(tileMap, tx, floorTy, chosen)) {
            props.push({
              key: chosen.key,
              x: (tx + 0.5) * TILE,
              bottomY: floorTy * TILE,
              scale: chosen.scale,
              sinkY: chosen.sinkY || 0,
              wide: Boolean(chosen.wide),
            });
          }
        }
      }

      // Standard Swinging Bronze Pendulums in wide chambers & weave corridors (away from shafts)
      // Stage 3 only — Level 4 answers with curse plates, vessel plinths & mask effigies.
      const pendulumRooms = isStage3 ? rooms : [];
      for (const r of pendulumRooms) {
        if (r.type !== ROOM_TYPES.CHAMBER && r.type !== ROOM_TYPES.CORRIDOR) continue;
        if (r.w < 18) continue;
        const isNearShaft = (tx) =>
          shafts.some(
            (s) =>
              tx >= s.x - 4 &&
              tx <= s.x + s.w + 3 &&
              s.y + s.h >= r.y - 2 &&
              s.y <= r.y + r.h + 2,
          );
        const candidates = [];
        for (let tx = r.x + 4; tx <= r.x + r.w - 5; tx++) {
          if (isNearShaft(tx)) continue;
          if (
            tileMap.isSolid(tx, r.y - 1) &&
            tileMap.get(tx, r.y) === TILES.EMPTY &&
            tileMap.get(tx, r.y + 1) === TILES.EMPTY
          ) {
            candidates.push(tx);
          }
        }
        const cap = r.type === ROOM_TYPES.CORRIDOR ? 1 : 2;
        const pickedPend = [];
        for (const tx of shuffle(candidates, rng)) {
          if (pickedPend.length >= cap) break;
          if (pickedPend.some((px) => Math.abs(px - tx) < 9)) continue;
          pickedPend.push(tx);
          const len = r.type === ROOM_TYPES.CORRIDOR ? 104 : 148;
          pendulums.push({
            id: `pend_${pendulums.length}`,
            pivotX: (tx + 0.5) * TILE,
            pivotY: r.y * TILE,
            length: len,
            bladeRadius: r.type === ROOM_TYPES.CORRIDOR ? 24 : 28,
            maxArc: 0.92,
            speed: 2.1,
            phase: rng() * Math.PI * 2,
            angle: 0,
            bladeX: (tx + 0.5) * TILE,
            bladeY: r.y * TILE + len,
            latched: false,
            enhanced: false,
            plinthRoomId: null,
            snapFlash: 0,
            startPhase: 0,
          });
        }
      }

      // Stage 3+ enemy density boost across Fight Rooms, Chambers & Weave Corridors
      for (const r of rooms) {
        if (r.type === ROOM_TYPES.FIGHT) {
          const targetFight = isStage4
            ? upgradeTierCount >= 2
              ? 7
              : 6
            : upgradeTierCount >= 2
              ? 6
              : 5;
          const existing = scarabSpawns.filter((s) => s.roomId === r.id);
          const fightSpots = [];
          for (let ty = r.y + 3; ty <= r.y + r.h; ty++) {
            for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
              if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 4) continue;
              if (
                (tileMap.isSolid(tx, ty) || tileMap.isPlatform(tx, ty)) &&
                tileMap.get(tx, ty - 1) === TILES.EMPTY &&
                tileMap.get(tx, ty - 2) === TILES.EMPTY
              ) {
                fightSpots.push({ tx, ty });
              }
            }
          }
          const shuffledFight = shuffle(fightSpots, rng);
          let nextIdx = existing.length;
          for (const spot of shuffledFight) {
            if (existing.length >= targetFight) break;
            const wx = (spot.tx + 0.5) * TILE;
            const wy = spot.ty * TILE;
            if (existing.some((e) => Math.abs(e.x - wx) < TILE * 3.5 && Math.abs(e.y - wy) < TILE * 2)) continue;
            const added = {
              x: wx,
              y: wy,
              roomId: r.id,
              kind: hazardCycle[nextIdx % hazardCycle.length],
            };
            existing.push(added);
            scarabSpawns.push(added);
            nextIdx++;
          }
        } else if (r.type === ROOM_TYPES.CORRIDOR) {
          const floorTy = r.y + r.h;
          const isNearShaft = (tx) =>
            shafts.some(
              (s) =>
                tx >= s.x - 3 &&
                tx <= s.x + s.w + 2 &&
                s.y + s.h >= r.y - 1 &&
                s.y <= r.y + r.h + 1,
            );
          for (let tx = r.x + 5; tx <= r.x + r.w - 6; tx += 18) {
            const jx = Math.min(r.x + r.w - 4, Math.max(r.x + 4, tx + Math.floor((rng() - 0.5) * 4)));
            if (isNearShaft(jx)) continue;
            if (
              tileMap.isSolid(jx, floorTy) &&
              tileMap.get(jx, floorTy - 1) === TILES.EMPTY &&
              tileMap.get(jx, floorTy - 2) === TILES.EMPTY
            ) {
              scarabSpawns.push({
                x: (jx + 0.5) * TILE,
                y: floorTy * TILE,
                roomId: null,
                kind: pickHazardStageEnemy(r.tier),
              });
            }
          }
        } else if (r.type === ROOM_TYPES.CHAMBER) {
          const roomMinX = r.x * TILE;
          const roomMaxX = (r.x + r.w) * TILE;
          const roomMinY = r.y * TILE;
          const roomMaxY = (r.y + r.h) * TILE;
          const existing = scarabSpawns.filter(
            (s) => s.x >= roomMinX && s.x <= roomMaxX && s.y >= roomMinY && s.y <= roomMaxY,
          );
          const spots = [];
          for (let ty = r.y + 3; ty <= r.y + r.h; ty++) {
            for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
              if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 4) continue;
              if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 4) continue;
              const solidFloor = tileMap.isSolid(tx, ty);
              const widePlatform =
                tileMap.isPlatform(tx, ty) &&
                tileMap.isPlatform(tx - 1, ty) &&
                tileMap.isPlatform(tx + 1, ty);
              if (
                (solidFloor || widePlatform) &&
                tileMap.get(tx, ty - 1) === TILES.EMPTY &&
                tileMap.get(tx, ty - 2) === TILES.EMPTY
              ) {
                spots.push({ tx, ty });
              }
            }
          }
          const shuffledSpots = shuffle(spots, rng);
          let addedCount = 0;
          for (const spot of shuffledSpots) {
            if (addedCount >= 3) break;
            const wx = (spot.tx + 0.5) * TILE;
            const wy = spot.ty * TILE;
            if (existing.some((e) => Math.abs(e.x - wx) < TILE * 4.5 && Math.abs(e.y - wy) < TILE * 2)) continue;
            const sp = {
              x: wx,
              y: wy,
              roomId: null,
              kind: pickHazardStageEnemy(r.tier),
            };
            existing.push(sp);
            scarabSpawns.push(sp);
            addedCount++;
          }
        }
      }
    }

    // Level 4 — dedicated Hollowed Court hazard pass: scatter curse trigger
    // plates, detonating vessel plinths & wall-mounted weeping-mask effigies.
    if (isStage4) {
      const hazardRooms = shuffle(
        rooms.filter(
          (r) => r.type === ROOM_TYPES.CHAMBER || r.type === ROOM_TYPES.CORRIDOR,
        ),
        rng,
      );
      const isNearShaft = (tx, r) =>
        shafts.some(
          (s) =>
            tx >= s.x - 3 &&
            tx <= s.x + s.w + 2 &&
            s.y + s.h >= r.y - 1 &&
            s.y <= r.y + r.h + 1,
        );
      const floorSpotsFor = (r) => {
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        const spots = [];
        for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
          if (!tileMap.isSolid(tx, floorTy)) continue;
          if (tileMap.get(tx, floorTy - 1) !== TILES.EMPTY) continue;
          if (tileMap.get(tx, floorTy - 2) !== TILES.EMPTY) continue;
          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) continue;
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) continue;
          if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) continue;
          if (isNearShaft(tx, r)) continue;
          spots.push(tx);
        }
        return shuffle(spots, rng);
      };
      const propBlocks = (px, floorY) =>
        props.some(
          (p) =>
            p.anchor !== "top" &&
            Math.abs(p.x - px) < TILE &&
            Math.abs(p.bottomY - floorY) < TILE,
        );

      // Curse trigger plates — fully randomized across the whole level: all
      // hazard-room floor spots go into one shuffled pool (rooms no longer
      // get a per-room 2-cap), so plate locations vary wildly seed to seed.
      const platePool = [];
      for (const r of hazardRooms) {
        const floorY = (r.y + r.h) * TILE;
        for (const tx of floorSpotsFor(r)) {
          platePool.push({ px: (tx + 0.5) * TILE, floorY });
        }
      }
      shuffle(platePool, rng);
      for (const spot of platePool) {
        if (cursePlates.length >= maxCursePlates) break;
        const px = spot.px;
        const floorY = spot.floorY;
        if (propBlocks(px, floorY)) continue;
        if (
          cursePlates.some(
            (c) =>
              Math.abs(c.x - px) < TILE * 3 && Math.abs(c.floorY - floorY) < TILE * 2,
          )
        ) {
          continue;
        }
        cursePlates.push({
          id: `plate_${cursePlates.length}`,
          x: px,
          floorY,
          triggerTimer: 0,
          animTime: 0,
          cooldownTimer: 1.2 + rng() * 2.4,
        });
      }

      // Detonating vessel plinths — up to 2 per room, well away from each
      // other and from the curse plates.
      for (const r of hazardRooms) {
        if (vesselPlinths.length >= maxVesselPlinths) break;
        const floorY = (r.y + r.h) * TILE;
        let placedInRoom = 0;
        for (const tx of floorSpotsFor(r)) {
          if (vesselPlinths.length >= maxVesselPlinths || placedInRoom >= 2) break;
          const px = (tx + 0.5) * TILE;
          if (propBlocks(px, floorY)) continue;
          if (
            vesselPlinths.some(
              (v) =>
                Math.abs(v.x - px) < TILE * 4.5 && Math.abs(v.floorY - floorY) < TILE * 2,
            ) ||
            cursePlates.some(
              (c) =>
                Math.abs(c.x - px) < TILE * 3 && Math.abs(c.floorY - floorY) < TILE * 2,
            )
          ) {
            continue;
          }
          vesselPlinths.push({
            id: `vplinth_${vesselPlinths.length}`,
            x: px,
            floorY,
            state: "idle", // idle | fuse | detonating | gone
            fuseTimer: 0,
            animTime: 0,
          });
          placedInRoom++;
        }
      }

      // Wall-mounted weeping-mask effigies — head-height tiles beside solid walls
      for (const r of hazardRooms) {
        if (weepingMasks.length >= maxWeepingMasks) break;
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        const cands = [];
        for (let ty = floorTy - 4; ty <= floorTy - 2; ty++) {
          for (let tx = r.x + 2; tx <= r.x + r.w - 3; tx++) {
            if (tileMap.get(tx, ty) !== TILES.EMPTY) continue;
            if (tileMap.get(tx, ty - 1) !== TILES.EMPTY) continue;
            const leftWall = tileMap.isSolid(tx - 1, ty);
            const rightWall = tileMap.isSolid(tx + 1, ty);
            if (!leftWall && !rightWall) continue;
            if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) continue;
            if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) continue;
            if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) continue;
            if (isNearShaft(tx, r)) continue;
            cands.push({ tx, ty, dir: leftWall ? 1 : -1 });
          }
        }
        let placed = 0;
        for (const c of shuffle(cands, rng)) {
          if (placed >= 1 || weepingMasks.length >= maxWeepingMasks) break;
          const mx = (c.tx + 0.5) * TILE;
          const my = (c.ty + 1) * TILE;
          if (
            weepingMasks.some(
              (m) => Math.abs(m.x - mx) < TILE * 6 && Math.abs(m.y - my) < TILE * 2.5,
            )
          ) {
            continue;
          }
          weepingMasks.push({
            id: `mask_${weepingMasks.length}`,
            x: mx,
            y: my,
            dir: c.dir,
            cooldownTimer: 1.5 + rng() * 2.5,
            animTimer: 0,
          });
          placed++;
        }
      }
    }

    // Level 5 — dedicated Uncharted Hull hazard pass: wall-mounted laser
    // sweeps, floor-mounted grav-flux vents & ceiling hull decor. The
    // Star-Gate portal itself is placed in the extraction chamber below.
    if (isStage5) {
      const hazardRooms = shuffle(
        rooms.filter(
          (r) =>
            (r.type === ROOM_TYPES.CHAMBER || r.type === ROOM_TYPES.CORRIDOR) &&
            r.type !== ROOM_TYPES.EXTRACTION,
        ),
        rng,
      );
      const isNearShaft = (tx, r) =>
        shafts.some(
          (s) =>
            tx >= s.x - 3 &&
            tx <= s.x + s.w + 2 &&
            s.y + s.h >= r.y - 1 &&
            s.y <= r.y + r.h + 1,
        );

      // Wall-mounted laser sweeps — emitters on head-height wall tiles firing
      // horizontally into the room; the beam tip slides along `span` pixels.
      for (const r of hazardRooms) {
        if (laserSweeps.length >= maxLaserSweeps) break;
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        const cands = [];
        for (let ty = floorTy - 5; ty <= floorTy - 3; ty++) {
          for (let tx = r.x + 1; tx <= r.x + r.w - 2; tx++) {
            if (tileMap.get(tx, ty) !== TILES.EMPTY) continue;
            if (tileMap.get(tx, ty - 1) !== TILES.EMPTY) continue;
            if (tileMap.get(tx, ty + 1) !== TILES.EMPTY) continue;
            const leftWall = tileMap.isSolid(tx - 1, ty);
            const rightWall = tileMap.isSolid(tx + 1, ty);
            if (!leftWall && !rightWall) continue;
            if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 4) continue;
            if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 4) continue;
            if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 4)) continue;
            if (isNearShaft(tx, r)) continue;
            cands.push({ tx, ty, dir: leftWall ? 1 : -1 });
          }
        }
        if (cands.length === 0) continue;
        const c = pickOne(shuffle(cands, rng), rng);
        // Mount the emitter flush on the wall face (not the tile centre) so
        // its backplate touches the wall; dir=+1 means the wall is on the
        // left, so the face is the candidate tile's left edge.
        const mx = c.dir > 0 ? c.tx * TILE : (c.tx + 1) * TILE;
        const my = (c.ty + 0.5) * TILE;
        if (
          laserSweeps.some(
            (l) => Math.abs(l.x - mx) < TILE * 7 && Math.abs(l.y - my) < TILE * 3,
          )
        ) {
          continue;
        }
        laserSweeps.push({
          id: `laser_${laserSweeps.length}`,
          x: mx,
          y: my,
          dir: c.dir,
          span: (4 + Math.floor(rng() * 4)) * TILE,
          sweepSpeed: 1.1 + rng() * 0.8,
          phase: rng() * Math.PI * 2,
          beamX: mx,
          animTimer: 0,
        });
      }

      // Gatekeeper sweeps — guard EVERY descent entrance. Each shaft is a
      // doorway to the next floor, so it always gets 1-3 emitters (60/30/10
      // weighted); their beams sweep across the opening at leg/body height,
      // so the player must time the gap or jump the beam to continue down.
      // Every emitter is wall-mounted flush — its backplate sits on a wall
      // face, never floating in mid-air. When the terrain already offers a
      // cheek wall within 6 tiles of the mouth (room edges, stepped floors),
      // the emitter snaps to that wall's face. Open-corridor / great-hall
      // shafts have no nearby wall, so a pair of floor-standing frame posts
      // is carved at the mouth's edge columns instead — two tiles tall (top
      // at floorY-64, an easy hop over the ~100px jump apex) — and every
      // beam mounts on a post face. Beams alternate sides with random
      // phases: one timing puzzle, not a wall. This pass ignores
      // maxLaserSweeps (that caps the ambient sweeps only).
      for (const s of shafts) {
        // Only guard mouths that sit in a walkable floor (solid floor tile
        // beside the opening); skip anything else.
        if (
          !tileMap.isSolid(s.x - 1, s.y) &&
          !tileMap.isSolid(s.x + s.w, s.y)
        ) {
          continue;
        }
        const roll = rng();
        const count = roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3;
        const floorY = s.y * TILE;
        const firstSide = rng() < 0.5 ? 1 : -1;

        // Beam heights: the first sits ~26px above the source floor
        // (jumpable); extras stack to catch the jump itself, staying inside
        // the two tile rows the frame posts cover.
        const beamOffsets = [26, 42, 50];
        const beamRow = (i) => Math.floor((floorY - beamOffsets[i]) / TILE);
        // Nearest wall on one side of the mouth at a tile row. side=+1 scans
        // right of the mouth (mount faces left, dir=-1); side=-1 scans left
        // (dir=+1). Returns the wall's face x — the beam origin — or null.
        const findWall = (row, side) => {
          for (let d = 1; d <= 6; d++) {
            if (side > 0) {
              if (tileMap.isSolid(s.x + s.w - 1 + d, row)) {
                return { x: (s.x + s.w - 1 + d) * TILE, dir: -1 };
              }
            } else if (tileMap.isSolid(s.x - d, row)) {
              return { x: (s.x - d + 1) * TILE, dir: 1 };
            }
          }
          return null;
        };

        // Snap every beam to a natural cheek wall when possible; if any beam
        // row lacks a wall on both sides, carve the symmetric frame instead.
        const mounts = [];
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? firstSide : -firstSide;
          mounts.push(findWall(beamRow(i), side));
        }
        const builtFrame = mounts.some((m) => m === null);
        if (builtFrame) {
          // Floor-standing frame posts hug both mouth-edge columns. Only
          // EMPTY tiles become solid, so posts fuse with existing cheeks.
          for (let ty = s.y - 2; ty <= s.y - 1; ty++) {
            if (tileMap.get(s.x - 1, ty) === TILES.EMPTY) {
              tileMap.set(s.x - 1, ty, TILES.SOLID);
            }
            if (tileMap.get(s.x + s.w, ty) === TILES.EMPTY) {
              tileMap.set(s.x + s.w, ty, TILES.SOLID);
            }
          }
        }

        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? firstSide : -firstSide;
          // Frame-post faces sit exactly at the mouth edges: the left post's
          // inner face is s.x*TILE (fires right), the right post's is
          // (s.x + s.w)*TILE (fires left).
          const ex = builtFrame
            ? side > 0
              ? (s.x + s.w) * TILE
              : s.x * TILE
            : mounts[i].x;
          const dir = builtFrame ? (side > 0 ? -1 : 1) : mounts[i].dir;
          // The span always reaches past the far edge of the opening.
          const farEdge = dir > 0 ? (s.x + s.w) * TILE : s.x * TILE;
          const span = Math.abs(farEdge - ex) + TILE * 1.5;
          laserSweeps.push({
            id: `laser_${laserSweeps.length}`,
            x: ex,
            y: floorY - beamOffsets[i],
            dir,
            span,
            sweepSpeed: 1.2 + rng() * 0.9,
            phase: rng() * Math.PI * 2,
            beamX: ex,
            animTimer: 0,
            gatekeeper: true,
            floorY,
          });
        }
      }

      // Floor-mounted grav-flux vents — periodic updraft columns that toss
      // anything standing on them skyward. Placed as contiguous runs of
      // tile-sized grates (stacked like the Stage 2 water pools); every
      // grate in a run shares its eruption timer so it fires as one column.
      // Budgeted per room (max 3 runs each) so long halls actually carry
      // vents, and every run is paired with a random overhead threat —
      // ceiling spike strips, hovering flyers, or both — so the launch has
      // teeth: riding a vent throws you into whatever waits above it.
      const ventPool = [];
      for (const r of hazardRooms) {
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        for (let tx = r.x + 3; tx <= r.x + r.w - 4; tx++) {
          if (!tileMap.isSolid(tx, floorTy)) continue;
          if (tileMap.get(tx, floorTy - 1) !== TILES.EMPTY) continue;
          if (tileMap.get(tx, floorTy - 2) !== TILES.EMPTY) continue;
          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) continue;
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) continue;
          if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 3)) continue;
          if (isNearShaft(tx, r)) continue;
          ventPool.push({ px: (tx + 0.5) * TILE, floorY: floorTy * TILE, tx, room: r });
        }
      }
      shuffle(ventPool, rng);
      const ventByTile = new Map(ventPool.map((s) => [`${s.tx}:${s.floorY}`, s]));
      const claimedVents = new Set();
      const runsByRoom = new Map();
      for (const spot of ventPool) {
        if (gravVents.length >= maxGravVents) break;
        if ((runsByRoom.get(spot.room.id) || 0) >= 3) continue;
        const spotKey = `${spot.tx}:${spot.floorY}`;
        if (claimedVents.has(spotKey)) continue;
        // Lay a 2-3 tile run along this floor, stopping at invalid tiles.
        const runLen = 2 + (rng() < 0.45 ? 1 : 0);
        const runTimer = rng() * 2;
        const runIdle = 2.2 + rng() * 1.8;
        let laid = 0;
        for (let i = 0; i < runLen && gravVents.length < maxGravVents; i++) {
          const s = ventByTile.get(`${spot.tx + i}:${spot.floorY}`);
          if (!s) break;
          claimedVents.add(`${s.tx}:${s.floorY}`);
          gravVents.push({
            id: `vent_${gravVents.length}`,
            x: s.px,
            floorY: s.floorY,
            eruptDuration: 1.1,
            idleDuration: runIdle,
            timer: runTimer,
            state: "idle", // idle | erupting
            animTimer: 0,
          });
          laid++;
        }
        if (laid === 0) continue;
        runsByRoom.set(spot.room.id, (runsByRoom.get(spot.room.id) || 0) + 1);
        // Reserve the tile after the run so separate runs never touch —
        // each run reads as its own pool with a gap, like Stage 2 water.
        claimedVents.add(`${spot.tx + runLen}:${spot.floorY}`);

        // Overhead threat pairing (random groupings): find the ceiling above
        // the run, then roll spikes / flyer independently — at least one
        // threat whenever the geometry allows it.
        const r = spot.room;
        const floorTy = Math.round(spot.floorY / TILE);
        const runTx0 = spot.tx;
        const runTx1 = spot.tx + laid - 1;
        let ceilTy = -1;
        for (let ty = floorTy - 3; ty >= r.y - 2; ty--) {
          let solidAcross = true;
          for (let tx = runTx0; tx <= runTx1; tx++) {
            if (!tileMap.isSolid(tx, ty)) {
              solidAcross = false;
              break;
            }
          }
          if (solidAcross) {
            ceilTy = ty;
            break;
          }
        }
        const clearanceTiles = ceilTy >= 0 ? floorTy - ceilTy - 1 : 99;
        // Spikes pair down to a 2-tile ceiling (the vent pool guarantees
        // floorTy-1/-2 are empty, so 2 is the minimum clearance); tall halls
        // with 10+ clearance take the floater instead.
        const spikesOk = ceilTy >= 0 && clearanceTiles >= 2 && clearanceTiles <= 9;
        const floaterOk = clearanceTiles >= 5;
        const wantSpikes = rng() < 0.5;
        const wantFloater = rng() < 0.5;
        let paired = false;
        if (wantSpikes && spikesOk) {
          ceilingSpikes.push({
            id: `spike_${ceilingSpikes.length}`,
            x0: runTx0 * TILE,
            x1: (runTx1 + 1) * TILE,
            y: (ceilTy + 1) * TILE, // ceiling underside
            h: 20,
          });
          paired = true;
        }
        if (wantFloater && floaterOk) {
          scarabSpawns.push({
            x: ((runTx0 + runTx1 + 1) / 2) * TILE,
            y: spot.floorY - (3.2 + rng() * 0.8) * TILE,
            roomId: r.id,
            kind: rng() < 0.5 ? "optic_orb" : "rail_cutter",
            pairedVent: true,
          });
          paired = true;
        }
        if (!paired) {
          // Guarantee every run carries a threat when geometry allows.
          if (spikesOk) {
            ceilingSpikes.push({
              id: `spike_${ceilingSpikes.length}`,
              x0: runTx0 * TILE,
              x1: (runTx1 + 1) * TILE,
              y: (ceilTy + 1) * TILE,
              h: 20,
            });
          } else if (floaterOk) {
            scarabSpawns.push({
              x: ((runTx0 + runTx1 + 1) / 2) * TILE,
              y: spot.floorY - (3.2 + rng() * 0.8) * TILE,
              roomId: r.id,
              kind: rng() < 0.5 ? "optic_orb" : "rail_cutter",
              pairedVent: true,
            });
          }
        }
      }

      // Ceiling hull decor — trusses/rails/lights hanging from room ceilings.
      const ceilingKeys = [
        "prop_s5_arch_truss",
        "prop_s5_ceiling_rail",
        "prop_s5_ceiling_light",
        "prop_s5_cable_bundle",
        "prop_s5_pipe_bundle",
      ];
      for (const r of hazardRooms) {
        if (rng() > 0.6) continue;
        const cx = (r.x + 3 + Math.floor(rng() * Math.max(1, r.w - 6)) + 0.5) * TILE;
        props.push({
          key: pickOne(ceilingKeys, rng),
          x: cx,
          topY: r.y * TILE,
          anchor: "top",
          scale: 0.4,
        });
      }
    }

    // Post-carve prop footprint validation (prevent overhanging shafts, pits
    // & narrow ledges) — every stage: a floor prop whose drawn footprint
    // isn't fully supported (or a wide prop that can't shrink to a narrow
    // one that is) gets removed.
    {
      const narrowChoices = propChoices.filter((p) => !p.wide);
      for (let i = props.length - 1; i >= 0; i--) {
        const p = props[i];
        const tx = Math.floor(p.x / TILE);
        if (p.anchor === "top") {
          const ceilTy = Math.round(p.topY / TILE);
          const solidCeil =
            tileMap.isSolid(tx - 1, ceilTy - 1) &&
            tileMap.isSolid(tx, ceilTy - 1) &&
            tileMap.isSolid(tx + 1, ceilTy - 1);
          if (!solidCeil) {
            props.splice(i, 1);
          }
        } else {
          const floorTy = Math.round(p.bottomY / TILE);
          if (!canSupportFloorProp(tileMap, tx, floorTy, p, p.x)) {
            if (p.wide && narrowChoices.length > 0) {
              // Try narrower replacements until one's footprint fits.
              const rep = shuffle([...narrowChoices], rng).find(
                (c) => canSupportFloorProp(tileMap, tx, floorTy, c, p.x),
              );
              if (rep) {
                p.key = rep.key;
                p.scale = rep.scale;
                p.sinkY = rep.sinkY || 0;
                p.wide = false;
              } else {
                props.splice(i, 1);
              }
            } else {
              props.splice(i, 1);
            }
          }
        }
      }
    }

    // Speed Boost Platforms — every stage: recessed floor inlays that hand the
    // runner an instant momentum surge (half of the +95% max-speed modifier,
    // see Constants.SPEED_PLATFORM_MOMENTUM). Corridors & sprint/gauntlet halls
    // — the speedrun lanes — carry up to two pads; any other chamber or
    // corridor tops up with one. Only validated floor spans qualify (solid,
    // flat ground with 2 tiles of headroom, clear of shafts, doors, other
    // hazards, props and neighbouring pads), so each pad reads as its own
    // flush-floor accent. Arrow direction mirrors to the room's exit heading;
    // the boost itself works either way.
    {
      // Stage 5's 9-floor web leans on long narrow hull hallways, so it gets a
      // larger global budget to keep every corridor supplied.
      const maxSpeedPlatforms = isStage5 ? 18 : 8;
      const padTiles = 3;
      const isNearShaftPad = (tx, r) =>
        shafts.some(
          (s) =>
            tx >= s.x - 3 &&
            tx <= s.x + s.w + 2 &&
            s.y + s.h >= r.y - 1 &&
            s.y <= r.y + r.h + 1,
        );
      // Hazard spacing around a candidate pad. `relax` halves the radii for the
      // Stage 5 corridor guarantee pass (pads still never overlap pads, vents,
      // traps, plinths or props — the spacing just shrinks so a pad can still
      // be placed in a busy hallway).
      const padBlocked = (px, floorY, relax = false) => {
        const k = relax ? 0.5 : 1;
        return (
          props.some(
            (p) =>
              p.anchor !== "top" &&
              Math.abs(p.x - px) < TILE * 2 * k &&
              Math.abs(p.bottomY - floorY) < TILE,
          ) ||
          speedPlatforms.some(
            (sp) =>
              Math.abs(sp.x - px) < TILE * 6 * k &&
              Math.abs(sp.floorY - floorY) < TILE * 2,
          ) ||
          flameGrates.some(
            (g) =>
              Math.abs(g.x - px) < TILE * 4 * k &&
              Math.abs(g.floorY - floorY) < TILE * 1.5,
          ) ||
          cursePlates.some(
            (c) =>
              Math.abs(c.x - px) < TILE * 3.5 * k &&
              Math.abs(c.floorY - floorY) < TILE * 2,
          ) ||
          gravVents.some(
            (v) =>
              Math.abs(v.x - px) < TILE * 3.5 * k &&
              Math.abs(v.floorY - floorY) < TILE * 2,
          ) ||
          vesselPlinths.some(
            (v) =>
              Math.abs(v.x - px) < TILE * 4.5 * k &&
              Math.abs(v.floorY - floorY) < TILE * 2,
          ) ||
          arrowTraps.some(
            (t) =>
              Math.abs(t.padX - px) < TILE * 4 * k &&
              Math.abs(t.padY - floorY) < TILE * 2,
          )
        );
      };

      // Full-width floor + headroom + 1-tile edge clearance for a 3-tile pad
      // starting at tile `tx`. Checking every pad tile (and one tile of margin
      // on each side) guarantees the pad always sits under open air and never
      // merges into a neighbouring raised platform or wall.
      const padSpotOk = (tx, floorTy) => {
        for (let dx = 0; dx < padTiles; dx++) {
          const t = tileMap.get(tx + dx, floorTy);
          if (t !== TILES.SOLID && t !== TILES.BEDROCK) return false;
          if (tileMap.get(tx + dx, floorTy - 1) !== TILES.EMPTY) return false;
          if (tileMap.get(tx + dx, floorTy - 2) !== TILES.EMPTY) return false;
        }
        if (tileMap.get(tx - 1, floorTy - 1) !== TILES.EMPTY) return false;
        if (tileMap.get(tx + padTiles, floorTy - 1) !== TILES.EMPTY) return false;
        return true;
      };

      const tryRoom = (r, cap) => {
        if (speedPlatforms.length >= maxSpeedPlatforms) return;
        const floorTy = r.y + r.h;
        const attachedDoors = doorInfoByParent.get(r.id) || [];
        const spots = [];
        for (let tx = r.x + 3; tx <= r.x + r.w - 3 - padTiles; tx++) {
          if (!padSpotOk(tx, floorTy)) continue;
          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 4) continue;
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 4) continue;
          if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 4)) continue;
          if (isNearShaftPad(tx, r)) continue;
          spots.push(tx);
        }
        let placed = 0;
        for (const tx of shuffle(spots, rng)) {
          if (placed >= cap || speedPlatforms.length >= maxSpeedPlatforms) break;
          const px = (tx + padTiles / 2) * TILE;
          const floorY = floorTy * TILE;
          if (padBlocked(px, floorY)) continue;
          speedPlatforms.push({
            id: `pad_${speedPlatforms.length}`,
            x: px,
            floorY,
            tiles: padTiles,
            dir: Math.sign(r.exitX - r.entryX) || 1,
            roomId: r.id,
            burstTimer: 0,
            cooldownTimer: 0,
          });
          placed++;
        }
      };

      // Speedrun lanes first: corridors & sprint/gauntlet halls get up to two
      // pads; the remaining chambers/corridors only top up the global budget.
      const isSpeedLane = (r) =>
        r.type === ROOM_TYPES.CORRIDOR ||
        r.category === "sprint" ||
        r.category === "gauntlet";
      for (const r of shuffle(
        rooms.filter(
          (r) => r.type !== ROOM_TYPES.EXTRACTION && isSpeedLane(r),
        ),
        rng,
      )) {
        tryRoom(r, 2);
      }
      for (const r of shuffle(rooms, rng)) {
        if (speedPlatforms.length >= maxSpeedPlatforms) break;
        if (r.type === ROOM_TYPES.EXTRACTION || isSpeedLane(r)) continue;
        if (r.type !== ROOM_TYPES.CHAMBER && r.type !== ROOM_TYPES.CORRIDOR) continue;
        tryRoom(r, 1);
      }

      // Stage 5 guarantee: the long narrow hull hallways are the reason speed
      // pads exist, so every corridor must carry at least one. Retry corridors
      // that ended up empty, relaxing hazard spacing (but never the floor /
      // headroom / edge-clearance validation or pad overlap) and allowing spots
      // closer to the descent shafts. This pass deliberately ignores the
      // global pad budget — the guarantee outranks it.
      if (isStage5) {
        for (const r of rooms) {
          if (r.type !== ROOM_TYPES.CORRIDOR) continue;
          if (speedPlatforms.some((sp) => sp.roomId === r.id)) continue;
          const floorTy = r.y + r.h;
          const attachedDoors = doorInfoByParent.get(r.id) || [];
          const spots = [];
          for (let tx = r.x + 2; tx <= r.x + r.w - 2 - padTiles; tx++) {
            if (!padSpotOk(tx, floorTy)) continue;
            if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 2) continue;
            if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 2) continue;
            if (attachedDoors.some((d) => Math.abs(tx - d.doorX) < 2)) continue;
            spots.push(tx);
          }
          // Prefer spots mid-hallway; try strict hazard spacing first, then the
          // relaxed pass so a busy corridor still gets its pad.
          spots.sort(
            (a, b) =>
              Math.abs(a - (r.x + r.w / 2)) - Math.abs(b - (r.x + r.w / 2)),
          );
          let placed = false;
          for (const relax of [false, true]) {
            for (const tx of spots) {
              const px = (tx + padTiles / 2) * TILE;
              const floorY = floorTy * TILE;
              if (padBlocked(px, floorY, relax)) continue;
              speedPlatforms.push({
                id: `pad_${speedPlatforms.length}`,
                x: px,
                floorY,
                tiles: padTiles,
                dir: Math.sign(r.exitX - r.entryX) || 1,
                roomId: r.id,
                burstTimer: 0,
                cooldownTimer: 0,
              });
              placed = true;
              break;
            }
            if (placed) break;
          }
        }
      }
    }

    return {
      level,
      tileMap,
      rooms,
      shafts,
      lineIds,
      spawn,
      extractionRope,
      scarabSpawns,
      lootSpawns,
      braziers,
      pillars,
      props,
      fightRooms,
      puzzleRooms,
      lockedTombs,
      risingTideRooms,
      plinthGauntlets,
      arrowTraps,
      waterPitRows,
      flameGrates,
      pendulums,
      cursePlates,
      vesselPlinths,
      weepingMasks,
      laserSweeps,
      gravVents,
      ceilingSpikes,
      speedPlatforms,
      starGate,
      pixelWidth: mapWidth * TILE,
      pixelHeight: mapHeight * TILE,
    };
  }
}

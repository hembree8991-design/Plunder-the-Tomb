import { ROOM_TYPES, TILE, TILES } from "./Constants.js";
import { TileMap } from "./TileMap.js";
import {
  ENTRY_LINE,
  EXTRACTION_LINE,
  FIGHT_LINES,
  getLinesForStratum,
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

function canSupportFloorProp(tileMap, tx, floorTy, wide = false) {
  const supported = (x, y) => tileMap.isSolid(x, y) || tileMap.isPlatform(x, y);
  if (!supported(tx, floorTy)) return false;
  if (tileMap.isSolid(tx, floorTy - 1) || tileMap.isWaterPit(tx, floorTy - 1)) {
    return false;
  }
  if (wide) {
    for (const nx of [tx - 1, tx + 1]) {
      if (!supported(nx, floorTy)) return false;
      if (tileMap.isSolid(nx, floorTy - 1) || tileMap.isWaterPit(nx, floorTy - 1)) {
        return false;
      }
    }
  }
  return true;
}

function buildRisingTideInterior(r, tileMap, lootSpawns, props, braziers, rng) {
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

  // Wall braziers & Stage 2 flora / treasure accents
  braziers.push({ x: (r.x + 3) * TILE, y: (r.y + 3) * TILE });
  braziers.push({ x: (r.x + pw - 3) * TILE, y: (r.y + 3) * TILE });
  braziers.push({ x: (r.x + Math.floor(pw * 0.5)) * TILE, y: (r.y + 7) * TILE });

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

function generateStage2Layout({ rng, stratumPool }) {
  const usedIds = new Set();
  const pickChamber = () => {
    const cands = stratumPool.filter((l) => l.puzzleDoor && !usedIds.has(l.id));
    const picked = pickOne(cands, rng);
    usedIds.add(picked.id);
    return picked;
  };
  const pickDrop = () => {
    const cands = stratumPool.filter(
      (l) => l.category === "drop" && !usedIds.has(l.id),
    );
    const pool =
      cands.length > 0
        ? cands
        : stratumPool.filter((l) => !usedIds.has(l.id) && l.rows[0].length <= 24);
    const picked = pickOne(pool, rng);
    usedIds.add(picked.id);
    return picked;
  };
  const pickOuterGeneral = () => {
    const cands = stratumPool.filter(
      (l) =>
        (l.category === "sprint" || l.category === "gauntlet") &&
        !usedIds.has(l.id),
    );
    const pool = cands.length > 0 ? cands : stratumPool.filter((l) => !usedIds.has(l.id));
    const picked = pickOne(pool, rng);
    usedIds.add(picked.id);
    return picked;
  };

  // Assign the 4 outer wing slots across: 1 Fight, 1 Puzzle, 1 Locked Tomb, 1 Rising-Tide Treasury.
  // Rising-Tide Treasury always sits on Row 2 (L1 or R1) so its sunken vault has empty space below.
  const fightLine = pickOne(FIGHT_LINES, rng);
  usedIds.add(fightLine.id);

  const outerSpecs = new Array(4); // 0:L0, 1:R0, 2:L1, 3:R1
  const rtSlot = rng() < 0.5 ? 2 : 3;
  outerSpecs[rtSlot] = {
    type: ROOM_TYPES.CHAMBER,
    line: pickChamber(),
    sideRoom: ROOM_TYPES.RISING_TIDE,
  };
  const remainingSlots = shuffle(
    [0, 1, 2, 3].filter((idx) => idx !== rtSlot),
    rng,
  );
  outerSpecs[remainingSlots[0]] = {
    type: ROOM_TYPES.FIGHT,
    line: fightLine,
    sideRoom: null,
  };
  outerSpecs[remainingSlots[1]] = {
    type: ROOM_TYPES.CHAMBER,
    line: pickChamber(),
    sideRoom: ROOM_TYPES.PUZZLE,
  };
  outerSpecs[remainingSlots[2]] = {
    type: ROOM_TYPES.CHAMBER,
    line: pickChamber(),
    sideRoom: ROOM_TYPES.LOCKED_TOMB,
  };

  for (let i = 0; i < 4; i++) {
    if (!outerSpecs[i]) {
      outerSpecs[i] = {
        type: ROOM_TYPES.CHAMBER,
        line: pickOuterGeneral(),
        sideRoom: null,
      };
    }
  }

  const m0Line = pickDrop();
  const m1Line = pickDrop();

  const laneCenter = [-48, 48, -48, 48];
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

  // Row 1 rooms (y = entry.h + 8)
  const row1Y = entryRoom.y + entryRoom.h + 8;
  const l0 = placeRoom("room_1_L", 1, outerSpecs[0].type, outerSpecs[0].line, laneCenter[0], row1Y, rng() < 0.5);
  const m0 = placeRoom("room_1_M", 1, ROOM_TYPES.CHAMBER, m0Line, 0, row1Y, rng() < 0.5);
  const r0 = placeRoom("room_1_R", 1, outerSpecs[1].type, outerSpecs[1].line, laneCenter[1], row1Y, rng() < 0.5);

  const topCorrY = entryRoom.y + entryRoom.h + 2;
  const topCorr = makeCorridor("corr_split", 1, topCorrY, l0.x, r0.x + r0.w, [
    entryRoom.exitShaftX,
    l0.entryShaftX,
    m0.entryShaftX,
    r0.entryShaftX,
  ]);
  shafts.push({
    x: entryRoom.exitShaftX,
    y: entryRoom.y + entryRoom.h,
    w: 4,
    h: topCorrY - (entryRoom.y + entryRoom.h),
    fromRoomId: entryRoom.id,
    toRoomId: topCorr.id,
  });
  for (const r1 of [l0, m0, r0]) {
    shafts.push({
      x: r1.entryShaftX,
      y: topCorrY + topCorr.h,
      w: 4,
      h: r1.y - (topCorrY + topCorr.h),
      fromRoomId: topCorr.id,
      toRoomId: r1.id,
    });
  }

  // Mid Weave Corridor
  const maxRow1H = Math.max(l0.h, m0.h, r0.h);
  const midCorrY = row1Y + maxRow1H + 2;

  // Row 2 rooms
  const row2Y = midCorrY + 6;
  const l1 = placeRoom("room_2_L", 3, outerSpecs[2].type, outerSpecs[2].line, laneCenter[2], row2Y, rng() < 0.5);
  const m1 = placeRoom("room_2_M", 3, ROOM_TYPES.CHAMBER, m1Line, 0, row2Y, rng() < 0.5);
  const r1 = placeRoom("room_2_R", 3, outerSpecs[3].type, outerSpecs[3].line, laneCenter[3], row2Y, rng() < 0.5);

  const midCorr = makeCorridor(
    "corr_weave",
    2,
    midCorrY,
    Math.min(l0.x, l1.x),
    Math.max(r0.x + r0.w, r1.x + r1.w),
    [l0.exitShaftX, m0.exitShaftX, r0.exitShaftX, l1.entryShaftX, m1.entryShaftX, r1.entryShaftX],
  );
  for (const prev of [l0, m0, r0]) {
    shafts.push({
      x: prev.exitShaftX,
      y: prev.y + prev.h,
      w: 4,
      h: midCorrY - (prev.y + prev.h),
      fromRoomId: prev.id,
      toRoomId: midCorr.id,
    });
  }
  for (const next of [l1, m1, r1]) {
    shafts.push({
      x: next.entryShaftX,
      y: midCorrY + midCorr.h,
      w: 4,
      h: next.y - (midCorrY + midCorr.h),
      fromRoomId: midCorr.id,
      toRoomId: next.id,
    });
  }

  // Lower Convergence Corridor -> Single Extraction Room
  const maxRow2H = Math.max(l1.h, m1.h, r1.h);
  const botCorrY = row2Y + maxRow2H + 2;
  const extY = botCorrY + 6;
  const extRoom = placeRoom("room_ext", 5, ROOM_TYPES.EXTRACTION, EXTRACTION_LINE, 0, extY, rng() < 0.5);

  const botCorr = makeCorridor("corr_converge", 4, botCorrY, l1.x, r1.x + r1.w, [
    l1.exitShaftX,
    m1.exitShaftX,
    r1.exitShaftX,
    extRoom.entryShaftX,
  ]);
  for (const prev of [l1, m1, r1]) {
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

  // Attach outer side rooms (Puzzle, Locked Tomb, Rising-Tide Treasury)
  const outerRooms = [l0, r0, l1, r1];
  for (let i = 0; i < 4; i++) {
    const srType = outerSpecs[i].sideRoom;
    if (!srType) continue;
    const parent = outerRooms[i];
    const side = i % 2 === 0 ? "left" : "right";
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
        ? `rising_tide_${i}`
        : isTomb
          ? `locked_tomb_${i}`
          : `puzzle_${i}`,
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

export class TombGenerator {
  static generate({ seed = Date.now(), stratum = 1, upgradeTierCount = 0, tileConfig = null } = {}) {
    const rng = createRng(seed);
    const maxArrowTraps = tileConfig?.maxArrowTraps ?? 7;
    const puzzleLength = tileConfig?.puzzleLength ?? 4;
    const tombSteps = tileConfig?.tombSteps ?? 6;
    const tombWindow = tileConfig?.tombWindow ?? 1.65;

    const isStage2 = stratum === 2;
    let stratumPool = getLinesForStratum(stratum);
    if (!stratumPool || stratumPool.length === 0) {
      stratumPool = getLinesForStratum(1);
    }

    const rooms = [];
    const shafts = [];
    const lineIds = [];

    if (isStage2) {
      const s2 = generateStage2Layout({ rng, stratumPool });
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
      const puzzleCandidates = stratumPool.filter(
        (l) => l.puzzleDoor && !usedIds.has(l.id),
      );
      const puzzleLine = pickOne(puzzleCandidates, rng);
      usedIds.add(puzzleLine.id);

      const lockedTombCandidates = stratumPool.filter(
        (l) => l.puzzleDoor && !usedIds.has(l.id),
      );
      const lockedTombLine = pickOne(lockedTombCandidates, rng);
      usedIds.add(lockedTombLine.id);

      // Pick 2 wide horizontal speedrun lines for a sideways-sweeping delve
      const speedSlots = [];
      const sprintCandidates = stratumPool.filter(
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

      const wideCandidates = stratumPool.filter((l) => {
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
        const fallback = stratumPool.filter((l) => !usedIds.has(l.id));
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
    const arrowTraps = [];
    const waterPitRows = [];

    let spawn = { x: 0, y: 0 };
    let extractionRope = { x: 0, topY: 0, bottomY: 0 };

    const propChoices = isStage2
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

    // Stamp blueprints and carve corridors, puzzle rooms, locked tombs, rising tide vaults + connecting shafts
    for (const r of rooms) {
      if (r.type === ROOM_TYPES.CORRIDOR) {
        tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
        if (isStage2) {
          for (let bx = r.x + 4; bx <= r.x + r.w - 4; bx += 12) {
            braziers.push({ x: bx * TILE, y: (r.y + 1.5) * TILE });
          }
        } else {
          braziers.push({ x: (r.x + 4) * TILE, y: (r.y + 1.5) * TILE });
          braziers.push({ x: (r.x + r.w - 4) * TILE, y: (r.y + 1.5) * TILE });
        }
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
            buildRisingTideInterior(r, tileMap, lootSpawns, props, braziers, rng),
          );
        }
        continue;
      }

      const { rows } = r.parsed;
      const localScarabs = [];
      const localProps = [];
      const pendingWaterPits = [];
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
        const fightLineup = isStage2
          ? STAGE2_ENEMY_CYCLE
          : ["anubis", "scorpion", "mummy", "scarab"];
        const count = isStage2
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
          if (isStage2) {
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
          scarabSpawns.push({ x: sp.x, y: sp.y, roomId: null, kind });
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

    // In Stage 2, add a few stackable water pit rows recessed into wide weave corridor floors (away from shafts)
    if (isStage2) {
      for (const r of rooms) {
        if (r.type !== ROOM_TYPES.CORRIDOR || r.w < 24) continue;
        const floorTy = r.y + r.h;
        const isNearShaft = (tx) =>
          shafts.some(
            (s) =>
              tx >= s.x - 2 &&
              tx <= s.x + s.w + 1 &&
              s.y + s.h >= r.y - 1 &&
              s.y <= r.y + r.h + 1,
          );
        const candidates = [];
        for (let tx = r.x + 5; tx <= r.x + r.w - 8; tx += 11) {
          if (!isNearShaft(tx) && !isNearShaft(tx + 1) && !isNearShaft(tx + 2)) {
            candidates.push(tx);
          }
        }
        for (let i = 0; i < Math.min(2, candidates.length); i++) {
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
          if (canSupportFloorProp(tileMap, tx, floorTy, Boolean(chosen.wide))) {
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
      const tileXs = fromLeft
        ? [r.x + 6, r.x + 9.5, r.x + 13]
        : [r.x + 3, r.x + 6.5, r.x + 10];
      const rewardTx = fromLeft ? r.x + r.w - 2.5 : r.x + 2.5;

      const glyphs = [
        {
          index: 0,
          name: "Sun Ankh",
          color: "#e5a23c",
          x: tileXs[0] * TILE,
          y: floorY * TILE,
          litTimer: 0,
        },
        {
          index: 1,
          name: "Verdigris Eye",
          color: "#4db6ac",
          x: tileXs[1] * TILE,
          y: floorY * TILE,
          litTimer: 0,
        },
        {
          index: 2,
          name: "Royal Scarab",
          color: "#f2c94c",
          x: tileXs[2] * TILE,
          y: floorY * TILE,
          litTimer: 0,
        },
      ];

      const sequence = [];
      for (let i = 0; i < puzzleLength; i++) {
        sequence.push(Math.floor(rng() * 3));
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
      const offsets = [-4.6, -2.5, 2.5, 4.6];
      const glyphs = offsets.map((off, index) => ({
        index,
        color: "#c39bd3",
        x: (centerTx + off) * TILE,
        y: floorY * TILE,
        litTimer: 0,
      }));

      const sequence = [];
      for (let i = 0; i < tombSteps; i++) {
        let pick = Math.floor(rng() * 4);
        if (i > 0 && pick === sequence[i - 1]) {
          pick = (pick + 1 + Math.floor(rng() * 3)) % 4;
        }
        sequence.push(pick);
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

      // Flank the Locked Tomb sarcophagus with statue/stump (far wall) & gold pile
      const farWallTx = r.side === "right" ? r.x + r.w - 2 : r.x + 2;
      props.push({
        key: isStage2 ? "prop_s2_tree_stump" : "prop_anubis_statue",
        x: farWallTx * TILE,
        bottomY: floorY * TILE,
        scale: isStage2 ? 0.42 : 0.46,
        sinkY: isStage2 ? 2 : 0,
        wide: isStage2,
      });
      props.push({
        key: isStage2 ? "prop_s2_lotus" : "prop_gold_pile",
        x: centerX + (r.side === "right" ? 56 : -56),
        bottomY: floorY * TILE,
        scale: isStage2 ? 0.34 : 0.38,
        sinkY: isStage2 ? 2 : 0,
        wide: isStage2,
      });
    }

    // Ceiling & wall-hanging props in corridors, fight arenas, chambers (Stage 2) & locked tombs
    const ceilingChoices = isStage2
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
    for (const r of rooms) {
      if (
        r.type !== ROOM_TYPES.CORRIDOR &&
        r.type !== ROOM_TYPES.FIGHT &&
        r.type !== ROOM_TYPES.LOCKED_TOMB &&
        !(isStage2 && r.type === ROOM_TYPES.CHAMBER)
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
      const count = Math.min(2, candidateTxs.length);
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
        });
      }
    }

    // Populate red-telegraphed Arrow Traps in Chambers & Corridors
    const doorXsByParent = new Map();
    for (const r of rooms) {
      if (r.parentRoomId && r.doorX !== undefined) {
        if (!doorXsByParent.has(r.parentRoomId)) {
          doorXsByParent.set(r.parentRoomId, []);
        }
        doorXsByParent.get(r.parentRoomId).push(r.doorX);
      }
    }

    for (const r of rooms) {
      if (arrowTraps.length >= maxArrowTraps) break;
      if (r.type !== ROOM_TYPES.CHAMBER && r.type !== ROOM_TYPES.CORRIDOR) continue;
      const attachedDoors = doorXsByParent.get(r.id) || [];
      const candidates = [];

      for (let floorTy = r.y + 2; floorTy <= r.y + r.h; floorTy++) {
        const ty = floorTy - 1;
        for (let tx = r.x + 1; tx < r.x + r.w - 1; tx++) {
          const floorTile = tileMap.get(tx, floorTy);
          if (floorTile !== TILES.SOLID && floorTile !== TILES.BEDROCK) continue;
          if (tileMap.get(tx, ty) !== TILES.EMPTY) continue;
          if (tileMap.get(tx, floorTy - 2) !== TILES.EMPTY) continue;

          if (r.entryShaftX !== null && Math.abs(tx - (r.entryShaftX + 1.5)) < 3) {
            continue;
          }
          if (r.exitShaftX !== null && Math.abs(tx - (r.exitShaftX + 1.5)) < 3) {
            continue;
          }
          if (attachedDoors.some((dx) => Math.abs(tx - dx) < 3)) {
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

          let bestWall = null;
          for (const d of [-1, 1]) {
            for (let dist = 1; dist <= 12; dist++) {
              const cx = tx + d * dist;
              const t = tileMap.get(cx, ty);
              if (t === TILES.SOLID || t === TILES.BEDROCK) {
                if (dist >= 3 && cx >= r.x - 1 && cx <= r.x + r.w) {
                  if (!bestWall || dist < bestWall.dist) {
                    bestWall = { wallTx: cx, dir: -d, dist };
                  }
                }
                break;
              }
              if (t !== TILES.EMPTY) break;
            }
          }

          if (bestWall) {
            candidates.push({
              tx,
              floorTy,
              wallTx: bestWall.wallTx,
              dir: bestWall.dir,
            });
          }
        }
      }

      const shuffled = shuffle(candidates, rng);
      const roomCap = r.type === ROOM_TYPES.CORRIDOR ? 1 : 2;
      const pickedInRoom = [];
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
    }

    // Post-carve Stage 2 prop footprint validation (prevent overhanging shafts, pits & narrow ledges)
    if (isStage2) {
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
          if (!canSupportFloorProp(tileMap, tx, floorTy, Boolean(p.wide))) {
            if (p.wide && narrowChoices.length > 0 && canSupportFloorProp(tileMap, tx, floorTy, false)) {
              const rep = pickOne(narrowChoices, rng);
              p.key = rep.key;
              p.scale = rep.scale;
              p.sinkY = rep.sinkY || 0;
              p.wide = false;
            } else {
              props.splice(i, 1);
            }
          }
        }
      }
    }

    return {
      stratum,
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
      arrowTraps,
      waterPitRows,
      pixelWidth: mapWidth * TILE,
      pixelHeight: mapHeight * TILE,
    };
  }
}

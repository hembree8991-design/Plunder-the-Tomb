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

export class TombGenerator {
  static generate({ seed = Date.now(), stratum = 1, upgradeTierCount = 0, tileConfig = null } = {}) {
    const rng = createRng(seed);
    const maxArrowTraps = tileConfig?.maxArrowTraps ?? 7;
    const puzzleLength = tileConfig?.puzzleLength ?? 4;
    const tombSteps = tileConfig?.tombSteps ?? 6;
    const tombWindow = tileConfig?.tombWindow ?? 1.65;

    let stratumPool = getLinesForStratum(stratum);
    if (!stratumPool || stratumPool.length === 0) {
      stratumPool = getLinesForStratum(1);
    }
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

    const rooms = [];
    const shafts = [];
    const lineIds = [];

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
    const arrowTraps = [];

    let spawn = { x: 0, y: 0 };
    let extractionRope = { x: 0, topY: 0, bottomY: 0 };

    const propChoices = [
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

    // Stamp blueprints and carve corridors, puzzle rooms, locked tombs + connecting shafts
    for (const r of rooms) {
      if (r.type === ROOM_TYPES.CORRIDOR) {
        tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
        braziers.push({ x: (r.x + 4) * TILE, y: (r.y + 1.5) * TILE });
        braziers.push({ x: (r.x + r.w - 4) * TILE, y: (r.y + 1.5) * TILE });
        continue;
      }

      if (r.type === ROOM_TYPES.PUZZLE || r.type === ROOM_TYPES.LOCKED_TOMB) {
        tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
        tileMap.fillRect(r.doorX, r.doorY, 1, r.doorH, TILES.EMPTY);
        // Clear 2 tiles inside parent room at doorway height so transition is unobstructed
        const parentClearX = r.side === "right" ? r.doorX - 2 : r.doorX + 1;
        for (let py = r.doorY; py < r.doorY + r.doorH; py++) {
          for (let px = parentClearX; px < parentClearX + 2; px++) {
            const t = tileMap.get(px, py);
            if (t === TILES.SOLID || t === TILES.SPIKE) {
              tileMap.set(px, py, TILES.EMPTY);
            }
          }
        }
        continue;
      }

      const { rows } = r.parsed;
      const localScarabs = [];
      const localProps = [];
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
            tileMap.set(tx, ty, TILES.SPIKE);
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

      // Safety pass: ensure entry/exit 4-wide shaft openings & drop lane have no solid blocks or spikes
      if (r.entryShaftX !== null) {
        for (let sx = r.entryShaftX; sx < r.entryShaftX + 4; sx++) {
          for (let sy = r.y; sy <= r.y + 1 && sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.SPIKE) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
          }
          for (let sy = r.y; sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.PLATFORM) break;
            if (t === TILES.SPIKE) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
          }
        }
      }
      if (r.exitShaftX !== null) {
        for (let sx = r.exitShaftX; sx < r.exitShaftX + 4; sx++) {
          for (let sy = Math.max(r.y, r.y + r.h - 2); sy < r.y + r.h; sy++) {
            const t = tileMap.get(sx, sy);
            if (t === TILES.SOLID || t === TILES.SPIKE) {
              tileMap.set(sx, sy, TILES.EMPTY);
            }
          }
        }
      }

      // Register enemy spawns
      if (r.type === ROOM_TYPES.FIGHT) {
        const fightLineup = ["anubis", "scorpion", "mummy", "scarab"];
        const count = Math.min(
          localScarabs.length,
          upgradeTierCount >= 2 ? 4 : 3,
        );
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
          const roll = rng();
          const kind =
            roll < anubisChance
              ? "anubis"
              : roll < anubisChance + 0.25
                ? "scorpion"
                : roll < anubisChance + 0.5
                  ? "mummy"
                  : "scarab";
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

      // Flank the Locked Tomb sarcophagus with Anubis statue (far wall) & gold pile
      const farWallTx = r.side === "right" ? r.x + r.w - 2 : r.x + 2;
      props.push({
        key: "prop_anubis_statue",
        x: farWallTx * TILE,
        bottomY: floorY * TILE,
        scale: 0.46,
      });
      props.push({
        key: "prop_gold_pile",
        x: centerX + (r.side === "right" ? 56 : -56),
        bottomY: floorY * TILE,
        scale: 0.38,
      });
    }

    // Ceiling & wall-hanging props in corridors, fight arenas & locked tombs
    const ceilingChoices = [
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
        r.type !== ROOM_TYPES.LOCKED_TOMB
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
          if (tileMap.isSpike(tx - 1, ty) || tileMap.isSpike(tx + 1, ty)) {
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
      arrowTraps,
      pixelWidth: mapWidth * TILE,
      pixelHeight: mapHeight * TILE,
    };
  }
}

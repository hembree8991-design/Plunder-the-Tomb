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
  static generate({ seed = Date.now(), upgradeTierCount = 0 } = {}) {
    const rng = createRng(seed);

    const stratumPool = getLinesForStratum(1);
    const usedIds = new Set();

    // Pick 1 sculpted Fight Arena
    const fightLine = pickOne(FIGHT_LINES, rng);
    usedIds.add(fightLine.id);

    // Pick 1 chamber/line compatible with a side Puzzle Room
    const puzzleCandidates = stratumPool.filter(
      (l) => l.puzzleDoor && !usedIds.has(l.id),
    );
    const puzzleLine = pickOne(puzzleCandidates, rng);
    usedIds.add(puzzleLine.id);

    // Pick 3 unique speedrun lines, favoring variety across sprint / drop / gauntlet
    const preferredCats = shuffle(["sprint", "drop", "gauntlet"], rng);
    const speedSlots = [];
    for (const cat of preferredCats) {
      const candidates = stratumPool.filter(
        (l) => l.category === cat && !usedIds.has(l.id),
      );
      if (candidates.length > 0) {
        const picked = pickOne(candidates, rng);
        usedIds.add(picked.id);
        speedSlots.push({
          type: ROOM_TYPES.CHAMBER,
          line: picked,
          isPuzzlePair: false,
        });
      }
    }
    while (speedSlots.length < 3) {
      const fallback = stratumPool.filter((l) => !usedIds.has(l.id));
      if (fallback.length === 0) break;
      const picked = pickOne(fallback, rng);
      usedIds.add(picked.id);
      speedSlots.push({
        type: ROOM_TYPES.CHAMBER,
        line: picked,
        isPuzzlePair: false,
      });
    }

    const midSlots = shuffle(
      [
        { type: ROOM_TYPES.CHAMBER, line: puzzleLine, isPuzzlePair: true },
        { type: ROOM_TYPES.FIGHT, line: fightLine, isPuzzlePair: false },
        ...speedSlots,
      ],
      rng,
    );

    const tierSpecs = [
      { type: ROOM_TYPES.ENTRY, line: ENTRY_LINE, isPuzzlePair: false },
      ...midSlots,
      { type: ROOM_TYPES.EXTRACTION, line: EXTRACTION_LINE, isPuzzlePair: false },
    ];

    const rooms = [];
    const shafts = [];
    const lineIds = [];

    let currentY = 6;
    let prevExitX = 24;

    for (let t = 0; t < tierSpecs.length; t++) {
      const spec = tierSpecs[t];
      const parsed = parseLine(spec.line, { mirror: rng() < 0.5 });
      lineIds.push(`${parsed.id}${parsed.mirrored ? ":m" : ""}`);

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

      if (t > 0) {
        shafts.push({
          x: entryX - 2,
          y: currentY - 2,
          w: 4,
          h: 2,
          fromRoomId: rooms[t - 1].id,
          toRoomId: room.id,
        });
      }

      // Attach unlocked Simon Says Puzzle Room horizontally on the paired tier
      if (spec.isPuzzlePair) {
        let side = "right";
        if (parsed.puzzleDoor === "left") side = "left";
        else if (parsed.puzzleDoor === "right") side = "right";
        else side = rng() < 0.5 ? "right" : "left";

        const pw = 16;
        const ph = 8;
        const py = room.y + room.h - ph;
        const px = side === "right" ? room.x + room.w + 1 : room.x - pw - 1;
        const doorX = side === "right" ? room.x + room.w : px + pw;

        rooms.push({
          id: `puzzle_${t}`,
          tier: t,
          type: ROOM_TYPES.PUZZLE,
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

    let spawn = { x: 0, y: 0 };
    let extractionRope = { x: 0, topY: 0, bottomY: 0 };

    const propChoices = [
      { key: "tomb_pots", scale: 0.56 },
      { key: "tomb_crates", scale: 0.56 },
      { key: "tomb_sarcophagus", scale: 0.62 },
      { key: "tomb_mummy_niche", scale: 0.6 },
    ];

    // Stamp blueprints and carve puzzle rooms + connecting shafts
    for (const r of rooms) {
      if (r.type === ROOM_TYPES.PUZZLE) {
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
      for (let i = 0; i < 4; i++) {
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

    return {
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
      pixelWidth: mapWidth * TILE,
      pixelHeight: mapHeight * TILE,
    };
  }
}

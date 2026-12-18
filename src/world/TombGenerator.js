import { ROOM_TYPES, TILE, TILES } from "./Constants.js";
import { TileMap } from "./TileMap.js";

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1000000) / 1000000;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffle(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class TombGenerator {
  static generate({ seed = Date.now(), upgradeTierCount = 0 } = {}) {
    const rng = createRng(seed);

    // 7 tiers: ENTRY -> 5 varied mid-rooms (at least 1 FIGHT + 1 CHAMBER paired with PUZZLE) -> EXTRACTION
    const midSlots = shuffle(
      [
        "CHAMBER_PUZZLE",
        ROOM_TYPES.SHAFT,
        ROOM_TYPES.CORRIDOR,
        ROOM_TYPES.FIGHT,
        rng() < 0.55 ? ROOM_TYPES.CHAMBER : ROOM_TYPES.SHAFT,
      ],
      rng,
    );

    const tierKinds = [ROOM_TYPES.ENTRY, ...midSlots, ROOM_TYPES.EXTRACTION];
    const rooms = [];
    const shafts = [];

    let currentY = 6;
    let prevExitX = 20;

    for (let t = 0; t < tierKinds.length; t++) {
      const kind = tierKinds[t];
      const isPuzzlePair = kind === "CHAMBER_PUZZLE";
      const type = isPuzzlePair ? ROOM_TYPES.CHAMBER : kind;

      let w = 22;
      let h = 10;
      if (type === ROOM_TYPES.ENTRY) {
        w = randInt(rng, 22, 26);
        h = 11;
      } else if (type === ROOM_TYPES.SHAFT) {
        w = randInt(rng, 11, 13);
        h = randInt(rng, 17, 20);
      } else if (type === ROOM_TYPES.CORRIDOR) {
        w = randInt(rng, 24, 30);
        h = randInt(rng, 7, 8);
      } else if (type === ROOM_TYPES.CHAMBER) {
        w = randInt(rng, 22, 27);
        h = randInt(rng, 11, 13);
      } else if (type === ROOM_TYPES.FIGHT) {
        w = randInt(rng, 22, 26);
        h = randInt(rng, 10, 11);
      } else if (type === ROOM_TYPES.EXTRACTION) {
        w = randInt(rng, 22, 24);
        h = 10;
      }

      let x = 10;
      let entryX = x + Math.floor(w / 2);

      if (t === 0) {
        entryX = x + Math.floor(w / 2);
      } else {
        // Align room horizontally so prevExitX fits cleanly inside [x + 3, x + w - 5]
        const minX = prevExitX - (w - 5);
        const maxX = prevExitX - 3;
        x = randInt(rng, minX, maxX);
        entryX = prevExitX;
      }

      let exitX = null;
      if (t < tierKinds.length - 1) {
        const minExit = x + 3;
        const maxExit = x + w - 5;
        const minSep = Math.max(4, Math.floor(w * 0.35));

        const leftMax = entryX - minSep;
        const rightMin = entryX + minSep;
        const canLeft = leftMax >= minExit;
        const canRight = rightMin <= maxExit;

        if (canLeft && canRight) {
          exitX =
            rng() < 0.5
              ? randInt(rng, minExit, leftMax)
              : randInt(rng, rightMin, maxExit);
        } else if (canLeft) {
          exitX = randInt(rng, minExit, leftMax);
        } else if (canRight) {
          exitX = randInt(rng, rightMin, maxExit);
        } else {
          exitX = Math.abs(entryX - minExit) > Math.abs(maxExit - entryX) ? minExit : maxExit;
        }
      }

      const room = {
        id: `room_${t}`,
        tier: t,
        type,
        x,
        y: currentY,
        w,
        h,
        entryX,
        exitX,
        entryShaftX: t > 0 ? entryX - 2 : null,
        exitShaftX: exitX !== null ? exitX - 2 : null,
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

      // Attach optional unlocked Puzzle Room horizontally on the CHAMBER_PUZZLE tier
      if (isPuzzlePair) {
        const side = rng() < 0.5 ? "right" : "left";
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
      currentY += h + 2; // 2-tile vertical separator between tiers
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

    // Carve rooms & connecting shafts
    for (const r of rooms) {
      tileMap.fillRect(r.x, r.y, r.w, r.h, TILES.EMPTY);
      if (r.type === ROOM_TYPES.PUZZLE) {
        tileMap.fillRect(r.doorX, r.doorY, 1, r.doorH, TILES.EMPTY);
      }
    }
    for (const s of shafts) {
      tileMap.fillRect(s.x, s.y, s.w, s.h, TILES.EMPTY);
    }

    // Populate each room
    const scarabSpawns = [];
    const lootSpawns = [];
    const braziers = [];
    const pillars = [];
    const props = [];
    const fightRooms = [];
    const puzzleRooms = [];

    let spawn = { x: 0, y: 0 };
    let extractionRope = { x: 0, topY: 0, bottomY: 0 };

    for (const r of rooms) {
      const floorY = r.y + r.h;

      // Decorative wall braziers
      braziers.push({
        x: (r.x + 1.5) * TILE,
        y: (r.y + 3) * TILE,
      });
      braziers.push({
        x: (r.x + r.w - 1.5) * TILE,
        y: (r.y + 3) * TILE,
      });

      const isNearShaft = (tx) => {
        if (r.entryX !== null && r.entryX !== undefined && Math.abs(tx - r.entryX) <= 5) {
          return true;
        }
        if (r.exitX !== null && r.exitX !== undefined && Math.abs(tx - r.exitX) <= 4) {
          return true;
        }
        return false;
      };

      if (r.type === ROOM_TYPES.ENTRY) {
        spawn = {
          x: r.entryX * TILE,
          y: (r.y + 2) * TILE,
        };
        // Entry platform below top beam
        tileMap.fillRect(r.entryX - 2, r.y + 4, 4, 1, TILES.PLATFORM);
        // Side cracked limestone cache with a starter relic
        const cacheSide = r.exitX > r.entryX ? r.x + 2 : r.x + r.w - 4;
        const crackWallX = r.exitX > r.entryX ? r.x + 4 : r.x + r.w - 5;
        for (let dy = floorY - 3; dy < floorY; dy++) {
          tileMap.set(crackWallX, dy, TILES.CRACKED);
        }
        lootSpawns.push({
          x: (cacheSide + 0.5) * TILE,
          y: (floorY - 1) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.35,
        });
        // One calm patrol Scarab away from spawn
        const scarabX = r.exitX > r.entryX ? r.x + r.w - 4 : r.x + 4;
        scarabSpawns.push({
          x: scarabX * TILE,
          y: (floorY - 1) * TILE,
          roomId: null,
        });
        props.push({
          key: "tomb_crates",
          x: (r.exitX > r.entryX ? r.x + r.w - 2.5 : r.x + 2.5) * TILE,
          bottomY: floorY * TILE,
          scale: 0.56,
        });
      } else if (r.type === ROOM_TYPES.SHAFT) {
        // Alternating vertical platform ledges every 3 tiles so base jump climbs freely
        let leftSide = true;
        for (let py = r.y + 4; py <= floorY - 3; py += 3) {
          const pw = Math.min(5, Math.floor(r.w / 2));
          const px = leftSide ? r.x + 1 : r.x + r.w - pw - 1;
          tileMap.fillRect(px, py, pw, 1, TILES.PLATFORM);

          if (py === r.y + 7 || py === r.y + 13) {
            scarabSpawns.push({
              x: (px + pw * 0.5) * TILE,
              y: (py - 1) * TILE,
              roomId: null,
            });
          }
          leftSide = !leftSide;
        }
        // Cracked limestone alcove halfway down with relic
        const midY = r.y + Math.floor(r.h * 0.52);
        const alcoveX = r.x + Math.floor(r.w / 2);
        tileMap.fillRect(alcoveX - 2, midY, 4, 1, TILES.PLATFORM);
        tileMap.set(alcoveX - 1, midY - 1, TILES.CRACKED);
        tileMap.set(alcoveX, midY - 1, TILES.CRACKED);
        lootSpawns.push({
          x: alcoveX * TILE,
          y: (midY - 2) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.5,
        });
      } else if (r.type === ROOM_TYPES.CORRIDOR) {
        // Landing ledge if tall enough
        if (r.entryShaftX !== null) {
          tileMap.fillRect(r.entryShaftX, r.y + 3, 4, 1, TILES.PLATFORM);
        }
        // Breakable cracked limestone barrier across middle
        const midX = Math.floor((r.entryX + r.exitX) / 2);
        for (let dy = r.y; dy < floorY; dy++) {
          tileMap.set(midX, dy, TILES.CRACKED);
        }
        // Optional small spike pit safe from shafts and barrier
        for (let tx = r.x + 3; tx < r.x + r.w - 4; tx++) {
          if (!isNearShaft(tx) && Math.abs(tx - midX) >= 3) {
            tileMap.set(tx, floorY - 1, TILES.SPIKE);
            tileMap.set(tx + 1, floorY - 1, TILES.SPIKE);
            // Overhead bridge platform for clear platforming option
            tileMap.fillRect(tx - 1, floorY - 3, 4, 1, TILES.PLATFORM);
            break;
          }
        }
        // Scarab + relic
        const scarabTx = Math.abs(midX - r.entryX) > 3 ? Math.floor((midX + r.entryX) / 2) : r.x + r.w - 4;
        scarabSpawns.push({
          x: scarabTx * TILE,
          y: (floorY - 1) * TILE,
          roomId: null,
        });
        const lootTx = Math.abs(r.exitX - midX) > 2 ? Math.floor((midX + r.exitX) / 2) : r.x + 3;
        lootSpawns.push({
          x: lootTx * TILE,
          y: (floorY - 1) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.45,
        });
        props.push({
          key: "tomb_pots",
          x: (r.x + 2.2) * TILE,
          bottomY: floorY * TILE,
          scale: 0.58,
        });
      } else if (r.type === ROOM_TYPES.CHAMBER) {
        // Multi-tier scaffold platforms
        const leftW = Math.min(6, Math.floor(r.w * 0.28));
        const rightW = Math.min(6, Math.floor(r.w * 0.28));
        const midW = Math.min(7, Math.floor(r.w * 0.34));
        const midX = r.x + Math.floor((r.w - midW) / 2);

        tileMap.fillRect(r.x + 2, floorY - 3, leftW, 1, TILES.PLATFORM);
        tileMap.fillRect(r.x + r.w - rightW - 2, floorY - 3, rightW, 1, TILES.PLATFORM);
        tileMap.fillRect(midX, floorY - 6, midW, 1, TILES.PLATFORM);

        // Cracked limestone cache + relic on center high platform
        tileMap.set(midX + 1, floorY - 7, TILES.CRACKED);
        tileMap.set(midX + 2, floorY - 7, TILES.CRACKED);
        lootSpawns.push({
          x: (midX + Math.floor(midW / 2)) * TILE,
          y: (floorY - 8) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.55,
        });

        // Second loot on opposite lower corner
        lootSpawns.push({
          x: (r.x + 3.5) * TILE,
          y: (floorY - 4) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.4,
        });

        // Safe 2-tile spike patch if space allows
        for (let tx = r.x + 4; tx < r.x + r.w - 5; tx++) {
          if (!isNearShaft(tx)) {
            tileMap.set(tx, floorY - 1, TILES.SPIKE);
            tileMap.set(tx + 1, floorY - 1, TILES.SPIKE);
            break;
          }
        }

        // 1-2 Scarabs
        scarabSpawns.push({
          x: (r.x + r.w - 4) * TILE,
          y: (floorY - 4) * TILE,
          roomId: null,
        });
        if (rng() < 0.7) {
          scarabSpawns.push({
            x: (midX + 2) * TILE,
            y: (floorY - 7) * TILE,
            roomId: null,
          });
        }
        pillars.push({ x: (r.x + 5) * TILE, topY: r.y * TILE, bottomY: floorY * TILE });
        pillars.push({
          x: (r.x + r.w - 5) * TILE,
          topY: r.y * TILE,
          bottomY: floorY * TILE,
        });
        props.push({
          key: rng() < 0.5 ? "tomb_sarcophagus" : "tomb_mummy_niche",
          x: (r.x + r.w - 2.5) * TILE,
          bottomY: floorY * TILE,
          scale: 0.62,
        });
        props.push({
          key: "tomb_pots",
          x: (r.x + 2.5) * TILE,
          bottomY: floorY * TILE,
          scale: 0.56,
        });
      } else if (r.type === ROOM_TYPES.FIGHT) {
        // Tactical fight platforms
        tileMap.fillRect(r.x + 2, floorY - 3, 5, 1, TILES.PLATFORM);
        tileMap.fillRect(r.x + r.w - 7, floorY - 3, 5, 1, TILES.PLATFORM);
        tileMap.fillRect(r.x + Math.floor(r.w / 2) - 3, floorY - 6, 6, 1, TILES.PLATFORM);

        // Lockable door tiles covering entry shaft and exit shaft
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

        const scarabCount = upgradeTierCount >= 2 ? 4 : 3;
        const spots = [
          { x: (r.x + 4) * TILE, y: (floorY - 1) * TILE },
          { x: (r.x + r.w - 4) * TILE, y: (floorY - 1) * TILE },
          { x: (r.x + Math.floor(r.w / 2)) * TILE, y: (floorY - 7) * TILE },
          { x: (r.x + 4) * TILE, y: (floorY - 4) * TILE },
        ];
        for (let i = 0; i < scarabCount; i++) {
          scarabSpawns.push({
            x: spots[i].x,
            y: spots[i].y,
            roomId: r.id,
          });
        }

        fightRooms.push({
          id: r.id,
          x: r.x * TILE,
          y: r.y * TILE,
          w: r.w * TILE,
          h: r.h * TILE,
          triggerRect: {
            x: (r.x + 1.2) * TILE,
            y: (r.y + 1.8) * TILE,
            w: (r.w - 2.4) * TILE,
            h: (r.h - 2.2) * TILE,
          },
          doorTiles,
          rewardPos: {
            x: (r.x + Math.floor(r.w / 2)) * TILE,
            y: (floorY - 1.5) * TILE,
          },
          locked: false,
          cleared: false,
        });
      } else if (r.type === ROOM_TYPES.PUZZLE) {
        // Unlocked Simon Says 3-tile puzzle room (no enemies, no spikes)
        const fromLeft = r.side === "right";
        const obeliskTx = fromLeft ? r.x + 3 : r.x + r.w - 4;
        const tileXs = fromLeft
          ? [r.x + 6, r.x + 9.5, r.x + 13]
          : [r.x + 3, r.x + 6.5, r.x + 10];
        const rewardTx = fromLeft ? r.x + r.w - 2.5 : r.x + 2.5;

        const glyphs = [
          { index: 0, name: "Sun Ankh", color: "#e5a23c", x: tileXs[0] * TILE, y: floorY * TILE, litTimer: 0 },
          { index: 1, name: "Verdigris Eye", color: "#4db6ac", x: tileXs[1] * TILE, y: floorY * TILE, litTimer: 0 },
          { index: 2, name: "Royal Scarab", color: "#f2c94c", x: tileXs[2] * TILE, y: floorY * TILE, litTimer: 0 },
        ];

        const sequenceLength = 4;
        const sequence = [];
        for (let i = 0; i < sequenceLength; i++) {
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
          state: "idle", // idle | showing | input | solved
          showStep: 0,
          showTimer: 0,
          inputIndex: 0,
          lastSteppedIndex: -1,
          rewardPos: {
            x: rewardTx * TILE,
            y: (floorY - 1.5) * TILE,
          },
        });
      } else if (r.type === ROOM_TYPES.EXTRACTION) {
        // Safe sanctuary at bottom with Extraction Rope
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
        lootSpawns.push({
          x: (ropeTx + (ropeTx > r.entryX ? -5 : 5)) * TILE,
          y: (floorY - 1) * TILE,
          guaranteedGilded: false,
          gildedChance: 0.6,
        });
        props.push({
          key: "tomb_sarcophagus",
          x: (r.x + 2.4) * TILE,
          bottomY: floorY * TILE,
          scale: 0.64,
        });
        props.push({
          key: "tomb_canopic",
          x: (r.x + r.w - 2.6) * TILE,
          bottomY: floorY * TILE,
          scale: 0.58,
        });
      }
    }

    return {
      tileMap,
      rooms,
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

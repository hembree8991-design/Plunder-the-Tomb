import { PALETTE, ROOM_TYPES, TILE, TILES } from "../world/Constants.js";
import { drawRelicMiniOnCanvas } from "./RelicIcons.js";

const ROOM_THEMES = {
  FIGHT: {
    color: "#d64541",
    dark: "#6e1c1a",
    glow: "rgba(214, 69, 65, 0.38)",
    wash: "rgba(214, 69, 65, 0.07)",
    shape: "cross",
  },
  PUZZLE: {
    color: "#4db6ac",
    dark: "#1f5953",
    glow: "rgba(77, 182, 172, 0.38)",
    wash: "rgba(77, 182, 172, 0.07)",
    shape: "diamond",
  },
  LOCKED_TOMB: {
    color: "#a569bd",
    dark: "#4a235a",
    glow: "rgba(165, 105, 189, 0.42)",
    wash: "rgba(142, 68, 173, 0.08)",
    shape: "ring",
  },
  RISING_TIDE: {
    color: "#00d2d3",
    dark: "#0c4a52",
    glow: "rgba(0, 210, 211, 0.42)",
    wash: "rgba(0, 180, 200, 0.08)",
    shape: "drop",
  },
  PLINTH_GAUNTLET: {
    color: "#f2c94c",
    dark: "#6b2d14",
    glow: "rgba(242, 201, 76, 0.44)",
    wash: "rgba(214, 120, 42, 0.08)",
    shape: "star",
  },
  EXTRACTION: {
    color: "#f2c94c",
    dark: "#7a5f14",
    glow: "rgba(242, 201, 76, 0.45)",
    wash: "rgba(242, 201, 76, 0.06)",
    shape: "star",
  },
  sprint: {
    color: "#e5a23c",
    dark: "#6e4914",
    glow: "rgba(229, 162, 60, 0.24)",
    wash: null,
    shape: "chevron",
  },
  drop: {
    color: "#5dade2",
    dark: "#1f4e70",
    glow: "rgba(93, 173, 226, 0.26)",
    wash: null,
    shape: "drop",
  },
  gauntlet: {
    color: "#e67e22",
    dark: "#6e380a",
    glow: "rgba(230, 126, 34, 0.26)",
    wash: null,
    shape: "triangle",
  },
  default: {
    color: "#d4ac6e",
    dark: "#664e2b",
    glow: "rgba(212, 172, 110, 0.16)",
    wash: null,
    shape: "bar",
  },
};

function getRoomTheme(room) {
  if (!room) return ROOM_THEMES.default;
  if (ROOM_THEMES[room.type]) return ROOM_THEMES[room.type];
  if (room.category && ROOM_THEMES[room.category]) {
    return ROOM_THEMES[room.category];
  }
  return ROOM_THEMES.default;
}

function tileHash(tx, ty) {
  let n = (tx * 374761393 + ty * 668265263) ^ 0x5bd1e995;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

const CHUNK_TILES = 16;
const MAX_CACHED_CHUNKS = 64;
const GRAIN_CHUNK_W = 512;

export class WorldRenderer {
  constructor(atlas = null) {
    this.atlas = atlas;
    this._npcAnimState = new Map();
    this._lastSurfaceTime = null;
    this._surfaceDt = 0;
    this._tileChunkCache = { tomb: null, level: null, chunks: new Map() };
    this._grainCache = { deepY: null, deepH: null, chunks: new Map() };
    this._glowSprites = null;
    this._dreadVigCache = { vW: 0, vH: 0, bucket: -1, grad: null };
    this._roomByIdCache = { tomb: null, map: null };
  }

  _ensureGlowSprites() {
    if (this._glowSprites) return this._glowSprites;
    const makeRadial = (size, stops) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const r = size * 0.5;
      const grad = g.createRadialGradient(r, r, stops[0].r, r, r, r);
      for (const s of stops) {
        grad.addColorStop(s.t, s.color);
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return c;
    };
    this._glowSprites = {
      flameGrate: makeRadial(112, [
        { t: 0, r: 8, color: "rgba(255, 150, 40, 0.42)" },
        { t: 1, r: 56, color: "rgba(255, 80, 10, 0)" },
      ]),
      tombOpened: makeRadial(104, [
        { t: 0, r: 6, color: "rgba(242, 201, 76, 0.5)" },
        { t: 1, r: 48, color: "rgba(242, 201, 76, 0)" },
      ]),
      tombSealed: makeRadial(104, [
        { t: 0, r: 6, color: "rgba(165, 105, 189, 1)" },
        { t: 1, r: 52, color: "rgba(165, 105, 189, 0)" },
      ]),
      tombActive: makeRadial(104, [
        { t: 0, r: 6, color: "rgba(210, 168, 255, 1)" },
        { t: 1, r: 52, color: "rgba(165, 105, 189, 0)" },
      ]),
      tombFallbackOpened: makeRadial(68, [
        { t: 0, r: 4, color: "rgba(242, 201, 76, 0.55)" },
        { t: 1, r: 34, color: "rgba(242, 201, 76, 0)" },
      ]),
    };
    return this._glowSprites;
  }

  _getGrainChunk(cx, deepY, deepH) {
    if (this._grainCache.deepY !== deepY || this._grainCache.deepH !== deepH) {
      this._grainCache.deepY = deepY;
      this._grainCache.deepH = deepH;
      this._grainCache.chunks.clear();
    }
    let chunk = this._grainCache.chunks.get(cx);
    if (chunk) return chunk;
    const canvas = document.createElement("canvas");
    canvas.width = GRAIN_CHUNK_W;
    canvas.height = Math.ceil(deepH);
    const g = canvas.getContext("2d");
    const chunkWorldX = cx * GRAIN_CHUNK_W;
    // Align gx start to global 18px grid, including one step before chunk left so offset dots match
    const firstGx = Math.max(0, Math.floor((chunkWorldX - 18) / 18) * 18);
    const endGx = chunkWorldX + GRAIN_CHUNK_W;
    for (let gy = deepY + 8; gy < deepY + deepH; gy += 16) {
      const ly = gy - deepY + (gy % 5);
      for (let gx = firstGx; gx < endGx; gx += 18) {
        const h = tileHash(gx, gy);
        if (h < 0.42) continue;
        const lx = gx + Math.floor(h * 11) - chunkWorldX;
        const w = h > 0.65 ? 3 : 2;
        if (lx + w <= 0 || lx >= GRAIN_CHUNK_W) continue;
        g.fillStyle =
          h > 0.78 ? "rgba(110, 82, 52, 0.22)" : "rgba(15, 9, 5, 0.35)";
        g.fillRect(lx, ly, w, 2);
      }
    }
    this._grainCache.chunks.set(cx, canvas);
    return canvas;
  }

  _renderTileChunk(tomb, cx, cy, isLevel2, isLevel3, isLevel4, isLevel5) {
    const map = tomb.tileMap;
    const tx0 = cx * CHUNK_TILES;
    const ty0 = cy * CHUNK_TILES;
    const tx1 = Math.min(map.width - 1, tx0 + CHUNK_TILES - 1);
    const ty1 = Math.min(map.height - 1, ty0 + CHUNK_TILES - 1);

    // Trim each cached chunk to the bounds of its actual solid/feature tiles.
    // Open rooms produce no canvas at all, avoiding large transparent textures
    // and fill-rate waste while keeping the same 1:1 world-pixel crispness.
    let minTx = Infinity;
    let maxTx = -Infinity;
    let minTy = Infinity;
    let maxTy = -Infinity;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = map.get(tx, ty);
        if (t === TILES.EMPTY || t === TILES.DOOR_LOCKED) continue;
        if (tx < minTx) minTx = tx;
        if (tx > maxTx) maxTx = tx;
        if (ty < minTy) minTy = ty;
        if (ty > maxTy) maxTy = ty;
      }
    }
    if (minTx === Infinity) {
      return { canvas: null, wx: 0, wy: 0, w: 0, h: 0 };
    }

    const originTx = minTx * TILE;
    const originTy = minTy * TILE;
    const w = (maxTx - minTx + 1) * TILE;
    const h = (maxTy - minTy + 1) * TILE;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");

    for (let ty = minTy; ty <= maxTy; ty++) {
      const ly = ty * TILE - originTy;
      for (let tx = minTx; tx <= maxTx; tx++) {
        const t = map.get(tx, ty);
        if (t === TILES.EMPTY || t === TILES.DOOR_LOCKED) continue;
        const lx = tx * TILE - originTx;

        if (t === TILES.SOLID || t === TILES.BEDROCK) {
          const h = tileHash(tx, ty);
          if (isLevel5) {
            // Alien hull: charcoal slate plating, steel trim
            g.fillStyle =
              t === TILES.BEDROCK
                ? PALETTE.hullSlateDark
                : h > 0.65
                  ? PALETTE.hullSlate
                  : h > 0.28
                    ? "#242e3b"
                    : PALETTE.hullBgBrick;
          } else if (isLevel4) {
            // Obsidian, tarnished gold, lapis & bone
            g.fillStyle =
              t === TILES.BEDROCK
                ? "#100d18"
                : h > 0.65
                  ? "#37314a"
                  : h > 0.28
                    ? "#2b2639"
                    : "#211c2e";
          } else if (isLevel3) {
            g.fillStyle =
              t === TILES.BEDROCK
                ? "#221914"
                : h > 0.65
                  ? "#543e2d"
                  : h > 0.28
                    ? "#423023"
                    : "#35261c";
          } else if (isLevel2) {
            g.fillStyle =
              t === TILES.BEDROCK
                ? "#12242a"
                : h > 0.65
                  ? "#2d5a63"
                  : h > 0.28
                    ? "#21444c"
                    : "#1a363d";
          } else {
            g.fillStyle =
              t === TILES.BEDROCK
                ? PALETTE.tombSlateDark
                : h > 0.65
                  ? PALETTE.tombOchre
                  : h > 0.28
                    ? PALETTE.tombSandstoneDark
                    : "#8d7452";
          }
          g.fillRect(lx, ly, TILE, TILE);

          // Top highlight if air is above
          if (map.get(tx, ty - 1) === TILES.EMPTY) {
            if (isLevel5) {
              g.fillStyle = t === TILES.BEDROCK ? PALETTE.hullNavy : PALETTE.hullSteel;
            } else if (isLevel4) {
              g.fillStyle = t === TILES.BEDROCK ? "#4a4266" : "#b09546";
            } else if (isLevel3) {
              g.fillStyle = t === TILES.BEDROCK ? "#59432d" : "#d9a94e";
            } else if (isLevel2) {
              g.fillStyle = t === TILES.BEDROCK ? "#2a4d57" : "#5bb8a9";
            } else {
              g.fillStyle =
                t === TILES.BEDROCK ? PALETTE.tombSlate : PALETTE.tombSandstone;
            }
            g.fillRect(lx, ly, TILE, 5);
          }

          g.strokeStyle = "rgba(30, 22, 16, 0.55)";
          g.lineWidth = 1.5;
          g.strokeRect(lx + 0.5, ly + 0.5, TILE - 1, TILE - 1);
        } else if (t === TILES.PLATFORM) {
          if (isLevel5) {
            // Level 5 platforms are drawn as hull-deck sprite assemblies by
            // _drawStage5HullPlatforms (chunks stay rock-only for platforms).
            continue;
          }
          g.fillStyle = isLevel4
            ? "#26335c"
            : isLevel3
              ? "#5e2028"
              : isLevel2
                ? "#1f4d5c"
                : PALETTE.mahoganyLight;
          g.fillRect(lx, ly, TILE, 9);
          g.fillStyle = isLevel4
            ? "#d8c9a3"
            : isLevel3
              ? "#f2c94c"
              : isLevel2
                ? "#e5b84b"
                : PALETTE.tombAmber;
          g.fillRect(lx + 2, ly + 2, TILE - 4, 2);
          g.strokeStyle = PALETTE.ink;
          g.lineWidth = 1.8;
          g.strokeRect(lx + 0.5, ly + 0.5, TILE - 1, 9);
        } else if (t === TILES.SPIKE) {
          g.fillStyle = "#2b3138";
          g.strokeStyle = PALETTE.ink;
          g.lineWidth = 1.8;
          for (let s = 0; s < 3; s++) {
            const sx = lx + s * 10.5 + 1;
            g.beginPath();
            g.moveTo(sx, ly + TILE);
            g.lineTo(sx + 5, ly + 8);
            g.lineTo(sx + 10, ly + TILE);
            g.closePath();
            g.fill();
            g.stroke();
          }
          g.fillStyle = "#c94a38";
          g.fillRect(lx + 3, ly + 11, 2, 3);
          g.fillRect(lx + 14, ly + 11, 2, 3);
          g.fillRect(lx + 25, ly + 11, 2, 3);
        }
      }
    }
    return { canvas, wx: originTx, wy: originTy, w, h };
  }

  renderSurface(ctx, surface, camera, state, nearestInteractable, time, inputMode = "keyboard") {
    this._surfaceDt =
      this._lastSurfaceTime != null ? Math.min(0.1, Math.max(0, time - this._lastSurfaceTime)) : 0;
    this._lastSurfaceTime = time;

    const viewW = camera.viewWidth;
    const viewH = camera.viewHeight;

    // Full-bleed static town background (screen-locked so jumping/walking never shifts it)
    ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
    const townBg = this.atlas?.getImage("town_bg");
    if (townBg) {
      const scale = Math.max(viewW / townBg.width, viewH / townBg.height);
      const dw = townBg.width * scale;
      const dh = townBg.height * scale;
      const dx = -(dw - viewW) * 0.5;
      const halfH = viewH / (2 * camera.zoom);
      const restCamY =
        surface.height <= halfH * 2
          ? surface.height * 0.5
          : Math.max(halfH, Math.min(surface.height - halfH, surface.groundY - 18));
      const baseGroundScreenY = viewH * 0.5 + (surface.groundY - restCamY) * camera.zoom;
      const targetHorizonY = baseGroundScreenY - 260 * camera.zoom;
      const dy = Math.max(viewH - dh, Math.min(0, targetHorizonY - dh * 0.37));
      ctx.drawImage(townBg, dx, dy, dw, dh);
    } else {
      // Warm moody-teal sky to desert horizon gradient (Section 2 palette)
      const sky = ctx.createLinearGradient(0, 0, 0, viewH);
      sky.addColorStop(0, PALETTE.skyTealDeep);
      sky.addColorStop(0.56, PALETTE.skyTealMid);
      sky.addColorStop(1, PALETTE.skyWarmHorizon);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, viewW, viewH);

      // Sun disc in screen space with gentle parallax
      const sunX = viewW * 0.72 - camera.x * 0.03;
      const sunY = viewH * 0.22;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 120);
      sunGlow.addColorStop(0, "rgba(255, 236, 179, 0.95)");
      sunGlow.addColorStop(0.35, "rgba(243, 193, 105, 0.45)");
      sunGlow.addColorStop(1, "rgba(243, 193, 105, 0)");
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
      ctx.fill();

      // Distant Giza pyramids parallax
      ctx.fillStyle = "rgba(158, 130, 90, 0.36)";
      const pOff = -camera.x * 0.14;
      const basePy = viewH * 0.78;
      const pyramids = [
        { x: 240, w: 320, h: 170 },
        { x: 640, w: 420, h: 225 },
        { x: 1120, w: 260, h: 140 },
        { x: 1760, w: 360, h: 190 },
        { x: 2350, w: 290, h: 155 },
      ];
      for (const p of pyramids) {
        const px = p.x + pOff;
        ctx.beginPath();
        ctx.moveTo(px - p.w * 0.5, basePy);
        ctx.lineTo(px, basePy - p.h);
        ctx.lineTo(px + p.w * 0.5, basePy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Apply world camera transform
    camera.applyTransform(ctx);
    const rect = camera.getVisibleWorldRect();
    const gY = surface.groundY;
    const visLeft = Math.max(0, Math.floor(rect.left));
    const visRight = Math.min(surface.width, Math.ceil(rect.right));
    const visW = Math.max(0, visRight - visLeft);

    // Rolling midground sand dunes (when painted town background is not loaded)
    if (!townBg) {
      ctx.fillStyle = "#c9a875";
      ctx.beginPath();
      ctx.moveTo(0, gY);
      for (let x = 0; x <= surface.width; x += 40) {
        const y = gY - 58 - Math.sin(x * 0.004) * 14 - Math.cos(x * 0.009) * 6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(surface.width, gY);
      ctx.closePath();
      ctx.fill();
    }

    // Surface Hub sand layers: wavy sand.webp on the top walkable strip;
    // dark, high-contrast, dense, non-wavy sand underneath
    const topH = 26;
    const deepY = gY + topH;
    const deepH = Math.max(520, camera.viewHeight + 200);

    // 1. Dark dense non-wavy subsurface sand
    const deepGrad = ctx.createLinearGradient(0, deepY, 0, deepY + deepH);
    deepGrad.addColorStop(0, "#4a3724");
    deepGrad.addColorStop(0.35, "#352618");
    deepGrad.addColorStop(1, "#241910");
    ctx.fillStyle = deepGrad;
    ctx.fillRect(visLeft, deepY, visW, deepH);

    // Flat horizontal compacted levels bands (non-wavy)
    const levelBands = [
      { y: 22, h: 12, color: "rgba(18, 11, 6, 0.22)" },
      { y: 54, h: 8, color: "rgba(98, 72, 46, 0.14)" },
      { y: 92, h: 16, color: "rgba(18, 11, 6, 0.24)" },
      { y: 138, h: 10, color: "rgba(98, 72, 46, 0.12)" },
      { y: 190, h: 18, color: "rgba(18, 11, 6, 0.22)" },
      { y: 250, h: 14, color: "rgba(98, 72, 46, 0.12)" },
    ];
    for (const band of levelBands) {
      ctx.fillStyle = band.color;
      ctx.fillRect(visLeft, deepY + band.y, visW, band.h);
    }

    // Dense mineral grain flecks (cached in horizontal 512px offscreen chunks)
    const gChunkStart = Math.max(0, Math.floor(visLeft / GRAIN_CHUNK_W));
    const gChunkEnd = Math.floor(visRight / GRAIN_CHUNK_W);
    for (let cx = gChunkStart; cx <= gChunkEnd; cx++) {
      const chunk = this._getGrainChunk(cx, deepY, deepH);
      ctx.drawImage(chunk, cx * GRAIN_CHUNK_W, deepY);
    }

    // Contact shadow right under the walkable top seam
    const seamShadow = ctx.createLinearGradient(0, deepY, 0, deepY + 10);
    seamShadow.addColorStop(0, "rgba(15, 9, 4, 0.65)");
    seamShadow.addColorStop(1, "rgba(15, 9, 4, 0)");
    ctx.fillStyle = seamShadow;
    ctx.fillRect(visLeft, deepY, visW, 10);

    // 2. Walkable top layer using wavy sand texture
    const sandPat = this.atlas?.getSandPattern(ctx);
    if (sandPat) {
      ctx.fillStyle = sandPat;
      ctx.fillRect(visLeft, gY, visW, topH);
      ctx.fillStyle = "rgba(235, 212, 174, 0.22)";
      ctx.fillRect(visLeft, gY, visW, topH);
    } else {
      ctx.fillStyle = PALETTE.surfaceSand;
      ctx.fillRect(visLeft, gY, visW, topH);
    }
    ctx.fillStyle = "rgba(255, 240, 205, 0.35)";
    ctx.fillRect(visLeft, gY + 1, visW, 3);

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(visLeft, gY);
    ctx.lineTo(visRight, gY);
    ctx.moveTo(visLeft, deepY);
    ctx.lineTo(visRight, deepY);
    ctx.stroke();

    // Compound Background Facade & 8 Wings
    const compoundLeft = surface?.compound?.left ?? 80;
    const compoundRight = compoundLeft + (surface?.compound?.width ?? 1440);
    if (compoundRight >= rect.left - 160 && compoundLeft <= rect.right + 160) {
      this._drawCompoundArchitecture(ctx, gY, time, state, surface);
    }

    // Center: Pyramid Tomb Entrance & Pyramid Guide NPC
    const pyrX = surface.pyramid?.centerX ?? 2250;
    const pyrHalfW = (surface.pyramid?.width ?? 720) * 0.5;
    if (pyrX + pyrHalfW >= rect.left - 160 && pyrX - pyrHalfW <= rect.right + 160) {
      this._drawTombEntrance(ctx, pyrX, gY, time, surface, state);
    }

    // Right: Cairo Town Market
    const marketX = surface.market?.centerX ?? 3260;
    const marketHalfW = (surface.market?.width ?? 640) * 0.5;
    if (marketX + marketHalfW >= rect.left - 160 && marketX - marketHalfW <= rect.right + 160) {
      this._drawTownMarket(ctx, gY, time, surface, state);
    }

    // Expedition camp prop dressing on surface sand
    const campProps = [
      ["prop_supply_sacks", 1745, 0.40, 6],
      ["prop_tent", 1830, 0.56, 9],
      ["prop_surveyor", 1910, 0.40, 5],
      ["prop_wheelbarrow", 2560, 0.40, 4],
      ["prop_sifter", 2640, 0.38, 4],
    ];
    for (const [key, px, sc, sinkY = 0] of campProps) {
      if (px < rect.left - 160 || px > rect.right + 160) continue;
      const img = this.atlas?.getImage(key);
      if (!img) continue;
      const dw = img.width * sc;
      const dh = img.height * sc;
      ctx.fillStyle = "rgba(30, 22, 16, 0.28)";
      ctx.beginPath();
      ctx.ellipse(px, gY + 1, dw * 0.42, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(px - dw * 0.55, gY - dh - 4, dw * 1.1, dh + 6);
      ctx.clip();
      ctx.drawImage(img, px - dw * 0.5, gY - dh + sinkY, dw, dh);
      ctx.restore();
    }

    // World boundary walls (left tracks milestone-unlocked Compound start)
    const leftWallX = Math.max(0, (surface.getMinWalkX?.() ?? 48) - 48);
    ctx.fillStyle = PALETTE.surfaceSandDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.fillRect(leftWallX, gY - 220, 48, 220);
    ctx.strokeRect(leftWallX, gY - 220, 48, 220);
    ctx.fillRect(surface.width - 48, gY - 220, 48, 220);
    ctx.strokeRect(surface.width - 48, gY - 220, 48, 220);

    // Floating [E] / [Y] prompt & optional [H] / [X] hire sub-prompt on nearest interactable
    if (nearestInteractable && !nearestInteractable.hidePrompt) {
      let promptY = nearestInteractable.y - 26;
      const inv = state.inventory;
      if (nearestInteractable.id === "cleaning_station") {
        const hasJob = Boolean(inv.cleaningJob);
        const hasDirty = inv.dirtyVault.length > 0;
        if (hasJob && hasDirty) {
          promptY = nearestInteractable.y - 84;
        } else if (hasJob || hasDirty) {
          promptY = nearestInteractable.y - 68;
        }
      } else if (nearestInteractable.id === "identifier") {
        const hasJob = Boolean(inv.identifyJob);
        const hasWaiting = inv.unknownChest.length > 0;
        if (hasJob && hasWaiting) {
          promptY = nearestInteractable.y - 84;
        } else if (hasJob || hasWaiting) {
          promptY = nearestInteractable.y - 68;
        }
      } else if (nearestInteractable.id === "wing_exorcist") {
        const hasJob = Boolean(inv.exorciseJob);
        const hasWaiting = inv.curseQueue.length > 0;
        if (hasJob && hasWaiting) {
          promptY = nearestInteractable.y - 84;
        } else if (hasJob || hasWaiting) {
          promptY = nearestInteractable.y - 68;
        }
      }

      const keyLabel = inputMode === "gamepad" ? "[Y]" : "[E]";
      const showPrimary = !nearestInteractable.hidePrimary;
      const hasSub = Boolean(nearestInteractable.subPrompt);

      if (showPrimary) {
        this._drawPrompt(
          ctx,
          nearestInteractable.x,
          promptY,
          `${keyLabel} ${nearestInteractable.label}`,
          time,
        );
      }
      if (hasSub) {
        const isReject = state.hireRejectStationId === nearestInteractable.id;
        const shakeX = isReject ? Math.sin(time * 55) * 4 : 0;
        const subY = showPrimary ? promptY - 30 : promptY;
        this._drawSubPrompt(
          ctx,
          nearestInteractable.x + shakeX,
          subY,
          nearestInteractable.subPrompt,
          {
            affordable: Boolean(nearestInteractable.subPromptAffordable),
            rejected: isReject,
          },
          time,
        );
      }
    }
  }

  _drawCompoundArchitecture(ctx, gY, time, state, surface) {
    const c = surface?.compound || {
      left: 80,
      width: 1440,
      height: 269,
      bayCount: 8,
      unlockedBays: 8,
    };
    const minWalkX = surface?.getMinWalkX?.() ?? 48;
    const cleanX = surface?.getInteractableById?.("cleaning_station")?.x ?? 1411;
    const pedX = surface?.getInteractableById?.("pedestal_0")?.x ?? 1236;
    const idX = surface?.getInteractableById?.("identifier")?.x ?? 1105;
    const teaX = surface?.getInteractableById?.("wing_tea")?.x ?? 887;
    const schX = surface?.getInteractableById?.("wing_scholar")?.x ?? 713;
    const courX = surface?.getInteractableById?.("wing_courier")?.x ?? 538;
    const accX = surface?.getInteractableById?.("wing_accountant")?.x ?? 364;
    const chestX = surface?.unknownChestX ?? 1015;
    const exX = surface?.getInteractableById?.("wing_exorcist")?.x ?? 189;
    const inv = state.inventory;
    const playerX = state?.player?.x ?? null;
    const near = (nx, dist = 80) => playerX != null && Math.abs(playerX - nx) <= dist;

    const compoundImg = this.atlas?.getImage("compound");
    if (compoundImg) {
      ctx.drawImage(compoundImg, c.left, gY - c.height, c.width, c.height);
    } else {
      ctx.fillStyle = PALETTE.surfaceSandMid;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      ctx.fillRect(c.left, gY - 210, c.width, 210);
      ctx.strokeRect(c.left, gY - 210, c.width, 210);
    }

    // Subtle animated pipeline flow dashes along upper beam when staffed
    if (inv.hasStaff("cleaner") || inv.hasStaff("identifier")) {
      this._drawPipelineDashes(ctx, cleanX - 24, idX + 24, gY - 144, time, "rgba(242, 201, 76, 0.52)");
    }
    if (inv.hasStaff("identifier") || inv.hasStaff("exorcist")) {
      this._drawPipelineDashes(ctx, idX - 24, exX + 24, gY - 144, time, "rgba(195, 155, 211, 0.48)");
    }

    // Live mounted relics floating in the Display Museum bay
    const pedestals = inv.pedestals.filter(Boolean);
    [pedX - 30, pedX + 30].forEach((px, idx) => {
      const mounted = pedestals[idx];
      if (!mounted) return;
      const bob = Math.sin(time * 2.5 + idx) * 2.5;
      ctx.fillStyle = "rgba(242, 201, 76, 0.24)";
      ctx.beginPath();
      ctx.arc(px, gY - 76 + bob, 18, 0, Math.PI * 2);
      ctx.fill();
      drawRelicMiniOnCanvas(ctx, mounted.defId, px, gY - 76 + bob, 1.08);
    });
    if (pedestals.length > 2) {
      this._drawStationBadge(
        ctx,
        pedX,
        gY - 108,
        `+${pedestals.length - 2} MORE`,
        PALETTE.gold,
      );
    }

    // Under-case Cabinet drawer pips beneath the Display Cases
    const cabCap = inv.getCabinetCapacity();
    const cabUsed = inv.cabinet.length;
    const pipCount = Math.min(8, cabCap);
    const pipGap = 11;
    const pipStartX = pedX - ((pipCount - 1) * pipGap) * 0.5;
    for (let i = 0; i < pipCount; i++) {
      const px = pipStartX + i * pipGap;
      const filled = i < cabUsed;
      ctx.fillStyle = filled ? PALETTE.gold : "rgba(42, 24, 14, 0.85)";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px - 4, gY - 17, 8, 6, 2);
      ctx.fill();
      ctx.stroke();
    }
    if (cabCap > 8) {
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.fillStyle = PALETTE.gold;
      ctx.textAlign = "left";
      ctx.fillText(`+${cabCap - 8}`, pipStartX + pipCount * pipGap - 2, gY - 11.5);
    }
    if (cabUsed > 0 && state.player && Math.abs(state.player.x - pedX) <= 78) {
      this._drawStationBadge(
        ctx,
        pedX,
        gY - 32,
        `${cabUsed}/${cabCap}`,
        PALETTE.surfaceSand,
      );
    }

    // Compound station townsfolk NPCs (full preview across unlocked bays; automation still follows inv.hasStaff)
    if (
      !this._drawTownsfolkNpc(ctx, exX + 24, gY, "npc_curse_remover", {
        active: Boolean(inv.exorciseJob),
        time,
        targetBodyH: 66,
        defaultFlipX: true,
        playerX,
      }) &&
      inv.hasStaff("exorcist")
    ) {
      this._drawCompoundWorker(ctx, exX + 28, gY, "exorcist", Boolean(inv.exorciseJob), time);
    }
    this._drawTownsfolkNpc(ctx, accX + 12, gY, "npc_accountant", {
      active: near(accX, 80),
      time,
      targetBodyH: 66,
      defaultFlipX: false,
      playerX,
    });
    this._drawTownsfolkNpc(ctx, courX, gY, "npc_courier", {
      active: near(courX, 90),
      time,
      targetBodyH: 92,
      defaultFlipX: false,
      playerX,
    });
    this._drawTownsfolkNpc(ctx, schX + 12, gY, "npc_archivist", {
      active: near(schX, 80),
      time,
      targetBodyH: 66,
      defaultFlipX: false,
      playerX,
    });
    this._drawTownsfolkNpc(ctx, teaX + 30, gY, "npc_watchguard", {
      active: near(teaX, 80),
      time,
      targetBodyH: 66,
      defaultFlipX: false,
      playerX,
    });
    if (
      !this._drawTownsfolkNpc(ctx, idX + 18, gY, "npc_identifier", {
        active: Boolean(inv.identifyJob),
        time,
        targetBodyH: 66,
        defaultFlipX: true,
        playerX,
      }) &&
      inv.hasStaff("identifier")
    ) {
      this._drawCompoundWorker(ctx, idX + 26, gY, "identifier", Boolean(inv.identifyJob), time);
    }
    if (
      !this._drawTownsfolkNpc(ctx, cleanX + 22, gY, "npc_cleaner", {
        active: Boolean(inv.cleaningJob),
        time,
        targetBodyH: 66,
        defaultFlipX: true,
        playerX,
      }) &&
      inv.hasStaff("cleaner")
    ) {
      this._drawCompoundWorker(ctx, cleanX + 28, gY, "cleaner", Boolean(inv.cleaningJob), time);
    }

    // Physical queue stacks (dirty bundles, sealed parcels, cursed orbs)
    if (inv.dirtyVault.length > 0) {
      const n = Math.min(5, inv.dirtyVault.length);
      for (let i = 0; i < n; i++) {
        const bx = cleanX - 34 + (i % 2) * 10;
        const by = gY - 10 - Math.floor(i / 2) * 8;
        ctx.fillStyle = "#8d7452";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(bx - 7, by - 5, 14, 10, 3);
        ctx.fill();
        ctx.stroke();
      }
      this._drawStationBadge(
        ctx,
        cleanX - 29,
        gY - 34 - Math.floor((n - 1) / 2) * 8,
        `×${inv.dirtyVault.length}`,
        PALETTE.tombAmberBright,
      );
    }

    if (inv.unknownChest.length > 0) {
      const n = Math.min(5, inv.unknownChest.length);
      for (let i = 0; i < n; i++) {
        const px = chestX + ((i % 2) - 0.5) * 12;
        const py = gY - 10 - Math.floor(i / 2) * 9;
        ctx.fillStyle = "#e6cfa8";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(px - 7, py - 5, 14, 10, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.crimsonVelvet;
        ctx.fillRect(px - 1.5, py - 4, 3, 8);
      }
      this._drawStationBadge(
        ctx,
        chestX,
        gY - 34 - Math.floor((n - 1) / 2) * 9,
        `×${inv.unknownChest.length}`,
        PALETTE.gold,
      );
    }

    if (inv.curseQueue.length > 0) {
      const n = Math.min(4, inv.curseQueue.length);
      for (let i = 0; i < n; i++) {
        const angle = time * 2.1 + (i * Math.PI * 2) / n;
        const ox = exX - 26 + Math.cos(angle) * 9;
        const oy = gY - 48 + Math.sin(angle * 1.4) * 5;
        ctx.fillStyle = "rgba(142, 68, 173, 0.35)";
        ctx.beginPath();
        ctx.arc(ox, oy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#c39bd3";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      this._drawStationBadge(
        ctx,
        exX - 26,
        gY - 72,
        `×${inv.curseQueue.length}`,
        "#c39bd3",
      );
    }

    // Station progress bars (Cleaning, Identifier, Exorcist)
    const job = inv.cleaningJob;
    if (job) {
      const pct = Math.min(1, job.elapsedSeconds / Math.max(0.1, job.totalSeconds));
      this._drawStationProgressBar(ctx, cleanX, gY - 114, pct, {
        colorStart: PALETTE.verdigris,
        colorEnd: PALETTE.gold,
        borderColor: PALETTE.gold,
        iconType: "droplet",
        count: inv.getActiveCleaningCount(),
        paused: false,
        time,
      });
    }

    // Cleaned pickup tray waiting for player interaction
    if (inv.cleanedReady && inv.cleanedReady.length > 0) {
      const n = Math.min(5, inv.cleanedReady.length);
      for (let i = 0; i < n; i++) {
        const px = cleanX + 34 + (i % 2) * 10;
        const py = gY - 10 - Math.floor(i / 2) * 8;
        ctx.fillStyle = "#f2e2c4";
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(px - 7, py - 5, 14, 10, 3);
        ctx.fill();
        ctx.stroke();
      }
      this._drawStationBadge(
        ctx,
        cleanX + 38,
        gY - 36 - Math.floor((n - 1) / 2) * 8,
        `✓ ×${inv.cleanedReady.length} READY`,
        PALETTE.gold,
      );
    }

    const idJob = inv.identifyJob;
    if (idJob) {
      const pct = Math.min(1, idJob.elapsedSeconds / Math.max(0.1, idJob.totalSeconds));
      this._drawStationProgressBar(ctx, idX, gY - 114, pct, {
        colorStart: PALETTE.tombAmber,
        colorEnd: PALETTE.gold,
        borderColor: PALETTE.gold,
        iconType: "lens",
        count: inv.getActiveIdentifyCount(),
        paused: false,
        time,
      });
      // Tiny sealed parcel resting under the bar while being appraised
      ctx.fillStyle = "#e6cfa8";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(idX - 7, gY - 66, 14, 10, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.crimsonVelvet;
      ctx.fillRect(idX - 1.5, gY - 65, 3, 8);
    }

    const exJob = inv.exorciseJob;
    if (exJob) {
      const pct = Math.min(1, exJob.elapsedSeconds / Math.max(0.1, exJob.totalSeconds));
      this._drawStationProgressBar(ctx, exX, gY - 114, pct, {
        colorStart: PALETTE.curseViolet,
        colorEnd: PALETTE.curseEmerald,
        borderColor: "#c39bd3",
        iconType: "star",
        count: inv.getActiveExorciseCount(),
        paused: false,
        time,
      });
    }

    // Diegetic transit orbs & floating relic reveals
    if (state.compoundFx && state.compoundFx.length > 0) {
      this._drawCompoundFx(ctx, state.compoundFx, time);
    }

    // Milestone-locked left wing shutter (active when unlockedBays < bayCount)
    if (c.unlockedBays < c.bayCount && minWalkX > c.left) {
      const lockW = minWalkX - c.left;
      ctx.fillStyle = "rgba(22, 16, 12, 0.88)";
      ctx.fillRect(c.left, gY - c.height, lockW, c.height);
      ctx.strokeStyle = "#8a6d3b";
      ctx.lineWidth = 3;
      ctx.strokeRect(c.left, gY - c.height, lockW, c.height);

      // Vertical barrier post right at the player's furthest walkable point
      ctx.fillStyle = "#5c3d22";
      ctx.fillRect(minWalkX - 6, gY - c.height, 12, c.height);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.strokeRect(minWalkX - 6, gY - c.height, 12, c.height);

      const nextBay = surface.getNextLockedBay?.();
      if (nextBay) {
        const px = minWalkX - 96;
        const py = gY - 122;
        const staffText = nextBay.staffId ? "Includes Staff Operator" : "Display Facility";
        ctx.fillStyle = "rgba(28, 20, 14, 0.94)";
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px - 88, py - 24, 176, 56, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = PALETTE.surfaceSand;
        ctx.font = "bold 12px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText(`🔒 ${nextBay.name}`, px, py - 6);

        ctx.fillStyle = PALETTE.gold;
        ctx.font = "bold 12px sans-serif";
        ctx.fillText(`${nextBay.cost}g to Unlock`, px, py + 11);

        ctx.fillStyle = PALETTE.verdigris;
        ctx.font = "10px sans-serif";
        ctx.fillText(staffText, px, py + 24);
      } else {
        this._drawStationBadge(
          ctx,
          c.left + lockW * 0.5,
          gY - 96,
          "LOCKED WING",
          PALETTE.surfaceSandDark,
        );
      }
    }
  }

  _drawPipelineDashes(ctx, x1, x2, y, time, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = time * 24;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
  }

  _drawTownsfolkNpc(
    ctx,
    x,
    gY,
    sheetName,
    { active = false, time = 0, targetBodyH = 66, defaultFlipX = false, playerX = null } = {},
  ) {
    if (!this.atlas?.isSheetReady(sheetName)) return false;

    const shadowRX = sheetName === "npc_courier" ? 28 : 18;
    const shadowRY = sheetName === "npc_courier" ? 6 : 5;
    ctx.fillStyle = "rgba(30, 22, 16, 0.34)";
    ctx.beginPath();
    ctx.ellipse(x, gY, shadowRX, shadowRY, 0, 0, Math.PI * 2);
    ctx.fill();

    const flipX =
      !active && playerX != null && Math.abs(playerX - x) <= 140
        ? playerX < x
        : defaultFlipX;

    const clipName = active ? "work" : "idle";
    const sheet = this.atlas.sheets?.[sheetName];
    const clip = sheet?.manifest?.clips?.[clipName];
    const fps = clip?.fps || 3;
    const count = clip?.count || 6;
    const clipDuration = count / fps;

    const key = `${sheetName}_${Math.round(x)}`;
    let st = this._npcAnimState.get(key);
    if (!st) {
      st = { clip: clipName, playing: false, timer: 0.4 + Math.random() * 4.5 };
      this._npcAnimState.set(key, st);
    } else if (st.clip !== clipName) {
      st.clip = clipName;
      st.playing = true;
      st.timer = 0;
    } else {
      const dt = this._surfaceDt || 0;
      if (st.playing) {
        st.timer += dt;
        if (st.timer >= clipDuration) {
          st.playing = false;
          st.timer = 3.5 + Math.random() * 2.5;
        }
      } else {
        st.timer -= dt;
        if (st.timer <= 0) {
          st.playing = true;
          st.timer = 0;
        }
      }
    }

    const animTime = st.playing ? Math.min(st.timer, (count - 0.001) / fps) : 0;

    return this.atlas.drawAnim(
      ctx,
      sheetName,
      clipName,
      animTime,
      x,
      gY,
      targetBodyH,
      flipX,
    );
  }

  _drawCompoundWorker(ctx, x, gY, role, active, time) {
    const bob = active ? Math.sin(time * 9) * 2.2 : Math.sin(time * 2.2) * 1.1;
    ctx.save();
    ctx.translate(x, gY);

    ctx.fillStyle = "rgba(30, 22, 16, 0.32)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    const tunic =
      role === "cleaner"
        ? "#4db6ac"
        : role === "identifier"
          ? "#8c1d2c"
          : "#5b2c6f";
    const hat =
      role === "cleaner"
        ? "#e6cfa8"
        : role === "identifier"
          ? "#4a2518"
          : "#c39bd3";

    ctx.fillStyle = tunic;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-8, -32 + bob);
    ctx.lineTo(8, -32 + bob);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (role === "cleaner") {
      ctx.fillStyle = "#e6cfa8";
      ctx.fillRect(-6, -28 + bob, 12, 22);
    } else if (role === "exorcist") {
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(-7, -32 + bob, 14, 4);
      // Glowing staff orb
      ctx.strokeStyle = "#8c5a2b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-13, -46 + bob);
      ctx.stroke();
      ctx.fillStyle = active ? PALETTE.curseEmerald : PALETTE.verdigris;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-13, -48 + bob, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = "#c98b5b";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -39 + bob, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Headgear / spectacles
    ctx.fillStyle = hat;
    if (role === "identifier") {
      ctx.fillRect(-6, -50 + bob, 12, 7);
      ctx.strokeRect(-6, -50 + bob, 12, 7);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-3, -39 + bob, 2.4, 0, Math.PI * 2);
      ctx.arc(3, -39 + bob, 2.4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -41 + bob, 8, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawStationProgressBar(
    ctx,
    x,
    y,
    pct,
    { colorStart, colorEnd, borderColor, iconType, count, paused, time },
  ) {
    const w = 96;
    const h = 14;
    const barX = x - w * 0.5;
    const barY = y;

    ctx.save();
    if (paused) {
      ctx.globalAlpha = 0.65 + Math.sin(time * 4) * 0.15;
    }

    ctx.fillStyle = "rgba(30, 22, 16, 0.92)";
    ctx.strokeStyle = paused ? PALETTE.surfaceSandDark : borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(barX, barY, w, h, 7);
    ctx.fill();
    ctx.stroke();

    if (pct > 0) {
      const fillW = Math.max(6, (w - 4) * pct);
      const grad = ctx.createLinearGradient(barX + 2, barY, barX + w - 2, barY);
      grad.addColorStop(0, colorStart);
      grad.addColorStop(1, colorEnd);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(barX + 2, barY + 2, fillW, h - 4, 5);
      ctx.fill();
    }

    // Left tiny icon pip
    const ix = barX - 11;
    const iy = barY + h * 0.5;
    ctx.fillStyle = "rgba(30, 22, 16, 0.92)";
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(ix, iy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colorEnd;
    if (iconType === "droplet") {
      ctx.beginPath();
      ctx.moveTo(ix, iy - 4);
      ctx.lineTo(ix + 3.2, iy + 1.5);
      ctx.arc(ix, iy + 1.5, 3.2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    } else if (iconType === "lens") {
      ctx.strokeStyle = colorEnd;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ix - 1, iy - 1, 3, 0, Math.PI * 2);
      ctx.moveTo(ix + 1.2, iy + 1.2);
      ctx.lineTo(ix + 3.6, iy + 3.6);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(ix, iy - 4.2);
      ctx.lineTo(ix + 3.6, iy);
      ctx.lineTo(ix, iy + 4.2);
      ctx.lineTo(ix - 3.6, iy);
      ctx.closePath();
      ctx.fill();
    }

    if (count > 0) {
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = "#fff7e6";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.5;
      const badge = `×${count}`;
      ctx.strokeText(badge, barX + w + 5, barY + 10.5);
      ctx.fillText(badge, barX + w + 5, barY + 10.5);
    }

    ctx.restore();
  }

  _drawCompoundFx(ctx, list, time) {
    for (const fx of list) {
      if (fx.kind === "reveal") {
        const progress = 1 - fx.life / Math.max(0.1, fx.maxLife);
        const alpha = fx.life < fx.maxLife * 0.3 ? fx.life / (fx.maxLife * 0.3) : 1;
        const y = fx.y - progress * 38;
        const haloCol = fx.cursed
          ? "rgba(142, 68, 173, 0.55)"
          : fx.purified
            ? "rgba(46, 204, 113, 0.55)"
            : fx.rarity === "mythic"
              ? "rgba(126, 249, 255, 0.55)"
              : fx.rarity === "royal"
                ? "rgba(195, 155, 211, 0.55)"
                : fx.rarity === "gilded"
                  ? "rgba(242, 201, 76, 0.55)"
                  : "rgba(230, 207, 168, 0.4)";

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.fillStyle = haloCol;
        ctx.beginPath();
        ctx.arc(fx.x, y, 22, 0, Math.PI * 2);
        ctx.fill();
        drawRelicMiniOnCanvas(ctx, fx.defId, fx.x, y, 1.05);

        const tag = fx.cursed ? "☠" : fx.purified ? "✦" : `${fx.value}g`;
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 3;
        ctx.strokeText(tag, fx.x, y + 23);
        ctx.fillStyle = fx.cursed
          ? "#e8c7ff"
          : fx.purified
            ? "#9bf5c8"
            : fx.rarity === "common"
              ? "#f9ecd2"
              : PALETTE.gold;
        ctx.fillText(tag, fx.x, y + 23);
        ctx.restore();
      } else {
        if (fx.t < 0) continue;
        const t = Math.min(1, fx.t);
        const x = fx.fromX + (fx.toX - fx.fromX) * t;
        const arcH = Math.min(72, Math.abs(fx.toX - fx.fromX) * 0.12 + 26);
        const y = fx.y - Math.sin(t * Math.PI) * arcH;

        ctx.save();
        if (fx.kind === "parcel") {
          ctx.fillStyle = "rgba(242, 201, 76, 0.32)";
          ctx.beginPath();
          ctx.arc(x, y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#e6cfa8";
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(x - 6, y - 5, 12, 10, 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = PALETTE.crimsonVelvet;
          ctx.fillRect(x - 1.5, y - 4, 3, 8);
        } else {
          const col =
            fx.kind === "cursed"
              ? "rgba(142, 68, 173, 0.5)"
              : "rgba(46, 204, 113, 0.5)";
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x, y, 16 + Math.sin(time * 16) * 2, 0, Math.PI * 2);
          ctx.fill();
          if (fx.defId) {
            drawRelicMiniOnCanvas(ctx, fx.defId, x, y, 0.88);
          }
        }
        ctx.restore();
      }
    }
  }

  _drawTombEntrance(ctx, x, gY, time, surface, state) {
    const p = surface?.pyramid || { centerX: x, width: 720, height: 411 };
    const pyrImg = this.atlas?.getImage("pyramid");
    if (pyrImg) {
      const sinkY = 30;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - p.width * 0.5, gY - p.height, p.width, p.height + 3);
      ctx.clip();
      ctx.drawImage(pyrImg, x - p.width * 0.5, gY - p.height + sinkY, p.width, p.height);
      ctx.restore();
      this._drawPyramidGuide(ctx, surface?.guide?.x ?? x + 145, gY, time, state);
      return;
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;

    // Monumental stepped sandstone doorway
    ctx.fillStyle = PALETTE.tombSandstoneDark;
    ctx.fillRect(x - 96, gY - 178, 192, 178);
    ctx.strokeRect(x - 96, gY - 178, 192, 178);

    ctx.fillStyle = PALETTE.tombSandstone;
    ctx.fillRect(x - 110, gY - 196, 220, 24);
    ctx.strokeRect(x - 110, gY - 196, 220, 24);

    // Inner descent shaft opening
    ctx.fillStyle = "#1c1f24";
    ctx.fillRect(x - 48, gY - 134, 96, 134);
    ctx.strokeRect(x - 48, gY - 134, 96, 134);

    // Timber hoist & rope descending into the shaft
    ctx.fillStyle = PALETTE.mahogany;
    ctx.fillRect(x - 56, gY - 154, 112, 12);
    ctx.strokeRect(x - 56, gY - 154, 112, 12);
    ctx.strokeStyle = PALETTE.tombAmber;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, gY - 142);
    ctx.lineTo(x, gY - 8);
    ctx.stroke();

    // Twin flickering braziers
    this._drawBrazier(ctx, x - 74, gY - 24, time);
    this._drawBrazier(ctx, x + 74, gY - 24, time + 1.5);
    this._drawPyramidGuide(ctx, surface?.guide?.x ?? x + 145, gY, time, state);
  }

  _drawPyramidGuide(ctx, x, gY, time, state) {
    const playerX = state?.player?.x ?? null;
    const offer = state?.inventory?.getNextDelveOffer?.(0);
    const guideActive = Boolean(
      offer?.requirementMet || (playerX != null && Math.abs(playerX - x) <= 95),
    );
    if (
      this._drawTownsfolkNpc(ctx, x, gY, "npc_site_guide", {
        active: guideActive,
        time,
        targetBodyH: 68,
        defaultFlipX: true,
        playerX,
      })
    ) {
      if (offer?.requirementMet) {
        this._drawGuideOfferBadge(ctx, x, gY - 82 + Math.sin(time * 4.5) * 3);
      }
      return;
    }

    const bob = Math.sin(time * 2.4) * 1.4;
    ctx.save();
    ctx.translate(x, gY);

    // Subtle ground shadow
    ctx.fillStyle = "rgba(30, 22, 16, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden staff with softly glowing brass lantern
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-16, -62 + bob);
    ctx.stroke();
    ctx.strokeStyle = "#8c5a2b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-16, -62 + bob);
    ctx.stroke();

    const glow = ctx.createRadialGradient(-16, -65 + bob, 2, -16, -65 + bob, 16);
    glow.addColorStop(0, "rgba(243, 193, 105, 0.85)");
    glow.addColorStop(1, "rgba(243, 193, 105, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-16, -65 + bob, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.tombAmberBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-16, -65 + bob, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Desert cloak & sash
    ctx.fillStyle = "#2c6b74";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-10, -40 + bob);
    ctx.lineTo(10, -40 + bob);
    ctx.lineTo(13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ochre vest panel & crimson sash
    ctx.fillStyle = "#d4b483";
    ctx.fillRect(-5, -38 + bob, 10, 32);
    ctx.fillStyle = PALETTE.crimsonVelvet;
    ctx.fillRect(-10, -22 + bob, 20, 5);

    // Head & keffiyeh headscarf with gold headband
    ctx.fillStyle = "#c98b5b";
    ctx.beginPath();
    ctx.arc(0, -48 + bob, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#efe0c0";
    ctx.beginPath();
    ctx.arc(0, -50 + bob, 9.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(10, -41 + bob);
    ctx.lineTo(6, -45 + bob);
    ctx.lineTo(-6, -45 + bob);
    ctx.lineTo(-10, -41 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-8, -53 + bob);
    ctx.lineTo(8, -53 + bob);
    ctx.stroke();

    // Subtle pulsing golden '!' diamond when a new delve bracket is ready to unlock
    if (offer?.requirementMet) {
      this._drawGuideOfferBadge(ctx, 0, -74 + bob + Math.sin(time * 4.5) * 3);
    }

    ctx.restore();
  }

  _drawGuideOfferBadge(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = PALETTE.gold;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x + 9, y);
    ctx.lineTo(x, y + 10);
    ctx.lineTo(x - 9, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1e1610";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", x, y + 4);
    ctx.restore();
  }

  _drawTownMarket(ctx, gY, time, surface, state) {
    const m = surface?.market || { centerX: 3260, width: 640, height: 226 };
    const marketImg = this.atlas?.getImage("market");
    const playerX = state?.player?.x ?? null;
    const sellX = surface?.getInteractableById?.("market_sell")?.x ?? 3058;
    const buyX = surface?.getInteractableById?.("market_buy")?.x ?? 3462;
    if (marketImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(m.centerX - m.width * 0.52, gY - m.height - 4, m.width * 1.04, m.height + 6);
      ctx.clip();
      ctx.drawImage(
        marketImg,
        m.centerX - m.width * 0.5,
        gY - m.height + 2,
        m.width,
        m.height,
      );
      ctx.restore();
      this._drawTownsfolkNpc(ctx, sellX, gY, "npc_antiques_buyer", {
        active: playerX != null && Math.abs(playerX - sellX) <= 85,
        time,
        targetBodyH: 66,
        defaultFlipX: true,
        playerX,
      });
      this._drawTownsfolkNpc(ctx, buyX, gY, "npc_outfitter", {
        active: playerX != null && Math.abs(playerX - buyX) <= 85,
        time,
        targetBodyH: 66,
        defaultFlipX: true,
        playerX,
      });
      return;
    }

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;

    // Antiquities Buyer Stall (x = 2840)
    ctx.fillStyle = PALETTE.surfaceSandDark;
    ctx.fillRect(2778, gY - 102, 124, 102);
    ctx.strokeRect(2778, gY - 102, 124, 102);
    this._drawStripedAwning(ctx, 2768, gY - 122, 144, 24, PALETTE.crimsonVelvet, PALETTE.surfaceSand);
    const buyerImg = this.atlas?.getImage("buyer_desk");
    if (buyerImg) {
      const bw = 96;
      const bh = (buyerImg.height / buyerImg.width) * bw;
      ctx.drawImage(buyerImg, 2840 - bw * 0.5, gY - bh, bw, bh);
    } else {
      ctx.fillStyle = PALETTE.mahogany;
      ctx.fillRect(2790, gY - 46, 100, 46);
      ctx.strokeRect(2790, gY - 46, 100, 46);
      ctx.fillStyle = "#c99a3e";
      ctx.beginPath();
      ctx.arc(2840, gY - 72, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Expedition Outfitter Stall (x = 3040)
    ctx.fillStyle = PALETTE.surfaceSandDark;
    ctx.fillRect(2974, gY - 108, 132, 108);
    ctx.strokeRect(2974, gY - 108, 132, 108);
    this._drawStripedAwning(ctx, 2964, gY - 128, 152, 24, PALETTE.skyTealDeep, PALETTE.tombAmberBright);
    const outImg = this.atlas?.getImage("outfitter_table");
    if (outImg) {
      const ow = 112;
      const oh = (outImg.height / outImg.width) * ow;
      ctx.drawImage(outImg, 3040 - ow * 0.5, gY - oh, ow, oh);
    } else {
      ctx.fillStyle = PALETTE.mahoganyLight;
      ctx.fillRect(2986, gY - 46, 108, 46);
      ctx.strokeRect(2986, gY - 46, 108, 46);
      ctx.fillStyle = PALETTE.verdigris;
      ctx.beginPath();
      ctx.arc(3040, gY - 74, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Hanging market lanterns
    for (const lx of [2774, 2906, 2970, 3110]) {
      const sway = Math.sin(time * 2 + lx) * 2;
      ctx.fillStyle = PALETTE.tombAmberBright;
      ctx.beginPath();
      ctx.arc(lx + sway, gY - 94, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  _drawStripedAwning(ctx, x, y, w, h, c1, c2) {
    const stripes = 6;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(x + i * sw, y, sw, h);
    }
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  renderTomb(ctx, tomb, camera, nearestInteractable, time, dreadIntensity, inputMode = "keyboard") {
    // Fully lit, high-readability backdrop (NO darkness mask!)
    ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);

    const isLevel2 = tomb.level === 2;
    const isLevel3 = tomb.level === 3;
    const isLevel4 = tomb.level === 4;
    const isLevel5 = tomb.level === 5;
    // Level 1: reduced-resolution veil-baked backdrop drawn ONCE as a
    // screen-locked cover blit (no tiling/repeating pattern). Levels 2, 3 and
    // 4 keep their repeating, parallax-scrolling backdrop pattern (Level 4's
    // stage4_background.webp is wired ahead of gameplay so the dive renders
    // correctly whenever `playable` is flipped on in levels.json).
    let bgVisible = false;
    if (isLevel5) {
      // Level 5 has no backdrop texture — paint a procedural alien-hull
      // backdrop: charcoal void with faint parallax hull strakes & rivet rows.
      ctx.fillStyle = PALETTE.hullBg;
      ctx.fillRect(0, 0, camera.viewWidth, camera.viewHeight);
      const par = 0.35;
      const offY = -((camera.y * par) % 220);
      ctx.save();
      for (let sy = offY - 220; sy < camera.viewHeight + 220; sy += 220) {
        ctx.fillStyle = PALETTE.hullBgBrick;
        ctx.fillRect(0, sy, camera.viewWidth, 88);
        ctx.fillStyle = "rgba(89, 105, 122, 0.18)";
        ctx.fillRect(0, sy, camera.viewWidth, 3);
        // Rivet dots along each strake
        const offX = -((camera.x * par) % 96);
        ctx.fillStyle = "rgba(143, 163, 184, 0.20)";
        for (let rx = offX; rx < camera.viewWidth + 96; rx += 96) {
          ctx.beginPath();
          ctx.arc(rx + 12, sy + 44, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Occasional cyan machine-light haze strip
      const hazeY = ((camera.y * par * 0.5) % 640) - 320;
      const haze = ctx.createLinearGradient(0, hazeY, 0, hazeY + 200);
      haze.addColorStop(0, "rgba(53, 224, 232, 0)");
      haze.addColorStop(0.5, "rgba(53, 224, 232, 0.05)");
      haze.addColorStop(1, "rgba(53, 224, 232, 0)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, hazeY, camera.viewWidth, 200);
      ctx.restore();
      bgVisible = true;
    } else if (isLevel2 || isLevel3 || isLevel4) {
      const bgImg = this.atlas?.getTombBgImage(
        isLevel4 ? 4 : isLevel3 ? 3 : 2,
      );
      const bgPat = isLevel4
        ? this.atlas?.getLevel4BgPattern(ctx)
        : isLevel3
          ? this.atlas?.getLevel3BgPattern(ctx)
          : this.atlas?.getLevel2BgPattern(ctx);
      if (bgPat && bgImg) {
        ctx.save();
        const pScale = 0.68;
        const tw = bgImg.width || 1024;
        const th = bgImg.height || 576;
        const offX = -((camera.x * 0.42) % (tw * pScale));
        const offY = -((camera.y * 0.42) % (th * pScale));
        ctx.translate(offX, offY);
        ctx.scale(pScale, pScale);
        ctx.fillStyle = bgPat;
        ctx.fillRect(
          -offX / pScale,
          -offY / pScale,
          camera.viewWidth / pScale,
          camera.viewHeight / pScale,
        );
        ctx.restore();
        bgVisible = true;
      }
    } else {
      const bgImg = this.atlas?.getTombBgImage(1);
      if (bgImg) {
        const coverScale = Math.max(
          camera.viewWidth / bgImg.width,
          camera.viewHeight / bgImg.height,
        );
        const dw = bgImg.width * coverScale;
        const dh = bgImg.height * coverScale;
        const dx = (camera.viewWidth - dw) * 0.5;
        const dy = (camera.viewHeight - dh) * 0.5;
        ctx.drawImage(bgImg, dx, dy, dw, dh);
        bgVisible = true;
      }
    }
    if (!bgVisible) {
      ctx.fillStyle = PALETTE.tombBg;
      ctx.fillRect(0, 0, camera.viewWidth, camera.viewHeight);
    }

    camera.applyTransform(ctx);
    const rect = camera.getVisibleWorldRect();
    const map = tomb.tileMap;

    const startTx = Math.max(0, Math.floor(rect.left / TILE));
    const endTx = Math.min(map.width - 1, Math.ceil(rect.right / TILE));
    const startTy = Math.max(0, Math.floor(rect.top / TILE));
    const endTy = Math.min(map.height - 1, Math.ceil(rect.bottom / TILE));

    // Fallback masonry bricks inside open rooms while texture loads
    if (!bgVisible) {
      for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
          if (map.get(tx, ty) === TILES.EMPTY) {
            const wx = tx * TILE;
            const wy = ty * TILE;
            ctx.fillStyle = isLevel5
              ? (tx + ty) % 2 === 0
                ? "#141a23"
                : "#12171f"
              : (tx + ty) % 2 === 0
                ? "#30373f"
                : "#2c333a";
            ctx.fillRect(wx, wy, TILE, TILE);
            ctx.strokeStyle = isLevel5
              ? "rgba(143, 163, 184, 0.05)"
              : "rgba(255, 232, 185, 0.04)";
            ctx.lineWidth = 1;
            ctx.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, TILE - 1);
          }
        }
      }
    }

    // Subtle room-type atmospheric tint for special chambers
    for (const r of tomb.rooms || []) {
      const theme = getRoomTheme(r);
      if (!theme.wash) continue;
      const rx = r.x * TILE;
      const ry = r.y * TILE;
      const rw = r.w * TILE;
      const rh = r.h * TILE;
      if (
        rx + rw < rect.left ||
        rx > rect.right ||
        ry + rh < rect.top ||
        ry > rect.bottom
      ) {
        continue;
      }
      ctx.fillStyle = theme.wash;
      ctx.fillRect(rx, ry, rw, rh);
    }

    // Decorative carved sandstone pillars
    for (const p of tomb.pillars) {
      if (p.x < rect.left || p.x > rect.right || p.bottomY < rect.top || p.topY > rect.bottom) {
        continue;
      }
      ctx.fillStyle = isLevel5
        ? "rgba(89, 105, 122, 0.28)"
        : isLevel4
          ? "rgba(93, 127, 214, 0.28)"
          : isLevel3
            ? "rgba(218, 168, 72, 0.28)"
            : isLevel2
              ? "rgba(45, 118, 126, 0.28)"
              : "rgba(158, 130, 90, 0.25)";
      ctx.fillRect(p.x - 10, p.topY, 20, p.bottomY - p.topY);
      ctx.strokeStyle = "rgba(30, 22, 16, 0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 10, p.topY, 20, p.bottomY - p.topY);
    }

    // Decorative tomb props (floor-resting and ceiling-hanging)
    if (tomb.props) {
      for (const p of tomb.props) {
        const py = p.anchor === "top" ? p.topY : p.bottomY;
        if (p.x < rect.left - 120 || p.x > rect.right + 120 || py < rect.top - 120 || py > rect.bottom + 120) {
          continue;
        }
        const img = this.atlas?.getImage(p.key);
        if (!img) continue;
        const dw = img.width * (p.scale || 0.6);
        const dh = img.height * (p.scale || 0.6);
        const drawY = p.anchor === "top" ? p.topY : p.bottomY - dh + (p.sinkY || 0);
        if (p.anchor === "top" && p.maxDrop && dh > p.maxDrop) {
          // Hanging art droops at most `maxDrop` px (corridors are short —
          // a full-size bell would touch the floor and read as a floor prop).
          const clampedH = p.maxDrop;
          const clampedW = dw * (clampedH / dh);
          ctx.drawImage(img, p.x - clampedW * 0.5, p.topY, clampedW, clampedH);
        } else if (p.anchor !== "top" && (p.sinkY || 0) > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(p.x - dw * 0.55, p.bottomY - dh - 4, dw * 1.1, dh + 5);
          ctx.clip();
          ctx.drawImage(img, p.x - dw * 0.5, drawY, dw, dh);
          ctx.restore();
        } else {
          ctx.drawImage(img, p.x - dw * 0.5, drawY, dw, dh);
        }
      }
    }

    // Puzzle room features (Obelisk & 3 Simon Says glyph tiles)
    for (const pr of tomb.puzzleRooms) {
      if (
        pr.obelisk.x < rect.left - 240 ||
        pr.obelisk.x > rect.right + 240 ||
        pr.obelisk.y < rect.top - 180 ||
        pr.obelisk.y > rect.bottom + 180
      ) {
        continue;
      }
      this._drawPuzzleRoom(ctx, pr, time, isLevel2, isLevel3, isLevel4);
    }

    // Locked Tomb quick-reaction trial rooms
    for (const lt of tomb.lockedTombs || []) {
      if (
        lt.sarcophagus.x < rect.left - 260 ||
        lt.sarcophagus.x > rect.right + 260 ||
        lt.sarcophagus.y < rect.top - 180 ||
        lt.sarcophagus.y > rect.bottom + 180
      ) {
        continue;
      }
      this._drawLockedTomb(ctx, lt, time);
    }

    // Rising-Tide Treasury floor drain grates (behind water & player)
    this._drawRisingTideDrains(ctx, tomb, rect, time);

    // Stage 3 Three-Plinth Treasure Gauntlet pedestals & brass cages
    this._drawPlinthGauntletRooms(ctx, tomb, rect, time);

    // Stage 3 Brazier Flame-Grates & Swinging Bronze Pendulums
    this._drawFlameGrates(ctx, tomb, rect, time);
    this._drawPendulums(ctx, tomb, rect, time);

    // Stage 5: grav-flux vents (floor), laser sweeps (walls) & hull-deck platforms
    if (isLevel5) {
      this._drawGravVents(ctx, tomb, rect, time);
      this._drawCeilingSpikes(ctx, tomb, rect);
      this._drawLaserSweeps(ctx, tomb, rect, time);
      this._drawStage5HullPlatforms(ctx, tomb, rect);
    }

    // Extraction Rope & Sunlight Beam (Stage 5 swaps the rope for the Star-Gate)
    const rope = tomb.extractionRope;
    if (
      rope &&
      !(isLevel5 && tomb.starGate) &&
      rope.x >= rect.left - 120 &&
      rope.x <= rect.right + 120 &&
      rope.bottomY >= rect.top - 80 &&
      rope.topY <= rect.bottom + 80
    ) {
      this._drawExtractionRope(ctx, rope, time);
    }
    if (isLevel5 && tomb.starGate) {
      const sg = tomb.starGate;
      if (
        sg.x >= rect.left - 200 &&
        sg.x <= rect.right + 200 &&
        sg.floorY >= rect.top - 240 &&
        sg.floorY <= rect.bottom + 240
      ) {
        this._drawStarGate(ctx, sg, time);
      }
    }

    // Static tiles via cached 16x16 offscreen chunks
    if (this._tileChunkCache.tomb !== tomb || this._tileChunkCache.level !== tomb.level) {
      this._tileChunkCache.tomb = tomb;
      this._tileChunkCache.level = tomb.level;
      this._tileChunkCache.chunks.clear();
    }
    const dirtyChunks = map.consumeDirtyChunks?.();
    if (dirtyChunks) {
      for (const key of dirtyChunks) {
        this._tileChunkCache.chunks.delete(key);
      }
    }
    const startCx = startTx >> 4;
    const endCx = endTx >> 4;
    const startCy = startTy >> 4;
    const endCy = endTy >> 4;
    for (let cy = startCy; cy <= endCy; cy++) {
      for (let cx = startCx; cx <= endCx; cx++) {
        const key = `${cx},${cy}`;
        let entry = this._tileChunkCache.chunks.get(key);
        if (!entry) {
          entry = this._renderTileChunk(
            tomb,
            cx,
            cy,
            isLevel2,
            isLevel3,
            isLevel4,
            isLevel5,
          );
          this._tileChunkCache.chunks.set(key, entry);
        }
        if (entry.canvas) {
          ctx.drawImage(entry.canvas, entry.wx, entry.wy);
        }
      }
    }
    // Keep cached chunk textures bounded during long traversals of the large
    // Stage 2/3 maps so GPU/Canvas memory never grows without limit.
    const chunkCache = this._tileChunkCache.chunks;
    if (chunkCache.size > MAX_CACHED_CHUNKS) {
      const visibleKeys = new Set();
      for (let cy = startCy; cy <= endCy; cy++) {
        for (let cx = startCx; cx <= endCx; cx++) {
          visibleKeys.add(`${cx},${cy}`);
        }
      }
      for (const key of chunkCache.keys()) {
        if (chunkCache.size <= MAX_CACHED_CHUNKS) break;
        if (!visibleKeys.has(key)) chunkCache.delete(key);
      }
    }

    // Dynamic DOOR_LOCKED tiles (portcullis image may load async and doors unlock at runtime)
    const portImg = !isLevel2 && !isLevel3 && !isLevel4
      ? this.atlas?.getImage("prop_portcullis")
      : null;
    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        if (map.get(tx, ty) !== TILES.DOOR_LOCKED) continue;
        const wx = tx * TILE;
        const wy = ty * TILE;
        if (isLevel5) {
          // Crimson-locked hull blast door
          ctx.fillStyle = PALETTE.hullSlateDark;
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = PALETTE.hullSteel;
          ctx.fillRect(wx + 4, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 14, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 24, wy + 2, 4, TILE - 4);
          ctx.fillStyle = PALETTE.hullCrimson;
          ctx.fillRect(wx + 2, wy + 13, TILE - 4, 6);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
        } else if (isLevel4) {
          ctx.fillStyle = "#16121f";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = "#b09546";
          ctx.fillRect(wx + 4, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 14, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 24, wy + 2, 4, TILE - 4);
          ctx.fillStyle = "#9b59d0";
          ctx.fillRect(wx + 2, wy + 13, TILE - 4, 6);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
        } else if (isLevel3) {
          ctx.fillStyle = "#2b1a14";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = "#d9a94e";
          ctx.fillRect(wx + 4, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 14, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 24, wy + 2, 4, TILE - 4);
          ctx.fillStyle = "#8c1d2c";
          ctx.fillRect(wx + 2, wy + 13, TILE - 4, 6);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
        } else if (isLevel2) {
          ctx.fillStyle = "#142c33";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = "#2d5a63";
          ctx.fillRect(wx + 4, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 14, wy + 2, 4, TILE - 4);
          ctx.fillRect(wx + 24, wy + 2, 4, TILE - 4);
          ctx.fillStyle = "#00d2d3";
          ctx.fillRect(wx + 2, wy + 13, TILE - 4, 6);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
        } else if (portImg) {
          ctx.fillStyle = "rgba(20, 22, 28, 0.55)";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.drawImage(portImg, wx, wy, TILE, TILE);
        } else {
          ctx.fillStyle = "#3c434d";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = PALETTE.crimsonVelvet;
          ctx.fillRect(wx + 11, wy + 2, 10, TILE - 4);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.strokeRect(wx + 1, wy + 1, TILE - 2, TILE - 2);
          ctx.strokeRect(wx + 8, wy + 1, 16, TILE - 2);
        }
      }
    }

    // Stackable animated Water Pits (Stage 2 replacement for spikes)
    this._drawWaterPits(ctx, tomb, rect, time);

    // Color-coded parallel wall & corner trims at tomb room entrances
    this._drawRoomEntranceTrims(ctx, tomb, rect, time);

    // Red-telegraphed Arrow Traps / Wave Sluice Traps
    this._drawArrowTraps(ctx, tomb.arrowTraps || [], rect, time);

    // Stage 4 hazards sit above the cached masonry: wall-mounted effigies must
    // not disappear into walls, and floor plates are drawn recessed below.
    this._drawStage4Hazards(ctx, tomb, rect, time);

    // Room status badges
    for (const fr of tomb.fightRooms) {
      if (fr.locked && !fr.cleared) {
        this._drawStationBadge(
          ctx,
          fr.x + fr.w * 0.5,
          fr.y + 30,
          "LOCKED — CLEAR ENEMIES",
          PALETTE.crimsonVelvetBright,
        );
      }
    }

    if (nearestInteractable) {
      this._drawPrompt(
        ctx,
        nearestInteractable.x,
        nearestInteractable.y - 44,
        `${inputMode === "gamepad" ? "[Y]" : "[E]"} ${nearestInteractable.label}`,
        time,
      );
    }

    // Subtle outer-edge dread vignette & floating violet/emerald motes when hidden timer escalates
    // (Never darkens the center playfield!)
    if (dreadIntensity > 0) {
      ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      const vW = camera.viewWidth;
      const vH = camera.viewHeight;
      const bucket = Math.round(dreadIntensity * 50);
      if (
        this._dreadVigCache.vW !== vW ||
        this._dreadVigCache.vH !== vH ||
        this._dreadVigCache.bucket !== bucket ||
        !this._dreadVigCache.grad
      ) {
        const cx = vW * 0.5;
        const cy = vH * 0.5;
        const maxR = Math.hypot(cx, cy);
        const vig = ctx.createRadialGradient(cx, cy, maxR * 0.58, cx, cy, maxR);
        vig.addColorStop(0, "rgba(142, 68, 173, 0)");
        vig.addColorStop(1, `rgba(142, 68, 173, ${(0.28 * (bucket / 50)).toFixed(3)})`);
        this._dreadVigCache = { vW, vH, bucket, grad: vig };
      }
      ctx.fillStyle = this._dreadVigCache.grad;
      ctx.fillRect(0, 0, vW, vH);

      const moteCount = Math.floor(8 + dreadIntensity * 14);
      for (let i = 0; i < moteCount; i++) {
        const mx = ((Math.sin(time * 0.7 + i * 2.17) * 0.5 + 0.5) * vW);
        const my = ((Math.cos(time * 0.55 + i * 1.63) * 0.5 + 0.5) * vH);
        ctx.fillStyle = i % 2 === 0 ? "rgba(142, 68, 173, 0.45)" : "rgba(46, 204, 113, 0.4)";
        ctx.beginPath();
        ctx.arc(mx, my, 2.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawTrimStrip(ctx, x, y, w, h, theme, pulse, trimImg, vertical = true) {
    if (trimImg) {
      ctx.drawImage(trimImg, x, y, w, h);
      ctx.fillStyle = theme.glow;
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.fillStyle = theme.dark;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      ctx.strokeStyle = "rgba(30, 22, 16, 0.55)";
      ctx.lineWidth = 1.2;
      if (vertical) {
        for (let sy = y + 16; sy < y + h - 4; sy += 16) {
          ctx.beginPath();
          ctx.moveTo(x + 1, sy);
          ctx.lineTo(x + w - 1, sy);
          ctx.stroke();
        }
      } else {
        for (let sx = x + 16; sx < x + w - 4; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(sx, y + 1);
          ctx.lineTo(sx, y + h - 1);
          ctx.stroke();
        }
      }
    }

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = theme.color;
    if (vertical) {
      ctx.fillRect(x + (w - 3) * 0.5, y + 3, 3, Math.max(2, h - 6));
    } else {
      ctx.fillRect(x + 3, y + (h - 3) * 0.5, Math.max(2, w - 6), 3);
    }
    ctx.restore();
  }

  _drawRoomEmblem(ctx, x, y, theme, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = theme.dark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = Math.min(1, pulse + 0.15);
    ctx.fillStyle = theme.color;
    ctx.strokeStyle = theme.color;
    ctx.lineWidth = 1.6;
    const s = theme.shape;
    if (s === "diamond") {
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(-4.5, 0);
      ctx.closePath();
      ctx.fill();
    } else if (s === "cross") {
      ctx.beginPath();
      ctx.moveTo(-3.5, -3.5);
      ctx.lineTo(3.5, 3.5);
      ctx.moveTo(3.5, -3.5);
      ctx.lineTo(-3.5, 3.5);
      ctx.stroke();
    } else if (s === "star") {
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(1.6, -1.6);
      ctx.lineTo(5, 0);
      ctx.lineTo(1.6, 1.6);
      ctx.lineTo(0, 5);
      ctx.lineTo(-1.6, 1.6);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-1.6, -1.6);
      ctx.closePath();
      ctx.fill();
    } else if (s === "chevron") {
      ctx.beginPath();
      ctx.moveTo(-3.5, -2.5);
      ctx.lineTo(0, 2);
      ctx.lineTo(3.5, -2.5);
      ctx.stroke();
    } else if (s === "drop") {
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(3.5, 2.5);
      ctx.lineTo(-3.5, 2.5);
      ctx.closePath();
      ctx.fill();
    } else if (s === "triangle") {
      ctx.beginPath();
      ctx.moveTo(-3.5, 3);
      ctx.lineTo(0, -4);
      ctx.lineTo(3.5, 3);
      ctx.closePath();
      ctx.fill();
    } else if (s === "ring") {
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-4, -1.5, 8, 3);
    }
    ctx.restore();
  }

  _drawRoomEntranceTrims(ctx, tomb, rect, time) {
    const rooms = tomb.rooms || [];
    if (this._roomByIdCache.tomb !== tomb) {
      this._roomByIdCache.tomb = tomb;
      this._roomByIdCache.map = new Map(rooms.map((r) => [r.id, r]));
    }
    const roomById = this._roomByIdCache.map;
    const trimImg = this.atlas?.getImage("room_trim") || null;

    // Vertical drop-shafts into upcoming rooms
    for (const s of tomb.shafts || []) {
      const destRoom = roomById.get(s.toRoomId);
      const theme = getRoomTheme(destRoom);
      const sx = s.x * TILE;
      const sy = s.y * TILE;
      const sw = s.w * TILE;
      const sh = s.h * TILE;
      if (
        sx + sw + 40 < rect.left ||
        sx - 40 > rect.right ||
        sy + sh + 40 < rect.top ||
        sy - 40 > rect.bottom
      ) {
        continue;
      }

      const pulse = 0.65 + 0.25 * Math.sin(time * 3 + sy * 0.01);

      if (
        destRoom &&
        (destRoom.type === ROOM_TYPES.FIGHT ||
          destRoom.type === ROOM_TYPES.PUZZLE ||
          destRoom.type === ROOM_TYPES.EXTRACTION)
      ) {
        const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh + 24);
        grad.addColorStop(0, theme.glow);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(sx, sy, sw, sh + 24);
      }

      // Parallel left & right inlaid shaft walls + top shoulder corner caps
      this._drawTrimStrip(ctx, sx - 10, sy, 10, sh, theme, pulse, trimImg, true);
      this._drawTrimStrip(ctx, sx + sw, sy, 10, sh, theme, pulse, trimImg, true);
      this._drawTrimStrip(ctx, sx - 28, sy - 8, 28, 8, theme, pulse, trimImg, false);
      this._drawTrimStrip(ctx, sx + sw, sy - 8, 28, 8, theme, pulse, trimImg, false);

      this._drawRoomEmblem(ctx, sx - 14, sy + 14, theme, pulse);
      this._drawRoomEmblem(ctx, sx + sw + 14, sy + 14, theme, pulse);
    }

    // Horizontal Puzzle Room, Locked Tomb & Rising-Tide Treasury doorways
    for (const r of rooms) {
      if (
        r.type !== ROOM_TYPES.PUZZLE &&
        r.type !== ROOM_TYPES.LOCKED_TOMB &&
        r.type !== ROOM_TYPES.RISING_TIDE
      ) {
        continue;
      }
      const doorTheme = getRoomTheme(r);
      const dx = r.doorX * TILE;
      const dy = r.doorY * TILE;
      const dw = TILE;
      const dh = r.doorH * TILE;
      if (
        dx + dw + 32 < rect.left ||
        dx - 32 > rect.right ||
        dy + dh + 32 < rect.top ||
        dy - 32 > rect.bottom
      ) {
        continue;
      }

      const pulse = 0.68 + 0.24 * Math.sin(time * 3 + dy * 0.01);
      // Parallel top lintel & bottom threshold
      this._drawTrimStrip(ctx, dx, dy - 10, dw, 10, doorTheme, pulse, trimImg, false);
      this._drawTrimStrip(ctx, dx, dy + dh, dw, 10, doorTheme, pulse, trimImg, false);
      // Parent-side vertical corner jamb
      const jambX = r.side === "right" ? dx - 8 : dx + dw;
      this._drawTrimStrip(ctx, jambX, dy, 8, dh, doorTheme, pulse, trimImg, true);

      const emblemX = jambX + 4;
      this._drawRoomEmblem(ctx, emblemX, dy - 5, doorTheme, pulse);
      this._drawRoomEmblem(ctx, emblemX, dy + dh + 5, doorTheme, pulse);
    }
  }

  _drawPuzzleRoom(ctx, pr, time, isLevel2 = false, isLevel3 = false, isLevel4 = false) {
    // Obelisk
    const ox = pr.obelisk.x;
    const oy = pr.obelisk.y;
    const obeliskImg = isLevel2 || isLevel3 || isLevel4 ? null : this.atlas?.getImage("prop_obelisk");
    if (obeliskImg) {
      const dh = 74;
      const dw = (obeliskImg.width / obeliskImg.height) * dh;
      ctx.drawImage(obeliskImg, ox - dw * 0.5, oy - dh, dw, dh);
    } else {
      ctx.fillStyle = isLevel4
        ? "#211c2e"
        : isLevel3
          ? "#2b211e"
          : isLevel2
            ? "#2d5a63"
            : PALETTE.tombSandstone;
      ctx.strokeStyle = isLevel4 || isLevel3 ? "#b09546" : PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - 12, oy);
      ctx.lineTo(ox - 9, oy - 48);
      ctx.lineTo(ox, oy - 60);
      ctx.lineTo(ox + 9, oy - 48);
      ctx.lineTo(ox + 12, oy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (isLevel2 || isLevel3 || isLevel4) {
        ctx.strokeStyle = isLevel4 ? "#8ea4d8" : isLevel3 ? "#f2c94c" : "#5bb8a9";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ox - 7, oy - 4);
        ctx.lineTo(ox - 5, oy - 46);
        ctx.lineTo(ox, oy - 55);
        ctx.stroke();
      }
    }

    ctx.fillStyle =
      pr.state === "solved"
        ? PALETTE.curseEmerald
        : pr.state === "failed"
          ? "#5a3236"
          : isLevel4
            ? "#d8c9a3"
            : isLevel3
              ? "#f2c94c"
              : isLevel2
                ? "#00d2d3"
                : PALETTE.verdigris;
    ctx.beginPath();
    ctx.arc(ox, oy - (obeliskImg ? 44 : 34), 5, 0, Math.PI * 2);
    ctx.fill();

    // Simon Says floor glyph pads (3/4/5 by level)
    const failed = pr.state === "failed";
    for (const g of pr.glyphs) {
      const lit = !failed && (g.litTimer > 0 || pr.state === "solved");
      ctx.fillStyle = failed ? "#2a2325" : lit ? g.color : "#3b424a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(g.x - 18, g.y - 8, 36, 8);
      ctx.strokeRect(g.x - 18, g.y - 8, 36, 8);

      if (lit) {
        ctx.fillStyle = g.color + "55";
        ctx.beginPath();
        ctx.arc(g.x, g.y - 16, 22 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glyph symbol pillar marker behind pad
      ctx.fillStyle = failed ? "#5c4a4c" : lit ? g.color : PALETTE.tombOchre;
      ctx.font = "bold 14px Georgia, serif";
      ctx.textAlign = "center";
      const sym = ["☥", "◈", "✦", "☾", "❖"][g.index] ?? "✦";
      ctx.fillText(sym, g.x, g.y - 16);
    }
  }

  _drawArrowTraps(ctx, traps, rect, time) {
    for (const trap of traps) {
      const minX = Math.min(trap.padX, trap.emitterX);
      const maxX = Math.max(trap.padX, trap.emitterX);
      if (
        maxX + 48 < rect.left ||
        minX - 48 > rect.right ||
        trap.padY + 32 < rect.top ||
        trap.padY - 64 > rect.bottom
      ) {
        continue;
      }

      // Wall emitter (Wave Sluice in Stage 2, Arrow Slit in Stage 1)
      const isWave = trap.kind === "wave";
      const emW = isWave ? 13 : 10;
      const emH = isWave ? 26 : 18;
      const emX = trap.dir === 1 ? trap.emitterX : trap.emitterX - emW;
      const emY = (isWave ? trap.padY - emH + 2 : trap.emitterY - emH * 0.5);
      ctx.fillStyle = isWave
        ? trap.fireFlashTimer > 0
          ? "#00a8b5"
          : "#1b4f58"
        : trap.fireFlashTimer > 0
          ? "#8c1d2c"
          : "#5a4632";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(emX, emY, emW, emH);
      ctx.strokeRect(emX, emY, emW, emH);

      ctx.fillStyle = isWave
        ? trap.fireFlashTimer > 0
          ? "#7ef9ff"
          : "#0d2a30"
        : trap.fireFlashTimer > 0
          ? "#ff6b57"
          : "#1a1410";
      ctx.fillRect(emX + 2, isWave ? emY + 5 : trap.emitterY - 3, emW - 4, isWave ? emH - 10 : 6);

      if (trap.fireFlashTimer > 0) {
        ctx.fillStyle = isWave ? "rgba(72, 219, 251, 0.45)" : "rgba(231, 76, 60, 0.45)";
        ctx.beginPath();
        ctx.arc(
          trap.emitterX + trap.dir * 6,
          isWave ? trap.padY - 12 : trap.emitterY,
          13,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Universal floor pressure tile (cyan/teal for wave trap, red for arrow trap)
      const lit = trap.litTimer > 0;
      const alpha = lit ? Math.min(1, trap.litTimer / 0.3) : 0;
      ctx.fillStyle = lit ? (isWave ? "#00d2d3" : "#e74c3c") : "#3b424a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(trap.padX - 18, trap.padY - 8, 36, 8);
      ctx.strokeRect(trap.padX - 18, trap.padY - 8, 36, 8);

      if (!lit) {
        ctx.fillStyle = isWave ? "rgba(0, 210, 211, 0.55)" : "rgba(231, 76, 60, 0.45)";
        ctx.fillRect(trap.padX - 12, trap.padY - 5, 24, 2);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = isWave ? "rgba(72, 219, 251, 0.34)" : "rgba(231, 76, 60, 0.34)";
        ctx.beginPath();
        ctx.arc(trap.padX, trap.padY - 14, 21 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isWave ? "#7ef9ff" : "#ff7675";
        ctx.font = "bold 12px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText(isWave ? "≈" : "▲", trap.padX, trap.padY - 14);
        ctx.restore();
      }
    }
  }

  _drawWaterPits(ctx, tomb, rect, time) {
    const rows = tomb.waterPitRows || [];
    if (rows.length === 0) return;

    const sheetReady = this.atlas?.isSheetReady("water_pit");
    const sheet = sheetReady ? this.atlas.sheets.water_pit : null;

    for (const row of rows) {
      const rx0 = row.txStart * TILE;
      const rx1 = (row.txEnd + 1) * TILE;
      const ry0 = row.ty * TILE;
      if (
        rx1 + 32 < rect.left ||
        rx0 - 32 > rect.right ||
        ry0 + TILE + 32 < rect.top ||
        ry0 - 64 > rect.bottom
      ) {
        continue;
      }

      const cycleT = (time + row.phase) % row.period;
      let clipName = "idle";
      let animTime = cycleT;
      if (row.splashTimer > 0) {
        clipName = "splash";
        animTime = 0.45 - row.splashTimer;
      } else if (row.isGushing) {
        clipName = "gush";
        animTime = cycleT - row.gushStart;
      }

      for (let tx = row.txStart; tx <= row.txEnd; tx++) {
        const wx = tx * TILE;
        const wy = row.ty * TILE;

        if (sheetReady && sheet) {
          const m = sheet.manifest;
          const clip = m.clips[clipName] || m.clips.idle;
          const rawFrame = Math.floor(Math.max(0, animTime) * clip.fps);
          const localIdx =
            clip.loop === "loop"
              ? rawFrame % clip.count
              : Math.min(clip.count - 1, rawFrame);
          const frameIdx = clip.start + localIdx;
          const col = frameIdx % m.cols;
          const rowIdx = Math.floor(frameIdx / m.cols);
          const sx = col * m.cellW;
          const sy = rowIdx * m.cellH;

          const cubeH = (m.cubeBottom || m.anchorY) - (m.cubeTop || 25.25);
          const scaleX = (TILE + 1.5) / (m.cubeWidth || 85.25);
          const scaleY = (TILE + 1) / Math.max(1, cubeH);
          const dw = m.cellW * scaleX;
          const dh = m.cellH * scaleY;
          const dx = wx - 0.75 - (m.cubeLeft || 17.5) * scaleX;
          const dy = wy - (m.cubeTop || 25.25) * scaleY;
          ctx.drawImage(sheet.img, sx, sy, m.cellW, m.cellH, dx, dy, dw, dh);
        } else {
          ctx.fillStyle = "rgba(25, 130, 148, 0.82)";
          ctx.fillRect(wx, wy, TILE, TILE);
          ctx.fillStyle = "rgba(126, 249, 255, 0.6)";
          ctx.fillRect(wx, wy, TILE, 3);
        }

        if (row.isTelegraph && !row.isGushing) {
          const pulse = 0.28 + Math.sin(time * 22 + tx) * 0.16;
          ctx.fillStyle = `rgba(126, 249, 255, ${pulse.toFixed(2)})`;
          ctx.fillRect(wx + 2, wy + 2, TILE - 4, 6);
        } else if (row.isGushing) {
          const sprayH = 14 + Math.sin(time * 28 + tx * 1.3) * 5;
          const grad = ctx.createLinearGradient(wx, wy, wx, wy - sprayH);
          grad.addColorStop(0, "rgba(126, 249, 255, 0.42)");
          grad.addColorStop(1, "rgba(126, 249, 255, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(wx + 3, wy - sprayH, TILE - 6, sprayH);
        }
      }
    }
  }

  _drawRisingTideDrains(ctx, tomb, rect, time) {
    for (const rt of tomb.risingTideRooms || []) {
      if (
        rt.x + rt.w < rect.left ||
        rt.x > rect.right ||
        rt.y + rt.h < rect.top ||
        rt.y > rect.bottom
      ) {
        continue;
      }
      for (const d of rt.drains || []) {
        ctx.fillStyle = "#162d33";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(d.x - 14, d.y - 8, 28, 8);
        ctx.strokeRect(d.x - 14, d.y - 8, 28, 8);
        ctx.fillStyle = rt.state === "idle" ? "#0b171a" : "#7ef9ff";
        for (let gx = -10; gx <= 6; gx += 6) {
          ctx.fillRect(d.x + gx, d.y - 6, 3, 4);
        }
        if (rt.state === "flooding") {
          const jetH = 22 + Math.sin(time * 24 + d.x) * 8;
          const grad = ctx.createLinearGradient(d.x, d.y - 8, d.x, d.y - 8 - jetH);
          grad.addColorStop(0, "rgba(126, 249, 255, 0.72)");
          grad.addColorStop(1, "rgba(126, 249, 255, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(d.x - 10, d.y - 8 - jetH, 20, jetH);
        }
      }
    }
  }

  renderTombForeground(ctx, tomb, camera, time) {
    if (!tomb?.risingTideRooms || tomb.risingTideRooms.length === 0) return;
    const rect = camera.getVisibleWorldRect();
    for (const rt of tomb.risingTideRooms) {
      if (rt.state === "idle") continue;
      if (
        rt.x + rt.w < rect.left ||
        rt.x > rect.right ||
        rt.y + rt.h < rect.top ||
        rt.y > rect.bottom
      ) {
        continue;
      }
      const waterH = Math.max(0, rt.floorY - rt.waterY);
      if (waterH <= 1) continue;

      ctx.save();
      const grad = ctx.createLinearGradient(0, rt.waterY, 0, rt.floorY);
      grad.addColorStop(0, "rgba(0, 198, 214, 0.44)");
      grad.addColorStop(1, "rgba(10, 68, 86, 0.68)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rt.x, rt.floorY);
      ctx.lineTo(rt.x, rt.waterY);
      for (let wx = rt.x; wx <= rt.x + rt.w; wx += 14) {
        const wy = rt.waterY + Math.sin(time * 5 + wx * 0.05) * 2.5;
        ctx.lineTo(wx, wy);
      }
      ctx.lineTo(rt.x + rt.w, rt.waterY);
      ctx.lineTo(rt.x + rt.w, rt.floorY);
      ctx.closePath();
      ctx.fill();

      // Foam crest line
      ctx.strokeStyle = "rgba(185, 250, 255, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let wx = rt.x; wx <= rt.x + rt.w; wx += 14) {
        const wy = rt.waterY + Math.sin(time * 5 + wx * 0.05) * 2.5;
        if (wx === rt.x) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawLockedTomb(ctx, lt, time) {
    const sx = lt.sarcophagus.x;
    const sy = lt.sarcophagus.y;

    if (this.atlas?.isSheetReady("elite_coffin")) {
      if (lt.state === "sealed" || lt.state === "active") {
        const pulse = 0.35 + 0.2 * Math.sin(time * 5);
        const sprites = this._ensureGlowSprites();
        const auraImg = lt.state === "active" ? sprites.tombActive : sprites.tombSealed;
        ctx.save();
        ctx.globalAlpha = Math.min(1, lt.state === "active" ? pulse + 0.15 : pulse);
        ctx.drawImage(auraImg, sx - 52, sy - 28 - 52);
        ctx.restore();
      } else if (lt.state === "opened") {
        ctx.drawImage(this._ensureGlowSprites().tombOpened, sx - 52, sy - 28 - 52);
      }

      const isOpeningOrOpen = lt.state === "opened" || lt.state === "failed";
      const animTime = isOpeningOrOpen ? lt.openAnimTime || 0 : 0;
      const clip = isOpeningOrOpen ? (animTime < 0.65 ? "opening" : "open") : "closed";
      this.atlas.drawAnim(ctx, "elite_coffin", clip, animTime, sx, sy, 62, false);

      if (lt.state === "active") {
        this._drawLockedTombProgress(ctx, lt, sx, sy - 74);
      }
    } else {
      const w = 78;
      const h = 44;

      // Sarcophagus stone base
      ctx.fillStyle = "#373f47";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.2;
      ctx.fillRect(sx - w * 0.5, sy - 14, w, 14);
      ctx.strokeRect(sx - w * 0.5, sy - 14, w, 14);

      // Interior cavity glow when opened
      if (lt.state === "opened") {
        ctx.fillStyle = "#1c1714";
        ctx.fillRect(sx - w * 0.44, sy - h + 8, w * 0.88, h - 22);
        ctx.drawImage(this._ensureGlowSprites().tombFallbackOpened, sx - 34, sy - 24 - 34);
      }

      // Sarcophagus body
      ctx.fillStyle = lt.state === "failed" ? "#2e2830" : "#6c5238";
      ctx.fillRect(sx - w * 0.46, sy - h + 8, w * 0.92, h - 22);
      ctx.strokeRect(sx - w * 0.46, sy - h + 8, w * 0.92, h - 22);

      // Sliding stone lid
      const lidX = sx - w * 0.5 + lt.lidOffset * 52;
      const lidY = sy - h;
      ctx.fillStyle =
        lt.state === "failed"
          ? "#453a47"
          : lt.state === "opened"
            ? PALETTE.tombSandstone
            : "#8c6d4a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(lidX, lidY, w, 14, 4);
      ctx.fill();
      ctx.stroke();

      // Gold trim along lid
      ctx.fillStyle = lt.state === "failed" ? "#6d5b6f" : PALETTE.gold;
      ctx.fillRect(lidX + 6, lidY + 4, w - 12, 3);

      // Curse seal bands across sealed/active sarcophagus
      if (lt.state === "sealed" || lt.state === "active") {
        const pulse = 0.65 + 0.35 * Math.sin(time * 5);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = lt.state === "active" ? "#d2a8ff" : "#a569bd";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx - 24, sy - h - 2);
        ctx.lineTo(sx - 12, sy - 8);
        ctx.moveTo(sx + 24, sy - h - 2);
        ctx.lineTo(sx + 12, sy - 8);
        ctx.stroke();
        ctx.restore();
      } else if (lt.state === "failed") {
        ctx.strokeStyle = "#8c1d2c";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx - 14, lidY + 2);
        ctx.lineTo(sx + 2, lidY + 12);
        ctx.lineTo(sx + 16, lidY + 3);
        ctx.stroke();
      }

      // Progress diamonds above sarcophagus during quick-reaction trial
      if (lt.state === "active") {
        this._drawLockedTombProgress(ctx, lt, sx, sy - h - 18);
      }
    }

    // 4 universal floor glyph pads
    for (const g of lt.glyphs) {
      const isTarget = lt.state === "active" && g.index === lt.activeTileIndex;
      const failed = lt.state === "failed";
      const solved = lt.state === "opened";

      ctx.fillStyle = failed
        ? "#2a2325"
        : isTarget
          ? "#c39bd3"
          : solved
            ? PALETTE.gold
            : g.litTimer > 0
              ? "#a569bd"
              : "#3b424a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(g.x - 18, g.y - 8, 36, 8);
      ctx.strokeRect(g.x - 18, g.y - 8, 36, 8);

      if (isTarget) {
        ctx.fillStyle = "rgba(195, 155, 211, 0.36)";
        ctx.beginPath();
        ctx.arc(g.x, g.y - 16, 22 + Math.sin(time * 10) * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f2c94c";
        ctx.font = "bold 14px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("✦", g.x, g.y - 16);

        // Shrinking reaction window bar above active tile
        const ratio = Math.max(0, Math.min(1, lt.stepTimer / Math.max(0.1, lt.stepDuration)));
        ctx.fillStyle = "rgba(30, 22, 16, 0.9)";
        ctx.fillRect(g.x - 18, g.y - 38, 36, 5);
        ctx.fillStyle = ratio < 0.35 ? "#e74c3c" : "#f2c94c";
        ctx.fillRect(g.x - 17, g.y - 37, 34 * ratio, 3);
      } else {
        ctx.fillStyle = failed ? "#5c4a4c" : solved ? PALETTE.gold : PALETTE.tombOchre;
        ctx.font = "bold 13px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("◈", g.x, g.y - 15);
      }
    }
  }

  _drawLockedTombProgress(ctx, lt, sx, dy) {
    const count = lt.sequence.length;
    const gap = 14;
    const startX = sx - ((count - 1) * gap) * 0.5;
    for (let i = 0; i < count; i++) {
      const px = startX + i * gap;
      ctx.fillStyle =
        i < lt.stepIndex
          ? PALETTE.gold
          : i === lt.stepIndex
            ? "#d2a8ff"
            : "#2b3138";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, dy - 5);
      ctx.lineTo(px + 5, dy);
      ctx.lineTo(px, dy + 5);
      ctx.lineTo(px - 5, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // --------------------------------------------------------------
  // Stage 5 — The Uncharted Hull rendering helpers
  // --------------------------------------------------------------

  _stage5PlatformRuns(tomb) {
    if (
      this._stage5RunsCache &&
      this._stage5RunsCache.tomb === tomb
    ) {
      return this._stage5RunsCache.runs;
    }
    // Horizontal runs of single-tile-tall PLATFORM tiles, computed once per tomb.
    const map = tomb.tileMap;
    const runs = [];
    for (let ty = 0; ty < map.height; ty++) {
      let tx = 0;
      while (tx < map.width) {
        if (!map.isPlatform(tx, ty)) {
          tx++;
          continue;
        }
        let len = 0;
        while (tx + len < map.width && map.isPlatform(tx + len, ty)) len++;
        runs.push({ tx0: tx, ty, len });
        tx += len;
      }
    }
    this._stage5RunsCache = { tomb, runs };
    return runs;
  }

  _drawStage5HullPlatforms(ctx, tomb, rect) {
    const runs = this._stage5PlatformRuns(tomb);
    for (const run of runs) {
      const wx = run.tx0 * TILE;
      const wy = run.ty * TILE;
      const runW = run.len * TILE;
      if (wx + runW < rect.left - 160 || wx > rect.right + 160) continue;
      if (wy < rect.top - 220 || wy > rect.bottom + 220) continue;

      const atlas = this.atlas;
      const stepImg = atlas?.getImage("hull_step_platform");
      const deckL = atlas?.getImage("hull_deck_left");
      const deckM = atlas?.getImage("hull_deck_mid");
      const deckR = atlas?.getImage("hull_deck_right");
      const blockL = atlas?.getImage("hull_block_left");
      const blockM = atlas?.getImage("hull_block_mid");
      const blockR = atlas?.getImage("hull_block_right");

      if (run.len === 1 && stepImg) {
        // Single step platform — slight overhang, art top-aligned to the tile.
        const dw = TILE + 24;
        const dh = (stepImg.height / stepImg.width) * dw;
        ctx.drawImage(stepImg, wx + TILE / 2 - dw / 2, wy, dw, dh);
        continue;
      }

      const useBlocks = run.len >= 12 && blockL && blockM && blockR;
      const kitL = useBlocks ? blockL : deckL;
      const kitM = useBlocks ? blockM : deckM;
      const kitR = useBlocks ? blockR : deckR;
      if (kitL && kitM && kitR) {
        // Uniform-scale the left/mid/right kit so the assembly spans exactly
        // the run width; art top (walkable surface) aligns with the tile top.
        const kitW = kitL.width * 2 + kitM.width;
        const s = Math.max(runW / kitW, 0.05);
        const capW = kitL.width * s;
        const capH = kitL.height * s;
        const midH = kitM.height * s;
        const midW = Math.max(1, runW - capW * 2);
        // Slight overhang so caps bleed past the run edges like hull plating.
        const ox = wx - 4;
        ctx.drawImage(kitL, ox, wy - 2, capW, capH);
        ctx.drawImage(kitM, ox + capW, wy - 2, midW, midH);
        ctx.drawImage(kitR, ox + capW + midW, wy - 2, capW, capH);
        continue;
      }

      // Fallback while hull platform art loads: plain hull-plank fill.
      ctx.fillStyle = PALETTE.hullPlatform;
      ctx.fillRect(wx, wy, runW, 10);
      ctx.fillStyle = PALETTE.hullTrim;
      ctx.fillRect(wx + 2, wy + 2, runW - 4, 3);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(wx + 0.5, wy + 0.5, runW - 1, 10);
    }
  }

  _drawLaserSweeps(ctx, tomb, rect, time) {
    for (const laser of tomb.laserSweeps || []) {
      if (
        laser.x < rect.left - 400 ||
        laser.x > rect.right + 400 ||
        laser.y < rect.top - 200 ||
        laser.y > rect.bottom + 200
      ) {
        continue;
      }
      const beamX = laser.beamX ?? laser.x;

      // Crimson beam: soft glow, core line, bright travelling tip.
      ctx.save();
      ctx.lineCap = "round";
      const pulse = 0.8 + 0.2 * Math.sin(time * 16 + laser.phase);
      ctx.globalAlpha = 0.30 * pulse;
      ctx.strokeStyle = PALETTE.hullCrimson;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(laser.x, laser.y);
      ctx.lineTo(beamX, laser.y);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(laser.x, laser.y);
      ctx.lineTo(beamX, laser.y);
      ctx.stroke();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = "#ffd7db";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(laser.x, laser.y);
      ctx.lineTo(beamX, laser.y);
      ctx.stroke();
      ctx.fillStyle = PALETTE.hullCrimsonBright || "#ff8896";
      ctx.beginPath();
      ctx.arc(beamX, laser.y, 5 + pulse * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Emitter housing on the wall tile.
      if (this.atlas?.isSheetReady("laser_sweep")) {
        // 352×128 cell — draw small (h≈26 ⇒ w≈71) at the mount point.
        this.atlas.drawAnim(
          ctx,
          "laser_sweep",
          "idle",
          time,
          laser.x,
          laser.y + 13,
          26,
          laser.dir < 0,
        );
      } else {
        ctx.fillStyle = PALETTE.hullSlateDark;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(laser.x - 12, laser.y - 12, 24, 24);
        ctx.strokeRect(laser.x - 12, laser.y - 12, 24, 24);
        ctx.fillStyle = PALETTE.hullCrimson;
        ctx.beginPath();
        ctx.arc(laser.x + laser.dir * 6, laser.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawGravVents(ctx, tomb, rect, time) {
    for (const vent of tomb.gravVents || []) {
      if (
        vent.x < rect.left - 160 ||
        vent.x > rect.right + 160 ||
        vent.floorY < rect.top - 260 ||
        vent.floorY > rect.bottom + 120
      ) {
        continue;
      }
      const erupting = vent.state === "erupting";

      if (this.atlas?.isSheetReady("grav_flux_vent")) {
        // The packed sheet stores a full-width floor grate (cell coords
        // x 13-211, y 223-315) with erupt-frame chevron stacks rising above
        // it. Scale the grate down to exactly one floor tile and sink it
        // into the deck (grate top flush with the floor surface) so the
        // vent reads as recessed plating — same trick as _drawWaterPits.
        const sheet = this.atlas.sheets.grav_flux_vent;
        const m = sheet.manifest;
        const clip = m.clips[erupting ? "erupt" : "idle"] || m.clips.idle;
        const rawFrame = Math.floor(Math.max(0, vent.animTimer || time) * clip.fps);
        const localIdx =
          clip.loop === "loop"
            ? rawFrame % clip.count
            : Math.min(clip.count - 1, rawFrame);
        const frameIdx = clip.start + localIdx;
        const col = frameIdx % m.cols;
        const rowIdx = Math.floor(frameIdx / m.cols);
        const sx = col * m.cellW;
        const sy = rowIdx * m.cellH;
        const GRATE_LEFT = 13;
        const GRATE_TOP = 223;
        const GRATE_W = 199;
        const s = TILE / GRATE_W;
        const wx = vent.x - TILE / 2;
        const dx = wx - GRATE_LEFT * s;
        const dy = vent.floorY - GRATE_TOP * s + 2; // sink 2px into the deck
        ctx.drawImage(
          sheet.img,
          sx,
          sy,
          m.cellW,
          m.cellH,
          dx,
          dy,
          m.cellW * s,
          m.cellH * s,
        );
      } else {
        // Fallback: cyan grille flush with the floor.
        ctx.fillStyle = PALETTE.hullSlateDark;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(vent.x - 22, vent.floorY - 8, 44, 8);
        ctx.strokeRect(vent.x - 22, vent.floorY - 8, 44, 8);
        ctx.fillStyle = PALETTE.hullCyan;
        ctx.fillRect(vent.x - 16, vent.floorY - 6, 32, 2);
      }

      if (erupting) {
        // Rising cyan flux column.
        const colH = 190;
        const grad = ctx.createLinearGradient(0, vent.floorY, 0, vent.floorY - colH);
        grad.addColorStop(0, "rgba(53, 224, 232, 0.34)");
        grad.addColorStop(1, "rgba(53, 224, 232, 0)");
        ctx.fillStyle = grad;
        const wob = Math.sin(time * 9 + vent.x) * 3;
        ctx.fillRect(vent.x - 17 + wob, vent.floorY - colH, 34, colH);
      } else if ((vent.timer ?? 9) < 0.6) {
        // Pre-eruption sputter tell — glow inside the recessed grate.
        const flick = 0.25 + 0.2 * Math.sin(time * 30);
        ctx.fillStyle = `rgba(53, 224, 232, ${flick.toFixed(2)})`;
        ctx.fillRect(vent.x - 12, vent.floorY + 4, 24, 4);
      }
    }
  }

  _drawCeilingSpikes(ctx, tomb, rect) {
    for (const spike of tomb.ceilingSpikes || []) {
      if (
        spike.x1 + 8 < rect.left ||
        spike.x0 - 8 > rect.right ||
        spike.y + spike.h + 8 < rect.top ||
        spike.y - 8 > rect.bottom
      ) {
        continue;
      }
      const w = spike.x1 - spike.x0;
      // Mounting rail bolted to the ceiling underside.
      ctx.fillStyle = PALETTE.hullSlateDark;
      ctx.fillRect(spike.x0, spike.y - 5, w, 7);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(spike.x0, spike.y - 5, w, 7);
      // Downward teeth — steel bodies with a crimson danger edge.
      const teeth = Math.max(2, Math.round(w / 12));
      const tw = w / teeth;
      for (let i = 0; i < teeth; i++) {
        const tx = spike.x0 + i * tw;
        ctx.fillStyle = PALETTE.hullSteel;
        ctx.beginPath();
        ctx.moveTo(tx + 1, spike.y + 1);
        ctx.lineTo(tx + tw / 2, spike.y + spike.h);
        ctx.lineTo(tx + tw - 1, spike.y + 1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.hullCrimson;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx + tw * 0.28, spike.y + spike.h * 0.55);
        ctx.lineTo(tx + tw / 2, spike.y + spike.h);
        ctx.lineTo(tx + tw * 0.72, spike.y + spike.h * 0.55);
        ctx.stroke();
      }
    }
  }

  _drawStarGate(ctx, sg, time) {
    // Soft cyan halo behind the gate.
    const halo = ctx.createRadialGradient(
      sg.x,
      sg.floorY - 80,
      10,
      sg.x,
      sg.floorY - 80,
      130,
    );
    const pulse = 0.30 + 0.10 * Math.sin(time * 2.4);
    halo.addColorStop(0, `rgba(53, 224, 232, ${pulse.toFixed(2)})`);
    halo.addColorStop(1, "rgba(53, 224, 232, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sg.x - 140, sg.floorY - 220, 280, 240);

    if (this.atlas?.isSheetReady("star_gate_portal")) {
      // 320×384 cell — bottom-anchored at the floor, h≈190.
      this.atlas.drawAnim(
        ctx,
        "star_gate_portal",
        "idle",
        time,
        sg.x,
        sg.floorY + 4,
        190,
        false,
      );
    } else {
      // Fallback: cyan ring portal.
      ctx.strokeStyle = PALETTE.hullCyan;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(sg.x, sg.floorY - 80, 52, 78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.hullCyanBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sg.x, sg.floorY - 80, 44, 68, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Orbiting spark motes.
    ctx.fillStyle = PALETTE.hullCyanBright;
    for (let i = 0; i < 5; i++) {
      const a = time * 1.6 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(
        sg.x + Math.cos(a) * 58,
        sg.floorY - 80 + Math.sin(a) * 84,
        2.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  _drawExtractionRope(ctx, rope, time) {
    // Warm sunlit dust column
    const grad = ctx.createLinearGradient(rope.x, rope.topY, rope.x, rope.bottomY);
    grad.addColorStop(0, "rgba(243, 193, 105, 0.34)");
    grad.addColorStop(1, "rgba(243, 193, 105, 0.06)");
    ctx.fillStyle = grad;
    ctx.fillRect(rope.x - 28, rope.topY, 56, rope.bottomY - rope.topY);

    // Braided golden rope
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(rope.x, rope.topY);
    ctx.lineTo(rope.x, rope.bottomY - 12);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rope.x, rope.topY);
    ctx.lineTo(rope.x, rope.bottomY - 12);
    ctx.stroke();

    // Knots
    ctx.fillStyle = PALETTE.tombAmber;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.5;
    for (let ky = rope.topY + 28; ky < rope.bottomY - 24; ky += 36) {
      ctx.beginPath();
      ctx.arc(rope.x, ky, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Pulsing extraction beacon ring
    const pulse = 18 + Math.sin(time * 4) * 4;
    ctx.strokeStyle = "rgba(242, 201, 76, 0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rope.x, rope.bottomY - 38, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  _drawPlinthGauntletRooms(ctx, tomb, rect, time) {
    if (!tomb.plinthGauntlets) return;
    for (const pg of tomb.plinthGauntlets) {
      if (
        pg.x + pg.w < rect.left - 80 ||
        pg.x > rect.right + 80 ||
        pg.y + pg.h < rect.top - 80 ||
        pg.y > rect.bottom + 80
      ) {
        continue;
      }

      // Room banner hint at top above pedestals
      ctx.save();
      ctx.font = "bold 11px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = pg.triggered ? "rgba(255, 190, 120, 0.9)" : "rgba(242, 201, 76, 0.85)";
      ctx.fillText(
        pg.triggered ? "ESCAPE TO THE OPEN SHAFT ▶" : "PICK ONE — LOCK THE REST",
        pg.x + 13.5 * TILE,
        pg.y + 1.15 * TILE,
      );
      ctx.restore();

      for (const pl of pg.plinths) {
        const px = pl.x;
        const fy = pl.floorY;
        const ty = pl.topY;

        // Overhead brass cage suspended on taut chain (slams down when locked)
        const cageRestY = pg.y + 18;
        const cageBotY = pl.locked
          ? cageRestY + (fy - cageRestY) * Math.min(1, pl.cageAnim * pl.cageAnim)
          : cageRestY + 34 + Math.sin(time * 2.2 + pl.index) * 1.5;

        ctx.strokeStyle = "#8a6d3b";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px, pg.y);
        ctx.lineTo(px, cageBotY - 58);
        ctx.stroke();

        // Gilded pressure pedestal base
        ctx.fillStyle = "#4d3820";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.fillRect(px - 22, ty, 44, fy - ty);
        ctx.strokeRect(px - 22, ty, 44, fy - ty);

        // Glowing tier band & top plate
        ctx.fillStyle = pl.color;
        ctx.fillRect(px - 24, ty - 2, 48, 6);
        ctx.strokeRect(px - 24, ty - 2, 48, 6);

        ctx.fillStyle = "#f2c94c";
        ctx.fillRect(px - 18, ty + 8, 36, 3);

        // Color-coded tier tag directly beneath the pedestal lip
        ctx.fillStyle = "rgba(24, 16, 12, 0.88)";
        ctx.fillRect(px - 24, fy - 15, 48, 12);
        ctx.fillStyle = pl.color;
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(pl.label, px, fy - 6);

        // Locked relic preview behind slammed brass bars
        if (pl.locked && pl.lockedRelic) {
          const iconKey = pl.lockedRelic.cursed
            ? "relic_cursed"
            : pl.lockedRelic.rarity === "mythic"
              ? "relic_mythic"
              : "relic_royal";
          const img = this.atlas?.getImage(iconKey);
          if (img) {
            ctx.save();
            ctx.globalAlpha = 0.65;
            const sc = Math.min(28 / img.width, 28 / img.height);
            const dw = img.width * sc;
            const dh = img.height * sc;
            ctx.drawImage(img, px - dw * 0.5, ty - dh - 4, dw, dh);
            ctx.restore();
          }
        }

        // Brass cage body (bars + top & bottom rings)
        const cageTopY = cageBotY - 58;
        ctx.strokeStyle = pl.locked ? "#f2c94c" : "#b8904a";
        ctx.lineWidth = 3;
        ctx.fillStyle = "rgba(30, 20, 12, 0.24)";
        ctx.fillRect(px - 24, cageTopY, 48, 58);
        ctx.strokeRect(px - 24, cageTopY, 48, 58);
        for (const bx of [-14, -5, 5, 14]) {
          ctx.beginPath();
          ctx.moveTo(px + bx, cageTopY);
          ctx.lineTo(px + bx, cageBotY);
          ctx.stroke();
        }
        ctx.fillStyle = "#5c431f";
        ctx.fillRect(px - 26, cageTopY - 3, 52, 6);
      }

      // Exit shaft glow marker on far right so players always spot the escape lane
      const exX = pg.exitShaftX + pg.exitShaftW * 0.5;
      const exGrad = ctx.createLinearGradient(exX, pg.y + pg.h - 110, exX, pg.y + pg.h);
      exGrad.addColorStop(0, "rgba(242, 201, 76, 0)");
      exGrad.addColorStop(1, "rgba(242, 201, 76, 0.28)");
      ctx.fillStyle = exGrad;
      ctx.fillRect(pg.exitShaftX, pg.y + pg.h - 110, pg.exitShaftW, 110);
    }
  }

  _drawFlameGrates(ctx, tomb, rect, time) {
    if (!tomb.flameGrates) return;
    const ready = this.atlas?.isSheetReady("fire_grates");
    for (const g of tomb.flameGrates) {
      if (
        g.x < rect.left - 80 ||
        g.x > rect.right + 80 ||
        g.floorY < rect.top - 140 ||
        g.floorY > rect.bottom + 80
      ) {
        continue;
      }

      if (g.state === "active") {
        ctx.drawImage(this._ensureGlowSprites().flameGrate, g.x - 56, g.floorY - 36 - 56);
      } else if (g.state === "telegraph") {
        ctx.fillStyle = "rgba(255, 95, 35, 0.26)";
        ctx.fillRect(g.x - 18, g.floorY - 14, 36, 14);
      }

      if (ready) {
        const frame =
          g.state === "dormant"
            ? 0
            : g.state === "telegraph"
              ? 1
              : g.state === "active"
                ? Math.floor(time * 10) % 2 === 0
                  ? 3
                  : 4
                : 5;
        this.atlas.drawFrame(ctx, "fire_grates", frame, g.x, g.floorY + 2, 16, false);
      } else {
        ctx.fillStyle = g.state === "active" ? "#ff7722" : g.state === "telegraph" ? "#c94a38" : "#44362e";
        ctx.fillRect(g.x - 18, g.floorY - 10, 36, 10);
        if (g.state === "active") {
          ctx.fillStyle = "#ffcc44";
          ctx.fillRect(g.x - 12, g.floorY - g.h, 24, g.h - 10);
        }
      }
    }
  }

  _drawPendulums(ctx, tomb, rect, time) {
    if (!tomb.pendulums) return;
    const ready = this.atlas?.isSheetReady("swinging_blade");
    for (const p of tomb.pendulums) {
      if (
        p.pivotX < rect.left - 220 ||
        p.pivotX > rect.right + 220 ||
        p.pivotY > rect.bottom + 80
      ) {
        continue;
      }

      if (p.latched) {
        // Draw taut ceiling latch chain holding blade high
        ctx.save();
        ctx.strokeStyle = "#d9a94e";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(p.pivotX - 110, p.pivotY + 2);
        ctx.lineTo(p.bladeX, p.bladeY - 16);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else if (p.snapFlash > 0) {
        ctx.strokeStyle = `rgba(255, 220, 120, ${(p.snapFlash / 0.35).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.pivotX, p.pivotY + 8, 20 + (0.35 - p.snapFlash) * 60, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (ready) {
        const norm = Math.max(-1, Math.min(1, p.angle / Math.max(0.01, p.maxArc)));
        const frame = Math.max(0, Math.min(5, Math.round(((norm + 1) * 0.5) * 5)));
        this.atlas.drawFrame(
          ctx,
          "swinging_blade",
          frame,
          p.pivotX,
          p.pivotY,
          p.length + 14,
          false,
        );
      } else {
        ctx.strokeStyle = "#6e5a3f";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p.pivotX, p.pivotY);
        ctx.lineTo(p.bladeX, p.bladeY);
        ctx.stroke();

        ctx.save();
        ctx.translate(p.bladeX, p.bladeY);
        ctx.rotate(-p.angle);
        ctx.fillStyle = "#c89b3c";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.bladeRadius, 0, Math.PI, false);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Subtle golden glint when swinging to telegraph Pogo-Pick bounce target
      if (!p.latched && Math.sin(time * 8 + p.startPhase) > 0.5) {
        ctx.fillStyle = "rgba(242, 201, 76, 0.45)";
        ctx.beginPath();
        ctx.arc(p.bladeX, p.bladeY + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Level 4 — curse trigger plates, detonating vessel plinths & weeping-mask effigies
  _drawStage4Hazards(ctx, tomb, rect, time) {
    // Curse trigger plates (flat floor glyphs)
    if (tomb.cursePlates) {
      const ready = this.atlas?.isSheetReady("curse_trigger");
      for (const plate of tomb.cursePlates) {
        if (
          plate.x < rect.left - 80 ||
          plate.x > rect.right + 80 ||
          plate.floorY < rect.top - 40 ||
          plate.floorY > rect.bottom + 40
        ) {
          continue;
        }
        // Recess the plate into the floor like the Stage 2 water pits. The
        // sprite anchor is the bottom of its idle glyph, so placing that anchor
        // one body-height below floorY puts the glyph's top at floorY. Clip the
        // taller trigger frames as well, keeping every pixel inside the floor.
        const plateBodyH = 26;
        ctx.save();
        ctx.beginPath();
        ctx.rect(plate.x - TILE, plate.floorY, TILE * 2, TILE);
        ctx.clip();
        if (ready) {
          const frame =
            plate.triggerTimer > 0
              ? Math.min(5, Math.floor((plate.animTime || 0) * 10))
              : 0;
          this.atlas.drawFrame(
            ctx,
            "curse_trigger",
            frame,
            plate.x,
            plate.floorY + plateBodyH,
            plateBodyH,
            false,
          );
        } else {
          ctx.fillStyle =
            plate.triggerTimer > 0 ? "rgba(179, 157, 219, 0.9)" : "rgba(110, 80, 150, 0.55)";
          ctx.fillRect(plate.x - 18, plate.floorY + 2, 36, 6);
        }
        // Quiet violet shimmer while armed, also contained by the floor clip.
        if (plate.triggerTimer <= 0 && plate.cooldownTimer <= 0) {
          const pulse = 0.25 + 0.15 * Math.sin(time * 5 + plate.x * 0.05);
          ctx.fillStyle = `rgba(142, 68, 173, ${pulse.toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(plate.x, plate.floorY + 8, 20, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Detonating vessel plinths
    if (tomb.vesselPlinths) {
      const ready = this.atlas?.isSheetReady("vessel_plinth");
      for (const vp of tomb.vesselPlinths) {
        if (vp.state === "gone") continue;
        if (
          vp.x < rect.left - 100 ||
          vp.x > rect.right + 100 ||
          vp.floorY < rect.top - 60 ||
          vp.floorY > rect.bottom + 100
        ) {
          continue;
        }
        if (ready) {
          let frame = 0;
          if (vp.state === "detonating") {
            frame = Math.min(5, Math.floor((vp.animTime || 0) * 9));
          }
          this.atlas.drawFrame(ctx, "vessel_plinth", frame, vp.x, vp.floorY + 2, 74, false);
        } else {
          ctx.fillStyle = "#2a2233";
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.fillRect(vp.x - 20, vp.floorY - 52, 40, 54);
          ctx.strokeRect(vp.x - 20, vp.floorY - 52, 40, 54);
        }
        // Fuse warning: red pulsing glow + shrinking ring
        if (vp.state === "fuse") {
          const urgency = 1 - Math.max(0, vp.fuseTimer) / 0.85;
          ctx.strokeStyle = `rgba(231, 76, 60, ${(0.35 + urgency * 0.55).toFixed(2)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(vp.x, vp.floorY - 30, 60 - urgency * 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `rgba(231, 76, 60, ${(0.12 + urgency * 0.2).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(vp.x, vp.floorY - 30, 60, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Wall-mounted weeping-mask effigies
    if (tomb.weepingMasks) {
      const ready = this.atlas?.isSheetReady("weeping_mask_effigy");
      for (const mask of tomb.weepingMasks) {
        if (
          mask.x < rect.left - 90 ||
          mask.x > rect.right + 90 ||
          mask.y < rect.top - 60 ||
          mask.y > rect.bottom + 90
        ) {
          continue;
        }
        if (ready) {
          const frame =
            mask.animTimer > 0 ? Math.min(5, Math.floor((0.6 - mask.animTimer) * 10)) : 0;
          this.atlas.drawFrame(
            ctx,
            "weeping_mask_effigy",
            frame,
            mask.x,
            mask.y,
            92,
            mask.dir < 0,
          );
        } else {
          ctx.fillStyle = "#d9cdb4";
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(mask.x, mask.y - 44, 25, 35, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Charging glow as the cooldown nears zero
        if (mask.cooldownTimer > 0 && mask.cooldownTimer < 1) {
          ctx.fillStyle = `rgba(142, 68, 173, ${(0.5 - mask.cooldownTimer * 0.4).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(mask.x, mask.y - 48, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  _drawBrazier(ctx, x, y, time, isLevel2 = false, isLevel3 = false) {
    const flicker = Math.sin(time * 11) * 1.8;
    if (isLevel3) {
      const sImg = this.atlas?.getImage("prop_s3_lotus_sconce");
      ctx.fillStyle = "rgba(255, 168, 56, 0.28)";
      ctx.beginPath();
      ctx.arc(x, y - 16, 26 + flicker, 0, Math.PI * 2);
      ctx.fill();
      if (sImg) {
        const th = 42;
        const tw = (sImg.width / sImg.height) * th;
        ctx.drawImage(sImg, x - tw * 0.5, y - th * 0.58, tw, th);
        return;
      }
    }
    if (isLevel2) {
      ctx.fillStyle = "#1b4f58";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(x - 7, y, 14, 7);
      ctx.strokeRect(x - 7, y, 14, 7);

      ctx.fillStyle = "rgba(0, 210, 211, 0.24)";
      ctx.beginPath();
      ctx.arc(x, y - 9, 22 + flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#00d2d3";
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.quadraticCurveTo(x, y - 16 - flicker, x + 5, y);
      ctx.fill();

      ctx.fillStyle = "#7ef9ff";
      ctx.beginPath();
      ctx.arc(x, y - 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const variant = Math.abs(Math.floor(x / 32)) % 3;
    const lanternImg = variant === 0 ? this.atlas?.getImage("prop_wall_lantern") : null;
    const sconceImg = variant === 1 ? this.atlas?.getImage("prop_wall_sconce") : null;
    const torchImg = lanternImg || sconceImg || this.atlas?.getImage("tomb_torch");
    if (torchImg) {
      ctx.fillStyle = "rgba(229, 162, 60, 0.24)";
      ctx.beginPath();
      ctx.arc(x, y - 14, 24 + flicker, 0, Math.PI * 2);
      ctx.fill();
      const tw = lanternImg ? 24 : sconceImg ? 22 : 26;
      const th = (torchImg.height / torchImg.width) * tw;
      ctx.drawImage(torchImg, x - tw * 0.5, y - th * 0.6, tw, th);
      if (sconceImg) {
        ctx.fillStyle = PALETTE.tombAmberBright;
        ctx.beginPath();
        ctx.moveTo(x - 4, y - th * 0.52);
        ctx.quadraticCurveTo(x, y - th * 0.52 - 10 - flicker * 0.7, x + 4, y - th * 0.52);
        ctx.fill();
      }
      return;
    }

    ctx.fillStyle = PALETTE.tombSlateDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.fillRect(x - 8, y, 16, 8);
    ctx.strokeRect(x - 8, y, 16, 8);

    ctx.fillStyle = "rgba(229, 162, 60, 0.22)";
    ctx.beginPath();
    ctx.arc(x, y - 8, 22 + flicker, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.tombAmber;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.quadraticCurveTo(x, y - 16 - flicker, x + 6, y);
    ctx.fill();
  }

  _drawStationBadge(ctx, x, y, text, bgColor) {
    ctx.font = "bold 11px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - 11, w, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1e1610";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y + 3);
  }

  _drawPrompt(ctx, x, y, text, time) {
    const bob = Math.sin(time * 5) * 2.5;
    ctx.font = "bold 12px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 20;
    ctx.fillStyle = "rgba(30, 22, 16, 0.92)";
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - 24 + bob, w, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f9ecd2";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y - 8 + bob);
  }

  _drawSubPrompt(ctx, x, y, text, { affordable = false, rejected = false }, time) {
    const bob = Math.sin(time * 5) * 2;
    ctx.font = "bold 11px system-ui, sans-serif";
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = rejected
      ? "rgba(140, 29, 44, 0.95)"
      : "rgba(30, 22, 16, 0.9)";
    ctx.strokeStyle = rejected
      ? "#ff6b6b"
      : affordable
        ? PALETTE.gold
        : PALETTE.surfaceSandDark;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - 20 + bob, w, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rejected
      ? "#ffd6d6"
      : affordable
        ? PALETTE.gold
        : "#b89f82";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y - 6.5 + bob);
  }
}

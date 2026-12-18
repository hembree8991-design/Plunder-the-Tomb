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

export class WorldRenderer {
  constructor(atlas = null) {
    this.atlas = atlas;
  }

  renderSurface(ctx, surface, camera, state, nearestInteractable, time, inputMode = "keyboard") {
    const viewW = camera.viewWidth;
    const viewH = camera.viewHeight;

    // Warm moody-teal sky to desert horizon gradient (Section 2 palette)
    ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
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

    // Apply world camera transform
    camera.applyTransform(ctx);
    const gY = surface.groundY;

    // Rolling midground sand dunes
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
    ctx.fillRect(0, deepY, surface.width, deepH);

    // Flat horizontal compacted strata bands (non-wavy)
    const strataBands = [
      { y: 22, h: 12, color: "rgba(18, 11, 6, 0.22)" },
      { y: 54, h: 8, color: "rgba(98, 72, 46, 0.14)" },
      { y: 92, h: 16, color: "rgba(18, 11, 6, 0.24)" },
      { y: 138, h: 10, color: "rgba(98, 72, 46, 0.12)" },
      { y: 190, h: 18, color: "rgba(18, 11, 6, 0.22)" },
      { y: 250, h: 14, color: "rgba(98, 72, 46, 0.12)" },
    ];
    for (const band of strataBands) {
      ctx.fillStyle = band.color;
      ctx.fillRect(0, deepY + band.y, surface.width, band.h);
    }

    // Dense mineral grain flecks (culled to camera horizontal view)
    const grainStartX = Math.max(0, Math.floor(camera.x / 18) * 18);
    const grainEndX = Math.min(surface.width, camera.x + viewW + 36);
    for (let gy = deepY + 8; gy < deepY + deepH; gy += 16) {
      for (let gx = grainStartX; gx < grainEndX; gx += 18) {
        const h = tileHash(gx, gy);
        if (h < 0.42) continue;
        ctx.fillStyle =
          h > 0.78 ? "rgba(110, 82, 52, 0.22)" : "rgba(15, 9, 5, 0.35)";
        ctx.fillRect(gx + Math.floor(h * 11), gy + (gy % 5), h > 0.65 ? 3 : 2, 2);
      }
    }

    // Contact shadow right under the walkable top seam
    const seamShadow = ctx.createLinearGradient(0, deepY, 0, deepY + 10);
    seamShadow.addColorStop(0, "rgba(15, 9, 4, 0.65)");
    seamShadow.addColorStop(1, "rgba(15, 9, 4, 0)");
    ctx.fillStyle = seamShadow;
    ctx.fillRect(0, deepY, surface.width, 10);

    // 2. Walkable top layer using wavy sand texture
    const sandPat = this.atlas?.getSandPattern(ctx);
    if (sandPat) {
      ctx.fillStyle = sandPat;
      ctx.fillRect(0, gY, surface.width, topH);
      ctx.fillStyle = "rgba(235, 212, 174, 0.22)";
      ctx.fillRect(0, gY, surface.width, topH);
    } else {
      ctx.fillStyle = PALETTE.surfaceSand;
      ctx.fillRect(0, gY, surface.width, topH);
    }
    ctx.fillStyle = "rgba(255, 240, 205, 0.35)";
    ctx.fillRect(0, gY + 1, surface.width, 3);

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.lineTo(surface.width, gY);
    ctx.moveTo(0, deepY);
    ctx.lineTo(surface.width, deepY);
    ctx.stroke();

    // Compound Background Facade & 8 Wings
    this._drawCompoundArchitecture(ctx, gY, time, state, surface);

    // Center: Pyramid Tomb Entrance & Pyramid Guide NPC
    this._drawTombEntrance(ctx, surface.pyramid?.centerX ?? 2250, gY, time, surface, state);

    // Right: Cairo Town Market
    this._drawTownMarket(ctx, gY, time, surface);

    // World boundary walls (left tracks milestone-unlocked Compound start)
    const leftWallX = Math.max(0, (surface.getMinWalkX?.() ?? 48) - 48);
    ctx.fillStyle = PALETTE.surfaceSandDark;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.fillRect(leftWallX, gY - 220, 48, 220);
    ctx.strokeRect(leftWallX, gY - 220, 48, 220);
    ctx.fillRect(surface.width - 48, gY - 220, 48, 220);
    ctx.strokeRect(surface.width - 48, gY - 220, 48, 220);

    // Floating [E] / [Y] prompt on nearest interactable
    if (nearestInteractable && !nearestInteractable.hidePrompt) {
      let promptY = nearestInteractable.y - 26;
      if (nearestInteractable.id === "cleaning_station") {
        const hasJob = Boolean(state.inventory.cleaningJob);
        const hasDirty = state.inventory.dirtyVault.length > 0;
        if (hasJob && hasDirty) {
          promptY = nearestInteractable.y - 84;
        } else if (hasJob || hasDirty) {
          promptY = nearestInteractable.y - 68;
        }
      }
      this._drawPrompt(
        ctx,
        nearestInteractable.x,
        promptY,
        `${inputMode === "gamepad" ? "[Y]" : "[E]"} ${nearestInteractable.label}`,
        time,
      );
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
    const chestX = surface?.getInteractableById?.("unknown_chest")?.x ?? 1015;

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

    // Live mounted relics floating in the Display Museum bay
    const pedestals = state.inventory.pedestals.filter(Boolean);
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

    // Identifier & Unknown Chest pack badges
    if (state.inventory.unknownChest.length > 0) {
      this._drawStationBadge(
        ctx,
        idX,
        gY - 118,
        `${state.inventory.unknownChest.length} PACK!`,
        PALETTE.gold,
      );
      this._drawStationBadge(
        ctx,
        chestX,
        gY - 104,
        `${state.inventory.unknownChest.length}`,
        PALETTE.verdigris,
      );
    }

    // Cleaning Station live batch wash progress bar
    const job = state.inventory.cleaningJob;
    if (job) {
      const pct = Math.min(1, job.elapsedSeconds / Math.max(0.1, job.totalSeconds));
      const pctText = Math.round(pct * 100);
      const w = 114;
      const h = 18;
      const barX = cleanX - w * 0.5;
      const barY = gY - 118;

      ctx.fillStyle = "rgba(30, 22, 16, 0.92)";
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(barX, barY, w, h, 6);
      ctx.fill();
      ctx.stroke();

      if (pct > 0) {
        const fillW = Math.max(4, (w - 4) * pct);
        ctx.fillStyle = pct >= 0.92 ? PALETTE.gold : PALETTE.verdigris;
        ctx.beginPath();
        ctx.roundRect(barX + 2, barY + 2, fillW, h - 4, 4);
        ctx.fill();
      }

      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      const label = `CLEANING ${job.items.length} • ${pctText}%`;
      ctx.strokeStyle = "#1e1610";
      ctx.lineWidth = 3;
      ctx.strokeText(label, cleanX, barY + 12.5);
      ctx.fillStyle = "#fff7e6";
      ctx.fillText(label, cleanX, barY + 12.5);

      if (state.inventory.dirtyVault.length > 0) {
        this._drawStationBadge(
          ctx,
          cleanX,
          gY - 140,
          `+${state.inventory.dirtyVault.length} DIRTY`,
          PALETTE.tombAmberBright,
        );
      }
    } else if (state.inventory.dirtyVault.length > 0) {
      this._drawStationBadge(
        ctx,
        cleanX,
        gY - 108,
        `${state.inventory.dirtyVault.length} DIRTY`,
        PALETTE.tombAmberBright,
      );
    }

    // Milestone-locked left wing shutter (active when unlockedBays < bayCount)
    if (c.unlockedBays < c.bayCount && minWalkX > c.left) {
      const lockW = minWalkX - c.left;
      ctx.fillStyle = "rgba(30, 22, 16, 0.78)";
      ctx.fillRect(c.left, gY - c.height, lockW, c.height);
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(c.left, gY - c.height, lockW, c.height);
      this._drawStationBadge(
        ctx,
        c.left + lockW * 0.5,
        gY - 96,
        "MILESTONE LOCKED",
        PALETTE.surfaceSandDark,
      );
    }
  }

  _drawTombEntrance(ctx, x, gY, time, surface, state) {
    const p = surface?.pyramid || { centerX: x, width: 720, height: 411 };
    const pyrImg = this.atlas?.getImage("pyramid");
    if (pyrImg) {
      ctx.drawImage(pyrImg, x - p.width * 0.5, gY - p.height, p.width, p.height);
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
    const offer = state?.inventory?.getNextDelveOffer?.(0);
    if (offer?.requirementMet) {
      const pulseY = -74 + bob + Math.sin(time * 4.5) * 3;
      ctx.fillStyle = PALETTE.gold;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, pulseY - 10);
      ctx.lineTo(9, pulseY);
      ctx.lineTo(0, pulseY + 10);
      ctx.lineTo(-9, pulseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1e1610";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", 0, pulseY + 4);
    }

    ctx.restore();
  }

  _drawTownMarket(ctx, gY, time, surface) {
    const m = surface?.market || { centerX: 3260, width: 640, height: 226 };
    const marketImg = this.atlas?.getImage("market");
    if (marketImg) {
      ctx.drawImage(
        marketImg,
        m.centerX - m.width * 0.5,
        gY - m.height,
        m.width,
        m.height,
      );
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
    ctx.fillStyle = PALETTE.tombBg;
    ctx.fillRect(0, 0, camera.viewWidth, camera.viewHeight);

    const pyramidPat = this.atlas?.getPyramidBgPattern(ctx);
    if (pyramidPat) {
      ctx.save();
      const pScale = 0.62;
      const offX = -((camera.x * 0.42) % (1024 * pScale));
      const offY = -((camera.y * 0.42) % (576 * pScale));
      ctx.translate(offX, offY);
      ctx.scale(pScale, pScale);
      ctx.fillStyle = pyramidPat;
      ctx.fillRect(
        -offX / pScale - 1024,
        -offY / pScale - 576,
        camera.viewWidth / pScale + 2048,
        camera.viewHeight / pScale + 1152,
      );
      ctx.restore();

      // Subtle dark slate veil so carved hieroglyphs stay rich while player/loot/walls pop cleanly
      ctx.fillStyle = "rgba(22, 24, 30, 0.56)";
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
    if (!pyramidPat) {
      for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
          if (map.get(tx, ty) === TILES.EMPTY) {
            const wx = tx * TILE;
            const wy = ty * TILE;
            ctx.fillStyle = (tx + ty) % 2 === 0 ? "#30373f" : "#2c333a";
            ctx.fillRect(wx, wy, TILE, TILE);
            ctx.strokeStyle = "rgba(255, 232, 185, 0.04)";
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
      ctx.fillStyle = "rgba(158, 130, 90, 0.25)";
      ctx.fillRect(p.x - 10, p.topY, 20, p.bottomY - p.topY);
      ctx.strokeStyle = "rgba(30, 22, 16, 0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 10, p.topY, 20, p.bottomY - p.topY);
    }

    // Decorative wall braziers
    for (const b of tomb.braziers) {
      if (b.x < rect.left || b.x > rect.right || b.y < rect.top || b.y > rect.bottom) {
        continue;
      }
      this._drawBrazier(ctx, b.x, b.y, time + b.x * 0.05);
    }

    // Decorative tomb props (sarcophagi, mummy niches, canopic jars, crates, pots)
    if (tomb.props) {
      for (const p of tomb.props) {
        if (p.x < rect.left - 120 || p.x > rect.right + 120 || p.bottomY < rect.top - 120 || p.bottomY > rect.bottom + 120) {
          continue;
        }
        const img = this.atlas?.getImage(p.key);
        if (!img) continue;
        const dw = img.width * (p.scale || 0.6);
        const dh = img.height * (p.scale || 0.6);
        ctx.drawImage(img, p.x - dw * 0.5, p.bottomY - dh, dw, dh);
      }
    }

    // Puzzle room features (Obelisk & 3 Simon Says glyph tiles)
    for (const pr of tomb.puzzleRooms) {
      this._drawPuzzleRoom(ctx, pr, time);
    }

    // Locked Tomb quick-reaction trial rooms
    for (const lt of tomb.lockedTombs || []) {
      this._drawLockedTomb(ctx, lt, time);
    }

    // Extraction Rope & Sunlight Beam
    this._drawExtractionRope(ctx, tomb.extractionRope, time);

    // Tiles
    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const t = map.get(tx, ty);
        if (t === TILES.EMPTY) continue;
        const wx = tx * TILE;
        const wy = ty * TILE;

        if (t === TILES.SOLID || t === TILES.BEDROCK) {
          const h = tileHash(tx, ty);
          ctx.fillStyle =
            t === TILES.BEDROCK
              ? PALETTE.tombSlateDark
              : h > 0.65
                ? PALETTE.tombOchre
                : h > 0.28
                  ? PALETTE.tombSandstoneDark
                  : "#8d7452";
          ctx.fillRect(wx, wy, TILE, TILE);

          // Top highlight if air is above
          if (map.get(tx, ty - 1) === TILES.EMPTY) {
            ctx.fillStyle =
              t === TILES.BEDROCK ? PALETTE.tombSlate : PALETTE.tombSandstone;
            ctx.fillRect(wx, wy, TILE, 5);
          }

          ctx.strokeStyle = "rgba(30, 22, 16, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, TILE - 1);
        } else if (t === TILES.PLATFORM) {
          ctx.fillStyle = PALETTE.mahoganyLight;
          ctx.fillRect(wx, wy, TILE, 9);
          ctx.fillStyle = PALETTE.tombAmber;
          ctx.fillRect(wx + 2, wy + 2, TILE - 4, 2);
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 1.8;
          ctx.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, 9);
        } else if (t === TILES.SPIKE) {
          ctx.fillStyle = "#2b3138";
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 1.8;
          for (let s = 0; s < 3; s++) {
            const sx = wx + s * 10.5 + 1;
            ctx.beginPath();
            ctx.moveTo(sx, wy + TILE);
            ctx.lineTo(sx + 5, wy + 8);
            ctx.lineTo(sx + 10, wy + TILE);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = "#c94a38";
          ctx.fillRect(wx + 3, wy + 11, 2, 3);
          ctx.fillRect(wx + 14, wy + 11, 2, 3);
          ctx.fillRect(wx + 25, wy + 11, 2, 3);
        } else if (t === TILES.DOOR_LOCKED) {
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

    // Color-coded parallel wall & corner trims at tomb room entrances
    this._drawRoomEntranceTrims(ctx, tomb, rect, time);

    // Red-telegraphed Arrow Traps (emitters & universal floor pads)
    this._drawArrowTraps(ctx, tomb.arrowTraps || [], rect, time);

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
      const cx = vW * 0.5;
      const cy = vH * 0.5;
      const maxR = Math.hypot(cx, cy);
      const vig = ctx.createRadialGradient(cx, cy, maxR * 0.58, cx, cy, maxR);
      vig.addColorStop(0, "rgba(142, 68, 173, 0)");
      vig.addColorStop(1, `rgba(142, 68, 173, ${(0.28 * dreadIntensity).toFixed(3)})`);
      ctx.fillStyle = vig;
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
    const roomById = new Map(rooms.map((r) => [r.id, r]));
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

    // Horizontal Puzzle Room & Locked Tomb doorways
    for (const r of rooms) {
      if (r.type !== ROOM_TYPES.PUZZLE && r.type !== ROOM_TYPES.LOCKED_TOMB) continue;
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

  _drawPuzzleRoom(ctx, pr, time) {
    // Obelisk
    const ox = pr.obelisk.x;
    const oy = pr.obelisk.y;
    ctx.fillStyle = PALETTE.tombSandstone;
    ctx.strokeStyle = PALETTE.ink;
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

    ctx.fillStyle =
      pr.state === "solved"
        ? PALETTE.curseEmerald
        : pr.state === "failed"
          ? "#5a3236"
          : PALETTE.verdigris;
    ctx.beginPath();
    ctx.arc(ox, oy - 34, 5, 0, Math.PI * 2);
    ctx.fill();

    // 3 Simon Says floor glyph pads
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
      const sym = g.index === 0 ? "☥" : g.index === 1 ? "◈" : "✦";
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

      // Wall arrow-slit emitter
      const emW = 10;
      const emH = 18;
      const emX = trap.dir === 1 ? trap.emitterX : trap.emitterX - emW;
      const emY = trap.emitterY - emH * 0.5;
      ctx.fillStyle = trap.fireFlashTimer > 0 ? "#8c1d2c" : "#5a4632";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(emX, emY, emW, emH);
      ctx.strokeRect(emX, emY, emW, emH);

      ctx.fillStyle = trap.fireFlashTimer > 0 ? "#ff6b57" : "#1a1410";
      ctx.fillRect(emX + 2, trap.emitterY - 3, emW - 4, 6);

      if (trap.fireFlashTimer > 0) {
        ctx.fillStyle = "rgba(231, 76, 60, 0.45)";
        ctx.beginPath();
        ctx.arc(trap.emitterX + trap.dir * 6, trap.emitterY, 12, 0, Math.PI * 2);
        ctx.fill();
      }

      // Universal floor pressure tile (lights up red for trap when entering frame)
      const lit = trap.litTimer > 0;
      const alpha = lit ? Math.min(1, trap.litTimer / 0.3) : 0;
      ctx.fillStyle = lit ? "#e74c3c" : "#3b424a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(trap.padX - 18, trap.padY - 8, 36, 8);
      ctx.strokeRect(trap.padX - 18, trap.padY - 8, 36, 8);

      if (!lit) {
        ctx.fillStyle = "rgba(231, 76, 60, 0.45)";
        ctx.fillRect(trap.padX - 12, trap.padY - 5, 24, 2);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "rgba(231, 76, 60, 0.34)";
        ctx.beginPath();
        ctx.arc(trap.padX, trap.padY - 14, 21 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff7675";
        ctx.font = "bold 12px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("▲", trap.padX, trap.padY - 14);
        ctx.restore();
      }
    }
  }

  _drawLockedTomb(ctx, lt, time) {
    const sx = lt.sarcophagus.x;
    const sy = lt.sarcophagus.y;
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
      const glow = ctx.createRadialGradient(sx, sy - 24, 4, sx, sy - 24, 34);
      glow.addColorStop(0, "rgba(242, 201, 76, 0.55)");
      glow.addColorStop(1, "rgba(242, 201, 76, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy - 24, 34, 0, Math.PI * 2);
      ctx.fill();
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
      const count = lt.sequence.length;
      const gap = 14;
      const startX = sx - ((count - 1) * gap) * 0.5;
      const dy = sy - h - 18;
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

  _drawBrazier(ctx, x, y, time) {
    const flicker = Math.sin(time * 11) * 1.8;
    const torchImg = this.atlas?.getImage("tomb_torch");
    if (torchImg) {
      ctx.fillStyle = "rgba(229, 162, 60, 0.24)";
      ctx.beginPath();
      ctx.arc(x, y - 14, 24 + flicker, 0, Math.PI * 2);
      ctx.fill();
      const tw = 26;
      const th = (torchImg.height / torchImg.width) * tw;
      ctx.drawImage(torchImg, x - tw * 0.5, y - th * 0.6, tw, th);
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
}

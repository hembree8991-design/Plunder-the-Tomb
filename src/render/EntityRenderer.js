import { PALETTE } from "../world/Constants.js";

export class EntityRenderer {
  constructor(atlas = null) {
    this.atlas = atlas;
    this._auraSprites = null;
  }

  _ensureAuraSprites() {
    if (this._auraSprites) return this._auraSprites;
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
    this._auraSprites = {
      elite: makeRadial(88, [
        { t: 0, r: 6, color: "rgba(242, 201, 76, 0.38)" },
        { t: 0.55, r: 44, color: "rgba(142, 68, 173, 0.35)" },
        { t: 1, r: 44, color: "rgba(142, 68, 173, 0)" },
      ]),
      enhanced: makeRadial(84, [
        { t: 0, r: 4, color: "rgba(231, 76, 60, 1)" },
        { t: 0.6, r: 42, color: "rgba(242, 201, 76, 0.65)" },
        { t: 1, r: 42, color: "rgba(231, 76, 60, 0)" },
      ]),
      stalker: makeRadial(72, [
        { t: 0, r: 6, color: "rgba(46, 204, 113, 0.45)" },
        { t: 0.55, r: 36, color: "rgba(142, 68, 173, 0.4)" },
        { t: 1, r: 36, color: "rgba(142, 68, 173, 0)" },
      ]),
      stalkerStunned: makeRadial(72, [
        { t: 0, r: 6, color: "rgba(243, 193, 105, 0.55)" },
        { t: 0.55, r: 36, color: "rgba(142, 68, 173, 0.4)" },
        { t: 1, r: 36, color: "rgba(142, 68, 173, 0)" },
      ]),
    };
    return this._auraSprites;
  }

  renderLootPickups(ctx, pickups, time, rect = null) {
    for (const item of pickups) {
      if (item.collected) continue;
      if (
        rect &&
        (item.x < rect.left - 64 ||
          item.x > rect.right + 64 ||
          item.y < rect.top - 64 ||
          item.y > rect.bottom + 64)
      ) {
        continue;
      }
      const r = item.relic.rarity;
      const isMythic = r === "mythic";
      const isRoyal = r === "royal";
      const isGilded = r === "gilded";
      const isPassive = isMythic || isRoyal || isGilded;
      const bob = Math.sin(item.bobOffset) * 3.5;
      const x = item.x;
      const y = item.y - 12 + bob;

      // Clean relic pickup sprite without background glow hue (fallback shape while loading)
      const iconKey = item.relic.cursed
        ? "relic_cursed"
        : isMythic
          ? "relic_mythic"
          : isRoyal
            ? "relic_royal"
            : isGilded
              ? "relic_gilded"
              : "relic_common";
      const iconImg = this.atlas?.getImage(iconKey);
      if (iconImg) {
        const maxSize = isMythic ? 34 : isRoyal ? 32 : isGilded ? 30 : 28;
        const scale = Math.min(maxSize / iconImg.width, maxSize / iconImg.height);
        const dw = iconImg.width * scale;
        const dh = iconImg.height * scale;
        ctx.drawImage(iconImg, x - dw * 0.5, y - dh * 0.5, dw, dh);
      } else {
        ctx.fillStyle = isMythic
          ? "#48dbfb"
          : isRoyal
            ? "#9b59b6"
            : isGilded
              ? "#d4a438"
              : "#9c8260";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 10, y - 10, 20, 20, 4);
        ctx.fill();
        ctx.stroke();

        // Wrap ribbon
        ctx.strokeStyle = isMythic
          ? PALETTE.gold
          : isRoyal
            ? "#f8dc81"
            : isGilded
              ? PALETTE.crimsonVelvetBright
              : "#5c4934";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 9, y);
        ctx.lineTo(x + 9, y);
        ctx.stroke();
      }

    }
  }

  renderScarabs(ctx, scarabs, time, rect = null) {
    for (const s of scarabs) {
      if (s.dead) continue;
      if (
        rect &&
        (s.x < rect.left - 96 ||
          s.x > rect.right + 96 ||
          s.y < rect.top - 128 ||
          s.y > rect.bottom + 96)
      ) {
        continue;
      }
      const sheet = s.sheet || "scarab";
      const drawH = s.drawH || 34;

      if (s.isElite && s.alive) {
        ctx.drawImage(this._ensureAuraSprites().elite, s.cx - 44, s.cy - 44);
      } else if (s.isEnhanced && s.alive && !s.perched) {
        const pulse = 0.28 + 0.14 * Math.sin(time * 10);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.drawImage(this._ensureAuraSprites().enhanced, s.cx - 42, s.cy - 42);
        ctx.restore();
      }

      if (this.atlas?.isSheetReady(sheet)) {
        if (s.hurtFlash > 0) {
          this.atlas.drawAnimFlashed(
            ctx,
            sheet,
            s.animState,
            s.animTime,
            s.x,
            s.y,
            drawH,
            s.facing === -1,
            0.58,
          );
        } else {
          this.atlas.drawAnim(
            ctx,
            sheet,
            s.animState,
            s.animTime,
            s.x,
            s.y,
            drawH,
            s.facing === -1,
          );
        }
      } else {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.scale(s.facing, 1);

        const scuttle = s.stunTimer > 0 ? 0 : Math.sin(s.animTimer * 18) * 2.5;

        // Legs
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        for (const lx of [-8, 0, 8]) {
          ctx.beginPath();
          ctx.moveTo(lx, -4);
          ctx.lineTo(lx - 3, 1 + (lx === 0 ? -scuttle : scuttle) * 0.5);
          ctx.stroke();
        }

        // Armored carapace
        ctx.fillStyle = s.hurtFlash > 0 ? "#ffffff" : "#2f7a73";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, -10, 14, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Gold wing seam & eye
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(9, -10);
        ctx.stroke();

        ctx.fillStyle = "#ff6b4a";
        ctx.beginPath();
        ctx.arc(10, -12, 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Elite crown & wider gold-bordered HP bar (always visible)
      if (s.alive && s.isElite) {
        const cy = s.y - s.h - 20;
        ctx.fillStyle = PALETTE.gold;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x - 8, cy + 5);
        ctx.lineTo(s.x - 9, cy - 3);
        ctx.lineTo(s.x - 4, cy + 1);
        ctx.lineTo(s.x, cy - 5);
        ctx.lineTo(s.x + 4, cy + 1);
        ctx.lineTo(s.x + 9, cy - 3);
        ctx.lineTo(s.x + 8, cy + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#1e1610";
        ctx.fillRect(s.x - 21, s.y - s.h - 13, 42, 6);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(s.x - 21, s.y - s.h - 13, 42, 6);
        ctx.fillStyle = "#c0392b";
        ctx.fillRect(s.x - 19, s.y - s.h - 11.5, 38 * (s.hp / s.maxHp), 3);
      } else if (s.alive && s.hp < s.maxHp) {
        ctx.fillStyle = "#1e1610";
        ctx.fillRect(s.x - 12, s.y - s.h - 14, 24, 4);
        ctx.fillStyle = "#e74c3c";
        ctx.fillRect(s.x - 11, s.y - s.h - 13, 22 * (s.hp / s.maxHp), 2);
      }

      // Stun stars
      if (s.alive && s.stunTimer > 0) {
        ctx.fillStyle = PALETTE.tombAmberBright;
        for (let i = 0; i < 3; i++) {
          const a = time * 6 + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(
            s.x + Math.cos(a) * 14,
            s.y - s.h - 12 + Math.sin(a) * 4,
            2.5,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
  }

  renderProjectiles(ctx, projectiles, time, rect = null) {
    for (const p of projectiles) {
      if (
        rect &&
        (p.x < rect.left - 80 ||
          p.x > rect.right + 80 ||
          p.y < rect.top - 80 ||
          p.y > rect.bottom + 80)
      ) {
        continue;
      }
      if (p.kind === "wave") {
        if (this.atlas?.isSheetReady("wave_trap")) {
          const clip = p.crashing ? "crash" : p.age < 0.28 ? "rise" : "surge";
          const t = p.crashing ? Math.max(0, 0.38 - p.crashTimer) : p.animTime || 0;
          this.atlas.drawAnim(ctx, "wave_trap", clip, t, p.x, p.y, 62, p.dir < 0);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(p.dir || 1, 1);
          ctx.fillStyle = "rgba(0, 198, 214, 0.78)";
          ctx.strokeStyle = "#d9fbff";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.quadraticCurveTo(-8, -44, 22, -26);
          ctx.quadraticCurveTo(8, -14, 24, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }

      if (p.kind === "crescent") {
        if (this.atlas?.isSheetReady("spirit_crescent")) {
          // Big spectral crescent (~160px / 5 tiles) to match its 64px hit radius
          this.atlas.drawFrame(
            ctx,
            "spirit_crescent",
            Math.floor((p.animTime || 0) * 10) % 6,
            p.x,
            p.y + 80,
            160,
            p.vx < 0,
          );
          continue;
        }
        // Fallback ghostly crescent if the sheet is missing
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy || 0, p.vx || 1));
        ctx.fillStyle = "rgba(179, 157, 219, 0.8)";
        ctx.strokeStyle = "#e1d3f5";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 16, -Math.PI * 0.75, Math.PI * 0.75);
        ctx.arc(-7, 0, 11, Math.PI * 0.65, -Math.PI * 0.65, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (p.kind === "ion_bolt") {
        if (this.atlas?.isSheetReady("stage5_vfx")) {
          // Cyan ion packet from the shared stage5_vfx sheet (~34px bolt).
          this.atlas.drawAnim(
            ctx,
            "stage5_vfx",
            "bolt",
            p.animTime || time,
            p.x,
            p.y,
            34,
            p.vx < 0,
          );
          continue;
        }
        // Procedural fallback bolt
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy || 0, p.vx || 1));
        const boltGrad = ctx.createLinearGradient(-14, 0, 12, 0);
        boltGrad.addColorStop(0, "rgba(53, 224, 232, 0)");
        boltGrad.addColorStop(1, "rgba(174, 246, 250, 1)");
        ctx.fillStyle = boltGrad;
        ctx.beginPath();
        ctx.ellipse(-2, 0, 14, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#aef6fa";
        ctx.beginPath();
        ctx.arc(8, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (p.kind === "solar_fire") {
        const ang = Math.atan2(p.vy || 0, p.vx || 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        const grad = ctx.createLinearGradient(-26, 0, 14, 0);
        grad.addColorStop(0, "rgba(255, 102, 0, 0)");
        grad.addColorStop(0.5, "rgba(255, 162, 42, 0.85)");
        grad.addColorStop(1, "rgba(255, 246, 176, 1)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(-6, 0, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff8d6";
        ctx.beginPath();
        ctx.arc(8, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (p.kind === "snake_venom") {
        if (this.atlas?.isSheetReady("snake_venom")) {
          this.atlas.drawAnim(
            ctx,
            "snake_venom",
            "fly",
            p.animTime || time,
            p.x,
            p.y + 11,
            26,
            p.vx < 0,
          );
          continue;
        }
      }

      if (p.kind === "arcane") {
        const ang = Math.atan2(p.vy || 0, p.vx || 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        // Soft violet glow trailing the bolt
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
        glow.addColorStop(0, "rgba(179, 157, 219, 0.55)");
        glow.addColorStop(1, "rgba(179, 157, 219, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(ang);
        const drewBolt = this.atlas?.drawFrame
          ? this.atlas.drawFrame(ctx, "scepter_bolt", 0, 0, 0, 30, false)
          : false;
        if (!drewBolt) {
          ctx.fillStyle = "#d1c4e9";
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      if (p.kind === "pellet" || p.kind === "bullet") {
        const tailX = p.x - p.vx * 0.032;
        const tailY = p.y - p.vy * 0.032;
        ctx.strokeStyle = "rgba(243, 193, 105, 0.75)";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.strokeStyle = "#fff8d6";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (p.kind === "arrow") {
        const dir = Math.sign(p.vx || 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        if (dir < 0) ctx.scale(-1, 1);

        // Pale trailing streak
        ctx.strokeStyle = "rgba(255, 244, 214, 0.35)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-30, 0);
        ctx.lineTo(-10, 0);
        ctx.stroke();

        // Wooden shaft
        ctx.strokeStyle = "#8c5a2b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();

        // Crimson fletching
        ctx.fillStyle = "#c0392b";
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-19, -4);
        ctx.lineTo(-11, -4);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-11, 4);
        ctx.lineTo(-19, 4);
        ctx.closePath();
        ctx.fill();

        // Steel arrowhead
        ctx.fillStyle = "#dfe6e9";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(5, -4);
        ctx.lineTo(5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
        continue;
      }

      if (p.kind === "bandage") {
        const dir = Math.sign(p.vx || 1);
        ctx.strokeStyle = "#efe0c0";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x - dir * 18, p.y - 2);
        ctx.quadraticCurveTo(p.x - dir * 6, p.y + Math.sin(time * 28) * 5, p.x + dir * 8, p.y);
        ctx.stroke();
        continue;
      }

      if (p.kind === "homing_scarab") {
        ctx.fillStyle = PALETTE.gold;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff8d6";
        ctx.beginPath();
        ctx.arc(p.x - 2, p.y - 2, 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (p.kind === "bone") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(time * 14);
        ctx.fillStyle = "#f7f1e3";
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.4;
        ctx.fillRect(-5, -2, 10, 4);
        ctx.strokeRect(-5, -2, 10, 4);
        ctx.restore();
        continue;
      }

      if (p.kind === "wind") {
        const dir = Math.sign(p.vx || 1);
        ctx.strokeStyle = "rgba(223, 249, 251, 0.78)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
        continue;
      }

      const tailX = p.x - p.vx * 0.045;
      const tailY = p.y - p.vy * 0.045;
      ctx.strokeStyle = "rgba(125, 255, 79, 0.55)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      const pulseR = p.radius + Math.sin(time * 24) * 1;
      ctx.fillStyle = "#66ff44";
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f2ffd6";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderCurseStalkers(ctx, stalkers, time, rect = null) {
    for (const st of stalkers) {
      if (
        rect &&
        (st.x < rect.left - 80 ||
          st.x > rect.right + 80 ||
          st.y < rect.top - 96 ||
          st.y > rect.bottom + 80)
      ) {
        continue;
      }
      const hover = Math.sin(time * 4 + st.id) * 4;
      const x = st.x;
      const y = st.y - 26 + hover;
      const stunned = st.stunTimer > 0;

      // Dread aura (sickly violet / emerald)
      const sprites = this._ensureAuraSprites();
      ctx.drawImage(stunned ? sprites.stalkerStunned : sprites.stalker, x - 36, y - 36);

      // Packed wraith art (input/curse_chase.jpeg): crouching gibbering
      // ghoul with a pink mane that faces LEFT in the sheet, so flip when
      // it hunts to the right. Stun frames flare violet.
      if (this.atlas?.isSheetReady("curse_chase")) {
        const drew = this.atlas.drawAnim(
          ctx,
          "curse_chase",
          stunned ? "stun" : "chase",
          st.animTimer,
          x,
          st.y + hover,
          stunned ? 68 : 80,
          st.facing > 0,
        );
        if (drew) {
          if (stunned) {
            ctx.fillStyle = PALETTE.tombAmberBright;
            ctx.font = "bold 10px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("STUNNED", x, y - 40);
          }
          continue;
        }
      }

      // Tattered Anubis-wraith silhouette (fallback while the sheet loads)
      ctx.fillStyle = stunned ? "#5c3d75" : "#3a1b4d";
      ctx.strokeStyle = stunned ? PALETTE.tombAmberBright : PALETTE.curseEmerald;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 22);
      ctx.lineTo(x - 16, y - 6);
      // Jackal ears
      ctx.lineTo(x - 12, y - 28);
      ctx.lineTo(x - 4, y - 16);
      ctx.lineTo(x + 4, y - 16);
      ctx.lineTo(x + 12, y - 28);
      ctx.lineTo(x + 16, y - 6);
      ctx.lineTo(x + 14, y + 22);
      ctx.lineTo(x + 6, y + 14);
      ctx.lineTo(x, y + 24);
      ctx.lineTo(x - 6, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing eyes
      ctx.fillStyle = stunned ? PALETTE.tombAmberBright : PALETTE.curseEmerald;
      ctx.beginPath();
      ctx.arc(x - 5, y - 7, 2.8, 0, Math.PI * 2);
      ctx.arc(x + 5, y - 7, 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (stunned) {
        ctx.fillStyle = PALETTE.tombAmberBright;
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("STUNNED", x, y - 34);
      }
    }
  }

  renderFlares(ctx, flares, time, rect = null) {
    for (const f of flares) {
      if (f.dead) continue;
      if (
        rect &&
        (f.x < rect.left - 128 ||
          f.x > rect.right + 128 ||
          f.y < rect.top - 128 ||
          f.y > rect.bottom + 128)
      ) {
        continue;
      }
      if (f.ringTimer > 0) {
        const progress = 1 - f.ringTimer / 0.42;
        const r = f.stunRadius * progress;
        ctx.strokeStyle = `rgba(243, 193, 105, ${(1 - progress).toFixed(2)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      const glowR = 18 + Math.sin(time * 20) * 3;
      ctx.fillStyle = "rgba(229, 162, 60, 0.36)";
      ctx.beginPath();
      ctx.arc(f.x, f.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffeed0";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  renderGrapples(ctx, hooks, player) {
    for (const h of hooks) {
      if (h.dead) continue;
      ctx.strokeStyle = "#8c5a2b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(player.cx, player.cy);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();

      ctx.fillStyle = "#c8d0d8";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (player.grappleZip) {
      ctx.strokeStyle = "#a6703d";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(player.cx, player.cy);
      ctx.lineTo(player.grappleZip.anchorX, player.grappleZip.anchorY);
      ctx.stroke();
    }
  }

  renderShockwaves(ctx, shockwaves) {
    for (const sw of shockwaves) {
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      const r = Math.max(8, sw.maxRadius * progress);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 5 * (1 - progress * 0.6);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderGroundTrails(ctx, trails, time, rect = null) {
    for (const tr of trails) {
      if (
        rect &&
        (tr.x < rect.left - 32 ||
          tr.x > rect.right + 32 ||
          tr.y < rect.top - 40 ||
          tr.y > rect.bottom + 32)
      ) {
        continue;
      }
      const alpha = Math.max(0, Math.min(1, tr.life / tr.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      if (tr.kind === "sun") {
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.ellipse(tr.x, tr.y - 2, 14, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (tr.kind === "dew") {
        // Oasis-Dew Insoles puddle
        const r = tr.radius || 40;
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = "#3ac6e8";
        ctx.beginPath();
        ctx.ellipse(tr.x, tr.y - 2, r, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = "#9ff3ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(tr.x, tr.y - 2, r * 0.7, r * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tr.kind === "wake") {
        // Flood-Skimmer Soles dragging wake
        const r = tr.radius || 28;
        ctx.strokeStyle = "#a7e8ff";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(tr.x, tr.y - 2, r, r * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tr.kind === "steam") {
        ctx.fillStyle = "#e8f6ff";
        ctx.beginPath();
        ctx.ellipse(tr.x, tr.y - 12, 30, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const flicker = Math.sin(time * 18 + tr.x * 0.1) * 3;
        ctx.fillStyle = "#ff7f50";
        ctx.beginPath();
        ctx.moveTo(tr.x - 9, tr.y);
        ctx.quadraticCurveTo(tr.x, tr.y - 16 - flicker, tr.x + 9, tr.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f9ca24";
        ctx.beginPath();
        ctx.arc(tr.x, tr.y - 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderDecoys(ctx, decoys) {
    for (const d of decoys) {
      ctx.save();
      ctx.globalAlpha = d.ghost
        ? Math.min(0.55, d.life / 1.5) * (0.6 + 0.4 * Math.sin(d.life * 30))
        : d.mirage
          ? Math.min(0.5, d.life / 1.2) * (0.7 + 0.3 * Math.sin(d.life * 20))
          : Math.min(0.9, d.life / 1.2);
      if (d.ghost) ctx.fillStyle = "#b39ddb";
      else if (d.mirage) ctx.fillStyle = "#7ef9ff";
      else ctx.fillStyle = PALETTE.surfaceSandMid;
      ctx.strokeStyle = d.mirage ? "#c8fdff" : PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(d.x - 10, d.y - 34, 20, 34);
      ctx.strokeRect(d.x - 10, d.y - 34, 20, 34);
      ctx.beginPath();
      ctx.arc(d.x, d.y - 40, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = d.mirage ? "#ffd166" : PALETTE.gold;
      ctx.fillRect(d.x - 6, d.y - 28, 12, 4);
      ctx.restore();
    }
  }

  renderTetherFx(ctx, tethers) {
    for (const t of tethers) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderPlayer(
    ctx,
    player,
    {
      satchelRatio = 0,
      cursedLoot = false,
      dreadIntensity = 0,
      aimStick = null,
      inTomb = false,
      sandForm = false,
      plunging = false,
      meteorReady = false,
      sliding = false,
    },
    time,
  ) {
    // Blink during post-hit i-frames
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    if (sandForm) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "rgba(230, 207, 168, 0.42)";
      ctx.beginPath();
      ctx.arc(player.cx, player.cy, 28 + Math.sin(time * 16) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (plunging || meteorReady) {
      const col = plunging ? "rgba(242, 201, 76, 0.5)" : "rgba(243, 156, 18, 0.42)";
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(player.cx, player.cy, plunging ? 30 : 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diegetic cursed satchel / dread aura
    if (cursedLoot || dreadIntensity > 0.35) {
      const auraA = cursedLoot ? 0.35 : 0.25 * dreadIntensity;
      ctx.fillStyle = `rgba(142, 68, 173, ${auraA.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(player.x - player.facing * 8, player.cy, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.atlas?.isSheetReady("main_character")) {
      ctx.save();
      if (sliding) {
        ctx.translate(player.x, player.y);
        ctx.scale(1, 0.58);
        ctx.translate(-player.x, -player.y);
      }
      const weaponSheet =
        player.weapon === "pistol"
          ? "player_pistol"
          : player.weapon === "scepter"
            ? "player_scepter"
            : "player_shotgun";
      const useWeaponSheet =
        inTomb &&
        !player.isRolling() &&
        player.swingTimer <= 0 &&
        (player.shootTimer > 0 ||
          player.shotgunHoldTimer > 0 ||
          player.reloadTimer > 0 ||
          player.pistolReloadTimer > 0) &&
        this.atlas?.isSheetReady(weaponSheet);

      if (useWeaponSheet) {
        let clip = player.shotgunClip || (weaponSheet === "player_scepter" ? "cast" : "shoot");
        const animTime = player.shotgunAnimTime || 0;
        if (player.shootTimer <= 0) {
          clip = Math.abs(player.vx) > 25 ? "hold_run" : "hold_idle";
        }
        this.atlas.drawAnim(
          ctx,
          weaponSheet,
          clip,
          animTime,
          player.x,
          player.y,
          64,
          player.facing === -1,
        );
        this._drawShotgunEffects(ctx, player);
      } else {
        this.atlas.drawAnim(
          ctx,
          "main_character",
          player.animState,
          player.animTime,
          player.x,
          player.y,
          64,
          player.facing === -1,
        );
        if (inTomb && !player.isRolling() && player.swingTimer <= 0 && player.reloadTimer > 0) {
          this._drawShotgunEffects(ctx, player);
        }
      }
      ctx.restore();

      if (inTomb && player.aimTarget && player.aimTarget.alive) {
        this._drawAutoAimLock(ctx, player.aimTarget, time);
      }

      // Momentum trailing wind streaks when built-up run speed is active.
      // (Regular gold streaks; at max speed the rainbow sprite aura takes
      // over instead, falling back to rainbow-tinted streaks if the sheet
      // failed to load.)
      if (
        !(player.maxSpeedActive && this.atlas?.isSheetReady("max_speed")) &&
        player.momentumPct > 0 &&
        player.momentumTrail?.length > 0
      ) {
        ctx.save();
        const intensity = Math.min(1, player.momentumPct / 0.45);
        for (const pt of player.momentumTrail) {
          const a = Math.max(0, pt.life / pt.maxLife) * (0.28 + intensity * 0.34);
          ctx.strokeStyle = player.maxSpeedActive
            ? `hsla(${Math.round((time * 480) % 360)}, 95%, 66%, ${a.toFixed(2)})`
            : `rgba(248, 220, 129, ${a.toFixed(2)})`;
          ctx.lineWidth = 2.2;
          ctx.lineCap = "round";
          const dir = pt.facing || 1;
          for (const oy of [-38, -24, -10]) {
            ctx.beginPath();
            ctx.moveTo(pt.x - dir * 2, pt.y + oy);
            ctx.lineTo(pt.x - dir * (14 + intensity * 12), pt.y + oy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Max-Speed overdrive: while the 85% cap is latched, the rainbow trail
      // sheet loops continuously around the player, replacing the regular
      // speed streaks. `drawAnim` scales by body height (sheet bodyHeight =
      // 57), so 32 renders the aura at ~99px wide — half the previous size —
      // and a downscale of the native 176×100 frames, keeping it crisp. The
      // entrance pass (maxSpeedAnimTimer) burns brighter for its first ~0.7s,
      // then settles into the idle loop.
      if (player.maxSpeedActive && this.atlas?.isSheetReady("max_speed")) {
        const bursting = player.maxSpeedAnimTimer > 0;
        ctx.save();
        ctx.globalAlpha = bursting
          ? 1
          : 0.7 + Math.sin(time * 11) * 0.2;
        this.atlas.drawAnim(
          ctx,
          "max_speed",
          "burst",
          time,
          player.cx,
          player.cy,
          32,
          player.facing === -1,
        );
        ctx.restore();
      }

      // Crisp speed-up pulse animation right after gaining momentum
      if (player.momentumPulseTimer > 0 && !player.maxSpeedActive) {
        const t = 1 - player.momentumPulseTimer / 0.55;
        const alpha = Math.max(0, 1 - t);
        const dir = player.facing || 1;
        ctx.save();
        ctx.strokeStyle = `rgba(242, 201, 76, ${(alpha * 0.92).toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(player.cx, player.cy, 16 + t * 34, 0, Math.PI * 2);
        ctx.stroke();

        // 3 forward-snapping speed chevrons
        ctx.strokeStyle = `rgba(255, 248, 214, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 0; i < 3; i++) {
          const cx = player.cx + dir * (14 + t * 22 + i * 8);
          const cy = player.cy;
          ctx.beginPath();
          ctx.moveTo(cx - dir * 5, cy - 8);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx - dir * 5, cy + 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Damp droplet shimmer aura when slowed by water pits or damp enemies
      if (player.dampStacks > 0) {
        ctx.save();
        ctx.fillStyle = "rgba(72, 219, 251, 0.65)";
        const count = Math.min(5, player.dampStacks + 1);
        for (let i = 0; i < count; i++) {
          const a = time * 4.5 + (i * Math.PI * 2) / count;
          const dx = player.x + Math.cos(a) * 16;
          const dy = player.y - 22 + Math.sin(a * 1.4) * 12;
          ctx.beginPath();
          ctx.arc(dx, dy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Rising flame embers while burning (Censer Mummy)
      if (player.burnTimer > 0) {
        ctx.save();
        ctx.fillStyle = "rgba(255, 136, 34, 0.8)";
        for (let i = 0; i < 4; i++) {
          const a = time * 5 + (i * Math.PI * 2) / 4;
          const dx = player.x + Math.cos(a) * 14;
          const dy = player.y - 14 - ((time * 26 + i * 9) % 26);
          ctx.beginPath();
          ctx.arc(dx, dy, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Diegetic injury indicator when HP <= 2
      if (player.hp <= 2) {
        ctx.fillStyle = PALETTE.crimsonVelvetBright;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y - 68, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Subtle translucent aim arc when swinging pickaxe
      if (player.swingTimer > 0) {
        ctx.save();
        ctx.translate(player.cx, player.cy);
        ctx.strokeStyle = "rgba(243, 193, 105, 0.42)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 34, player.swingAngle - 0.65, player.swingAngle + 0.65);
        ctx.stroke();
        ctx.restore();
      }

      if (aimStick) {
        this._drawAimReticle(ctx, player.cx, player.cy, aimStick);
      }

      ctx.globalAlpha = 1;
      return;
    }

    ctx.save();
    ctx.translate(player.x, player.y);

    if (player.isRolling()) {
      ctx.translate(0, -14);
      ctx.rotate(player.facing * time * 18);
      ctx.fillStyle = "#b8905a";
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (aimStick) {
        this._drawAimReticle(ctx, player.cx, player.cy, aimStick);
      }

      ctx.globalAlpha = 1;
      return;
    }

    ctx.scale(player.facing, 1);

    const stride = player.onGround ? Math.sin(player.walkCycle) * 5 : 4;

    // Bulging backpack / satchel (scales visibly with satchel fullness!)
    const packW = 8 + satchelRatio * 8;
    const packH = 16 + satchelRatio * 6;
    ctx.fillStyle = satchelRatio >= 0.85 ? "#9c622b" : "#78512b";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-9 - packW, -32, packW + 3, packH, 4);
    ctx.fill();
    ctx.stroke();

    // Legs & boots
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-4 - stride, -2);
    ctx.moveTo(4, -12);
    ctx.lineTo(4 + stride, -2);
    ctx.stroke();

    // 1920s Dust coat torso
    ctx.fillStyle = "#b8905a";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-9, -31, 18, 21, 3);
    ctx.fill();
    ctx.stroke();

    // Bandolier strap
    ctx.strokeStyle = "#4a2518";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, -30);
    ctx.lineTo(7, -14);
    ctx.stroke();

    // Injury soot & crimson bandage glint when hp <= 2
    if (player.hp <= 2) {
      ctx.fillStyle = "#3a322d";
      ctx.fillRect(-5, -24, 5, 4);
      ctx.fillStyle = PALETTE.crimsonVelvetBright;
      ctx.fillRect(2, -20, 6, 3);
    }

    // Head
    ctx.fillStyle = "#e8c49a";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -37, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(3, -39, 2.2, 2.6);

    // Pith helmet
    ctx.fillStyle = "#e6cfa8";
    ctx.beginPath();
    ctx.arc(0, -41, 9, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -41, 12, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Held hip lantern (purely a visual prop — no darkness-clearing mechanic!)
    ctx.save();
    ctx.translate(8, -17);
    ctx.rotate(player.lanternSway);
    ctx.fillStyle = "rgba(243, 193, 105, 0.25)";
    ctx.beginPath();
    ctx.arc(0, 8, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.tombAmberBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-3.5, 3, 7, 9);
    ctx.strokeRect(-3.5, 3, 7, 9);
    ctx.restore();

    ctx.restore();

    // Pickaxe swing arc (in world space around player center)
    if (player.swingTimer > 0) {
      const progress = 1 - player.swingTimer / 0.18;
      const sweep = player.swingAngle + (progress - 0.5) * 1.4;
      ctx.save();
      ctx.translate(player.cx, player.cy);

      ctx.strokeStyle = "rgba(243, 193, 105, 0.68)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 32, player.swingAngle - 0.7, player.swingAngle + 0.7);
      ctx.stroke();

      ctx.rotate(sweep);
      ctx.strokeStyle = "#6b3824";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();

      ctx.strokeStyle = "#cfd6de";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(26, -11);
      ctx.quadraticCurveTo(34, 0, 26, 11);
      ctx.stroke();
      ctx.restore();
    }

    if (aimStick) {
      this._drawAimReticle(ctx, player.cx, player.cy, aimStick);
    }

    ctx.globalAlpha = 1;
  }

  _drawShotgunEffects(ctx, player) {
    // Brief 2-stage muzzle flash & smoke at barrel tip on shot start
    // (scepter casts skip this — its bolt projectile & particles sell the hit)
    if (
      player.shootTimer > 0 &&
      player.shotgunAnimTime < 0.12 &&
      player.weapon !== "scepter"
    ) {
      const angle = player.aimAngle || 0;
      const mx = player.cx + Math.cos(angle) * 24;
      const my = player.y - 28 + Math.sin(angle) * 24;

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      if (player.shotgunAnimTime < 0.06) {
        const spikes = 7;
        ctx.fillStyle = "#e67e22";
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? 14 : 5;
          const a = (i * Math.PI) / spikes;
          const fx = Math.cos(a) * r;
          const fy = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(fx, fy);
          else ctx.lineTo(fx, fy);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#f2c94c";
        ctx.beginPath();
        ctx.arc(3, 0, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(1.5, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(220, 215, 205, 0.45)";
        ctx.beginPath();
        ctx.arc(4, -3, 5, 0, Math.PI * 2);
        ctx.arc(9, 2, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#e67e22";
        ctx.beginPath();
        ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Compact overhead reload progress bar
    if (player.reloadTimer > 0) {
      const ratio = Math.max(
        0,
        Math.min(1, 1 - player.reloadTimer / (player.reloadDuration || 0.85)),
      );
      const bw = 28;
      const bx = player.x - bw * 0.5;
      const by = player.y - 60;
      ctx.fillStyle = "#1e1610";
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = "#f2c94c";
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * ratio, 2);
    }
  }

  _drawAutoAimLock(ctx, enemy, time) {
    const pulse = 1 + Math.sin(time * 10) * 1.5;
    const hw = Math.max(12, enemy.w * 0.55) + pulse;
    const hh = Math.max(12, enemy.h * 0.55) + pulse;
    const cx = enemy.cx;
    const cy = enemy.cy;
    const len = 6;
    ctx.save();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(cx - hw, cy - hh + len);
    ctx.lineTo(cx - hw, cy - hh);
    ctx.lineTo(cx - hw + len, cy - hh);
    // Top-right
    ctx.moveTo(cx + hw - len, cy - hh);
    ctx.lineTo(cx + hw, cy - hh);
    ctx.lineTo(cx + hw, cy - hh + len);
    // Bottom-left
    ctx.moveTo(cx - hw, cy + hh - len);
    ctx.lineTo(cx - hw, cy + hh);
    ctx.lineTo(cx - hw + len, cy + hh);
    // Bottom-right
    ctx.moveTo(cx + hw - len, cy + hh);
    ctx.lineTo(cx + hw, cy + hh);
    ctx.lineTo(cx + hw, cy + hh - len);
    ctx.stroke();
    ctx.restore();
  }

  _drawAimReticle(ctx, cx, cy, aimStick) {
    const angle = Math.atan2(aimStick.y, aimStick.x);
    const dist = 38;
    const rx = cx + Math.cos(angle) * dist;
    const ry = cy + Math.sin(angle) * dist;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(243, 193, 105, 0.85)";
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, -4.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  renderParticles(ctx, particles, rect = null) {
    for (const p of particles.items) {
      if (
        rect &&
        (p.x < rect.left - 32 ||
          p.x > rect.right + 32 ||
          p.y < rect.top - 32 ||
          p.y > rect.bottom + 32)
      ) {
        continue;
      }
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const t of particles.texts) {
      if (
        rect &&
        (t.x < rect.left - 80 ||
          t.x > rect.right + 80 ||
          t.y < rect.top - 40 ||
          t.y > rect.bottom + 40)
      ) {
        continue;
      }
      const alpha = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#1e1610";
      ctx.lineWidth = 3;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}

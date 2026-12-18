import { TILE } from "../world/Constants.js";

let _nextStalkerId = 1;

export class CurseStalker {
  constructor(x, y) {
    this.id = _nextStalkerId++;
    this.x = x;
    this.y = y; // center-bottom
    this.w = 34;
    this.h = 54;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;

    this.damage = 2;
    this.stunTimer = 0;
    this.pushVx = 0;
    this.pushVy = 0;
    this.animTimer = Math.random() * 10;

    // Terrain blocking & slow spectral seep if trapped behind stone for > 2.2s
    this._bestDist = Infinity;
    this._stuckTimer = 0;
    this.phasing = false;
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.phasing = false;
    this._stuckTimer = 0;
  }

  bump(knockX, knockY) {
    this.pushVx = knockX;
    this.pushVy = knockY;
  }

  update(dt, tileMap, player) {
    this.animTimer += dt;

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.vx *= Math.max(0, 1 - dt * 8);
      this.vy *= Math.max(0, 1 - dt * 8);
      return;
    }

    const dx = player.cx - this.cx;
    const dy = player.cy - this.cy;
    const dist = Math.hypot(dx, dy) || 1;
    this.facing = dx >= 0 ? 1 : -1;

    if (dist < this._bestDist - 8) {
      this._bestDist = dist;
      this._stuckTimer = 0;
      if (dist < 140) this.phasing = false;
    } else {
      this._stuckTimer += dt;
      if (this._stuckTimer > 2.2) {
        this.phasing = true;
      }
    }

    const baseSpeed = this.phasing ? 65 : 155;
    this.vx = (dx / dist) * baseSpeed + this.pushVx;
    this.vy = (dy / dist) * baseSpeed + this.pushVy;

    this.pushVx *= Math.max(0, 1 - dt * 9);
    this.pushVy *= Math.max(0, 1 - dt * 9);

    if (this.phasing) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      // Exit phasing once inside open air
      const tx = Math.floor(this.cx / TILE);
      const ty = Math.floor(this.cy / TILE);
      if (!tileMap.isSolid(tx, ty)) {
        this._stuckTimer = 0;
        this._bestDist = dist;
        this.phasing = false;
      }
      return;
    }

    // Blocked by solid terrain normally (slides cleanly along walls/floors)
    const halfW = this.w * 0.5;
    this.x += this.vx * dt;
    const tyTop = Math.floor((this.y - this.h + 4) / TILE);
    const tyBot = Math.floor((this.y - 4) / TILE);

    if (this.vx > 0) {
      const tx = Math.floor((this.x + halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          this.x = tx * TILE - halfW - 0.01;
          break;
        }
      }
    } else if (this.vx < 0) {
      const tx = Math.floor((this.x - halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          this.x = (tx + 1) * TILE + halfW + 0.01;
          break;
        }
      }
    }

    this.y += this.vy * dt;
    const txLeft = Math.floor((this.x - halfW + 4) / TILE);
    const txRight = Math.floor((this.x + halfW - 4) / TILE);

    if (this.vy > 0) {
      const ty = Math.floor((this.y - 1) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        if (tileMap.isSolid(tx, ty)) {
          this.y = ty * TILE;
          break;
        }
      }
    } else if (this.vy < 0) {
      const ty = Math.floor((this.y - this.h + 1) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        if (tileMap.isSolid(tx, ty)) {
          this.y = (ty + 1) * TILE + this.h;
          break;
        }
      }
    }
  }
}

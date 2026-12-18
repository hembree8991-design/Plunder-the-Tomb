import { TILE } from "../world/Constants.js";

export class Flare {
  constructor(x, y, vx, vy, stunRadius, stunDuration) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = 5;
    this.stunRadius = stunRadius;
    this.stunDuration = stunDuration;

    this.detonated = false;
    this.ringTimer = 0;
    this.lifeTimer = 4.5;
    this.age = 0;
    this.dead = false;
  }

  update(dt, tileMap, onDetonate) {
    this.age += dt;
    this.lifeTimer -= dt;
    if (this.ringTimer > 0) {
      this.ringTimer = Math.max(0, this.ringTimer - dt);
    }
    if (this.lifeTimer <= 0) {
      this.dead = true;
      return;
    }

    this.vy = Math.min(720, this.vy + 1080 * dt);

    let bounced = false;
    this.x += this.vx * dt;
    const txX = Math.floor(this.x / TILE);
    const tyX = Math.floor(this.y / TILE);
    if (tileMap.isSolid(txX, tyX)) {
      this.x -= this.vx * dt;
      this.vx *= -0.45;
      bounced = true;
    }

    this.y += this.vy * dt;
    const txY = Math.floor(this.x / TILE);
    const tyY = Math.floor(this.y / TILE);
    if (tileMap.isSolid(txY, tyY) || (this.vy > 0 && tileMap.isPlatform(txY, tyY))) {
      this.y -= this.vy * dt;
      this.vy *= -0.35;
      this.vx *= 0.65;
      if (Math.abs(this.vy) < 40) this.vy = 0;
      bounced = true;
    }

    if (!this.detonated && (bounced || this.age >= 0.24)) {
      this.detonated = true;
      this.ringTimer = 0.42;
      onDetonate?.(this);
    }
  }
}

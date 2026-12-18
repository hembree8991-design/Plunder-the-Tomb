import { TILE } from "../world/Constants.js";

export class Flare {
  constructor(x, y, vx, vy, stunRadius, stunDuration, variant = "standard") {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = 5;
    this.stunRadius = stunRadius;
    this.stunDuration = stunDuration;
    this.variant = variant;

    this.detonated = false;
    this.ringTimer = 0;
    this.lifeTimer = variant === "eclipse" ? 2.2 : 4.5;
    this.trailTimer = 0;
    this.age = 0;
    this.dead = false;
  }

  update(dt, tileMap, onDetonate) {
    this.age += dt;
    this.lifeTimer -= dt;
    if (this.trailTimer > 0) this.trailTimer = Math.max(0, this.trailTimer - dt);
    if (this.ringTimer > 0) {
      this.ringTimer = Math.max(0, this.ringTimer - dt);
    }
    if (this.lifeTimer <= 0) {
      this.dead = true;
      return;
    }

    if (this.variant !== "eclipse") {
      this.vy = Math.min(720, this.vy + 1080 * dt);
    }

    let bounced = false;
    this.x += this.vx * dt;
    const txX = Math.floor(this.x / TILE);
    const tyX = Math.floor(this.y / TILE);
    if (tileMap.isSolid(txX, tyX)) {
      this.x -= this.vx * dt;
      this.vx *= this.variant === "sun_track" ? -0.75 : -0.45;
      bounced = true;
    }

    this.y += this.vy * dt;
    const txY = Math.floor(this.x / TILE);
    const tyY = Math.floor(this.y / TILE);
    if (tileMap.isSolid(txY, tyY) || (this.vy > 0 && tileMap.isPlatform(txY, tyY))) {
      this.y -= this.vy * dt;
      if (this.variant === "sun_track") {
        this.vy *= -0.58;
        this.vx *= 0.92;
      } else {
        this.vy *= -0.35;
        this.vx *= 0.65;
      }
      if (Math.abs(this.vy) < 40) this.vy = 0;
      bounced = true;
    }

    const shouldDetonate =
      this.variant === "eclipse"
        ? bounced || this.age >= 0.9
        : this.variant === "brimstone"
          ? bounced || this.age >= 0.04
          : bounced || this.age >= 0.24;

    if (!this.detonated && shouldDetonate) {
      this.detonated = true;
      this.ringTimer = 0.42;
      if (this.variant === "eclipse") {
        this.vx = 0;
        this.vy = 0;
      }
      onDetonate?.(this);
    }
  }
}

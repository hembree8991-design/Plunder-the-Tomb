import { TILE } from "../world/Constants.js";

let _nextScarabId = 1;

export class Scarab {
  constructor(x, y, roomId = null) {
    this.id = _nextScarabId++;
    this.x = x;
    this.y = y; // center-bottom
    this.w = 30;
    this.h = 20;
    this.vx = Math.random() < 0.5 ? 72 : -72;
    this.vy = 0;
    this.facing = this.vx >= 0 ? 1 : -1;

    this.hp = 2;
    this.maxHp = 2;
    this.roomId = roomId;

    this.onGround = false;
    this.stunTimer = 0;
    this.hurtFlash = 0;
    this.fallStartY = y;
    this.animTimer = Math.random() * 10;
    this.animState = "walk";
    this.animTime = Math.random() * 2;
    this.chasing = false;
    this.attackAnimTimer = 0;
    this.dead = false;
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.vx *= 0.2;
  }

  takeDamage(amount, knockX, knockY) {
    if (this.dead) return false;
    this.hp -= amount;
    this.hurtFlash = 0.16;
    this.vx = knockX;
    this.vy = knockY;
    this.onGround = false;
    if (this.hp <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  update(dt, tileMap, player, onFallDamage) {
    if (this.dead) return;
    this.animTimer += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.chasing = false;
      this.vx *= Math.max(0, 1 - dt * 8);
    } else if (this.onGround) {
      const dx = player.x - this.x;
      const dy = Math.abs(player.y - this.y);
      const chasing = Math.abs(dx) < 230 && dy < 72;
      this.chasing = chasing;
      const speed = chasing ? 132 : 76;

      if (chasing && Math.abs(dx) > 10) {
        this.facing = dx >= 0 ? 1 : -1;
      }
      this.vx = this.facing * speed;

      // Turn around before walking off ledges when patrolling (unless knocked off)
      const aheadX = this.x + this.facing * (this.w * 0.5 + 6);
      const footTy = Math.floor((this.y + 4) / TILE);
      const aheadTx = Math.floor(aheadX / TILE);
      const hasFloorAhead =
        tileMap.isSolid(aheadTx, footTy) || tileMap.isPlatform(aheadTx, footTy);
      if (!hasFloorAhead && !chasing) {
        this.facing *= -1;
        this.vx = this.facing * speed;
      }
    }

    // Gravity
    this.vy = Math.min(760, this.vy + 1300 * dt);

    // Horizontal collision
    const halfW = this.w * 0.5;
    this.x += this.vx * dt;
    const tyTop = Math.floor((this.y - this.h + 2) / TILE);
    const tyBot = Math.floor((this.y - 2) / TILE);

    if (this.vx > 0) {
      const tx = Math.floor((this.x + halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          this.x = tx * TILE - halfW - 0.01;
          this.facing = -1;
          this.vx = this.stunTimer > 0 ? 0 : -Math.abs(this.vx);
          break;
        }
      }
    } else if (this.vx < 0) {
      const tx = Math.floor((this.x - halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          this.x = (tx + 1) * TILE + halfW + 0.01;
          this.facing = 1;
          this.vx = this.stunTimer > 0 ? 0 : Math.abs(this.vx);
          break;
        }
      }
    }

    // Vertical collision & fall damage tracking
    const wasOnGround = this.onGround;
    const prevY = this.y;
    this.y += this.vy * dt;
    this.onGround = false;

    const txLeft = Math.floor((this.x - halfW + 2) / TILE);
    const txRight = Math.floor((this.x + halfW - 2) / TILE);

    if (this.vy >= 0) {
      const ty = Math.floor((this.y - 0.5) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        const hitSolid = tileMap.isSolid(tx, ty);
        const hitPlatform =
          tileMap.isPlatform(tx, ty) && prevY <= ty * TILE + 7;
        if (hitSolid || hitPlatform) {
          this.y = ty * TILE;
          this.vy = 0;
          this.onGround = true;

          if (!wasOnGround) {
            const fallDist = this.y - this.fallStartY;
            if (fallDist > TILE * 4.5) {
              const dmg = fallDist > TILE * 8 ? 2 : 1;
              this.hp -= dmg;
              this.hurtFlash = 0.2;
              onFallDamage?.(this, dmg);
              if (this.hp <= 0) {
                this.dead = true;
              }
            }
          }
          break;
        }
      }
    } else {
      const ty = Math.floor((this.y - this.h + 0.5) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        if (tileMap.isSolid(tx, ty)) {
          this.y = (ty + 1) * TILE + this.h;
          this.vy = 0;
          break;
        }
      }
    }

    if (this.onGround) {
      this.fallStartY = this.y;
    } else if (wasOnGround) {
      this.fallStartY = prevY;
    }

    // Safety bounds check
    if (this.y > tileMap.height * TILE + 120) {
      this.dead = true;
    }

    const nextAnimState =
      this.stunTimer > 0
        ? "stun"
        : this.attackAnimTimer > 0
          ? "attack"
          : this.chasing
            ? "chase"
            : "walk";
    if (nextAnimState !== this.animState) {
      this.animState = nextAnimState;
      this.animTime = 0;
    } else {
      this.animTime += dt;
    }
  }
}

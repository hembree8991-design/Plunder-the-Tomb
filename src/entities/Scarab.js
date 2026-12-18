import { TILE } from "../world/Constants.js";

export const ENEMY_DEFS = {
  scarab: {
    sheet: "scarab",
    w: 30,
    h: 20,
    drawH: 34,
    hp: 2,
    patrolSpeed: 76,
    chaseSpeed: 132,
    detectX: 230,
    detectY: 72,
    damage: 1,
    knockX: 240,
    knockY: -240,
    knockResist: 1.0,
    attackRange: 0,
    attackDuration: 0.36,
    attackHitAt: 0,
    attackCooldown: 0.8,
    ranged: false,
    deathDuration: 0,
  },
  mummy: {
    sheet: "mummy",
    w: 28,
    h: 48,
    drawH: 64,
    hp: 4,
    patrolSpeed: 48,
    chaseSpeed: 88,
    detectX: 260,
    detectY: 96,
    damage: 1,
    knockX: 280,
    knockY: -260,
    knockResist: 0.7,
    attackRange: 48,
    attackDuration: 1.1,
    attackHitAt: 0.34,
    attackCooldown: 1.25,
    ranged: false,
    deathDuration: 1.4,
  },
  anubis: {
    sheet: "anubis",
    w: 30,
    h: 52,
    drawH: 72,
    hp: 5,
    patrolSpeed: 72,
    chaseSpeed: 148,
    detectX: 300,
    detectY: 112,
    damage: 2,
    knockX: 330,
    knockY: -290,
    knockResist: 0.75,
    attackRange: 56,
    attackDuration: 0.95,
    attackHitAt: 0.25,
    attackCooldown: 1.0,
    ranged: false,
    deathDuration: 1.3,
  },
  elite_anubis: {
    sheet: "anubis",
    elite: true,
    w: 36,
    h: 62,
    drawH: 88,
    hp: 20, // 4 full point-blank base shotgun blasts (5 pellets × 1 dmg)
    patrolSpeed: 84,
    chaseSpeed: 172,
    detectX: 380,
    detectY: 140,
    damage: 2,
    knockX: 370,
    knockY: -310,
    knockResist: 0.45,
    attackRange: 66,
    attackDuration: 0.88,
    attackHitAt: 0.24,
    attackCooldown: 0.85,
    ranged: false,
    deathDuration: 1.4,
  },
  scorpion: {
    sheet: "scorpion",
    w: 34,
    h: 24,
    drawH: 40,
    hp: 3,
    patrolSpeed: 64,
    chaseSpeed: 96,
    detectX: 320,
    detectY: 100,
    preferredMinX: 130,
    damage: 1,
    knockX: 220,
    knockY: -220,
    knockResist: 0.95,
    attackRange: 300,
    attackDuration: 0.55,
    fireAt: 0.26,
    attackCooldown: 2.1,
    ranged: true,
    projectileSpeed: 290,
    deathDuration: 0.65,
  },
  croc: {
    sheet: "croc",
    w: 38,
    h: 20,
    drawH: 30,
    hp: 3,
    patrolSpeed: 80,
    chaseSpeed: 150,
    detectX: 250,
    detectY: 82,
    damage: 1,
    knockX: 260,
    knockY: -250,
    knockResist: 0.85,
    attackRange: 44,
    attackDuration: 0.45,
    attackHitAt: 0.16,
    attackCooldown: 0.9,
    ranged: false,
    deathDuration: 0.55,
  },
  damp_mummy: {
    sheet: "damp_mummy",
    w: 28,
    h: 48,
    drawH: 64,
    hp: 5,
    patrolSpeed: 46,
    chaseSpeed: 84,
    detectX: 265,
    detectY: 96,
    damage: 1,
    knockX: 280,
    knockY: -260,
    knockResist: 0.7,
    attackRange: 50,
    attackDuration: 0.55,
    attackHitAt: 0.25,
    attackCooldown: 1.2,
    ranged: false,
    deathDuration: 0.6,
    inflictsDamp: true,
  },
  spearcroc: {
    sheet: "spearcroc",
    w: 32,
    h: 52,
    drawH: 74,
    hp: 6,
    patrolSpeed: 74,
    chaseSpeed: 154,
    detectX: 310,
    detectY: 112,
    damage: 2,
    knockX: 340,
    knockY: -290,
    knockResist: 0.72,
    attackRange: 64,
    attackDuration: 0.5,
    attackHitAt: 0.2,
    attackCooldown: 0.95,
    ranged: false,
    deathDuration: 0.6,
  },
  elite_spearcroc: {
    sheet: "spearcroc",
    elite: true,
    w: 38,
    h: 64,
    drawH: 92,
    hp: 22,
    patrolSpeed: 84,
    chaseSpeed: 174,
    detectX: 380,
    detectY: 140,
    damage: 2,
    knockX: 380,
    knockY: -310,
    knockResist: 0.45,
    attackRange: 74,
    attackDuration: 0.55,
    attackHitAt: 0.22,
    attackCooldown: 0.85,
    ranged: false,
    deathDuration: 0.7,
  },
  snake: {
    sheet: "snake",
    w: 32,
    h: 28,
    drawH: 40,
    hp: 3,
    patrolSpeed: 68,
    chaseSpeed: 102,
    detectX: 330,
    detectY: 100,
    preferredMinX: 130,
    damage: 1,
    knockX: 220,
    knockY: -220,
    knockResist: 0.95,
    attackRange: 310,
    attackDuration: 0.5,
    fireAt: 0.22,
    attackCooldown: 1.95,
    ranged: true,
    projectileSpeed: 310,
    projectileKind: "snake_venom",
    deathDuration: 0.55,
  },
  toad: {
    sheet: "toad",
    w: 30,
    h: 26,
    drawH: 38,
    hp: 4,
    patrolSpeed: 72,
    chaseSpeed: 118,
    detectX: 280,
    detectY: 96,
    damage: 1,
    knockX: 250,
    knockY: -250,
    knockResist: 0.85,
    attackRange: 108,
    attackDuration: 0.42,
    attackHitAt: 0.2,
    attackCooldown: 1.5,
    ranged: false,
    hops: true,
    hopCooldown: 0.9,
    hopVy: -360,
    deathDuration: 0.55,
    inflictsDamp: true,
  },
};

let _nextScarabId = 1;

export class Scarab {
  constructor(x, y, roomId = null, kind = "scarab") {
    this.id = _nextScarabId++;
    this.kind = kind;
    const def = ENEMY_DEFS[kind] || ENEMY_DEFS.scarab;
    this.def = def;
    this.isElite = Boolean(def.elite);
    this.sheet = def.sheet;
    this.x = x;
    this.y = y; // center-bottom
    this.w = def.w;
    this.h = def.h;
    this.drawH = def.drawH;
    this.facing = Math.random() < 0.5 ? 1 : -1;
    this.vx = this.facing * def.patrolSpeed;
    this.vy = 0;

    this.hp = def.hp;
    this.maxHp = def.hp;
    this.damage = def.damage;
    this.knockResist = def.knockResist;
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
    this.attackCooldownTimer = 0;
    this.attackTriggered = false;
    this.dying = false;
    this.deathTimer = 0;
    this.dead = false;
    this.bowlingTimer = 0;
    this.burnCooldown = 0;
    this._shrapnelCooldown = 0;
    this.hopTimer = 0.4 + Math.random() * 0.6;
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  get alive() {
    return !this.dead && !this.dying;
  }

  stun(duration) {
    if (!this.alive) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.vx *= 0.2;
  }

  _beginDeath() {
    if (this.def.deathDuration > 0) {
      this.dying = true;
      this.deathTimer = this.def.deathDuration;
      this.animState = "death";
      this.animTime = 0;
      this.vx *= 0.25;
      this.stunTimer = 0;
      this.attackAnimTimer = 0;
    } else {
      this.dead = true;
    }
  }

  takeDamage(amount, knockX, knockY) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hurtFlash = 0.16;
    this.vx = knockX * this.knockResist;
    this.vy = knockY * this.knockResist;
    this.onGround = false;
    if (this.hp <= 0) {
      this._beginDeath();
      return true;
    }
    return false;
  }

  _hasSurfaceAhead(tileMap, dir) {
    const aheadX = this.x + dir * (this.w * 0.5 + 6);
    const footTy = Math.floor((this.y + 4) / TILE);
    const aheadTx = Math.floor(aheadX / TILE);
    return (
      tileMap.isSolid(aheadTx, footTy) || tileMap.isPlatform(aheadTx, footTy)
    );
  }

  update(dt, tileMap, player, onFallDamage, onEnemyEvent, decoy = null) {
    if (this.dead) return;
    this.animTimer += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.bowlingTimer > 0) this.bowlingTimer = Math.max(0, this.bowlingTimer - dt);
    if (this.burnCooldown > 0) this.burnCooldown = Math.max(0, this.burnCooldown - dt);
    if (this._shrapnelCooldown > 0) {
      this._shrapnelCooldown = Math.max(0, this._shrapnelCooldown - dt);
    }

    if (this.dying) {
      this.deathTimer -= dt;
      this.animTime += dt;
      this.vx *= Math.max(0, 1 - dt * 8);
      this.vy = Math.min(760, this.vy + 1300 * dt);
      this.x += this.vx * dt;
      const prevY = this.y;
      this.y += this.vy * dt;
      const halfW = this.w * 0.5;
      const txLeft = Math.floor((this.x - halfW + 2) / TILE);
      const txRight = Math.floor((this.x + halfW - 2) / TILE);
      if (this.vy >= 0) {
        const ty = Math.floor(this.y / TILE);
        for (let tx = txLeft; tx <= txRight; tx++) {
          if (
            tileMap.isSolid(tx, ty) ||
            (tileMap.isPlatform(tx, ty) && prevY <= ty * TILE + 7)
          ) {
            this.y = ty * TILE;
            this.vy = 0;
            this.onGround = true;
            break;
          }
        }
      }
      if (this.deathTimer <= 0) {
        this.dead = true;
      }
      return;
    }

    const def = this.def;
    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt);
    }
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.attackAnimTimer = 0;
      this.attackTriggered = false;
      this.chasing = false;
      this.vx *= Math.max(0, 1 - dt * 8);
    } else if (this.attackAnimTimer > 0) {
      const elapsed = def.attackDuration - this.attackAnimTimer;
      const target =
        decoy &&
        decoy.life > 0 &&
        Math.abs(decoy.x - this.x) < def.detectX * 1.15 &&
        Math.abs(decoy.y - this.y) < def.detectY
          ? decoy
          : player;

      if (!this.attackTriggered) {
        if (def.ranged && elapsed >= def.fireAt) {
          this.attackTriggered = true;
          const sx = this.x + this.facing * 14;
          const sy = this.y - 22;
          const dx = target.cx - sx;
          const dy = target.cy - sy;
          const rawAngle = Math.atan2(dy, dx);
          const baseAngle = this.facing >= 0 ? 0 : Math.PI;
          let rel = rawAngle - baseAngle;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          rel = Math.max(-0.38, Math.min(0.38, rel));
          const aim = baseAngle + rel;
          onEnemyEvent?.({
            type: "spit",
            x: sx,
            y: sy,
            vx: Math.cos(aim) * def.projectileSpeed,
            vy: Math.sin(aim) * def.projectileSpeed,
            projectileKind: def.projectileKind || "venom",
            enemy: this,
          });
        } else if (!def.ranged && def.attackRange > 0 && elapsed >= def.attackHitAt) {
          this.attackTriggered = true;
          if (
            this.kind === "anubis" ||
            this.kind === "croc" ||
            this.kind === "spearcroc" ||
            this.kind === "elite_spearcroc"
          ) {
            this.vx = this.facing * def.chaseSpeed * 0.6;
          }
          onEnemyEvent?.({ type: "melee_strike", enemy: this });
        }
      }
      this.vx *= Math.max(0, 1 - dt * 7);
    } else if (this.onGround) {
      const target =
        decoy &&
        decoy.life > 0 &&
        Math.abs(decoy.x - this.x) < def.detectX * 1.15 &&
        Math.abs(decoy.y - this.y) < def.detectY
          ? decoy
          : player;
      const dx = target.x - this.x;
      const dy = Math.abs(target.y - this.y);
      const absDx = Math.abs(dx);
      const chasing = absDx < def.detectX && dy < def.detectY;
      this.chasing = chasing;

      if (chasing && def.ranged) {
        if (absDx > 8) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "attack";
          this.animTime = 0;
        } else if (absDx < (def.preferredMinX || 0)) {
          const backDir = -this.facing;
          this.vx = this._hasSurfaceAhead(tileMap, backDir)
            ? backDir * def.patrolSpeed * 0.75
            : 0;
        } else if (absDx > def.attackRange * 0.8) {
          this.vx = this.facing * def.chaseSpeed;
        } else {
          this.vx = 0;
        }
      } else if (chasing && def.attackRange > 0) {
        if (absDx > 8) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "attack";
          this.animTime = 0;
        } else {
          this.vx = this.facing * def.chaseSpeed;
        }
      } else {
        const speed = chasing ? def.chaseSpeed : def.patrolSpeed;
        if (chasing && absDx > 10) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        this.vx = this.facing * speed;

        // Turn around before walking off ledges when patrolling (unless knocked off)
        if (!chasing && !this._hasSurfaceAhead(tileMap, this.facing)) {
          this.facing *= -1;
          this.vx = this.facing * speed;
        }
      }

      if (def.hops && this.onGround && Math.abs(this.vx) > 20 && this.attackAnimTimer <= 0) {
        this.hopTimer -= dt;
        if (this.hopTimer <= 0 && (chasing || this._hasSurfaceAhead(tileMap, this.facing))) {
          this.hopTimer = def.hopCooldown || 0.9;
          this.vy = def.hopVy || -360;
          this.onGround = false;
        }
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
          if (Math.abs(this.vx) > 180) {
            onEnemyEvent?.({ type: "wall_slam", enemy: this });
          }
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
          if (Math.abs(this.vx) > 180) {
            onEnemyEvent?.({ type: "wall_slam", enemy: this });
          }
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
      const ty = Math.floor(this.y / TILE);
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
              if (this.hp <= 0) {
                this._beginDeath();
              }
              onFallDamage?.(this, dmg);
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
          : Math.abs(this.vx) < 8 && (this.kind === "anubis" || this.kind === "mummy")
            ? "idle"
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

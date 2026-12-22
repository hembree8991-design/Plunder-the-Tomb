import { TILE } from "../world/Constants.js";

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y; // center-bottom
    this.w = 24;
    this.h = 42;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1 right, -1 left

    this.hp = 5;
    this.maxHp = 5;
    this.invulnTimer = 0;
    this.onGround = false;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpsLeft = 0;
    this.dropThroughTimer = 0;

    this.rollTimer = 0;
    this.rollCooldownTimer = 0;
    this.rollsLeft = 1;

    this.swingTimer = 0;
    this.swingCooldownTimer = 0;
    this.swingAngle = 0;
    this.swingHitIds = new Set();

    this.maxShells = 2;
    this.shells = 2;
    this.shootTimer = 0;
    this.shotgunHoldTimer = 0;
    this.shotgunClip = "shoot";
    this.shotgunAnimTime = 0;
    this.shootCooldownTimer = 0;
    this.reloadTimer = 0;
    this.reloadDuration = 0.85;
    this.aimAngle = 0;
    this.aimTarget = null;

    // Main weapon only: exactly one owned weapon is carried into a dive
    // (selected on the surface; no switching inside the tomb). Pistol and
    // scepter must be purchased first — they stay in the chest until then.
    this.weapons = ["shotgun"];
    this.weapon = "shotgun";
    this.pistolFireInterval = 0.14;
    this.maxPistolAmmo = 6; // 6-round chamber
    this.pistolAmmo = 6;
    this.pistolReloadDuration = 1.05;
    this.pistolReloadTimer = 0;
    // Batch-2: Slipstream Harness wind-shield & Pendulum-Pin shot clock.
    this.slipstreamTimer = 0;
    this._shotClock = 0;
    this._pinBonusRounds = 0;
    this.scepterCooldownDuration = 0.85;
    this.scepterCooldownTimer = 0;

    // Hitting the momentum cap ignites a one-shot rainbow burst & +10% speed
    this.maxSpeedActive = false;
    this.maxSpeedAnimTimer = 0;

    this.grappleZip = null; // { anchorX, anchorY, timer }

    this.walkCycle = 0;
    this.lanternSway = 0;
    this.animTime = 0;
    this.animState = "idle";
    this.throwTimer = 0;
    this.dead = false;

    this.plunging = false;
    this.plungeHoldTimer = 0;
    this.plungeHopTimer = 0;
    this.skimCharge = 0;
    this.sliding = false;
    this.sprintBurstTimer = 0;
    this.sandFormTimer = 0;
    this.onSunTrail = false;
    this.airFallTimer = 0;
    this.standStillTimer = 0;
    this.rollHitIds = new Set();

    this.dampStacks = 0;
    this.dampTimer = 0;
    this.dampDuration = 5.5;
    this.dampHitCooldown = 0;
    this.submerged = false;

    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDuration = 3.0;
    this.burnTickInterval = 1.0;

    this.momentumPct = 0;
    this.momentumPulseTimer = 0;
    this.momentumBreakTimer = 0;
    this.momentumTrail = [];
    this._momentumTrailTimer = 0;

    // Batch-1 relic state (see systems/RelicHooks.js)
    this.fanHammerFastShots = 0;
    this.pistolShotCounter = 0;
    this.overclockStacks = 0;
    this.runnerTimer = 0;
    this.runnerStacks = 0;
    this.beaconSprintTimer = 0;
    this.castFallSlowTimer = 0;
    this.wallKickCharges = 0;
    this.wallKickDir = 0;
    this.swingParryTimer = 0;
    this.featherRoomKey = null;
    this._rollKickPending = false;
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  get left() {
    return this.x - this.w * 0.5;
  }

  get right() {
    return this.x + this.w * 0.5;
  }

  get top() {
    return this.sliding ? this.y - 20 : this.y - this.h;
  }

  get bottom() {
    return this.y;
  }

  resetForMode(x, y, maxHp = 5, selectedWeapon = "shotgun", ownedWeapons = ["shotgun"]) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.invulnTimer = 0.6;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpsLeft = 0;
    this.dropThroughTimer = 0;
    this.rollTimer = 0;
    this.rollCooldownTimer = 0;
    this.rollsLeft = 1;
    this.swingTimer = 0;
    this.swingCooldownTimer = 0;
    this.shells = this.maxShells;
    this.shootTimer = 0;
    this.shotgunHoldTimer = 0;
    this.shotgunClip = "shoot";
    this.shotgunAnimTime = 0;
    this.shootCooldownTimer = 0;
    this.reloadTimer = 0;
    this.weapons = Array.isArray(ownedWeapons) && ownedWeapons.length > 0 ? [...ownedWeapons] : ["shotgun"];
    this.weapon = this.weapons.includes(selectedWeapon) ? selectedWeapon : "shotgun";
    this.pistolAmmo = this.maxPistolAmmo;
    this.pistolReloadTimer = 0;
    this.scepterCooldownTimer = 0;
    this.maxSpeedActive = false;
    this.maxSpeedAnimTimer = 0;
    this.aimAngle = this.facing === 1 ? 0 : Math.PI;
    this.aimTarget = null;
    this.grappleZip = null;
    this.animTime = 0;
    this.animState = "idle";
    this.throwTimer = 0;
    this.dead = false;

    this.plunging = false;
    this.plungeHoldTimer = 0;
    this.plungeHopTimer = 0;
    this.skimCharge = 0;
    this.sliding = false;
    this.sprintBurstTimer = 0;
    this.sandFormTimer = 0;
    this.onSunTrail = false;
    this.airFallTimer = 0;
    this.standStillTimer = 0;
    this.rollHitIds.clear();

    this.dampStacks = 0;
    this.dampTimer = 0;
    this.dampDuration = 5.5;
    this.dampHitCooldown = 0;
    this.submerged = false;

    this.burnTimer = 0;
    this.burnTickTimer = 0;
    this.burnDuration = 3.0;
    this.burnTickInterval = 1.0;

    this.momentumPct = 0;
    this.momentumPulseTimer = 0;
    this.momentumBreakTimer = 0;
    this.momentumTrail = [];
    this._momentumTrailTimer = 0;
    this.fanHammerFastShots = 0;
    this.pistolShotCounter = 0;
    this.overclockStacks = 0;
    this.runnerTimer = 0;
    this.runnerStacks = 0;
    this.beaconSprintTimer = 0;
    this.castFallSlowTimer = 0;
    this.wallKickCharges = 0;
    this.wallKickDir = 0;
    this.swingParryTimer = 0;
    this.featherRoomKey = null;
    this._rollKickPending = false;
  }

  addMomentum(pct, uncapped = false) {
    const added = Math.max(0, Number(pct) || 0);
    if (added <= 0) return { added: 0, total: this.momentumPct };
    const next = this.momentumPct + added;
    this.momentumPct = uncapped ? next : Math.min(0.85, next);
    this.momentumPulseTimer = 0.55;
    // Reaching the momentum cap ignites the max-speed rainbow burst (+10% extra)
    let hitMaxSpeed = false;
    if (!uncapped && next >= 0.85 - 1e-9 && !this.maxSpeedActive) {
      this.maxSpeedActive = true;
      this.maxSpeedAnimTimer = 16 / 22; // one pass of the 16-frame burst clip
      hitMaxSpeed = true;
    }
    return { added, total: this.momentumPct, hitMaxSpeed };
  }

  resetMomentum() {
    const prev = this.momentumPct || 0;
    this.momentumPct = 0;
    this.momentumPulseTimer = 0;
    this.momentumTrail = [];
    this.momentumBreakTimer = prev > 0 ? 0.45 : 0;
    this.maxSpeedActive = false;
    this.maxSpeedAnimTimer = 0;
    return prev;
  }

  applyDamp(stacks = 1, duration = 5.5, maxStacks = 5) {
    this.dampStacks = Math.min(maxStacks, (this.dampStacks || 0) + stacks);
    this.dampDuration = duration;
    this.dampTimer = duration;
  }

  getDampSlowPct() {
    return Math.min(0.6, (this.dampStacks || 0) * 0.12);
  }

  // Censer-mummy burn: refreshes the duration, keeps the tick cadence running.
  applyBurn(duration = 3.0) {
    this.burnDuration = duration;
    this.burnTimer = duration;
    if (!(this.burnTickTimer > 0)) this.burnTickTimer = this.burnTickInterval;
  }

  // Burn ticks bypass hit invulnerability/rolls (they are a status, not a hit)
  // but never knock the player back.
  takeBurnDamage(amount) {
    if (this.dead) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) this.dead = true;
    return true;
  }

  isRolling() {
    return this.rollTimer > 0;
  }

  cycleWeapon() {
    const idx = this.weapons.indexOf(this.weapon);
    this.equipWeapon(this.weapons[(idx + 1) % this.weapons.length]);
  }

  equipWeapon(name) {
    if (!this.weapons.includes(name) || this.weapon === name) return false;
    this.weapon = name;
    // Pop back to the neutral pose so the new weapon's hold anim starts fresh
    this.shootTimer = 0;
    this.shotgunHoldTimer = 0;
    this.shotgunClip = name === "scepter" ? "cast" : "shoot";
    this.shotgunAnimTime = 0;
    return true;
  }

  takeDamage(amount, knockX = 0, knockY = -220, { ignoreRoll = false } = {}) {
    if (
      this.dead ||
      this.invulnTimer > 0 ||
      (!ignoreRoll && this.rollTimer > 0) ||
      this.sandFormTimer > 0
    ) {
      return false;
    }
    if (ignoreRoll && this.rollTimer > 0) {
      this.rollTimer = 0;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 1.05;
    this.grappleZip = null;
    this.vx = knockX;
    this.vy = knockY;
    // Express-Runner Boots: sprint stacks reset when hit.
    this.runnerTimer = 0;
    this.runnerStacks = 0;
    if (this.hp <= 0) {
      this.dead = true;
    }
    return true;
  }

  update(dt, input, stats, world, camera, mode, callbacks) {
    if (this.dead) return;
    this.maxHp = stats.maxHp;
    if (stats.maxShells && stats.maxShells !== this.maxShells) {
      this.maxShells = stats.maxShells;
      this.shells = this.maxShells;
    }
    // Weapon loadout follows ownership/selection: surface changes take
    // effect immediately, and a dive always locks to the selected weapon.
    if (Array.isArray(stats.ownedWeapons) && stats.ownedWeapons.length > 0) {
      this.weapons = [...stats.ownedWeapons];
      if (!this.weapons.includes(this.weapon)) {
        this.weapon = this.weapons.includes(stats.selectedWeapon) ? stats.selectedWeapon : "shotgun";
      }
    }
    if (stats.selectedWeapon && this.weapon !== stats.selectedWeapon) {
      this.equipWeapon(stats.selectedWeapon);
    }
    if (stats.pistolFireInterval) this.pistolFireInterval = stats.pistolFireInterval;
    // Relic lookup + Snap-Draw Holster reload speed. The relic is pistol-bound,
    // so its bonus only applies while the pistol is the equipped weapon.
    const relicFx = (id) => stats.relicFx?.(id) || null;
    const hasRelic = (id) => Boolean(stats.activeRelics?.[id]);
    const snapFx = relicFx("snap_draw_holster");
    const relicReloadMult =
      snapFx && this.weapon === "pistol"
        ? Math.max(0.25, 1 - (snapFx.reloadSpeedPct ?? 0.25))
        : 1;
    this.reloadDuration = 0.85;
    if (stats.pistolReloadDuration) this.pistolReloadDuration = stats.pistolReloadDuration * relicReloadMult;
    if (stats.scepterCooldownDuration) this.scepterCooldownDuration = stats.scepterCooldownDuration;

    if (this.castFallSlowTimer > 0)
      this.castFallSlowTimer = Math.max(0, this.castFallSlowTimer - dt);
    if (this.beaconSprintTimer > 0)
      this.beaconSprintTimer = Math.max(0, this.beaconSprintTimer - dt);
    if (this.swingParryTimer > 0)
      this.swingParryTimer = Math.max(0, this.swingParryTimer - dt);

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    const maxRolls = 1 + (stats.extraRolls || 0);
    if (this.rollCooldownTimer > 0)
      this.rollCooldownTimer = Math.max(0, this.rollCooldownTimer - dt);
    if (this.rollCooldownTimer <= 0 && this.rollTimer <= 0) {
      this.rollsLeft = maxRolls;
    } else if (this.rollsLeft > maxRolls) {
      this.rollsLeft = maxRolls;
    }
    if (this.swingCooldownTimer > 0)
      this.swingCooldownTimer = Math.max(0, this.swingCooldownTimer - dt);
    if (this.shootTimer > 0)
      this.shootTimer = Math.max(0, this.shootTimer - dt);
    if (this.shotgunHoldTimer > 0)
      this.shotgunHoldTimer = Math.max(0, this.shotgunHoldTimer - dt);
    if (this.shotgunHoldTimer > 0 || this.reloadTimer > 0 || this.shootTimer > 0) {
      this.shotgunAnimTime += dt;
    }
    if (this.shootCooldownTimer > 0)
      this.shootCooldownTimer = Math.max(0, this.shootCooldownTimer - dt);
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      if (this.reloadTimer <= 0) {
        this.shells = this.maxShells;
        callbacks.onShotgunReloaded?.(this);
      }
    } else if (
      mode === "TOMB" &&
      this.weapon === "shotgun" &&
      this.shells === 0 &&
      this.shootCooldownTimer <= 0
    ) {
      this.reloadTimer = this.reloadDuration;
    }
    if (this.pistolReloadTimer > 0) {
      // Batch-2: Slide-Loader Greaves — reloading while sprinting is 20% faster.
      const feedFx = hasRelic("slide_loader_greaves") ? relicFx("slide_loader_greaves") : null;
      const feedSprinting =
        this.sprintBurstTimer > 0 || Math.abs(this.vx) >= (stats.moveSpeed || 220) * 0.9;
      const feedMult = feedFx && feedSprinting ? 1 + (feedFx.sprintReloadSpeedPct ?? 0.2) : 1;
      this.pistolReloadTimer = Math.max(0, this.pistolReloadTimer - dt * feedMult);
      if (this.pistolReloadTimer <= 0) {
        // Batch-2: Pendulum-Pin Slide perfect-window bonus rounds (set at reload start).
        this.pistolAmmo = this.maxPistolAmmo + (this._pinBonusRounds || 0);
        this._pinBonusRounds = 0;
        callbacks.onPistolReloaded?.(this);
      }
    } else if (
      mode === "TOMB" &&
      this.weapon === "pistol" &&
      this.pistolAmmo === 0 &&
      this.shootCooldownTimer <= 0
    ) {
      this.pistolReloadTimer = this.pistolReloadDuration;
      // Batch-2: Pendulum-Pin Slide — reloads begun within the perfect window
      // after the last shot load 2 bonus rounds on top of the magazine.
      const pinFx = hasRelic("pendulum_pin_slide") ? relicFx("pendulum_pin_slide") : null;
      this._pinBonusRounds =
        pinFx && (this._shotClock || 99) <= (pinFx.perfectWindow ?? 0.3)
          ? (pinFx.perfectReloadBonusRounds ?? 2)
          : 0;
      callbacks.onPistolReloadStart?.(this);
    }
    if (this.scepterCooldownTimer > 0)
      this.scepterCooldownTimer = Math.max(0, this.scepterCooldownTimer - dt);
    if (this.maxSpeedAnimTimer > 0)
      this.maxSpeedAnimTimer = Math.max(0, this.maxSpeedAnimTimer - dt);
    if (this.throwTimer > 0)
      this.throwTimer = Math.max(0, this.throwTimer - dt);
    if (this.dropThroughTimer > 0)
      this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
    // Batch-2: Pendulum-Pin Slide perfect-window clock ticks every frame.
    this._shotClock = (this._shotClock || 0) + dt;
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0)
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.plungeHopTimer > 0)
      this.plungeHopTimer = Math.max(0, this.plungeHopTimer - dt);
    if (this.sprintBurstTimer > 0)
      this.sprintBurstTimer = Math.max(0, this.sprintBurstTimer - dt);
    if (this.momentumPulseTimer > 0)
      this.momentumPulseTimer = Math.max(0, this.momentumPulseTimer - dt);
    if (this.momentumBreakTimer > 0)
      this.momentumBreakTimer = Math.max(0, this.momentumBreakTimer - dt);
    if (this.momentumTrail.length > 0) {
      for (let i = this.momentumTrail.length - 1; i >= 0; i--) {
        this.momentumTrail[i].life -= dt;
        if (this.momentumTrail[i].life <= 0) {
          this.momentumTrail.splice(i, 1);
        }
      }
    }
    if (this.momentumPct >= 0.06 && Math.abs(this.vx) > 90) {
      this._momentumTrailTimer -= dt;
      if (this._momentumTrailTimer <= 0) {
        this._momentumTrailTimer = 0.035;
        this.momentumTrail.push({
          x: this.x,
          y: this.y,
          facing: this.facing,
          life: 0.22,
          maxLife: 0.22,
        });
        if (this.momentumTrail.length > 6) this.momentumTrail.shift();
      }
    }
    if (this.sandFormTimer > 0)
      this.sandFormTimer = Math.max(0, this.sandFormTimer - dt);
    if (this.dampHitCooldown > 0)
      this.dampHitCooldown = Math.max(0, this.dampHitCooldown - dt);
    if (this.dampTimer > 0) {
      this.dampTimer = Math.max(0, this.dampTimer - dt);
      if (this.dampTimer <= 0) {
        this.dampStacks = 0;
      }
    }

    // Express-Runner Boots: +10% move speed per 5s of continuous movement, max 3 stacks.
    const expressFx = relicFx("express_runner_boots");
    if (expressFx) {
      if (this.onGround && Math.abs(this.vx) > 60) this.runnerTimer += dt;
      const maxS = expressFx.maxStacks ?? 3;
      const interval = expressFx.stackInterval ?? 5;
      this.runnerStacks = Math.max(0, Math.min(maxS, Math.floor(this.runnerTimer / interval)));
    } else {
      this.runnerTimer = 0;
      this.runnerStacks = 0;
    }
    const runnerMult = 1 + this.runnerStacks * (expressFx?.stackedMoveSpeedPct ?? 0.1);
    const beaconFx = relicFx("beacon_sprint_flare");
    const beaconMult =
      beaconFx && this.beaconSprintTimer > 0 ? 1 + (beaconFx.litSprintSpeedPct ?? 0.15) : 1;
    const skimmerFx = relicFx("flood_skimmer_soles");

    // Batch-2: Slipstream Harness — sprinting raises a wind-shield that lingers
    // `slipstreamDuration` seconds after you stop sprinting.
    const slipstreamFx = relicFx("slipstream_harness");
    if (slipstreamFx) {
      const sprinting =
        this.sprintBurstTimer > 0 ||
        Math.abs(this.vx) >= (stats.moveSpeed || 220) * 0.9;
      this.slipstreamTimer = sprinting
        ? (slipstreamFx.slipstreamDuration ?? 1.5)
        : Math.max(0, (this.slipstreamTimer || 0) - dt);
    } else {
      this.slipstreamTimer = 0;
    }

    const dampMult = 1 - this.getDampSlowPct();
    const waterMoveMult = this.submerged
      ? 0.62 * (skimmerFx ? 1 + (skimmerFx.waterSpeedPct ?? 0.18) : 1)
      : 1;
    const waterJumpMult = this.submerged ? 0.80 : 1;
    const waterGravityMult = this.submerged ? 0.85 : 1;

    // Vault-Strider Greaves: +12% jump height (v^2 scale => sqrt multiplier).
    const vaultFx = relicFx("vault_strider_greaves");
    const jumpVel =
      (stats.jumpVelocity || -520) *
      (vaultFx ? Math.sqrt(1 + (vaultFx.jumpHeightPct ?? 0.12)) : 1);

    const effectiveMoveSpeed =
      stats.moveSpeed *
      (1 + (this.momentumPct || 0) + (this.maxSpeedActive ? 0.1 : 0)) *
      (this.sprintBurstTimer > 0 ? 1.4 : 1) *
      (this.onSunTrail ? 1.3 : 1) *
      (this.slipstreamTimer > 0
        ? 1 + (relicFx("slipstream_harness")?.slipstreamSpeedPct ?? 0.15)
        : 1) *
      runnerMult *
      beaconMult *
      dampMult *
      waterMoveMult;

    // D-pad weapon tap (surface only): Game passes blockMoveDir = -1/1 while a
    // D-Pad Left/Right tap is being measured so the tap doesn't nudge the player.
    const blockDir = callbacks?.blockMoveDir || 0;
    const moveLeft =
      blockDir !== -1 &&
      (input.anyDown(["KeyA", "ArrowLeft"]) || Boolean(input.gpDown?.("left")));
    const moveRight =
      blockDir !== 1 &&
      (input.anyDown(["KeyD", "ArrowRight"]) || Boolean(input.gpDown?.("right")));
    const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    const holdingDown =
      input.anyDown(["KeyS", "ArrowDown"]) || Boolean(input.gpDown?.("down"));
    const holdingUp =
      input.anyDown(["KeyW", "ArrowUp"]) || Boolean(input.gpDown?.("up"));
    const jumpPressed =
      input.anyJustPressed(["Space", "KeyW", "ArrowUp"]) ||
      Boolean(input.gpJustPressed?.("jump"));
    // Batch-2: Vent-Rider Soles glide check (jump held while falling).
    const jumpDown =
      input.anyDown(["Space", "KeyW", "ArrowUp"]) || Boolean(input.gpDown?.("jump"));
    const jumpReleased =
      input.anyJustReleased(["Space", "KeyW", "ArrowUp"]) ||
      Boolean(input.gpJustReleased?.("jump"));

    if (moveDir !== 0 && this.rollTimer <= 0 && !this.grappleZip) {
      this.facing = moveDir;
    }

    // Dodge-roll
    if (
      (input.anyJustPressed(["ShiftLeft", "ShiftRight", "KeyK"]) ||
        Boolean(input.gpJustPressed?.("roll"))) &&
      this.rollTimer <= 0 &&
      this.rollsLeft > 0
    ) {
      this.grappleZip = null;
      this.shotgunHoldTimer = 0;
      this.shootTimer = 0;
      this.plunging = false;
      this.rollHitIds.clear();
      this.rollTimer = stats.rollDuration;
      this.rollCooldownTimer = stats.rollCooldown;
      this.rollsLeft -= 1;
      this._rollKickPending = true;
      const rollDir = moveDir !== 0 ? moveDir : this.facing;
      this.facing = rollDir;
      const rollSlowMult =
        (1 - this.getDampSlowPct() * 0.5) * (this.submerged ? 0.72 : 1);
      this.vx = rollDir * stats.rollSpeed * rollSlowMult;
      if (this.plungeHopTimer > 0) {
        this.vy = stats.jumpVelocity * 0.65 * waterJumpMult;
        this.plungeHopTimer = 0;
      } else if (this.vy > 0) {
        this.vy *= 0.3;
      }
      callbacks.onRoll?.(this);
    }

    // Jump buffering & drop-through one-way platform
    if (jumpPressed) {
      if (this.plungeHopTimer > 0) {
        this.vy = stats.jumpVelocity * 0.9 * waterJumpMult;
        this.vx = this.facing * 420;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.plungeHopTimer = 0;
        callbacks.onJump?.(this, true);
      } else if (this.wallKickCharges > 0 && !this.onGround && mode === "TOMB") {
        // Wall-Kick Claws: one wall-kick jump off vertical surfaces per latch.
        this.wallKickCharges -= 1;
        this.vx = (this.wallKickDir || -this.facing) * 430;
        this.vy = jumpVel * 0.95;
        this.facing = this.wallKickDir || this.facing;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        // End any active grapple zip HERE: the zip-release branch below runs on
        // the same frame and would otherwise overwrite the kick's launch velocity.
        if (this.grappleZip) {
          const endedZip = this.grappleZip;
          this.grappleZip = null;
          callbacks.onGrappleRelease?.(this, endedZip, true);
        }
        callbacks.onWallKick?.(this);
        callbacks.onJump?.(this, true);
      } else if (holdingDown && this.onGround && mode === "TOMB") {
        this.dropThroughTimer = 0.22;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.y += 4;
      } else {
        this.jumpBufferTimer = 0.13;
      }
    }

    // Active grapple zip
    if (this.grappleZip) {
      this.grappleZip.timer -= dt;
      const dx = this.grappleZip.anchorX - this.cx;
      const dy = this.grappleZip.anchorY - this.cy;
      const dist = Math.hypot(dx, dy);

      if (jumpPressed) {
        const endedZip = this.grappleZip;
        this.grappleZip = null;
        this.vy = stats.jumpVelocity * 0.82;
        this.airJumpsLeft = stats.extraJumps;
        callbacks.onJump?.(this, false);
        callbacks.onGrappleRelease?.(this, endedZip, true);
      } else if (dist < 28 || this.grappleZip.timer <= 0) {
        const endedZip = this.grappleZip;
        this.grappleZip = null;
        this.vx *= 0.55;
        this.vy = endedZip.diveKick ? Math.max(this.vy, 520) : Math.min(this.vy, -120);
        callbacks.onGrappleRelease?.(this, endedZip, false);
      } else {
        // Batch-2: Chain-Zip Reel — the swing (dive-kick) zip reels in 25%
        // faster on top of the aggregated +50% base reel speed.
        const reelFx = hasRelic("chain_zip_reel") ? relicFx("chain_zip_reel") : null;
        const diveMult = this.grappleZip.diveKick
          ? 1.25 * (1 + (reelFx?.swingPullInPct ?? 0.25))
          : 1;
        const zipSpeed = stats.grappleSpeed * diveMult;
        this.vx = (dx / dist) * zipSpeed;
        this.vy = (dy / dist) * zipSpeed;
      }
    } else if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      this.sliding = false;
      this.vy = Math.min(stats.maxFallSpeed, this.vy + stats.gravity * dt);
    } else {
      // Standard horizontal motion
      // Batch-2: Vent-Rider Soles — wind-glider fins sharpen air control.
      const ventAccelFx = hasRelic("vent_rider_soles") ? relicFx("vent_rider_soles") : null;
      const accel = this.onGround
        ? 2400
        : Math.round(1550 * (1 + (ventAccelFx?.airControlPct ?? 0.4)));
      const decel = this.onGround ? 2600 : 900;
      const targetVx = moveDir * effectiveMoveSpeed;

      if (moveDir !== 0) {
        if (this.vx < targetVx) {
          this.vx = Math.min(targetVx, this.vx + accel * dt);
        } else if (this.vx > targetVx) {
          this.vx = Math.max(targetVx, this.vx - accel * dt);
        }
      } else {
        if (this.vx > 0) {
          this.vx = Math.max(0, this.vx - decel * dt);
        } else if (this.vx < 0) {
          this.vx = Math.min(0, this.vx + decel * dt);
        }
      }

      // Jump execution (ground / coyote OR extra mid-air boost)
      if (this.jumpBufferTimer > 0) {
        if (this.coyoteTimer > 0) {
          this.vy = jumpVel * waterJumpMult;
          this.onGround = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          callbacks.onJump?.(this, false);
        } else if (this.airJumpsLeft > 0) {
          this.vy = jumpVel * 0.94 * waterJumpMult;
          this.airJumpsLeft -= 1;
          this.jumpBufferTimer = 0;
          callbacks.onJump?.(this, true);
        }
      }

      // Variable jump height on early key release
      if (jumpReleased && this.vy < -180) {
        this.vy *= 0.54;
      }

      // Gravity
      let fallCap = this.plunging
        ? stats.maxFallSpeed * 1.45
        : stats.maxFallSpeed * (this.submerged ? 0.72 : 1);
      let effGravity = this.plunging ? stats.gravity : stats.gravity * waterGravityMult;
      // Feather-Weave Vest (-35%) & Shaft-Brake Grapple (-30%): slower falls.
      if (hasRelic("feather_weave_vest")) {
        fallCap *= 1 - (relicFx("feather_weave_vest").fallSpeedReductionPct ?? 0.35);
      }
      if (hasRelic("shaft_brake_grapple")) {
        // No player fall damage exists, so `fallDamageImmune` is inert; the
        // swing brake instead manifests as a slower drop cap.
        const shaftFx = relicFx("shaft_brake_grapple");
        fallCap *= 1 - (shaftFx.swingBrakePct ?? 0.3);
        void shaftFx.fallDamageImmune;
      }
      // Batch-2: Vent-Rider Soles — holding jump while falling glides (25% slower fall).
      if (ventAccelFx && !this.onGround && this.vy > 0 && jumpDown) {
        fallCap *= 1 - (ventAccelFx.glideFallSlowPct ?? 0.25);
      }
      // Phase-Step Focus: casting airborne slows the fall during wind-up.
      if (this.castFallSlowTimer > 0) {
        const slow = relicFx("phase_step_focus")?.castFallSlowPct ?? 0.6;
        fallCap *= 1 - slow;
        effGravity *= 1 - slow;
      }
      this.vy = Math.min(fallCap, this.vy + effGravity * dt);
    }

    // Main-weapon selection happens on the SURFACE only (V cycles owned
    // weapons, 1/2/3 select directly). Inside a dive the weapon is locked
    // to whatever was selected before entering — no switching in the tomb.
    if (mode === "SURFACE") {
      let nextWeapon = null;
      if (input.justPressed("KeyV")) {
        nextWeapon = this.weapons[(this.weapons.indexOf(this.weapon) + 1) % this.weapons.length];
      } else if (input.justPressed("Digit1")) {
        nextWeapon = "shotgun";
      } else if (input.justPressed("Digit2")) {
        nextWeapon = "pistol";
      } else if (input.justPressed("Digit3")) {
        nextWeapon = "scepter";
      }
      if (nextWeapon && this.weapons.includes(nextWeapon) && this.equipWeapon(nextWeapon)) {
        callbacks.onSelectMainWeapon?.(this, nextWeapon);
      }
    }

    // Combat & tools in TOMB mode
    if (mode === "TOMB") {
      const enemies = callbacks.enemies || [];
      this.aimTarget = this._findAutoAimTarget(enemies, world, {
        maxRange: 420,
        maxAngle: 0.78,
      });
      const baseAimAngle = this.facing === 1 ? 0 : Math.PI;
      const targetAimAngle = this.aimTarget
        ? Math.atan2(this.aimTarget.cy - (this.y - 26), this.aimTarget.cx - this.cx)
        : baseAimAngle;

      if (this.shootTimer <= 0.14) {
        this.aimAngle = targetAimAngle;
      }

      const firePressed =
        input.mouseJustPressed(2) ||
        input.justPressed("KeyF") ||
        input.justPressed("KeyC") ||
        Boolean(input.gpJustPressed?.("shoot"));
      const fireHeld =
        input.mouseDown.has(2) ||
        input.anyDown(["KeyF", "KeyC"]) ||
        Boolean(input.gpDown?.("shoot"));

      // Fire Shotgun (Right Click, F, C, or RB) — facing direction + nearest enemy auto-aim
      if (
        this.weapon === "shotgun" &&
        firePressed &&
        this.shootCooldownTimer <= 0 &&
        this.reloadTimer <= 0 &&
        this.shells > 0
      ) {
        const angle = targetAimAngle;
        const alreadyDrawn = this.shotgunHoldTimer > 0;
        this.aimAngle = angle;
        this.shells -= 1;
        this.shotgunClip = alreadyDrawn ? "shoot_fast" : "shoot";
        this.shotgunAnimTime = 0;
        this.shootTimer = alreadyDrawn ? 0.24 : 0.35;
        this.shotgunHoldTimer = 0.65;
        // Batch-2: Hair-Trigger Sawed-Off — twin hair triggers cut the cycle 60%.
        let shotgunCooldown = 0.24;
        const hairTriggerFx = relicFx("hair_trigger_sawed_off");
        if (hairTriggerFx) shotgunCooldown *= 1 - (hairTriggerFx.triggerSpeedPct ?? 0.6);
        this.shootCooldownTimer = shotgunCooldown;
        this.throwTimer = 0;

        const airDashMult = !this.onGround
          ? (relicFx("breech_dash_stock")?.airRecoilDashMult ?? 1)
          : 1;
        if (!this.onGround) {
          this.vx -= Math.cos(angle) * 190 * airDashMult;
          this.vy = Math.max(-760, this.vy - Math.sin(angle) * 170 * airDashMult);
        } else {
          this.vx -= Math.cos(angle) * 140;
        }
        callbacks.onShootShotgun?.(this, angle);
      }

      // Fire Pistol (hold Right Click / F / C / RB) — fast auto-fire, 6-round chamber
      if (
        this.weapon === "pistol" &&
        fireHeld &&
        this.shootCooldownTimer <= 0 &&
        this.pistolReloadTimer <= 0 &&
        this.reloadTimer <= 0 &&
        this.pistolAmmo > 0
      ) {
        const angle = targetAimAngle;
        this.aimAngle = angle;
        this.pistolAmmo -= 1;
        // Batch-2: Pendulum-Pin Slide perfect-window clock resets each shot.
        this._shotClock = 0;
        this.shotgunClip = "shoot";
        this.shotgunAnimTime = 0;
        this.shootTimer = 0.2;
        this.shotgunHoldTimer = 0.6;
        // Relic fire-rate modifiers: Fan-Hammer Spring burst, Overclocked Chamber stacks.
        let intervalMult = 1;
        const fanFx = relicFx("fan_hammer_spring");
        const wasFanFast = this.fanHammerFastShots > 0;
        if (fanFx && wasFanFast) intervalMult *= 1 - (fanFx.fireRatePct ?? 0.25);
        const ocFx = relicFx("overclocked_chamber");
        if (ocFx) {
          const stacks = Math.min(ocFx.maxStacks ?? 6, this.overclockStacks || 0);
          intervalMult *= 1 - stacks * (ocFx.stackedFireRatePct ?? 0.04);
        }
        // Batch-2: Lead-Dust Tip — heavy rounds cycle 10% slower.
        const leadDustFx = relicFx("lead_dust_tip");
        if (leadDustFx) intervalMult *= 1 - (leadDustFx.heavyRoundFireRatePct ?? -0.1);
        if (fanFx) {
          if (wasFanFast) this.fanHammerFastShots -= 1;
          this.pistolShotCounter = (this.pistolShotCounter || 0) + 1;
          const every = fanFx.fanHammerEveryShots ?? 5;
          if (this.pistolShotCounter % every === 0) {
            this.fanHammerFastShots = fanFx.burstShots ?? 3;
          }
        }
        let pistolCooldown = this.pistolFireInterval * Math.max(0.4, intervalMult);
        // Batch-2: Gyro-Stabilized Slide — recoil recovery 35% faster. (Its
        // "move spread" half is inert: pistol shots never spread.)
        const gyroFx = relicFx("gyro_stabilized_slide");
        if (gyroFx) pistolCooldown *= 1 - (gyroFx.recoilRecoveryPct ?? 0.35);
        this.shootCooldownTimer = pistolCooldown;
        this.throwTimer = 0;
        callbacks.onShootPistol?.(this, angle);
      }

      // Cast Scepter wave (Right Click, F, C, or RB) — no ammo, short cooldown
      if (
        this.weapon === "scepter" &&
        firePressed &&
        this.scepterCooldownTimer <= 0 &&
        this.reloadTimer <= 0
      ) {
        const angle = targetAimAngle;
        this.aimAngle = angle;
        this.shotgunClip = "cast";
        this.shotgunAnimTime = 0;
        this.shootTimer = 0.42;
        this.shotgunHoldTimer = 0.7;
        this.scepterCooldownTimer = this.scepterCooldownDuration;
        this.throwTimer = 0;
        callbacks.onShootScepter?.(this, angle);
      }

      // Manual Reload (R or L3) — refills the equipped weapon
      if (input.justPressed("KeyR") || Boolean(input.gpJustPressed?.("reload"))) {
        if (
          this.weapon === "shotgun" &&
          this.shells < this.maxShells &&
          this.reloadTimer <= 0
        ) {
          this.reloadTimer = this.reloadDuration;
        } else if (
          this.weapon === "pistol" &&
          this.pistolAmmo < this.maxPistolAmmo &&
          this.pistolReloadTimer <= 0
        ) {
          this.pistolReloadTimer = this.pistolReloadDuration;
          // Batch-2: Pendulum-Pin Slide perfect-window bonus (manual reload).
          const pinFx = hasRelic("pendulum_pin_slide") ? relicFx("pendulum_pin_slide") : null;
          this._pinBonusRounds =
            pinFx && (this._shotClock || 99) <= (pinFx.perfectWindow ?? 0.3)
              ? (pinFx.perfectReloadBonusRounds ?? 2)
              : 0;
          callbacks.onPistolReloadStart?.(this);
        }
      }

      // Pickaxe swing (Left Click, J, or X/Square) — facing direction + close auto-aim
      if (
        (input.mouseJustPressed(0) ||
          input.justPressed("KeyJ") ||
          Boolean(input.gpJustPressed?.("attack"))) &&
        this.swingTimer <= 0 &&
        this.swingCooldownTimer <= 0
      ) {
        const meleeTarget = this._findAutoAimTarget(enemies, world, {
          maxRange: 140,
          maxAngle: 0.85,
        });
        let angle = baseAimAngle;
        if (meleeTarget) {
          angle = Math.atan2(meleeTarget.cy - this.cy, meleeTarget.cx - this.cx);
        } else if (holdingDown && !this.onGround) {
          angle = Math.PI * 0.5;
        } else if (holdingUp) {
          angle = this.facing === 1 ? -Math.PI * 0.28 : -Math.PI * 0.72;
        }
        this.swingAngle = angle;
        this.shotgunHoldTimer = 0;
        this.shootTimer = 0;
        this.swingTimer = 0.18;
        this.swingCooldownTimer = 0.28;
        this.swingHitIds.clear();
        // Pendulum-Parry Head: timed swing window can deflect incoming projectiles.
        const parryFx = relicFx("pendulum_parry_head");
        this.swingParryTimer = parryFx ? (parryFx.parryWindow ?? 0.25) : 0;
        callbacks.onSwing?.(this, {
          isSprinting:
            Math.abs(this.vx) >= effectiveMoveSpeed * 0.72 ||
            this.sprintBurstTimer > 0,
        });
      }

      // Toss Flare (Q or LB/LT)
      if (
        input.justPressed("KeyQ") ||
        Boolean(input.gpJustPressed?.("flare"))
      ) {
        const aimStick = input.getAimStick?.();
        let dir;
        if (holdingDown) {
          dir = { x: 0, y: 1 };
        } else if (aimStick) {
          dir = { x: aimStick.x, y: aimStick.y };
        } else if (this.aimTarget) {
          const dx = this.aimTarget.cx - this.cx;
          const dy = this.aimTarget.cy - (this.y - 26);
          const len = Math.hypot(dx, dy) || 1;
          const lx = dx / len;
          const ly = dy / len - 0.18;
          const norm = Math.hypot(lx, ly) || 1;
          dir = { x: lx / norm, y: ly / norm };
        } else {
          const fx = this.facing * 0.84;
          const fy = -0.54;
          const norm = Math.hypot(fx, fy) || 1;
          dir = { x: fx / norm, y: fy / norm };
        }
        this.throwTimer = 0.24;
        callbacks.onTossFlare?.(this, dir);
      }

      // Grapple Hook (G, L, Middle Click, or RT)
      if (
        input.justPressed("KeyG") ||
        input.justPressed("KeyL") ||
        input.mouseJustPressed(1) ||
        Boolean(input.gpJustPressed?.("grapple"))
      ) {
        const aimStick = input.getAimStick?.();
        let dir;
        if (holdingDown) {
          dir = { x: this.facing * 0.25, y: 0.97 };
        } else if (aimStick) {
          dir = { x: aimStick.x, y: aimStick.y };
        } else {
          const fx = this.facing * 0.72;
          const fy = -0.69;
          const norm = Math.hypot(fx, fy) || 1;
          dir = { x: fx / norm, y: fy / norm };
        }
        this.throwTimer = 0.24;
        callbacks.onFireGrapple?.(this, dir);
      }
    } else {
      this.aimTarget = null;
    }

    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
    }

    // Track airborne fall time before landing & standing still timer
    if (!this.onGround && !this.grappleZip && this.vy > 120) {
      this.airFallTimer += dt;
    } else if (this.grappleZip || this.vy <= 0) {
      this.airFallTimer = 0;
    }

    // Move & collide
    const wasOnGround = this.onGround;
    if (mode === "SURFACE") {
      this._moveSurface(dt, world);
    } else {
      this._moveTomb(dt, world);
    }

    if (this.onGround) {
      this.coyoteTimer = 0.11;
      this.airJumpsLeft = stats.extraJumps;
      if (!wasOnGround && this.vy === 0) {
        callbacks.onLand?.(this, {
          wasPlunging: this.plunging,
          fallTime: this.airFallTimer,
        });
      }
      this.plunging = false;
      this.plungeHoldTimer = 0;
      this.airFallTimer = 0;
    }

    if (this.onGround && Math.abs(this.vx) < 12 && !this.sliding && this.rollTimer <= 0) {
      this.standStillTimer += dt;
    } else {
      this.standStillTimer = 0;
    }

    // Visual animation cycles
    if (this.onGround && Math.abs(this.vx) > 20) {
      this.walkCycle += dt * (Math.abs(this.vx) / 28);
    } else {
      this.walkCycle *= 0.88;
    }
    const targetSway = Math.max(-0.55, Math.min(0.55, -this.vx * 0.0014));
    this.lanternSway += (targetSway - this.lanternSway) * Math.min(1, dt * 10);

    const nextAnimState =
      this.rollTimer > 0
        ? "roll"
        : this.swingTimer > 0
          ? "attack"
          : this.throwTimer > 0
            ? "throw"
            : !this.onGround
              ? this.vy < 0
                ? "jump"
                : "fall"
              : Math.abs(this.vx) > 25
                ? "run"
                : "idle";

    if (nextAnimState !== this.animState) {
      this.animState = nextAnimState;
      this.animTime = 0;
    } else {
      const rate =
        this.animState === "run" ? Math.max(0.75, Math.abs(this.vx) / 260) : 1;
      this.animTime += dt * rate;
    }
  }

  _findAutoAimTarget(enemies, world, { maxRange = 420, maxAngle = 0.78 } = {}) {
    if (!enemies || enemies.length === 0) return null;
    const ox = this.cx;
    const oy = this.y - 26;
    let best = null;
    let bestDist = Infinity;

    for (const e of enemies) {
      if (!e || !e.alive) continue;
      const dx = e.cx - ox;
      const dy = e.cy - oy;
      if (dx * this.facing < -16) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange) continue;
      const elev = Math.abs(Math.atan2(dy, Math.max(1, Math.abs(dx))));
      if (elev > maxAngle) continue;
      if (world?.raycastSolid && world.raycastSolid(ox, oy, e.cx, e.cy, 8)) {
        continue;
      }
      if (dist < bestDist) {
        best = e;
        bestDist = dist;
      }
    }
    return best;
  }

  _getAimDirection(input, camera, forceMouse, fallback) {
    const aimStick = input.getAimStick?.();
    if (!forceMouse && aimStick) {
      return { x: aimStick.x, y: aimStick.y };
    }
    if ((forceMouse || input.pointerMoved) && camera) {
      const wp = camera.screenToWorld(input.mouseX, input.mouseY);
      const dx = wp.x - this.cx;
      const dy = wp.y - this.cy;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        return { x: dx / len, y: dy / len };
      }
    }
    const len = Math.hypot(fallback.x, fallback.y) || 1;
    return { x: fallback.x / len, y: fallback.y / len };
  }

  _moveSurface(dt, surfaceWorld) {
    this.x += this.vx * dt;
    const minX = (surfaceWorld.getMinWalkX?.() ?? 48) + this.w * 0.5;
    const maxX = surfaceWorld.width - 48 - this.w * 0.5;
    if (this.x < minX) {
      this.x = minX;
      this.vx = 0;
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx = 0;
    }

    this.y += this.vy * dt;
    if (this.y >= surfaceWorld.groundY) {
      this.y = surfaceWorld.groundY;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
  }

  _moveTomb(dt, tileMap, autoVault = false) {
    const halfW = this.w * 0.5;
    const effH = this.sliding ? 20 : this.h;

    // Horizontal step
    this.x += this.vx * dt;
    const tyTop = Math.floor((this.y - effH + 2) / TILE);
    const tyBot = Math.floor((this.y - 2) / TILE);

    if (this.vx > 0) {
      const tx = Math.floor((this.x + halfW) / TILE);
      let blocked = false;
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          if (
            autoVault &&
            this.onGround &&
            ty === tyBot &&
            !tileMap.isSolid(tx, tyBot - 1) &&
            !tileMap.isSolid(tx, tyBot - 2)
          ) {
            this.y = tyBot * TILE;
            continue;
          }
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.x = tx * TILE - halfW - 0.01;
        this.vx = 0;
      }
    } else if (this.vx < 0) {
      const tx = Math.floor((this.x - halfW) / TILE);
      let blocked = false;
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          if (
            autoVault &&
            this.onGround &&
            ty === tyBot &&
            !tileMap.isSolid(tx, tyBot - 1) &&
            !tileMap.isSolid(tx, tyBot - 2)
          ) {
            this.y = tyBot * TILE;
            continue;
          }
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.x = (tx + 1) * TILE + halfW + 0.01;
        this.vx = 0;
      }
    }

    // Vertical step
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
          tileMap.isPlatform(tx, ty) &&
          this.dropThroughTimer <= 0 &&
          prevY <= ty * TILE + 7;

        if (hitSolid || hitPlatform) {
          this.y = ty * TILE;
          this.vy = 0;
          this.onGround = true;
          break;
        }
      }
    } else {
      const ty = Math.floor((this.y - effH + 0.5) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        if (tileMap.isSolid(tx, ty)) {
          this.y = (ty + 1) * TILE + effH;
          this.vy = 0;
          break;
        }
      }
    }
  }

  getPickaxeHitbox() {
    if (this.swingTimer <= 0) return null;
    const reach = 34;
    const hx = this.cx + Math.cos(this.swingAngle) * reach;
    const hy = this.cy + Math.sin(this.swingAngle) * reach;
    const size = 48;
    return {
      x: hx - size * 0.5,
      y: hy - size * 0.5,
      w: size,
      h: size,
    };
  }
}

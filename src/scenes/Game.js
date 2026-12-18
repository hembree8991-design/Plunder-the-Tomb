import relicsData from "../data/relics.json";
import gearData from "../data/gear.json";
import strataData from "../data/strata.json";

import { PALETTE, TILE, TILES } from "../world/Constants.js";
import { SurfaceWorld } from "../world/SurfaceWorld.js";
import { TombGenerator } from "../world/TombGenerator.js";

import { Input } from "../systems/Input.js";
import { Economy } from "../systems/Economy.js";
import { Inventory } from "../systems/Inventory.js";
import { PlayerStats } from "../systems/PlayerStats.js";
import { DiveTimer } from "../systems/DiveTimer.js";

import { SoundFX } from "../audio/SoundFX.js";
import { Player } from "../entities/Player.js";
import { Scarab } from "../entities/Scarab.js";
import { CurseStalker } from "../entities/CurseStalker.js";
import { Flare } from "../entities/Flare.js";
import { GrappleHook } from "../entities/GrappleHook.js";
import { LootPickup } from "../entities/LootPickup.js";
import { Particles } from "../entities/Particles.js";

import { Camera } from "../render/Camera.js";
import { SpriteAtlas } from "../render/SpriteAtlas.js";
import { WorldRenderer } from "../render/WorldRenderer.js";
import { EntityRenderer } from "../render/EntityRenderer.js";

import { HUD } from "../ui/HUD.js";
import { Modals } from "../ui/Modals.js";

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export class Game {
  constructor({ canvas, hudLayer, modalLayer, toastLayer, fadeLayer }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.fadeLayer = fadeLayer;

    this.input = new Input(canvas, {
      onGamepadChange: (connected) => {
        this.hud?.toast(
          connected
            ? "Controller connected! Press Menu / Start for controls."
            : "Controller disconnected — using keyboard & mouse.",
          "info",
          3200,
        );
        if (this.modals?.isOpen()) {
          this.modals.setGamepadFocus(connected);
        }
        if (this.hud) this._syncHud();
      },
    });
    this.economy = new Economy(60);
    this.inventory = new Inventory(relicsData, gearData, strataData);
    this.playerStats = new PlayerStats(gearData);
    this.diveTimer = new DiveTimer();
    this.sound = new SoundFX();

    this.surface = new SurfaceWorld();
    this.tomb = null;
    this.mode = "SURFACE";
    this.divesCompleted = 0;

    this.player = new Player(this.surface.spawnX, this.surface.groundY);
    this.scarabs = [];
    this.projectiles = [];
    this.stalkers = [];
    this._nextShotId = 1;
    this._stalkerImmuneShotIds = new Set();
    this.flares = [];
    this.grapples = [];
    this.pickups = [];
    this.particles = new Particles();

    this.camera = new Camera();
    this.atlas = new SpriteAtlas();
    this.atlas.loadAll();
    this.worldRenderer = new WorldRenderer(this.atlas);
    this.entityRenderer = new EntityRenderer(this.atlas);

    this.hud = new HUD(hudLayer, toastLayer, {
      onToggleMute: () => {
        this.sound.toggleMute();
        this._syncHud();
      },
      onOpenHelp: () => {
        if (!this.modals.isOpen()) {
          this.input.clearAll();
          this.modals.openHelp({ divesCompleted: this.divesCompleted, mode: this.mode });
        }
      },
      onDropSatchel: (idx) => this._dropSatchelIndex(idx),
    });

    this.modals = new Modals(modalLayer, {
      economy: this.economy,
      inventory: this.inventory,
      playerStats: this.playerStats,
      sound: this.sound,
      hud: this.hud,
      onStateChange: () => this._syncHud(),
    });

    this.time = 0;
    this._lastTs = 0;
    this._transitioning = false;
    this._nearestInteractable = null;
    this._lastInputMode = "keyboard";
    this._lastTilePulseAt = -1;

    this.resize();
    this.camera.snap(this.player.x, this.player.y - 60, this._getWorldBounds());
    this._syncHud();

    this.hud.toast(
      "Welcome to Cairo! Walk Left to your Compound, Right to Market, or press [E] at the center Tomb to dive.",
      "info",
      4800,
    );

    requestAnimationFrame((ts) => this._loop(ts));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.resize(w, h, this.mode, dpr);
  }

  _getWorldBounds() {
    if (this.mode === "SURFACE") {
      return {
        minX: Math.max(0, this.surface.getMinWalkX() - 48),
        width: this.surface.width,
        height: this.surface.height,
      };
    }
    return { width: this.tomb.pixelWidth, height: this.tomb.pixelHeight };
  }

  _getCurrentStats() {
    return this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: this.mode === "TOMB",
    });
  }

  _syncHud() {
    this.hud.update({
      mode: this.mode,
      player: this.player,
      economy: this.economy,
      inventory: this.inventory,
      muted: this.sound.muted,
      inputMode: this.input.inputMode,
    });
  }

  _fadeTransition(fn) {
    if (this._transitioning) return;
    this._transitioning = true;
    this.input.clearAll();
    this.fadeLayer.classList.add("fade-in");
    setTimeout(() => {
      fn();
      this.camera.resize(
        window.innerWidth,
        window.innerHeight,
        this.mode,
        Math.min(window.devicePixelRatio || 1, 2),
      );
      this.camera.snap(this.player.x, this.player.y - 40, this._getWorldBounds());
      this._syncHud();
      setTimeout(() => {
        this.fadeLayer.classList.remove("fade-in");
        this._transitioning = false;
      }, 120);
    }, 240);
  }

  _playTilePulse() {
    if (this.time - this._lastTilePulseAt < 0.08) return;
    this._lastTilePulseAt = this.time;
    this.sound.tilePulse();
  }

  _onEnemyKilled(s) {
    this.sound.enemyDie();
    const burstColor = s.isElite
      ? PALETTE.gold
      : s.kind === "scorpion"
        ? "#66ff66"
        : s.kind === "anubis" || s.kind === "mummy"
          ? PALETTE.curseViolet
          : PALETTE.verdigris;
    this.particles.burst(
      s.cx,
      s.cy,
      burstColor,
      s.isElite ? 22 : 14,
      s.isElite ? 210 : 170,
      0.5,
      4,
    );
    if (s.isElite) {
      this.particles.burst(s.cx, s.cy, PALETTE.curseViolet, 14, 170, 0.45, 3.5);
      this.economy.add(40);
      const bonus = this.inventory.rollRandomLoot("outer_sand", { gildedChance: 0.5 });
      this.pickups.push(new LootPickup(s.x, s.y, bonus));
      this.particles.floatText(s.x, s.y - s.h - 24, "+40g ELITE!", PALETTE.gold);
      this.hud.toast("Elite Guardian defeated! +40g & bonus relic!", "good", 3400);
      this._syncHud();
    }
  }

  _enterTomb() {
    this._fadeTransition(() => {
      this.mode = "TOMB";
      const stratumDef = this.inventory.getStratumDef("outer_sand");
      this.tomb = TombGenerator.generate({
        seed: Date.now() ^ Math.floor(Math.random() * 999999),
        upgradeTierCount: this.inventory.getOwnedUpgradeTierCount(),
        tileConfig: stratumDef.tileConfig,
      });

      const stats = this._getCurrentStats();
      this.player.resetForMode(this.tomb.spawn.x, this.tomb.spawn.y, stats.maxHp);

      this.scarabs = this.tomb.scarabSpawns.map(
        (sp) => new Scarab(sp.x, sp.y, sp.roomId, sp.kind || "scarab"),
      );
      this.pickups = this.tomb.lootSpawns.map(
        (lp) =>
          new LootPickup(
            lp.x,
            lp.y,
            this.inventory.rollRandomLoot("outer_sand", {
              guaranteedGilded: lp.guaranteedGilded,
              gildedChance: lp.gildedChance,
            }),
          ),
      );
      this.projectiles = [];
      this._stalkerImmuneShotIds.clear();
      this.stalkers = [];
      this.flares = [];
      this.grapples = [];
      this.particles.clear();

      this.diveTimer.start(
        {
          divesCompleted: this.divesCompleted,
          ownedUpgradeTiers: this.inventory.getOwnedUpgradeTierCount(),
          mountedPedestals: this.inventory.getMountedPedestalCount(),
          extraSeconds: stats.extraDiveSeconds,
        },
        stratumDef.hiddenTimer,
      );

      this.hud.toast(
        "Entered Stratum 1: Outer Sand. Reach the Extraction Rope to bank your loot!",
        "info",
        3800,
      );
    });
  }

  _extractFromTomb() {
    this.diveTimer.stop();
    this.sound.extract();
    const banked = this.inventory.bankSatchel();
    this.divesCompleted += 1;

    this._fadeTransition(() => {
      this.mode = "SURFACE";
      this.tomb = null;
      this.scarabs = [];
      this.projectiles = [];
      this._stalkerImmuneShotIds.clear();
      this.stalkers = [];
      this.flares = [];
      this.grapples = [];
      this.pickups = [];
      this.particles.clear();
      const stats = this._getCurrentStats();
      this.player.resetForMode(this.surface.spawnX, this.surface.groundY, stats.maxHp);
      this.modals.openExtractionSummary(banked, this.divesCompleted);
      this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
    });
  }

  _failTombRun() {
    this.diveTimer.stop();
    this.sound.death();
    const lost = this.inventory.loseSatchel();

    this._fadeTransition(() => {
      this.mode = "SURFACE";
      this.tomb = null;
      this.scarabs = [];
      this.projectiles = [];
      this._stalkerImmuneShotIds.clear();
      this.stalkers = [];
      this.flares = [];
      this.grapples = [];
      this.pickups = [];
      this.particles.clear();
      const stats = this._getCurrentStats();
      this.player.resetForMode(this.surface.spawnX, this.surface.groundY, stats.maxHp);
      this.modals.openExpeditionLost(lost);
      this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
    });
  }

  _dropSatchelIndex(index) {
    if (this.mode !== "TOMB") return;
    const removed = this.inventory.dropFromSatchel(index);
    if (!removed) return;
    this.pickups.push(new LootPickup(this.player.x, this.player.y, removed));
    this.particles.floatText(this.player.x, this.player.top, "Dropped relic", "#c8b398");
    this._syncHud();
  }

  _handleModalInput() {
    const isGamepad = this.input.inputMode === "gamepad";
    const closePressed =
      this.input.justPressed("Escape") ||
      this.input.gpJustPressed("back") ||
      this.input.gpJustPressed("menu");

    if (closePressed) {
      if (!this.modals.locked) {
        this.modals.close();
        this.input.clearAll();
        return;
      }
      if (this.input.gpJustPressed("menu")) {
        this.modals.activateFocused();
        this.input.clearAll();
        return;
      }
    }

    if (this.input.navJustPressed("left")) this.modals.navigate("left");
    else if (this.input.navJustPressed("right")) this.modals.navigate("right");
    else if (this.input.navJustPressed("up")) this.modals.navigate("up");
    else if (this.input.navJustPressed("down")) this.modals.navigate("down");

    if (this.modals.activeType === "identifier") {
      if (this.input.justPressed("Space") || this.input.justPressed("Enter")) {
        this.modals.revealOneInPack();
        return;
      }
      if (this.input.gpJustPressed("attack")) {
        this.modals.clickBySelector("#reveal-all-btn");
        return;
      }
    }

    if (this.modals.activeType === "market") {
      if (this.input.gpJustPressed("tabPrev")) {
        this.modals.setMarketTab("sell");
        return;
      }
      if (this.input.gpJustPressed("tabNext")) {
        this.modals.setMarketTab("buy");
        return;
      }
      if (this.input.gpJustPressed("attack")) {
        this.modals.clickBySelector("#sell-all-common");
        return;
      }
    }

    if (
      this.input.gpJustPressed("confirm") ||
      (isGamepad && this.input.justPressed("Enter"))
    ) {
      const wasOpen = this.modals.isOpen();
      this.modals.activateFocused();
      if (wasOpen && !this.modals.isOpen()) {
        this.input.clearAll();
      }
    }
  }

  _loop(ts) {
    const rawDt = this._lastTs ? (ts - this._lastTs) / 1000 : 0.016;
    this._lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.time += dt;
    this._updateCleaningBatch(dt);

    this.input.poll(dt);
    if (this.input.inputMode !== this._lastInputMode) {
      this._lastInputMode = this.input.inputMode;
      this._syncHud();
      if (this.modals.isOpen()) {
        this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
      }
    }

    if (!this._transitioning) {
      if (
        (this.input.justPressed("KeyM") && !this.modals.isOpen()) ||
        this.input.gpJustPressed("mute")
      ) {
        this.sound.toggleMute();
        this._syncHud();
      }

      if (this.modals.isOpen()) {
        this._handleModalInput();
      } else {
        if (this.input.justPressed("Escape") || this.input.gpJustPressed("menu")) {
          this.input.clearAll();
          this.modals.openHelp({ divesCompleted: this.divesCompleted, mode: this.mode });
          this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
        } else {
          this._updateGameplay(dt);
        }
      }
    }

    this._render();
    this.input.endFrame();
    requestAnimationFrame((next) => this._loop(next));
  }

  _updateGameplay(dt) {
    const stats = this._getCurrentStats();
    const world = this.mode === "SURFACE" ? this.surface : this.tomb.tileMap;

    const callbacks = {
      enemies: this.mode === "TOMB" ? this.scarabs : [],
      onJump: (p, isBoost) => {
        if (isBoost) {
          this.sound.boostJump();
          this.particles.burst(p.x, p.y, PALETTE.tombAmberBright, 8, 120, 0.35, 3);
        } else {
          this.sound.jump();
          this.particles.burst(p.x, p.y, PALETTE.surfaceSandDark, 5, 80, 0.28, 3);
        }
      },
      onLand: (p) => {
        this.sound.land();
        this.particles.burst(p.x, p.y, PALETTE.surfaceSandDark, 4, 70, 0.22, 2.5);
      },
      onRoll: (p) => {
        this.sound.roll();
        this.particles.burst(p.x, p.y - 6, PALETTE.tombSandstone, 7, 100, 0.3, 3);
      },
      onSwing: () => {
        this.sound.swing();
      },
      onShootShotgun: (p, angle) => {
        this.sound.shotgunBlast();
        this.camera.shake(4.5, 0.14);
        const shotId = this._nextShotId++;
        const muzzleX = p.cx + Math.cos(angle) * 20;
        const muzzleY = p.y - 26 + Math.sin(angle) * 20;
        const pelletCount = 5;
        const halfSpread = 0.16;
        const speed = 780;
        for (let i = 0; i < pelletCount; i++) {
          const t = pelletCount === 1 ? 0 : (i / (pelletCount - 1)) * 2 - 1;
          const jitter = (Math.random() - 0.5) * 0.035;
          const a = angle + t * halfSpread + jitter;
          this.projectiles.push({
            x: muzzleX,
            y: muzzleY,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            radius: 3.5,
            life: 0.42,
            damage: 1,
            kind: "pellet",
            fromPlayer: true,
            shotId,
          });
        }
        this.particles.burst(
          muzzleX,
          muzzleY,
          PALETTE.tombAmberBright,
          6,
          150,
          0.18,
          2.5,
        );
        // Ejected red shotgun shell casing
        this.particles.items.push({
          x: p.cx - Math.cos(angle) * 2,
          y: p.y - 28,
          vx: -p.facing * (70 + Math.random() * 45),
          vy: -(115 + Math.random() * 40),
          color: "#c0392b",
          size: 3.2,
          life: 0.55,
          maxLife: 0.55,
          gravity: 480,
        });
        this._syncHud();
      },
      onShotgunReloaded: () => {
        this.sound.shotgunReload();
        this._syncHud();
      },
      onTossFlare: (p, dir) => {
        if (this.inventory.consumables.flare <= 0) {
          this.sound.error();
          this.hud.toast("Out of Flares! Restock at Cairo Town Market.", "warn", 2200);
          return;
        }
        this.inventory.consumables.flare -= 1;
        this.sound.flareToss();
        this.flares.push(
          new Flare(
            p.cx,
            p.cy - 4,
            dir.x * 480 + p.vx * 0.25,
            dir.y * 480 - 90,
            stats.flareStunRadius,
            stats.flareStunDuration,
          ),
        );
        this._syncHud();
      },
      onFireGrapple: (p, dir) => {
        if (this.inventory.consumables.grapple <= 0) {
          this.sound.error();
          this.hud.toast("Out of Grapple charges! Restock at Town Market.", "warn", 2200);
          return;
        }
        if (this.grapples.length > 0 || p.grappleZip) return;
        this.sound.grappleFire();
        this.grapples.push(
          new GrappleHook(p.cx, p.cy, dir.x, dir.y, stats.grappleRange),
        );
      },
    };

    this.player.update(dt, this.input, stats, world, this.camera, this.mode, callbacks);

    if (this.mode === "SURFACE") {
      this._updateSurface();
    } else {
      this._updateTomb(dt, stats);
    }

    this.particles.update(dt);
    this.camera.update(
      dt,
      this.player.x,
      this.player.cy,
      this._getWorldBounds(),
    );
    this._syncHud();
  }

  _updateCleaningBatch(dt) {
    if (!this.inventory.cleaningJob) return;
    const stats = this._getCurrentStats();
    const res = this.inventory.advanceCleaningBatch(dt, stats.cleanSpeedMult);
    if (res.completed) {
      this.sound.cleanDone();
      if (this.mode === "SURFACE") {
        const cleanX =
          this.surface.getInteractableById("cleaning_station")?.x ?? 1411;
        this.particles.burst(
          cleanX,
          this.surface.groundY - 76,
          PALETTE.gold,
          16,
          150,
          0.5,
          3.8,
        );
        this.hud.toast(
          `Cleaned ${res.count} relic${res.count > 1 ? "s" : ""}! Ready in the Unknown Chest.`,
          "good",
          3400,
        );
      } else {
        this.hud.toast(
          `Cleaning Station finished ${res.count} relic${res.count > 1 ? "s" : ""} back at the Compound!`,
          "good",
          3600,
        );
      }
      this._syncHud();
    }
  }

  _updateSurface() {
    const rawNearest = this.surface.getNearestInteractable(
      this.player.x,
      this.player.y,
    );
    if (rawNearest?.id === "cleaning_station") {
      const dirtyCount = this.inventory.dirtyVault.length;
      const job = this.inventory.cleaningJob;
      if (dirtyCount > 0 && !job) {
        this._nearestInteractable = {
          ...rawNearest,
          label: `Clean ${dirtyCount} Relic${dirtyCount > 1 ? "s" : ""}`,
        };
      } else if (dirtyCount > 0 && job) {
        this._nearestInteractable = {
          ...rawNearest,
          label: `Add ${dirtyCount} Relic${dirtyCount > 1 ? "s" : ""} to Wash`,
        };
      } else if (job) {
        this._nearestInteractable = { ...rawNearest, hidePrompt: true };
      } else {
        this._nearestInteractable = rawNearest;
      }
    } else {
      this._nearestInteractable = rawNearest;
    }

    if (
      this._nearestInteractable &&
      (this.input.justPressed("KeyE") || this.input.gpJustPressed("interact"))
    ) {
      const id = this._nearestInteractable.id;
      if (id === "cleaning_station") {
        if (this.inventory.dirtyVault.length > 0) {
          const res = this.inventory.startCleaningBatch();
          this.sound.scrub();
          const cleanX =
            this.surface.getInteractableById("cleaning_station")?.x ?? 1411;
          this.particles.burst(
            cleanX,
            this.surface.groundY - 72,
            PALETTE.tombAmberBright,
            10,
            120,
            0.4,
            3,
          );
          this.hud.toast(
            res.addedMore
              ? `Added ${res.addedCount} relic${res.addedCount > 1 ? "s" : ""} to the wash (${res.totalItems} total).`
              : `Cleaning ${res.addedCount} relic${res.addedCount > 1 ? "s" : ""}... they'll move to the Unknown Chest when done!`,
            "info",
            2800,
          );
          this._syncHud();
        } else if (this.inventory.cleaningJob) {
          const job = this.inventory.cleaningJob;
          const pct = Math.round(
            (job.elapsedSeconds / Math.max(0.1, job.totalSeconds)) * 100,
          );
          this.hud.toast(
            `Cleaning ${job.items.length} relic${job.items.length > 1 ? "s" : ""}... ${pct}% done.`,
            "info",
            2200,
          );
        } else if (this.inventory.unknownChest.length > 0) {
          const n = this.inventory.unknownChest.length;
          this.hud.toast(
            `No dirty relics to clean — ${n} parcel${n > 1 ? "s" : ""} ready at the Unknown Chest / Identifier!`,
            "info",
            2400,
          );
        } else {
          this.hud.toast("No dirty relics to clean. Plunder the Tomb first!", "info", 2200);
        }
        return;
      }

      const gpMode = this.input.inputMode === "gamepad";
      this.input.clearAll();
      if (id === "tomb_entrance") {
        this._enterTomb();
      } else if (id === "pyramid_guide") {
        this.modals.openPyramidGuide();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "unknown_chest") {
        this.modals.openUnknownChest();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "identifier") {
        this.modals.openIdentifier();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "pedestal_0" || id === "pedestal_1") {
        this.modals.openPedestals();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_sell") {
        this.modals.openMarket("sell");
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_buy") {
        this.modals.openMarket("buy");
        this.modals.setGamepadFocus(gpMode);
      } else if (this._nearestInteractable.comingSoon) {
        this.sound.pickup();
        const reqStratum = this.inventory
          .getAllStrata()
          .find((s) => s.requiredStationId === id);
        this.hud.toast(
          reqStratum
            ? `${this._nearestInteractable.label} — unlock this wing to open ${reqStratum.name} via the Pyramid Guide!`
            : `${this._nearestInteractable.label} — an NPC specialist will staff this wing once unlocked!`,
          "info",
          3200,
        );
      }
    }
  }

  _updateTomb(dt, stats) {
    // Drop last satchel slot shortcut
    if (
      (this.input.justPressed("KeyX") || this.input.gpJustPressed("drop")) &&
      this.inventory.satchel.length > 0
    ) {
      this._dropSatchelIndex(this.inventory.satchel.length - 1);
    }

    // Hidden Dive Timer escalation
    const timerEvents = this.diveTimer.update(dt);
    for (const ev of timerEvents) {
      if (ev === "WARN_1") {
        this.sound.rumble();
        this.camera.shake(4, 0.35);
        this.hud.toast(
          "Sand trickles from the ceiling... something ancient stirs in the dark.",
          "warn",
          4200,
        );
      } else if (ev === "WARN_2") {
        this.sound.rumble();
        this.camera.shake(6, 0.45);
        this.hud.toast(
          "Distant claws scrape sandstone! Hurry toward the Extraction Rope!",
          "danger",
          4500,
        );
      } else if (ev === "SPAWN_STALKER" || ev === "SPAWN_STALKER_2") {
        this.sound.stalkerSpawn();
        this.camera.shake(9, 0.5);
        const offsetX = -this.player.facing * 260;
        const sx = Math.max(
          TILE * 3,
          Math.min(this.tomb.pixelWidth - TILE * 3, this.player.x + offsetX),
        );
        const sy = Math.max(TILE * 4, this.player.y - 160);
        this.stalkers.push(new CurseStalker(sx, sy));
        this.hud.toast(
          ev === "SPAWN_STALKER"
            ? "A Curse Stalker hunts you! Toss Flares [Q] to stun it and reach the Extraction Rope!"
            : "A second Curse Stalker joins the hunt!",
          "danger",
          5200,
        );
      }
    }

    // Pickaxe hits: Scarabs, Curse Stalkers
    const swingBox = this.player.getPickaxeHitbox();
    if (swingBox) {
      // Enemies
      for (const s of this.scarabs) {
        if (!s.alive || this.player.swingHitIds.has(`s_${s.id}`)) continue;
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
        if (rectsOverlap(swingBox, sBox)) {
          this.player.swingHitIds.add(`s_${s.id}`);
          const dir = s.x >= this.player.x ? 1 : -1;
          const died = s.takeDamage(
            stats.pickaxeDamage,
            dir * stats.pickaxeKnockback,
            -210,
          );
          if (died) {
            this._onEnemyKilled(s);
          } else {
            this.sound.enemyHit();
            this.particles.burst(s.cx, s.cy, PALETTE.gold, 7, 120, 0.3, 3);
          }
          this.particles.floatText(s.x, s.y - s.h - 6, `-${stats.pickaxeDamage}`, "#f3c169");
        }
      }

      // Curse Stalker (unkillable — bounces off harmlessly)
      for (const st of this.stalkers) {
        if (this.player.swingHitIds.has(`st_${st.id}`)) continue;
        const stBox = { x: st.x - st.w * 0.5, y: st.y - st.h, w: st.w, h: st.h };
        if (rectsOverlap(swingBox, stBox)) {
          this.player.swingHitIds.add(`st_${st.id}`);
          const dir = st.x >= this.player.x ? 1 : -1;
          st.bump(dir * 120, -40);
          this.sound.immune();
          this.particles.floatText(st.x, st.y - 58, "IMMUNE!", "#8e44ad");
        }
      }
    }

    // Flares
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.update(dt, this.tomb.tileMap, (detonated) => {
        this.sound.flarePop();
        this.particles.burst(detonated.x, detonated.y, PALETTE.tombAmberBright, 16, 200, 0.45, 3.5);
        for (const s of this.scarabs) {
          if (s.alive && Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= detonated.stunRadius) {
            s.stun(detonated.stunDuration);
            this.particles.floatText(s.x, s.y - s.h - 8, "STUNNED!", PALETTE.tombAmberBright);
          }
        }
        for (const st of this.stalkers) {
          if (Math.hypot(st.cx - detonated.x, st.cy - detonated.y) <= detonated.stunRadius) {
            st.stun(detonated.stunDuration + 0.4);
            this.particles.floatText(st.x, st.y - 58, "STUNNED!", PALETTE.tombAmberBright);
          }
        }
      });
      if (f.dead) this.flares.splice(i, 1);
    }

    // Grapple hooks
    for (let i = this.grapples.length - 1; i >= 0; i--) {
      const g = this.grapples[i];
      g.update(
        dt,
        this.tomb.tileMap,
        this.player,
        this.pickups,
        (ax, ay) => {
          this.inventory.consumables.grapple = Math.max(
            0,
            this.inventory.consumables.grapple - 1,
          );
          this.sound.grappleLatch();
          this.player.grappleZip = { anchorX: ax, anchorY: ay, timer: 0.75 };
          this.particles.burst(ax, ay, PALETTE.gold, 8, 120, 0.3, 3);
          this._syncHud();
        },
        () => {
          this.inventory.consumables.grapple = Math.max(
            0,
            this.inventory.consumables.grapple - 1,
          );
          this.sound.grappleLatch();
          this.particles.floatText(g.x, g.y - 16, "YANK!", PALETTE.verdigris);
          this._syncHud();
        },
      );
      if (g.dead) this.grapples.splice(i, 1);
    }

    // Enemies & Fight Rooms
    const fightRoomById = new Map(this.tomb.fightRooms.map((fr) => [fr.id, fr]));
    for (let i = this.scarabs.length - 1; i >= 0; i--) {
      const s = this.scarabs[i];
      const hostRoom = s.roomId ? fightRoomById.get(s.roomId) : null;
      if (hostRoom && !hostRoom.locked && !hostRoom.cleared) {
        s.animTime += dt;
        s.animTimer += dt;
        continue;
      }
      s.update(
        dt,
        this.tomb.tileMap,
        this.player,
        (scarab, dmg) => {
          this.particles.floatText(scarab.x, scarab.y - scarab.h - 6, `FALL -${dmg}`, "#ff9470");
          if (!scarab.alive) {
            this._onEnemyKilled(scarab);
          } else {
            this.sound.enemyHit();
          }
        },
        (ev) => {
          if (ev.type === "spit") {
            this.sound.venomSpit();
            this.projectiles.push({
              x: ev.x,
              y: ev.y,
              vx: ev.vx,
              vy: ev.vy,
              radius: 6,
              life: 2.2,
              damage: ev.enemy.damage,
              kind: "venom",
            });
            this.particles.burst(ev.x, ev.y, "#7dff4f", 6, 90, 0.22, 2.5);
          } else if (ev.type === "melee_strike") {
            this.sound.enemySlash();
            const en = ev.enemy;
            const slashBox = {
              x: en.facing > 0 ? en.x : en.x - en.def.attackRange,
              y: en.y - en.h,
              w: en.def.attackRange,
              h: en.h,
            };
            const pBox = {
              x: this.player.left + 2,
              y: this.player.top + 4,
              w: this.player.w - 4,
              h: this.player.h - 4,
            };
            if (rectsOverlap(slashBox, pBox)) {
              if (
                this.player.takeDamage(
                  en.damage,
                  en.facing * en.def.knockX,
                  en.def.knockY,
                )
              ) {
                this.sound.hurt();
                this.camera.shake(7, 0.24);
                this.particles.burst(
                  this.player.cx,
                  this.player.cy,
                  PALETTE.curseViolet,
                  12,
                  150,
                  0.4,
                  3.5,
                );
              }
            }
          }
        },
      );

      if (s.alive && s.stunTimer <= 0) {
        const pBox = {
          x: this.player.left + 2,
          y: this.player.top + 4,
          w: this.player.w - 4,
          h: this.player.h - 4,
        };
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
        if (rectsOverlap(pBox, sBox)) {
          const knockDir = this.player.x >= s.x ? 1 : -1;
          if (this.player.takeDamage(s.damage, knockDir * s.def.knockX, s.def.knockY)) {
            if (s.attackAnimTimer <= 0 && !s.def.ranged && s.def.attackRange === 0) {
              s.attackAnimTimer = 0.36;
            }
            this.sound.hurt();
            this.camera.shake(6, 0.22);
            this.particles.burst(this.player.cx, this.player.cy, "#c94a38", 10, 140, 0.4, 3.5);
          }
        }
      }
      if (s.dead) this.scarabs.splice(i, 1);
    }

    // Projectiles (shotgun pellets, scorpion venom spit & wall trap arrows)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const steps = p.kind === "pellet" || p.kind === "arrow" ? 2 : 1;
      const stepDt = dt / steps;
      let removed = false;

      for (let stIdx = 0; stIdx < steps && !removed; stIdx++) {
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.life -= stepDt;
        const hitWall = this.tomb.tileMap.isSolid(
          Math.floor(p.x / TILE),
          Math.floor(p.y / TILE),
        );
        if (p.life <= 0 || hitWall) {
          this.particles.burst(
            p.x,
            p.y,
            p.kind === "pellet" || p.kind === "arrow"
              ? PALETTE.tombSandstone
              : "#7dff4f",
            p.kind === "pellet" ? 4 : 6,
            95,
            0.22,
            2.5,
          );
          removed = true;
          break;
        }

        const projBox = {
          x: p.x - p.radius,
          y: p.y - p.radius,
          w: p.radius * 2,
          h: p.radius * 2,
        };

        if (p.fromPlayer) {
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
            if (rectsOverlap(sBox, projBox)) {
              const dir = Math.sign(p.vx || 1);
              const died = s.takeDamage(p.damage, dir * 95, -55);
              if (died) {
                this._onEnemyKilled(s);
              } else {
                this.sound.enemyHit();
                this.particles.burst(p.x, p.y, PALETTE.gold, 5, 110, 0.24, 2.5);
              }
              this.particles.floatText(s.x, s.y - s.h - 6, `-${p.damage}`, "#f3c169");
              removed = true;
              break;
            }
          }
          if (removed) break;

          for (const st of this.stalkers) {
            const stBox = { x: st.x - st.w * 0.5, y: st.y - st.h, w: st.w, h: st.h };
            if (rectsOverlap(stBox, projBox)) {
              st.bump(Math.sign(p.vx || 1) * 35, -10);
              const key = `${p.shotId}_${st.id}`;
              if (!this._stalkerImmuneShotIds.has(key)) {
                this._stalkerImmuneShotIds.add(key);
                this.sound.immune();
                this.particles.floatText(st.x, st.y - 58, "IMMUNE!", "#8e44ad");
              }
              removed = true;
              break;
            }
          }
        } else {
          const pBox = {
            x: this.player.left + 2,
            y: this.player.top + 4,
            w: this.player.w - 4,
            h: this.player.h - 4,
          };
          if (rectsOverlap(pBox, projBox) && !this.player.isRolling()) {
            if (this.player.takeDamage(p.damage, Math.sign(p.vx || 1) * 200, -200)) {
              this.sound.hurt();
              this.camera.shake(5, 0.18);
              this.particles.burst(
                p.x,
                p.y,
                p.kind === "arrow" ? "#e74c3c" : "#7dff4f",
                9,
                130,
                0.3,
                3,
              );
            }
            removed = true;
            break;
          }
        }
      }

      if (removed) {
        this.projectiles.splice(i, 1);
      }
    }

    // Curse Stalkers
    for (const st of this.stalkers) {
      st.update(dt, this.tomb.tileMap, this.player);
      if (st.stunTimer <= 0) {
        const pBox = {
          x: this.player.left + 3,
          y: this.player.top + 4,
          w: this.player.w - 6,
          h: this.player.h - 6,
        };
        const stBox = { x: st.x - st.w * 0.5, y: st.y - st.h, w: st.w, h: st.h };
        if (rectsOverlap(pBox, stBox)) {
          const knockDir = this.player.x >= st.x ? 1 : -1;
          if (this.player.takeDamage(st.damage, knockDir * 290, -270)) {
            this.sound.hurt();
            this.camera.shake(9, 0.3);
            this.particles.burst(this.player.cx, this.player.cy, PALETTE.curseViolet, 14, 170, 0.5, 4);
          }
        }
      }
    }

    // Spikes check on player feet
    if (!this.player.dead && this.player.invulnTimer <= 0 && !this.player.isRolling()) {
      const txL = Math.floor((this.player.left + 4) / TILE);
      const txR = Math.floor((this.player.right - 4) / TILE);
      const tyFoot = Math.floor((this.player.y - 2) / TILE);
      for (let tx = txL; tx <= txR; tx++) {
        if (this.tomb.tileMap.isSpike(tx, tyFoot)) {
          if (this.player.takeDamage(1, -this.player.facing * 180, -320)) {
            this.sound.hurt();
            this.camera.shake(5, 0.2);
          }
          break;
        }
      }
    }

    if (this.player.dead) {
      this._failTombRun();
      return;
    }

    // Fight Rooms trigger & unlock
    const isInsideRoom = (s, fr) =>
      s.alive &&
      s.cx >= fr.x &&
      s.cx <= fr.x + fr.w &&
      s.cy >= fr.y &&
      s.cy <= fr.y + fr.h;

    for (const fr of this.tomb.fightRooms) {
      if (fr.cleared) continue;
      if (!fr.locked) {
        const pCenter = { x: this.player.cx, y: this.player.cy, w: 4, h: 4 };
        if (rectsOverlap(pCenter, fr.triggerRect)) {
          const hasEnemiesInside = this.scarabs.some((s) => isInsideRoom(s, fr));
          if (!hasEnemiesInside) {
            fr.cleared = true;
            continue;
          }
          fr.locked = true;
          for (const dtTile of fr.doorTiles) {
            this.tomb.tileMap.set(dtTile.tx, dtTile.ty, TILES.DOOR_LOCKED);
          }
          this.sound.doorSlam();
          this.camera.shake(6, 0.25);
          this.hud.toast("Fight Room locked! Defeat all enemies to unseal the gates.", "warn", 3200);
        }
      } else {
        const aliveInside = this.scarabs.some((s) => isInsideRoom(s, fr));
        if (!aliveInside) {
          fr.cleared = true;
          fr.locked = false;
          for (const s of this.scarabs) {
            if (s.roomId === fr.id) s.roomId = null;
          }
          for (const dtTile of fr.doorTiles) {
            this.tomb.tileMap.set(dtTile.tx, dtTile.ty, TILES.EMPTY);
          }
          this.sound.doorOpen();
          const reward = this.inventory.rollRandomLoot("outer_sand");
          this.pickups.push(new LootPickup(fr.rewardPos.x, fr.rewardPos.y, reward));
          this.particles.burst(fr.rewardPos.x, fr.rewardPos.y - 12, PALETTE.gold, 16, 170, 0.5, 4);
          this.hud.toast(
            reward.rarity === "gilded"
              ? "Fight Room cleared! Gates unsealed & a passive Gilded relic dropped!"
              : "Fight Room cleared! Gates unsealed & a relic dropped!",
            "good",
            3400,
          );
        }
      }
    }

    // Simon Says Puzzle Rooms, Red Arrow Traps & Locked Tomb Trials
    this._updatePuzzles(dt, stats);
    this._updateArrowTraps(dt, stats);
    this._updateLockedTombs(dt, stats);

    // Loot pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.update(dt);
      if (item.collected) continue;
      const dist = Math.hypot(item.x - this.player.cx, item.y - 10 - this.player.cy);
      if (dist < 28) {
        if (this.inventory.addToSatchel(item.relic)) {
          item.collected = true;
          this.sound.pickup();
          this.particles.burst(
            item.x,
            item.y - 12,
            item.relic.rarity === "gilded" ? PALETTE.gold : PALETTE.verdigris,
            10,
            130,
            0.4,
            3.5,
          );
          this.particles.floatText(
            item.x,
            item.y - 26,
            item.relic.rarity === "gilded" ? "+Gilded Relic!" : "+Relic",
            item.relic.rarity === "gilded" ? PALETTE.gold : PALETTE.verdigris,
          );
          this.pickups.splice(i, 1);
        } else {
          this.hud.toast("Satchel full (6/6)! Press [X] or click a slot to drop an item.", "warn", 2200);
        }
      }
    }

    // Nearest tomb interactable: Extraction Rope or Sealed Sarcophagus
    this._nearestInteractable = null;
    const rope = this.tomb.extractionRope;
    if (
      Math.abs(this.player.x - rope.x) < 42 &&
      this.player.y >= rope.topY - 10 &&
      this.player.y <= rope.bottomY + 24
    ) {
      this._nearestInteractable = {
        type: "rope",
        x: rope.x,
        y: rope.bottomY - 40,
        label: "Climb Extraction Rope (Bank Loot)",
      };
    } else {
      for (const lt of this.tomb.lockedTombs || []) {
        if (lt.state !== "sealed") continue;
        if (
          Math.abs(this.player.x - lt.sarcophagus.x) < 52 &&
          Math.abs(this.player.y - lt.sarcophagus.y) < 60
        ) {
          this._nearestInteractable = {
            type: "locked_tomb",
            tomb: lt,
            x: lt.sarcophagus.x,
            y: lt.sarcophagus.y - 60,
            label: "Lift Cursed Tomb Lid (Trial)",
          };
          break;
        }
      }
    }

    if (
      this._nearestInteractable &&
      (this.input.justPressed("KeyE") || this.input.gpJustPressed("interact"))
    ) {
      if (this._nearestInteractable.type === "rope") {
        this._extractFromTomb();
      } else if (this._nearestInteractable.type === "locked_tomb") {
        this._startLockedTomb(this._nearestInteractable.tomb, stats);
      }
    }
  }

  _startPuzzle(pr, stats) {
    if (pr.state !== "idle") return;
    const mult = stats?.puzzleShowMult || 1;
    pr.state = "showing";
    pr.showStep = 0;
    pr.showTimer = 0.3 * mult;
    pr.inputIndex = 0;
    pr.lastSteppedIndex = -1;
    this.hud.toast("Obelisk awakened! Watch the 3 glyphs and step on them in order!", "info", 3200);
  }

  _updatePuzzles(dt, stats) {
    const mult = stats?.puzzleShowMult || 1;
    const halfW = this.camera.viewWidth / (2 * this.camera.zoom);
    const halfH = this.camera.viewHeight / (2 * this.camera.zoom);
    const viewLeft = this.camera.x - halfW;
    const viewRight = this.camera.x + halfW;
    const viewTop = this.camera.y - halfH;
    const viewBottom = this.camera.y + halfH;

    for (const pr of this.tomb.puzzleRooms) {
      for (const g of pr.glyphs) {
        if (g.litTimer > 0) g.litTimer = Math.max(0, g.litTimer - dt);
      }

      if (pr.state === "idle") {
        const marginX = 28;
        const marginTop = 36;
        const marginBottom = 18;
        const floorY = pr.y + pr.h;
        if (floorY >= viewTop + marginTop && floorY <= viewBottom - marginBottom) {
          let visibleGlyphs = 0;
          for (const g of pr.glyphs) {
            if (
              g.x >= viewLeft + marginX &&
              g.x <= viewRight - marginX &&
              g.y >= viewTop + marginTop &&
              g.y <= viewBottom - marginBottom
            ) {
              visibleGlyphs += 1;
            }
          }
          if (visibleGlyphs >= 2) {
            this._startPuzzle(pr, stats);
          }
        }
      } else if (pr.state === "showing") {
        pr.showTimer -= dt;
        if (pr.showTimer <= 0) {
          if (pr.showStep >= pr.sequence.length) {
            pr.state = "input";
            pr.inputIndex = 0;
            pr.lastSteppedIndex = -1;
          } else {
            const targetIdx = pr.sequence[pr.showStep];
            pr.glyphs[targetIdx].litTimer = 0.45 * mult;
            this.sound.chime(targetIdx);
            pr.showStep += 1;
            pr.showTimer = 0.68 * mult;
          }
        }
      } else if (pr.state === "input") {
        let steppedIdx = -1;
        if (this.player.onGround) {
          for (const g of pr.glyphs) {
            if (Math.abs(this.player.x - g.x) < 22 && Math.abs(this.player.y - g.y) < 18) {
              steppedIdx = g.index;
              break;
            }
          }
        }

        if (steppedIdx !== -1 && steppedIdx !== pr.lastSteppedIndex) {
          pr.lastSteppedIndex = steppedIdx;
          const expected = pr.sequence[pr.inputIndex];
          pr.glyphs[steppedIdx].litTimer = 0.45;

          if (steppedIdx === expected) {
            this.sound.chime(steppedIdx);
            pr.inputIndex += 1;
            if (pr.inputIndex >= pr.sequence.length) {
              pr.state = "solved";
              this.sound.puzzleWin();
              const reward = this.inventory.rollRandomLoot("outer_sand");
              this.pickups.push(new LootPickup(pr.rewardPos.x, pr.rewardPos.y, reward));
              this.particles.burst(pr.rewardPos.x, pr.rewardPos.y - 12, PALETTE.gold, 16, 170, 0.5, 4);
              this.hud.toast(
                reward.rarity === "gilded"
                  ? "Puzzle solved! A passive Gilded relic materializes!"
                  : "Puzzle solved! A relic materializes!",
                "good",
                3400,
              );
            }
          } else {
            this.sound.puzzleFail();
            pr.state = "failed";
            pr.inputIndex = 0;
            for (const g of pr.glyphs) g.litTimer = 0;
            this.hud.toast("Wrong glyph! The Obelisk seals shut — no second tries.", "danger", 3200);
          }
        } else if (steppedIdx === -1) {
          pr.lastSteppedIndex = -1;
        }
      }
    }
  }

  _updateArrowTraps(dt, stats) {
    const mult = stats?.tileLitMult || stats?.puzzleShowMult || 1;
    const halfW = this.camera.viewWidth / (2 * this.camera.zoom);
    const halfH = this.camera.viewHeight / (2 * this.camera.zoom);
    const viewLeft = this.camera.x - halfW;
    const viewRight = this.camera.x + halfW;
    const viewTop = this.camera.y - halfH;
    const viewBottom = this.camera.y + halfH;

    for (const trap of this.tomb.arrowTraps || []) {
      if (trap.litTimer > 0) trap.litTimer = Math.max(0, trap.litTimer - dt);
      if (trap.cooldownTimer > 0) trap.cooldownTimer = Math.max(0, trap.cooldownTimer - dt);
      if (trap.fireFlashTimer > 0) trap.fireFlashTimer = Math.max(0, trap.fireFlashTimer - dt);

      if (
        !trap.revealed &&
        trap.padX >= viewLeft + 24 &&
        trap.padX <= viewRight - 24 &&
        trap.padY >= viewTop + 24 &&
        trap.padY <= viewBottom - 16
      ) {
        trap.revealed = true;
        trap.litTimer = 1.6 * mult;
        this._playTilePulse();
      }

      const onPad =
        this.player.onGround &&
        !this.player.isRolling() &&
        Math.abs(this.player.x - trap.padX) < 20 &&
        Math.abs(this.player.y - trap.padY) < 16;

      if (onPad && !trap.playerOnPad && trap.cooldownTimer <= 0) {
        this.projectiles.push({
          x: trap.emitterX + trap.dir * 6,
          y: trap.emitterY,
          vx: trap.dir * 520,
          vy: 0,
          radius: 5,
          life: 2.0,
          damage: 1,
          kind: "arrow",
          fromPlayer: false,
        });
        trap.cooldownTimer = 1.75;
        trap.litTimer = 0.55;
        trap.fireFlashTimer = 0.28;
        this.sound.arrowFire();
        this.particles.burst(
          trap.emitterX + trap.dir * 8,
          trap.emitterY,
          PALETTE.tombSandstone,
          6,
          110,
          0.22,
          2.5,
        );
      }
      trap.playerOnPad = onPad;
    }
  }

  _startLockedTomb(lt, stats) {
    if (!lt || lt.state !== "sealed") return;
    const mult = stats?.tileLitMult || stats?.puzzleShowMult || 1;
    lt.state = "active";
    lt.stepIndex = 0;
    lt.activeTileIndex = lt.sequence[0];
    lt.stepDuration = lt.baseWindow * mult;
    lt.stepTimer = lt.stepDuration;
    this._playTilePulse();
    this.camera.shake(4, 0.2);
    this.hud.toast(
      "Cursed Sarcophagus stirred! Step on each glowing glyph before the light shifts!",
      "warn",
      3200,
    );
  }

  _updateLockedTombs(dt, stats) {
    const mult = stats?.tileLitMult || stats?.puzzleShowMult || 1;
    for (const lt of this.tomb.lockedTombs || []) {
      for (const g of lt.glyphs) {
        if (g.litTimer > 0) g.litTimer = Math.max(0, g.litTimer - dt);
      }

      if (lt.state === "opened") {
        lt.lidOffset = Math.min(1, lt.lidOffset + dt * 2.5);
        continue;
      }
      if (lt.state !== "active") continue;

      lt.stepTimer -= dt;
      const targetGlyph = lt.glyphs[lt.activeTileIndex];
      const steppedTarget =
        targetGlyph &&
        this.player.onGround &&
        Math.abs(this.player.x - targetGlyph.x) < 24 &&
        Math.abs(this.player.y - targetGlyph.y) < 20;

      if (steppedTarget) {
        targetGlyph.litTimer = 0.35;
        this.particles.burst(targetGlyph.x, targetGlyph.y - 10, "#c39bd3", 8, 120, 0.3, 3);
        this._playTilePulse();
        lt.stepIndex += 1;

        if (lt.stepIndex >= lt.sequence.length) {
          lt.state = "opened";
          lt.activeTileIndex = -1;
          this.sound.tombUnlock();
          this.camera.shake(7, 0.3);
          const r1 = this.inventory.rollRandomLoot("outer_sand", {
            guaranteedGilded: true,
          });
          const r2 = this.inventory.rollRandomLoot("outer_sand", {
            gildedChance: 0.25,
          });
          this.pickups.push(
            new LootPickup(lt.sarcophagus.x - 22, lt.sarcophagus.y - 44, r1),
          );
          this.pickups.push(
            new LootPickup(lt.sarcophagus.x + 22, lt.sarcophagus.y - 44, r2),
          );
          this.particles.burst(
            lt.sarcophagus.x,
            lt.sarcophagus.y - 24,
            PALETTE.gold,
            22,
            200,
            0.55,
            4,
          );
          this.hud.toast(
            "Curse broken! Two ancient relics rise from the sarcophagus!",
            "good",
            3600,
          );
        } else {
          lt.activeTileIndex = lt.sequence[lt.stepIndex];
          lt.stepDuration = lt.baseWindow * mult;
          lt.stepTimer = lt.stepDuration;
        }
      } else if (lt.stepTimer <= 0) {
        lt.state = "failed";
        lt.activeTileIndex = -1;
        this.sound.tombSeal();
        this.camera.shake(10, 0.38);
        const elite = new Scarab(
          lt.sarcophagus.x,
          lt.sarcophagus.y,
          null,
          "elite_anubis",
        );
        this.scarabs.push(elite);
        this.particles.burst(
          lt.sarcophagus.x,
          lt.sarcophagus.y - 24,
          PALETTE.curseViolet,
          24,
          210,
          0.6,
          4.5,
        );
        this.particles.floatText(
          lt.sarcophagus.x,
          lt.sarcophagus.y - 68,
          "ELITE AWAKENED!",
          "#e74c3c",
        );
        this.hud.toast(
          "Too slow! The crypt seals shut and an Elite Guardian awakens!",
          "danger",
          3800,
        );
      }
    }
  }

  _render() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Camera.applyTransform resets to 1:1; apply dpr scale cleanly inside a save block
    ctx.save();
    if (this.mode === "SURFACE") {
      this.worldRenderer.renderSurface(
        ctx,
        this.surface,
        this.camera,
        { inventory: this.inventory },
        this._nearestInteractable,
        this.time,
        this.input.inputMode,
      );
      this.entityRenderer.renderPlayer(
        ctx,
        this.player,
        { satchelRatio: 0, cursedLoot: false, dreadIntensity: 0 },
        this.time,
      );
      this.entityRenderer.renderParticles(ctx, this.particles);
    } else {
      const dreadIntensity = this.diveTimer.getDreadIntensity();
      this.worldRenderer.renderTomb(
        ctx,
        this.tomb,
        this.camera,
        this._nearestInteractable,
        this.time,
        dreadIntensity,
        this.input.inputMode,
      );

      // Re-apply world transform after screen-space vignette inside renderTomb
      this.camera.applyTransform(ctx);
      this.entityRenderer.renderLootPickups(ctx, this.pickups, this.time);
      this.entityRenderer.renderFlares(ctx, this.flares, this.time);
      this.entityRenderer.renderGrapples(ctx, this.grapples, this.player);
      this.entityRenderer.renderScarabs(ctx, this.scarabs, this.time);
      this.entityRenderer.renderProjectiles(ctx, this.projectiles, this.time);
      this.entityRenderer.renderCurseStalkers(ctx, this.stalkers, this.time);
      this.entityRenderer.renderPlayer(
        ctx,
        this.player,
        {
          satchelRatio: Math.min(1, this.inventory.getSatchelUsedSlots() / 6),
          cursedLoot: this.inventory.hasCursedInSatchel(),
          dreadIntensity,
          aimStick: this.input.getAimStick(),
          inTomb: true,
        },
        this.time,
      );
      this.entityRenderer.renderParticles(ctx, this.particles);
    }
    ctx.restore();
  }
}

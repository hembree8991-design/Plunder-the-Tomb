import relicsData from "../data/relics.json";
import gearData from "../data/gear.json";
import levelsData from "../data/levels.json";

import { PALETTE, TILE, TILES } from "../world/Constants.js";
import { SurfaceWorld } from "../world/SurfaceWorld.js";
import { TombGenerator } from "../world/TombGenerator.js";

import { Input } from "../systems/Input.js";
import { Economy } from "../systems/Economy.js";
import { Inventory, isPassiveRarity } from "../systems/Inventory.js";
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
import { registerRelicDefs } from "../render/RelicIcons.js";
import { relicSheetLibrary } from "../render/RelicSheetLibrary.js";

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
    this.ctx = canvas.getContext("2d", { alpha: false });
    // Dev-only debug handle: `__pttGame.player.addMomentum(1)` etc. in console
    if (import.meta.env?.DEV && typeof window !== "undefined") {
      window.__pttGame = this;
    }
    this.fadeLayer = fadeLayer;
    this._needsInitialRender = true;
    this._statsCache = { key: "", value: null };
    this._adaptiveScale = 1;
    this._renderDpr = 1;
    this._pendingRenderResize = false;
    this._frameTimeEma = 0;
    this._slowTime = 0;
    this._fastTime = 0;
    this._adaptiveCooldown = 0;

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
    this.economy = new Economy(100000);
    this.inventory = new Inventory(relicsData, gearData, levelsData);
    // The icon-sheet roster is the whole game now: register the defs so both
    // the HTML and canvas icon paths can resolve sheet cells, and warm the
    // sheet cache while the title screen is up.
    registerRelicDefs(this.inventory.relicsData.relics);
    relicSheetLibrary.preloadIconSheets();
    this.playerStats = new PlayerStats(gearData);
    this.diveTimer = new DiveTimer();
    this.sound = new SoundFX();

    this.surface = new SurfaceWorld();
    this.tomb = null;
    this.mode = "SURFACE";
    this.divesCompleted = 0;
    this.diveKills = 0;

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
    this.shockwaves = [];
    this.groundTrails = [];
    this.decoys = [];
    this.ghostHands = [];
    this.tetherFx = [];
    this.compoundFx = [];
    this._visitedRooms = new Set();
    this._whisperTimer = 6;
    this._oilTrailTimer = 0;
    this._hireRejectTimer = 0;
    this._hireRejectStationId = null;

    this.camera = new Camera();
    this.settings = this._loadSettings();
    this.sound.muted = Boolean(this.settings.muted);
    this.sound.setVolume(this.settings.volume ?? 1);
    this.sound.musicMuted = Boolean(this.settings.musicMuted);
    this.sound.setMusicVolume(this.settings.musicVolume ?? 0.45);
    this.sound.setMusicTrack("town");
    this.camera.setShakeEnabled(this.settings.screenShake !== false);
    this._footstepTimer = 0;

    this.atlas = new SpriteAtlas();
    this.atlas.loadAll();
    this.worldRenderer = new WorldRenderer(this.atlas);
    this.entityRenderer = new EntityRenderer(this.atlas);

    this.hudLayer = hudLayer;
    this.hud = new HUD(hudLayer, toastLayer, {});
    this._hasStartedExpedition = false;

    this.modals = new Modals(modalLayer, {
      atlas: this.atlas,
      economy: this.economy,
      inventory: this.inventory,
      playerStats: this.playerStats,
      sound: this.sound,
      hud: this.hud,
      onStateChange: () => {
        this._syncHudVisibility();
        this._syncHud();
      },
      onDiveNow: () => this._enterTomb(),
      onRestartDive: () => {
        this.diveTimer.stop();
        this._enterTomb();
      },
      onAbandonDive: () => this._failTombRun(),
      onResetExpedition: () => {
        try {
          window.sessionStorage?.setItem("ptt_autostart", "1");
        } catch {
          // ignore
        }
        window.location.reload();
      },
      onOpenMainMenu: () => this._openMainMenu(),
      onStartNewGame: () => this._startNewGame(),
      onContinueGame: () => this._continueGame(),
      onReturnToTitle: () => this._returnToTitle(),
      getSettings: () => ({ ...this.settings }),
      onUpdateSettings: (patch) => this._updateSettings(patch),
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

    let autostart = false;
    try {
      autostart = window.sessionStorage?.getItem("ptt_autostart") === "1";
      if (autostart) window.sessionStorage?.removeItem("ptt_autostart");
    } catch {
      autostart = false;
    }

    if (autostart) {
      this._hasStartedExpedition = true;
      this._syncHudVisibility();
      this.hud.toast(
        "Welcome to Cairo! Walk Left to your Compound, Right to Market, or press [E] at the center Tomb to dive.",
        "info",
        4800,
      );
    } else {
      this._hasStartedExpedition = false;
      this.modals.openTitleScreen({ hasActiveSession: false });
      this._syncHudVisibility();
    }

    requestAnimationFrame((ts) => this._loop(ts));
  }

  _computeRenderDpr(width = window.innerWidth, height = window.innerHeight) {
    const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, width);
    const cssH = Math.max(1, height);
    // Keep the backing canvas around 1080p-class fill cost even on large or
    // high-DPI displays; adaptive scaling below can lower this further on slower GPUs.
    const maxPixels = 2400000;
    let dpr = rawDpr;
    const pixels = cssW * cssH * dpr * dpr;
    if (pixels > maxPixels) {
      dpr *= Math.sqrt(maxPixels / pixels);
    }
    return Math.max(0.2, dpr * this._adaptiveScale);
  }

  _applyRenderResolution() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = this._computeRenderDpr(w, h);
    this._renderDpr = dpr;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.resize(w, h, this.mode, dpr);
    this._needsInitialRender = true;
  }

  resize() {
    this._applyRenderResolution();
  }

  _updateAdaptiveResolution(rawDt) {
    if (document.hidden || this._transitioning) return;
    if (!(rawDt > 0) || rawDt >= 0.25) return;
    const ms = rawDt * 1000;
    this._frameTimeEma =
      this._frameTimeEma > 0 ? this._frameTimeEma * 0.9 + ms * 0.1 : ms;
    if (this._adaptiveCooldown > 0) {
      this._adaptiveCooldown -= rawDt;
      return;
    }
    if (this._frameTimeEma > 20.5) {
      this._slowTime += rawDt;
      this._fastTime = 0;
    } else if (this._frameTimeEma < 10.4) {
      this._fastTime += rawDt;
      this._slowTime = 0;
    } else {
      this._slowTime = Math.max(0, this._slowTime - rawDt);
      this._fastTime = 0;
    }
    if (this._slowTime > 0.7 && this._adaptiveScale > 0.5) {
      this._adaptiveScale = Math.max(0.5, this._adaptiveScale * 0.85);
      this._slowTime = 0;
      this._fastTime = 0;
      this._frameTimeEma = 0;
      this._adaptiveCooldown = 0.35;
      this._pendingRenderResize = true;
    } else if (this._fastTime > 1.8 && this._adaptiveScale < 1) {
      this._adaptiveScale = Math.min(1, this._adaptiveScale * 1.15);
      this._slowTime = 0;
      this._fastTime = 0;
      this._frameTimeEma = 0;
      this._adaptiveCooldown = 0.4;
      this._pendingRenderResize = true;
    }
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
    const ownedUpgrades = this.inventory.ownedUpgrades;
    const pedestals = this.inventory.pedestals;
    const equippedGear = this.inventory.equippedGear;
    const inTomb = this.mode === "TOMB";
    const satchelSlotsUsed = this.inventory.getSatchelUsedSlots();

    const upg = Object.entries(ownedUpgrades)
      .map(([k, v]) => `${k}:${v}`)
      .join(",");
    const ped = pedestals.map((p) => (p ? p.uid : "-")).join(",");
    const eq = Object.values(equippedGear).join(",");
    const key = `${upg}|${ped}|${eq}|${inTomb ? 1 : 0}|${satchelSlotsUsed}|${this.inventory.selectedWeapon}`;
    if (this._statsCache.key === key && this._statsCache.value) {
      return this._statsCache.value;
    }

    const computed = this.playerStats.compute({
      ownedUpgrades,
      pedestals,
      equippedGear,
      inTomb,
      satchelSlotsUsed,
      selectedWeapon: this.inventory.selectedWeapon,
    });
    this._statsCache.key = key;
    this._statsCache.value = computed;
    return computed;
  }

  _loadSettings() {
    const defaults = {
      muted: false,
      volume: 1,
      musicMuted: false,
      musicVolume: 0.45,
      showBuffs: true,
      screenShake: true,
    };
    try {
      const raw = window.localStorage?.getItem("ptt_settings");
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        muted: Boolean(parsed.muted),
        volume: typeof parsed.volume === "number" ? parsed.volume : 1,
        musicMuted: Boolean(parsed.musicMuted),
        musicVolume: typeof parsed.musicVolume === "number" ? parsed.musicVolume : 0.45,
        showBuffs: parsed.showBuffs !== false,
        screenShake: parsed.screenShake !== false,
      };
    } catch {
      return defaults;
    }
  }

  _saveSettings() {
    try {
      window.localStorage?.setItem("ptt_settings", JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota/private mode errors
    }
  }

  _updateSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this.sound.muted = Boolean(this.settings.muted);
    this.sound.setVolume(this.settings.volume ?? 1);
    this.sound.musicMuted = Boolean(this.settings.musicMuted);
    this.sound.setMusicVolume(this.settings.musicVolume ?? 0.45);
    this.camera.setShakeEnabled(this.settings.screenShake !== false);
    this._saveSettings();
    this._syncHud();
  }

  _syncHudVisibility() {
    if (!this.hudLayer) return;
    const hide = this.modals?.isTitleFlow?.() || !this._hasStartedExpedition;
    this.hudLayer.style.display = hide ? "none" : "";
  }

  _startNewGame() {
    if (this._hasStartedExpedition) {
      try {
        window.sessionStorage?.setItem("ptt_autostart", "1");
      } catch {
        // ignore
      }
      window.location.reload();
      return;
    }
    this._hasStartedExpedition = true;
    this.input.clearAll();
    this.modals.close();
    this._syncHudVisibility();
    this.hud.toast(
      "Welcome to Cairo! Walk Left to your Compound, Right to Market, or press [E] at the center Tomb to dive.",
      "info",
      4800,
    );
  }

  _continueGame() {
    this._hasStartedExpedition = true;
    this.input.clearAll();
    this.modals.close();
    this._syncHudVisibility();
  }

  _returnToTitle() {
    if (this._transitioning) return;
    this.input.clearAll();
    this.sound.setMusicTrack("town");
    this.modals.openTitleScreen({ hasActiveSession: this._hasStartedExpedition });
    this._syncHudVisibility();
  }

  _openMainMenu() {
    if (this._transitioning) return;
    this.input.clearAll();
    this.modals.openMainMenu({
      mode: this.mode,
      player: this.player,
      divesCompleted: this.divesCompleted,
    });
    this.modals.setGamepadFocus(true);
    this._syncHudVisibility();
  }

  _syncHud() {
    this.hud.update({
      player: this.player,
      inventory: this.inventory,
      showBuffs: this.settings.showBuffs !== false,
      mode: this.mode,
      diveKills: this.diveKills,
      killRarityChance: this.inventory.getKillRarityChance(this.diveKills),
    });
  }

  _fadeTransition(fn) {
    if (this._transitioning) return;
    this._transitioning = true;
    this.input.clearAll();
    this.fadeLayer.classList.add("fade-in");
    setTimeout(() => {
      fn();
      this._applyRenderResolution();
      this.camera.snap(this.player.x, this.player.y - 40, this._getWorldBounds());
      this._syncHud();
      setTimeout(() => {
        this.fadeLayer.classList.remove("fade-in");
        this._transitioning = false;
      }, 120);
    }, 240);
  }

  _openInventoryModal() {
    if (this.modals.isOpen() || this._transitioning) return;
    const gpMode = this.input.inputMode === "gamepad";
    this.input.clearAll();
    this.modals.openInventory({ mode: this.mode });
    this.modals.setGamepadFocus(gpMode);
  }

  _playTilePulse() {
    if (this.time - this._lastTilePulseAt < 0.08) return;
    this._lastTilePulseAt = this.time;
    this.sound.tilePulse();
  }

  _getCurrentLevelId() {
    return this.inventory.getLevelByIndex(this.tomb?.level || 1).id;
  }

  _getEnemyMomentumGain(s) {
    if (!s) return 0.03;
    if (s.isElite || s.isEnhanced) return 0.14;
    if (
      s.kind === "anubis" ||
      s.kind === "spearcroc" ||
      s.kind === "censer_mummy" ||
      s.kind === "gilded_sphinx"
    ) {
      return 0.08;
    }
    if (
      s.kind === "mummy" ||
      s.kind === "toad" ||
      s.kind === "damp_mummy" ||
      s.kind === "painted_ushabti" ||
      s.kind === "bastet_dancer"
    ) {
      return 0.05;
    }
    return 0.03;
  }

  _awardMomentum(pct, sourceLabel = null, { toCap = false } = {}) {
    if (this.mode !== "TOMB") return;
    const stats = this._getCurrentStats();
    // toCap fills momentum straight to the 85% cap, latching the max-speed
    // overdrive (rainbow burst + permanent +10%) instead of a flat gain.
    const fillToCap =
      toCap && !stats.uncappedMomentum && !this.player.maxSpeedActive;
    const amount = fillToCap ? 0.85 : pct;
    if (!amount || amount <= 0) return;
    const res = this.player.addMomentum(amount, stats.uncappedMomentum);
    if (res.added <= 0) return;
    if (!res.hitMaxSpeed) this.sound.speedBoost();
    const pctInt = Math.round(res.added * 100);
    this.shockwaves.push({
      x: this.player.cx,
      y: this.player.cy,
      maxRadius: 42,
      color: PALETTE.gold,
      life: 0.28,
      maxLife: 0.28,
    });
    this.particles.burst(
      this.player.cx - (this.player.facing || 1) * 10,
      this.player.cy,
      "#f8dc81",
      7,
      115,
      0.28,
      2.6,
    );
    if (!fillToCap) {
      this.particles.floatText(
        this.player.x,
        this.player.top - 16,
        sourceLabel ? `⚡ +${pctInt}% ${sourceLabel}` : `⚡ +${pctInt}% SPD`,
        PALETTE.gold,
      );
    }
    if (res.hitMaxSpeed) {
      // Momentum cap reached — speed-boost whoosh + rainbow burst + permanent
      // +10% until damaged. The speed_boost SFX is the max-speed cue here, so
      // it is intentionally the only sound played on this award.
      this.sound.speedBoost();
      this.camera.shake(3, 0.18);
      this.particles.floatText(
        this.player.x,
        this.player.top - 34,
        "🌈 MAX SPEED! +10%",
        "#ff6bd6",
      );
      this.particles.burst(this.player.cx, this.player.cy, "#ff6bd6", 14, 190, 0.4, 3);
    }
    this._syncHud();
  }

  _onEnemyKilled(s) {
    this.sound.enemyDie(s?.kind, s?.isElite);
    if (this.mode === "TOMB") {
      this.diveKills += 1;
      // Failed-trial guardians give loot & gold but no momentum.
      if (!s.tombGuardian) {
        this._awardMomentum(this._getEnemyMomentumGain(s));
      }
    }
    const burstColor = s.isElite
      ? PALETTE.gold
      : s.kind === "scorpion" || s.kind === "snake"
        ? "#66ff66"
        : s.kind === "toad" || s.kind === "croc" || s.kind === "spearcroc"
          ? "#4db6ac"
          : s.kind === "damp_mummy"
            ? "#5dade2"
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
      this.economy.earn(40);
      const levelId = this._getCurrentLevelId();
      const bonus = this.inventory.rollRandomLoot(levelId, { gildedChance: 0.5 });
      this.pickups.push(new LootPickup(s.x, s.y, bonus));
      this.particles.floatText(s.x, s.y - s.h - 24, "+40g ELITE!", PALETTE.gold);
      this.hud.toast("Elite Guardian defeated! +40g & bonus relic!", "good", 3400);
      this._syncHud();
    }

    if (this.mode === "TOMB") {
      const stats = this._getCurrentStats();
      if (stats.passives.has("blood_tether")) {
        let best = null;
        let bestDist = 420;
        for (const lp of this.pickups) {
          if (lp.collected) continue;
          const d = Math.hypot(lp.x - this.player.cx, lp.y - 12 - this.player.cy);
          if (d < bestDist) {
            bestDist = d;
            best = { x: lp.x, y: lp.y - 12 };
          }
        }
        for (const other of this.scarabs) {
          if (!other.alive || other === s) continue;
          const d = Math.hypot(other.cx - this.player.cx, other.cy - this.player.cy);
          if (d < bestDist) {
            bestDist = d;
            best = { x: other.cx, y: other.cy };
          }
        }
        if (best) {
          const dx = best.x - this.player.cx;
          const dy = best.y - this.player.cy;
          const len = Math.hypot(dx, dy) || 1;
          this.player.vx = (dx / len) * 640;
          this.player.vy = (dy / len) * 520 - 120;
          this.player.onGround = false;
          this.player.sprintBurstTimer = 1.4;
          this.tetherFx.push({
            x1: this.player.cx,
            y1: this.player.cy,
            x2: best.x,
            y2: best.y,
            color: PALETTE.crimsonVelvetBright,
            life: 0.35,
            maxLife: 0.35,
          });
        }
      }

      if (stats.passives.has("stalkers_blink") && this.stalkers.length > 0) {
        const halfW = this.camera.viewWidth / (2 * this.camera.zoom);
        const halfH = this.camera.viewHeight / (2 * this.camera.zoom);
        let blinkedAny = false;
        for (const st of this.stalkers) {
          if (
            Math.abs(st.x - this.camera.x) <= halfW &&
            Math.abs(st.y - this.camera.y) <= halfH
          ) {
            st.stun(2.0);
            st.bump((st.x >= this.player.x ? 1 : -1) * 180, -80);
            this.particles.floatText(st.x, st.y - 58, "BLINKED!", "#a29bfe");
            blinkedAny = true;
          }
        }
        if (blinkedAny) {
          this.sound.flarePop();
          this.shockwaves.push({
            x: this.player.cx,
            y: this.player.cy,
            maxRadius: 220,
            color: "#a29bfe",
            life: 0.36,
            maxLife: 0.36,
          });
        }
      }
      this._syncHud();
    }
  }

  _damagePlayer(
    amount,
    knockX,
    knockY,
    burstColor = "#c94a3c",
    shakeMag = 6,
    { ignoreRoll = false } = {},
  ) {
    // Guard: NaN knockback/amount would poison player velocity and break rendering.
    if (!Number.isFinite(knockX)) knockX = 0;
    if (!Number.isFinite(knockY)) knockY = 0;
    if (
      this.player.sandFormTimer > 0 ||
      (!ignoreRoll && this.player.isRolling()) ||
      this.player.invulnTimer > 0 ||
      this.player.dead
    ) {
      return false;
    }

    const stats = this._getCurrentStats();
    if (stats.grappleInvuln && this.grapples?.some((g) => g.state === "pulling")) {
      return false;
    }
    if (stats.satchel === "aegis_scarab_harness" && !this._aegisUsedThisDive) {
      this._aegisUsedThisDive = true;
      this.player.invulnTimer = 1.0;
      this.sound.tombUnlock?.();
      this.particles.burst(this.player.cx, this.player.cy, PALETTE.gold, 14, 150, 0.4, 3.5);
      this.particles.floatText(this.player.x, this.player.top - 12, "AEGIS SHIELD!", PALETTE.gold);
      return false;
    }
    if (
      stats.deathBailout &&
      !this._bailoutUsedThisDive &&
      this.player.hp - amount <= 0 &&
      this.tomb?.extractionRope
    ) {
      this._bailoutUsedThisDive = true;
      this.player.hp = Math.min(this.player.maxHp, 2);
      this.player.invulnTimer = 2.0;
      this.player.x = this.tomb.extractionRope.x;
      this.player.y = this.tomb.extractionRope.bottomY;
      this.player.vx = 0;
      this.player.vy = 0;
      // Keep half the haul on Hollow King bailout
      if (this.inventory.satchel.length > 1) {
        const keep = Math.ceil(this.inventory.satchel.length / 2);
        this.inventory.satchel.splice(keep);
      }
      this.sound.tombUnlock?.();
      this.hud.toast("Canopic Jar bailout! Teleported to Extraction with half your haul!", "warn", 4000);
      return false;
    }
    const kbMult = stats.knockbackTakenMult ?? 1;
    knockX *= kbMult;
    knockY *= kbMult;
    if (
      stats.passives.has("sacrificial_idol") &&
      this.player.hp - amount <= 0 &&
      this.inventory.satchel.length > 0
    ) {
      const burned = this.inventory.removeHighestValueSatchelRelic();
      this.player.hp = Math.min(this.player.maxHp, 2);
      this.player.invulnTimer = 1.6;
      this.player.vx = knockX * 0.4;
      this.player.vy = -220;
      this._triggerShockwave(this.player.cx, this.player.cy, 650, 4, PALETTE.gold, 420, true);
      for (const st of this.stalkers) st.stun(3.0);
      this.sound.tombUnlock();
      this.hud.toast(
        `Sacrificial Idol vaporized ${burned.name} to save your life!`,
        "warn",
        3800,
      );
      this._syncHud();
      return true;
    }

    const hit = this.player.takeDamage(amount, knockX, knockY, { ignoreRoll });
    if (!hit) return false;

    const lostMomentum = this.player.resetMomentum?.() || 0;
    if (lostMomentum > 0) {
      this.particles.burst(this.player.cx, this.player.cy, "#ff7675", 10, 140, 0.35, 3);
      this.particles.floatText(this.player.x, this.player.top - 22, "SPEED LOST!", "#ff7675");
    }

    this.sound.hurt();
    this.camera.shake(shakeMag, 0.24);
    this.particles.burst(this.player.cx, this.player.cy, burstColor, 12, 150, 0.4, 3.5);

    if (this.inventory.getActiveCurseIds().has("shatter_bound")) {
      const cracked = this.inventory.crackRandomSatchelRelic();
      if (cracked) {
        this.hud.toast(
          `Shatter-Bound Curse! ${cracked.relic.name} cracked (${cracked.oldLabel} → ${cracked.newLabel})!`,
          "danger",
          3200,
        );
      }
    }
    return true;
  }

  _triggerShockwave(x, y, radius, damage, color, knockForce = 340, stun = false) {
    this.shockwaves.push({
      x,
      y,
      maxRadius: radius,
      color,
      life: 0.34,
      maxLife: 0.34,
    });
    this.camera.shake(6, 0.2);
    for (const s of this.scarabs) {
      if (!s.alive) continue;
      const dist = Math.hypot(s.cx - x, s.cy - y);
      if (dist <= radius) {
        const dir = s.cx >= x ? 1 : -1;
        if (damage > 0) {
          const died = s.takeDamage(damage, dir * knockForce, -260);
          if (died) {
            this._onEnemyKilled(s);
          } else {
            this.sound.enemyHit();
            if (stun) s.stun(1.8);
          }
          this.particles.floatText(s.x, s.y - s.h - 6, `-${damage}`, color);
        } else {
          s.vx = dir * knockForce * s.knockResist;
          s.vy = -220 * s.knockResist;
          if (stun) s.stun(1.8);
        }
      }
    }
  }

  _spawnBoneShrapnel(x, y) {
    const angles = [-2.6, -2.0, -1.1, -0.5];
    for (const a of angles) {
      this.projectiles.push({
        x,
        y,
        vx: Math.cos(a) * 380,
        vy: Math.sin(a) * 380,
        radius: 5,
        life: 0.55,
        damage: 1,
        kind: "bone",
        fromPlayer: true,
      });
    }
  }

  _onRelicPickedUp(relic, stats) {
    if (stats.passives.has("mummy_wrappings")) {
      for (const dir of [-1, 1]) {
        this.projectiles.push({
          x: this.player.cx + dir * 12,
          y: this.player.cy,
          vx: dir * 540,
          vy: 0,
          radius: 10,
          life: 0.65,
          damage: 0,
          kind: "bandage",
          fromPlayer: true,
        });
      }
    }
    if (stats.passives.has("scarab_burst")) {
      for (let i = 0; i < 3; i++) {
        this.projectiles.push({
          x: this.player.cx,
          y: this.player.cy - 6,
          vx: (-1 + i) * 140,
          vy: -220 - i * 25,
          radius: 7,
          life: 2.2,
          damage: 2,
          kind: "homing_scarab",
          fromPlayer: true,
        });
      }
    }
    if (stats.passives.has("sand_form")) {
      this.player.sandFormTimer = 1.5;
      this.particles.burst(this.player.cx, this.player.cy, PALETTE.surfaceSand, 14, 150, 0.45, 3.5);
    }
    if (stats.passives.has("gravity_pop") && !this.player.onGround) {
      this._triggerShockwave(this.player.cx, this.player.y, 130, 1, "#5dade2", 300);
      this.player.vy = stats.jumpVelocity * 0.92;
      this.sound.boostJump();
    }
    if (stats.passives.has("cursed_magnet")) {
      this.diveTimer.advance(2.0);
      this.particles.floatText(this.player.x, this.player.top - 10, "+2s DREAD", PALETTE.curseViolet);
    }
  }

  _applyDamp(stacks = 1) {
    const stats = this._getCurrentStats();
    if (stats.waterSlowImmune) {
      this.particles.floatText(this.player.x, this.player.top - 10, "WATER IMMUNE", "#48dbfb");
      return;
    }
    this.player.applyDamp(stacks, 5.5, 5);
    this.player.dampHitCooldown = 0.9;
    this.sound.splash();
    this.particles.burst(this.player.cx, this.player.cy, "#48dbfb", 10, 130, 0.35, 3);
    const pct = Math.round(this.player.getDampSlowPct() * 100);
    this.particles.floatText(
      this.player.x,
      this.player.top - 10,
      `DAMP ×${this.player.dampStacks} (-${pct}%)`,
      "#48dbfb",
    );
    this._syncHud();
  }

  // Censer Mummy burn: 3s DoT, 1 damage per second, applied on melee hits
  // and on body contact (only when the underlying hit lands).
  _applyBurn() {
    if (this.player.dead) return;
    this.player.applyBurn(3.0);
    this.sound.burn();
    this.particles.burst(this.player.cx, this.player.cy, "#ff8822", 12, 140, 0.4, 3.5);
    this.particles.floatText(this.player.x, this.player.top - 10, "BURNING!", "#ff8822");
    this._syncHud();
  }

  _updateBurn(dt) {
    if (!this.player || this.player.dead || !(this.player.burnTimer > 0)) return;
    this.player.burnTimer = Math.max(0, this.player.burnTimer - dt);
    this.player.burnTickTimer -= dt;
    if (this.player.burnTimer <= 0) {
      this.player.burnTickTimer = 0;
      return;
    }
    if (this.player.burnTickTimer <= 0) {
      this.player.burnTickTimer = this.player.burnTickInterval || 1.0;
      if (this.player.takeBurnDamage(1)) {
        this.sound.burn();
        this.camera.shake(3, 0.15);
        this.particles.burst(this.player.cx, this.player.cy, "#ff6b2b", 10, 150, 0.35, 3);
        this.particles.floatText(this.player.x, this.player.top - 12, "1 🔥", "#ff8822");
        this._syncHud();
      }
    }
  }

  _collectPickup(item, stats) {
    if (!item || item.collected) return false;
    let plinthGauntlet = null;
    if (item.plinthRoomId && this.tomb?.plinthGauntlets) {
      plinthGauntlet = this.tomb.plinthGauntlets.find((r) => r.id === item.plinthRoomId) || null;
      if (plinthGauntlet && plinthGauntlet.triggered) return false;
    }
    if (!this.inventory.addToSatchel(item.relic)) return false;
    item.collected = true;
    this.sound.pickup();
    const color =
      item.relic.cursed
        ? "#e74c3c"
        : item.relic.rarity === "mythic"
          ? "#7ef9ff"
          : item.relic.rarity === "royal"
            ? "#e056fd"
            : item.relic.rarity === "gilded"
              ? PALETTE.gold
              : PALETTE.verdigris;
    const tag =
      item.relic.cursed
        ? "+CURSED Relic!"
        : item.relic.rarity === "mythic"
          ? "+Mythic Relic!"
          : item.relic.rarity === "royal"
            ? "+Royal Relic!"
            : item.relic.rarity === "gilded"
              ? "+Gilded Relic!"
              : "+Relic";
    this.particles.burst(item.x, item.y - 12, color, 10, 130, 0.4, 3.5);
    this.particles.floatText(item.x, item.y - 26, tag, color);
    this._onRelicPickedUp(item.relic, stats);

    if (plinthGauntlet && !plinthGauntlet.triggered) {
      this._triggerPlinthGauntlet(plinthGauntlet, item);
    }

    if (item.risingTideRoomId && this.tomb?.risingTideRooms) {
      const rt = this.tomb.risingTideRooms.find((r) => r.id === item.risingTideRoomId);
      if (rt && rt.state === "idle") {
        rt.state = "flooding";
        this.sound.rumble();
        this.sound.waveSurge();
        this.camera.shake(8, 0.45);
        this.hud.toast(
          "The vault drains burst open! Grab what you dare and climb out!",
          "warn",
          4000,
        );
      }
    }
    return true;
  }

  _enterTomb() {
    this.sound.doorOpen();
    this.sound.setMusicTrack("tomb");
    this._fadeTransition(() => {
      this.mode = "TOMB";
      this.diveKills = 0;
      const levelDef = this.inventory.getSelectedLevelDef();
      const baseTimer = this.inventory.getLevelDef("outer_sand").hiddenTimer;
      this.tomb = TombGenerator.generate({
        seed: Date.now() ^ Math.floor(Math.random() * 999999),
        level: levelDef.index,
        upgradeTierCount: this.inventory.getOwnedUpgradeTierCount(),
        tileConfig: levelDef.tileConfig,
      });

      const stats = this._getCurrentStats();
      this.player.resetForMode(
        this.tomb.spawn.x,
        this.tomb.spawn.y,
        stats.maxHp,
        stats.selectedWeapon,
        stats.ownedWeapons,
      );

      this.scarabs = this.tomb.scarabSpawns.map((sp) => {
        const sc = new Scarab(sp.x, sp.y, sp.roomId, sp.kind || "scarab");
        sc.plinthRoomId = sp.plinthRoomId || null;
        return sc;
      });
      this.pickups = this.tomb.lootSpawns.map((lp) => {
        const pickup = new LootPickup(
          lp.x,
          lp.y,
          this.inventory.rollRandomLoot(levelDef.id, {
            guaranteedGilded: lp.guaranteedGilded,
            gildedChance: lp.gildedChance,
            minRarity: lp.minRarity || null,
            forceCursed: Boolean(lp.forceCursed),
            forbidCursed: Boolean(lp.forbidCursed),
          }),
        );
        pickup.risingTideRoomId = lp.risingTideRoomId || null;
        pickup.plinthRoomId = lp.plinthRoomId || null;
        pickup.plinthTier = lp.plinthTier || null;
        pickup.plinthIndex = lp.plinthIndex ?? -1;
        return pickup;
      });
      this.projectiles = [];
      this._stalkerImmuneShotIds.clear();
      this.stalkers = [];
      this.flares = [];
      this.grapples = [];
      this.particles.clear();
      this.shockwaves = [];
      this.groundTrails = [];
      this.decoys = [];
      this.ghostHands = [];
      this.tetherFx = [];
      this._visitedRooms = new Set();
      if (this.tomb.rooms[0]?.id) this._visitedRooms.add(this.tomb.rooms[0].id);
      this._whisperTimer = 6;
      this._oilTrailTimer = 0;
      this._aegisUsedThisDive = false;
      this._bailoutUsedThisDive = false;
      this._flameGraceTimer = 0;

      this.diveTimer.start(
        {
          divesCompleted: this.divesCompleted,
          ownedUpgradeTiers: this.inventory.getOwnedUpgradeTierCount(),
          mountedPedestals: this.inventory.getMountedPedestalCount(),
          extraSeconds: stats.extraDiveSeconds,
        },
        levelDef.hiddenTimer || baseTimer,
      );

      this.hud.toast(
        `Entered ${levelDef.name}. Reach the Extraction Rope to bank your loot!`,
        "info",
        3800,
      );
    });
  }

  _extractFromTomb() {
    this.diveTimer.stop();
    this.sound.extract();
    this.sound.setMusicTrack("town");
    const kills = this.diveKills || 0;
    const levelId = this._getCurrentLevelId();
    const killBonus = this.inventory.applyKillRarityBonus(kills, levelId);
    const banked = this.inventory.bankSatchel();
    this.diveKills = 0;
    this.divesCompleted += 1;
    const shopRes = this.inventory.recordRunCompleted();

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
      this.shockwaves = [];
      this.groundTrails = [];
      this.decoys = [];
      this.ghostHands = [];
      this.tetherFx = [];
      this._visitedRooms.clear();
      const stats = this._getCurrentStats();
      this.player.resetForMode(
        this.surface.spawnX,
        this.surface.groundY,
        stats.maxHp,
        stats.selectedWeapon,
        stats.ownedWeapons,
      );
      this.modals.openExtractionSummary(
        banked,
        this.divesCompleted,
        shopRes.refreshed,
        killBonus,
      );
      this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
    });
  }

  _failTombRun() {
    this.diveTimer.stop();
    this.sound.death();
    this.sound.setMusicTrack("town");
    this.diveKills = 0;
    const stats = this._getCurrentStats();
    let keptRelic = null;
    if (stats.keepBestOnDeath && this.inventory.satchel.length > 0) {
      keptRelic = this.inventory.removeHighestValueSatchelRelic();
      if (keptRelic) {
        if (keptRelic.source === "batch1") {
          this.inventory.revealedVault.push(keptRelic);
        } else {
          this.inventory.dirtyVault.push(keptRelic);
        }
      }
    }
    const lost = this.inventory.loseSatchel();
    const shopRes = this.inventory.recordRunCompleted();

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
      this.shockwaves = [];
      this.groundTrails = [];
      this.decoys = [];
      this.ghostHands = [];
      this.tetherFx = [];
      this._visitedRooms.clear();
      const stats = this._getCurrentStats();
      this.player.resetForMode(
        this.surface.spawnX,
        this.surface.groundY,
        stats.maxHp,
        stats.selectedWeapon,
        stats.ownedWeapons,
      );
      this.modals.openExpeditionLost(lost, shopRes.refreshed);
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
    const closePressed =
      this.input.justPressed("Escape") ||
      this.input.gpJustPressed("back") ||
      this.input.gpJustPressed("menu");

    if (closePressed) {
      if (this.modals.activeType === "title") {
        // Stay on the Title Screen; pressing Esc/B does not dismiss it
        return;
      }
      if (!this.modals.locked) {
        if (this.modals._returnTo === "title") {
          this.modals.openTitleScreen({ hasActiveSession: this._hasStartedExpedition });
          this._syncHudVisibility();
        } else if (this.modals._returnTo === "menu" || this.modals._openedFromMenu) {
          this._openMainMenu();
        } else {
          this.modals.close();
        }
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

    if (this.modals.activeType === "inventory") {
      if (
        this.input.justPressed("KeyI") ||
        this.input.justPressed("Tab") ||
        this.input.gpJustPressed("inventory")
      ) {
        if (this.modals._returnTo === "menu" || this.modals._openedFromMenu) {
          this._openMainMenu();
        } else {
          this.modals.close();
        }
        this.input.clearAll();
        return;
      }
      if (this.input.gpJustPressed("tabPrev")) {
        this.modals.cycleInventoryTab(-1);
        return;
      }
      if (this.input.gpJustPressed("tabNext")) {
        this.modals.cycleInventoryTab(1);
        return;
      }
    }

    if (this.modals.activeType === "market") {
      if (this.input.gpJustPressed("tabPrev")) {
        this.modals.cycleMarketTab(-1);
        return;
      }
      if (this.input.gpJustPressed("tabNext")) {
        this.modals.cycleMarketTab(1);
        return;
      }
      if (this.input.gpJustPressed("attack")) {
        this.modals.clickBySelector("#sell-all-common");
        return;
      }
    }

    if (this.modals.activeType === "compendium") {
      if (this.input.gpJustPressed("tabPrev")) {
        this.modals.cycleCompendiumTab(-1);
        return;
      }
      if (this.input.gpJustPressed("tabNext")) {
        this.modals.cycleCompendiumTab(1);
        return;
      }
    }

    if (
      this.input.gpJustPressed("confirm") ||
      this.input.justPressed("Enter") ||
      this.input.justPressed("Space")
    ) {
      const wasOpen = this.modals.isOpen();
      this.modals.activateFocused();
      if (wasOpen && !this.modals.isOpen()) {
        this.input.clearAll();
      }
    }
  }

  _loop(ts) {
    if (this._pendingRenderResize) {
      this._pendingRenderResize = false;
      this._applyRenderResolution();
    }
    const rawDt = this._lastTs ? (ts - this._lastTs) / 1000 : 0.016;
    this._lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.time += dt;
    const pausedTypes = ["title", "menu", "options", "credits"];
    if (!(this.modals.isOpen() && pausedTypes.includes(this.modals.activeType))) {
      this._updateCompoundLine(dt);
    }

    this.input.poll(dt);
    if (this.input.inputMode !== this._lastInputMode) {
      this._lastInputMode = this.input.inputMode;
      this._syncHud();
    }
    if (this.input.inputMode === "gamepad") {
      this.sound.unlock();
    }

    let marketProximity = 0;
    if (this.mode === "SURFACE" && !this.modals.isTitleFlow()) {
      if (this.modals.activeType === "market") {
        marketProximity = 1;
      } else {
        // Full crowd ambience across the market footprint, fading gently outside it
        const dist = Math.abs(this.player.x - 3260);
        const outside = Math.max(0, dist - 320);
        marketProximity = Math.max(0, Math.min(1, 1 - outside / 620));
      }
    }
    const audioPaused =
      this.modals.isOpen() && ["menu", "options", "credits"].includes(this.modals.activeType);
    this.sound.update(dt, { marketProximity, paused: audioPaused });

    if (!this._transitioning) {
      if (
        (this.input.justPressed("KeyM") && !this.modals.isOpen()) ||
        this.input.gpJustPressed("mute")
      ) {
        this._updateSettings({ muted: !this.sound.muted });
        if (this.modals.isOpen()) {
          this.modals.refreshCurrentView();
        }
      }

      if (this.modals.isOpen()) {
        this._handleModalInput();
      } else {
        if (this.input.justPressed("Escape") || this.input.gpJustPressed("menu")) {
          this._openMainMenu();
        } else if (
          this.input.justPressed("KeyI") ||
          this.input.justPressed("Tab") ||
          this.input.gpJustPressed("inventory")
        ) {
          this._openInventoryModal();
        } else {
          this._updateGameplay(dt);
        }
      }
    }

    if (!this.modals.isTitleFlow() || this._needsInitialRender) {
      this._render();
      this._needsInitialRender = false;
    }
    this.input.endFrame();
    this._updateAdaptiveResolution(rawDt);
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
          this.particles.burst(p.x, p.y, PALETTE.surfaceSandDark, 5, 80, 0.28, 3);
        }
        if (
          this.mode === "TOMB" &&
          this.inventory.getActiveCurseIds().has("haunted_satchel")
        ) {
          this.ghostHands.push({
            x: p.x,
            y: p.y,
            life: 3.5,
            maxLife: 3.5,
            hitCooldown: 0,
          });
        }
      },
      onLand: (p, info) => {
        this.sound.land();
        this.particles.burst(p.x, p.y, PALETTE.surfaceSandDark, 4, 70, 0.22, 2.5);
        if (this.mode === "TOMB" && info) {
          if (info.wasPlunging) {
            this.sound.rockBreak();
            this._triggerShockwave(
              p.cx,
              p.y,
              135 + stats.plungeRadiusBonus,
              2,
              PALETTE.gold,
              380,
            );
            p.plungeHopTimer = 0.28;
          }
          if (info.fallTime > 1.0 && stats.passives.has("canopic_meteor")) {
            this.sound.rockBreak();
            this._triggerShockwave(
              p.cx,
              p.y,
              140 + stats.plungeRadiusBonus,
              2,
              "#f39c12",
              420,
            );
          }
        }
      },
      onRoll: (p) => {
        this.sound.roll();
        this.particles.burst(p.x, p.y - 6, PALETTE.tombSandstone, 7, 100, 0.3, 3);
        if (this.mode === "TOMB" && stats.passives.has("ka_decoy")) {
          this.decoys = [
            {
              x: p.x,
              y: p.y,
              cx: p.x,
              cy: p.y - 21,
              w: 24,
              h: 42,
              life: 5.0,
              maxLife: 5.0,
            },
          ];
        }
      },
      onSwing: (p, info) => {
        this.sound.swing();
        if (
          this.mode === "TOMB" &&
          stats.gear.pickaxe === "khamsin_crowbar" &&
          info?.isSprinting
        ) {
          p.vx = p.facing * 520;
          p.vy = Math.min(p.vy, -80);
          this.projectiles.push({
            x: p.cx + p.facing * 18,
            y: p.cy,
            vx: p.facing * 620,
            vy: 0,
            radius: 18,
            life: 0.32,
            damage: 0,
            kind: "wind",
            fromPlayer: true,
            hitIds: new Set(),
          });
          this.particles.burst(p.cx, p.cy, "#dff9fb", 10, 180, 0.3, 3);
        }
      },
      onGrappleRelease: (p, zip) => {
        if (this.mode !== "TOMB" || !zip) return;
        const whipStun = (color) => {
          const bx = p.cx - p.facing * 65;
          for (const s of this.scarabs) {
            if (s.alive && Math.hypot(s.cx - bx, s.cy - p.cy) <= 150) {
              s.stun(2.2);
              this.particles.floatText(s.x, s.y - s.h - 8, "WHIPPED!", color);
            }
          }
          this.tetherFx.push({
            x1: p.cx,
            y1: p.cy,
            x2: p.cx - p.facing * 110,
            y2: p.cy - 10,
            color,
            life: 0.25,
            maxLife: 0.25,
          });
        };
        if (
          stats.gear.grapple === "linen_whip_grapple" &&
          zip.anchorY < zip.startY - 24
        ) {
          p.vx += p.facing * 260;
          whipStun("#efe0c0");
        }
        if (zip.diveKick) {
          this.sound.rockBreak();
          this._triggerShockwave(
            p.cx,
            p.y,
            120 + stats.plungeRadiusBonus,
            2,
            "#2ecc71",
            340,
          );
        }
        if (stats.passives.has("grapple_snap")) {
          whipStun(PALETTE.gold);
        }
      },
      onSelectMainWeapon: (p, weaponId) => {
        if (this.inventory.selectMainWeapon(weaponId)) {
          this.hud.toast(
            weaponId === "pistol"
              ? "Pistol equipped — locked in for your next dive"
              : weaponId === "scepter"
                ? "Scepter equipped — locked in for your next dive"
                : "Shotgun equipped — locked in for your next dive",
            "info",
            1600,
          );
          this._syncHud();
        }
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
            damage: Math.max(1, Number((1 * (stats.shotgunDamageMult || 1)).toFixed(2))),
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
      onShootPistol: (p, angle) => {
        this.sound.pistolShot();
        this.camera.shake(1.6, 0.06);
        const muzzleX = p.cx + Math.cos(angle) * 18;
        const muzzleY = p.y - 26 + Math.sin(angle) * 18;
        const speed = 980;
        this.projectiles.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3,
          life: 0.5,
          damage: 1,
          kind: "bullet",
          fromPlayer: true,
          ricochet: Boolean(stats.pistolRicochet),
          ricochetUsed: false,
          hitIds: new Set(),
        });
        this.particles.burst(muzzleX, muzzleY, "#fff3c4", 4, 130, 0.12, 2);
        // Tiny brass casing ejects from the slide
        this.particles.items.push({
          x: muzzleX,
          y: muzzleY,
          vx: -p.facing * (50 + Math.random() * 35),
          vy: -(90 + Math.random() * 35),
          color: "#d4af37",
          size: 2.2,
          life: 0.45,
          maxLife: 0.45,
          gravity: 520,
        });
        this._syncHud();
      },
      onShootScepter: (p, angle) => {
        this.sound.scepterAttack();
        this.camera.shake(2.2, 0.1);
        const muzzleX = p.cx + Math.cos(angle) * 20;
        const muzzleY = p.y - 26 + Math.sin(angle) * 20;
        const speed = 460;
        this.projectiles.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 11,
          life: 1.5,
          damage: 2,
          kind: "arcane",
          fromPlayer: true,
          pierce: Boolean(stats.scepterPierce),
          chain: Boolean(stats.scepterChain),
          chainUsed: false,
          hitIds: new Set(),
        });
        this.particles.burst(muzzleX, muzzleY, "#b39ddb", 8, 120, 0.25, 2.5);
      },
      onPistolReloadStart: () => {
        this.sound.pistolReload();
        this._syncHud();
      },
      onPistolReloaded: () => {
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
        let variant = "standard";
        if (stats.gear.flares === "brimstone_hop_flares" && dir.y > 0.45) {
          variant = "brimstone";
          p.vy = stats.jumpVelocity * 1.25;
          p.onGround = false;
        } else if (stats.gear.flares === "sun_track_flares") {
          variant = "sun_track";
        } else if (stats.gear.flares === "eclipse_breaker_flares") {
          variant = "eclipse";
        }

        const vx =
          variant === "eclipse"
            ? dir.x * 760
            : variant === "brimstone"
              ? 0
              : dir.x * 480 + p.vx * 0.25;
        const vy =
          variant === "eclipse"
            ? dir.y * 760
            : variant === "brimstone"
              ? 280
              : dir.y * 480 - 90;

        this.flares.push(
          new Flare(
            p.cx,
            p.cy - 4,
            vx,
            vy,
            stats.flareStunRadius,
            stats.flareStunDuration,
            variant,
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
        const avarice = stats.gear.grapple === "avarice_hook";
        const serpent = stats.gear.grapple === "serpent_fang_grapple";
        let fireDir = dir;
        if (avarice) {
          let bestLoot = null;
          let bestDist = stats.grappleRange;
          for (const lp of this.pickups) {
            if (lp.collected) continue;
            const dx = lp.x - p.cx;
            const dy = lp.y - 12 - p.cy;
            const d = Math.hypot(dx, dy);
            if (dx * p.facing >= -24 && d < bestDist) {
              bestDist = d;
              bestLoot = { dx, dy, d };
            }
          }
          if (bestLoot && bestLoot.d > 4) {
            fireDir = { x: bestLoot.dx / bestLoot.d, y: bestLoot.dy / bestLoot.d };
          }
        }
        this.sound.grappleFire();
        this.grapples.push(
          new GrappleHook(p.cx, p.cy, fireDir.x, fireDir.y, stats.grappleRange, {
            lootRadius: avarice ? 64 : 36,
            hitEnemies: serpent,
            enemies: this.scarabs,
            onLatchEnemy: (enemy) => {
              this.inventory.consumables.grapple = Math.max(
                0,
                this.inventory.consumables.grapple - 1,
              );
              this.sound.grappleLatch();
              p.grappleZip = {
                anchorX: enemy.cx,
                anchorY: enemy.cy,
                startY: p.cy,
                timer: 0.6,
                diveKick: fireDir.y > 0.45,
              };
              this.particles.burst(enemy.cx, enemy.cy, PALETTE.gold, 8, 120, 0.3, 3);
              this._syncHud();
            },
          }),
        );
      },
    };

    // Gamepad weapon cycle (surface only): Y acts as interact near
    // ropes/tombs/stations, so it doubles as the weapon switch whenever
    // nothing is interactable. Inside a dive the weapon is locked.
    if (
      this.mode === "SURFACE" &&
      !this._transitioning &&
      this.input.gpJustPressed("interact") &&
      !this._nearestInteractable
    ) {
      const owned = this.inventory.getOwnedWeapons();
      if (owned.length > 1) {
        const next = owned[(owned.indexOf(this.inventory.selectedWeapon) + 1) % owned.length];
        if (this.inventory.selectMainWeapon(next)) {
          this.hud.toast(
            next === "pistol"
              ? "Pistol equipped — locked in for your next dive"
              : next === "scepter"
                ? "Scepter equipped — locked in for your next dive"
                : "Shotgun equipped — locked in for your next dive",
            "info",
            1400,
          );
          this._syncHud();
        }
      }
    }

    this.player.update(dt, this.input, stats, world, this.camera, this.mode, callbacks);
    if (this.mode === "TOMB") this._updateBurn(dt);

    if (this.player.onGround && Math.abs(this.player.vx) > 55 && !this.player.isRolling()) {
      const rateMult = 1 + (this.player.momentumPct || 0) * 0.7;
      this._footstepTimer -= dt * rateMult;
      if (this._footstepTimer <= 0) {
        this.sound.footstep();
        this._footstepTimer = 0.26;
      }
    } else {
      this._footstepTimer = 0.06;
    }

    if (this.mode === "SURFACE") {
      this._updateSurface();
    } else {
      this._updateTomb(dt, stats);
    }

    this.particles.update(dt);
    this.camera.update(
      dt,
      this.player.x,
      this.mode === "SURFACE" ? this.surface.groundY - 40 : this.player.cy,
      this._getWorldBounds(),
    );
    this._syncHud();
  }

  _updateCompoundLine(dt) {
    this._hireRejectTimer = Math.max(0, this._hireRejectTimer - dt);

    const cleanX = this.surface.getInteractableById("cleaning_station")?.x ?? 1411;
    const chestX = this.surface.unknownChestX ?? 1015;
    const idX = this.surface.getInteractableById("identifier")?.x ?? 1105;
    const exX = this.surface.getInteractableById("wing_exorcist")?.x ?? 189;
    const pedX = this.surface.getInteractableById("pedestal_0")?.x ?? 1236;
    const gY = this.surface.groundY;

    // 1. Cleaning Station (one relic at a time; auto-started & 3.5x faster when Cleaner hired; player collects when >= 1 ready)
    if (this.inventory.hasStaff("cleaner") && this.inventory.dirtyVault.length > 0) {
      this.inventory.startCleaningBatch();
    }
    if (this.inventory.cleaningJob || this.inventory.cleaningBatch.length > 0) {
      const stats = this._getCurrentStats();
      const cleanerMult = this.inventory.hasStaff("cleaner")
        ? this.inventory.getStaffDef("cleaner").speedMult
        : 1;
      const res = this.inventory.advanceCleaningBatch(
        dt,
        stats.cleanSpeedMult * cleanerMult,
      );
      if (res.completed) {
        if (this.mode === "SURFACE") {
          this.sound.cleanDone();
          this.particles.burst(cleanX + 26, gY - 76, PALETTE.gold, 12, 140, 0.45, 3.4);
          this.particles.floatText(
            cleanX + 26,
            gY - 96,
            `CLEANED (${res.readyCount} READY)`,
            PALETTE.gold,
          );
        }
        this._syncHud();
      }
    }

    // 2. Identifier Desk (1-tap batch, or auto-started & 3.5x faster when Identifier hired)
    const idStaffed = this.inventory.hasStaff("identifier");
    if (idStaffed && this.inventory.unknownChest.length > 0) {
      this.inventory.startIdentifyBatch();
    }
    if (this.inventory.identifyJob || this.inventory.identifyBatch.length > 0) {
      const idMult = idStaffed ? this.inventory.getStaffDef("identifier").speedMult : 1;
      const res = this.inventory.advanceIdentify(dt, idMult);
      if (res.completed && res.relic) {
        if (this.mode === "SURFACE") {
          this.compoundFx.push({
            kind: "reveal",
            x: idX,
            y: gY - 92,
            life: 1.55,
            maxLife: 1.55,
            defId: res.relic.defId,
            rarity: res.relic.rarity,
            cursed: res.isCursed,
            purified: false,
            value: res.relic.value,
          });
          const burstCol = res.isCursed
            ? PALETTE.curseViolet
            : res.relic.rarity === "mythic"
              ? "#7ef9ff"
              : res.relic.rarity === "royal"
                ? "#e056fd"
                : res.relic.rarity === "gilded"
                  ? PALETTE.gold
                  : PALETTE.verdigris;
          this.particles.burst(idX, gY - 76, burstCol, 14, 150, 0.48, 3.5);
          if (res.isCursed) {
            this.sound.tilePulse();
            this.compoundFx.push({
              kind: "cursed",
              fromX: idX,
              toX: exX,
              y: gY - 68,
              t: 0,
              duration: 0.95,
              defId: res.relic.defId,
              rarity: res.relic.rarity,
            });
          } else if (isPassiveRarity(res.relic.rarity)) {
            this.sound.revealGilded();
          } else {
            this.sound.revealCommon();
          }
        }
        this._syncHud();
      }
    }

    // 3. Exorcist Shrine (1-tap batch, or auto-started & 3.5x faster when Exorcist hired)
    const exStaffed = this.inventory.hasStaff("exorcist");
    if (exStaffed && this.inventory.curseQueue.length > 0) {
      this.inventory.startExorciseBatch();
    }
    if (this.inventory.exorciseJob || this.inventory.exorciseBatch.length > 0) {
      const exMult = exStaffed ? this.inventory.getStaffDef("exorcist").speedMult : 1;
      const res = this.inventory.advanceExorcise(dt, exMult);
      if (res.completed && res.relic) {
        if (this.mode === "SURFACE") {
          this.compoundFx.push({
            kind: "reveal",
            x: exX,
            y: gY - 96,
            life: 1.6,
            maxLife: 1.6,
            defId: res.relic.defId,
            rarity: res.relic.rarity,
            cursed: false,
            purified: true,
            value: res.relic.value,
          });
          this.particles.burst(exX, gY - 76, PALETTE.curseEmerald, 12, 150, 0.48, 3.5);
          this.particles.burst(exX, gY - 76, PALETTE.gold, 8, 120, 0.42, 3);
          this.sound.puzzleWin();
          this.compoundFx.push({
            kind: "purified",
            fromX: exX,
            toX: pedX,
            y: gY - 68,
            t: 0,
            duration: 0.95,
            defId: res.relic.defId,
            rarity: res.relic.rarity,
          });
        }
        this._syncHud();
      }
    }

    // 4. Advance world-space Compound transit orbs & floating reveals
    if (this.mode === "SURFACE") {
      for (let i = this.compoundFx.length - 1; i >= 0; i--) {
        const fx = this.compoundFx[i];
        if (fx.kind === "reveal") {
          fx.life -= dt;
          if (fx.life <= 0) this.compoundFx.splice(i, 1);
        } else {
          fx.t += dt / Math.max(0.1, fx.duration);
          if (fx.t >= 1) this.compoundFx.splice(i, 1);
        }
      }
    }
  }

  _updateSurface() {
    const rawNearest = this.surface.getNearestInteractable(
      this.player.x,
      this.player.y,
    );
    const hireKey = this.input.inputMode === "gamepad" ? "[X]" : "[H]";

    if (rawNearest?.id === "cleaning_station") {
      const readyCount = this.inventory.cleanedReady.length;
      const dirtyCount = this.inventory.dirtyVault.length;
      const job = this.inventory.cleaningJob;
      if (this.inventory.hasStaff("cleaner")) {
        this._nearestInteractable = {
          ...rawNearest,
          label: readyCount > 0 ? `Collect ${readyCount} Cleaned` : rawNearest.label,
          hidePrompt: readyCount === 0,
        };
      } else {
        const staffDef = this.inventory.getStaffDef("cleaner");
        let label = rawNearest.label;
        if (readyCount > 0 && dirtyCount > 0) {
          label = `Collect ${readyCount} & Clean ${dirtyCount}`;
        } else if (readyCount > 0) {
          label = `Collect ${readyCount} Cleaned`;
        } else if (dirtyCount > 0) {
          label = job ? `Queue ${dirtyCount}` : `Clean ${dirtyCount}`;
        }
        this._nearestInteractable = {
          ...rawNearest,
          label,
          hidePrimary: readyCount === 0 && dirtyCount === 0,
          subPrompt: `${hireKey} Hire Cleaner • ${staffDef.cost}g (${staffDef.speedMult}×)`,
          subPromptAffordable: this.economy.canAfford(staffDef.cost),
        };
      }
    } else if (rawNearest?.id === "identifier") {
      if (this.inventory.hasStaff("identifier")) {
        this._nearestInteractable = { ...rawNearest, hidePrompt: true };
      } else {
        const staffDef = this.inventory.getStaffDef("identifier");
        const waiting = this.inventory.unknownChest.length;
        const running = Boolean(this.inventory.identifyJob);
        this._nearestInteractable = {
          ...rawNearest,
          label:
            waiting > 0
              ? running
                ? `Add ${waiting}`
                : `Identify ${waiting}`
              : rawNearest.label,
          hidePrimary: waiting === 0,
          subPrompt: `${hireKey} Hire Identifier • ${staffDef.cost}g (${staffDef.speedMult}×)`,
          subPromptAffordable: this.economy.canAfford(staffDef.cost),
        };
      }
    } else if (rawNearest?.id === "wing_exorcist") {
      if (this.inventory.hasStaff("exorcist")) {
        this._nearestInteractable = { ...rawNearest, hidePrompt: true };
      } else {
        const staffDef = this.inventory.getStaffDef("exorcist");
        const waiting = this.inventory.curseQueue.length;
        const running = Boolean(this.inventory.exorciseJob);
        this._nearestInteractable = {
          ...rawNearest,
          label:
            waiting > 0
              ? running
                ? `Add ${waiting}`
                : `Purify ${waiting}`
              : rawNearest.label,
          hidePrimary: waiting === 0,
          subPrompt: `${hireKey} Hire Exorcist • ${staffDef.cost}g (${staffDef.speedMult}×)`,
          subPromptAffordable: this.economy.canAfford(staffDef.cost),
        };
      }
    } else if (rawNearest?.id === "tomb_entrance") {
      const sel = this.inventory.getSelectedLevelDef();
      const playable = this.inventory.getPlayableUnlockedLevels();
      const nextToggle =
        playable.length > 1
          ? playable[
              (playable.findIndex((s) => s.index === sel.index) + 1) %
                playable.length
            ]
          : null;
      this._nearestInteractable = {
        ...rawNearest,
        label: `Descend into ${sel.name}`,
        ...(nextToggle
          ? {
              subPrompt: `${hireKey} Switch to Level ${nextToggle.index}`,
              subPromptAffordable: true,
            }
          : {}),
      };
    } else if (rawNearest?.id === "pedestal_0") {
      this._nearestInteractable = {
        ...rawNearest,
        label: "Display & Cabinets",
      };
    } else {
      this._nearestInteractable = rawNearest;
    }

    if (
      rawNearest &&
      (this.input.justPressed("KeyH") || this.input.gpJustPressed("attack"))
    ) {
      if (rawNearest.id === "tomb_entrance") {
        const sel = this.inventory.getSelectedLevelDef();
        const playable = this.inventory.getPlayableUnlockedLevels();
        if (playable.length > 1) {
          const nextToggle =
            playable[
              (playable.findIndex((s) => s.index === sel.index) + 1) %
                playable.length
            ];
          if (this.inventory.setSelectedLevel(nextToggle.index)) {
            this.sound.pickup?.();
            this.hud.toast(`Switched dive to ${nextToggle.name}`, "info", 2200);
            this._syncHud();
          }
        }
        return;
      }
      const staffDef = this.inventory.getStaffForStation(rawNearest.id);
      if (staffDef && !this.inventory.hasStaff(staffDef.id)) {
        const res = this.inventory.hireStaff(staffDef.id, this.economy);
        if (res.ok) {
          this.sound.coin();
          this.sound.revealGilded();
          this.particles.burst(
            rawNearest.x,
            this.surface.groundY - 56,
            PALETTE.gold,
            14,
            150,
            0.5,
            3.5,
          );
          this._syncHud();
        } else {
          this.sound.error();
          this._hireRejectTimer = 0.45;
          this._hireRejectStationId = rawNearest.id;
        }
        return;
      }
    }

    if (
      this._nearestInteractable &&
      (this.input.justPressed("KeyE") || this.input.gpJustPressed("interact"))
    ) {
      const id = this._nearestInteractable.id;
      if (id === "unlock_next_bay") {
        const bay = this._nearestInteractable.bay;
        if (bay) {
          if (!this.economy.spend(bay.cost)) {
            this.sound.error();
            this.hud.toast(`Need ${bay.cost}g to unlock ${bay.name}.`, "warn", 2600);
            return;
          }
          this.surface.compound.unlockedBays += 1;
          this.inventory.unlockStation(bay.id);
          if (bay.staffId) {
            this.inventory.staff[bay.staffId] = true;
          }
          this.sound.coin();
          this.sound.doorOpen();
          this.particles.burst(
            this._nearestInteractable.x,
            this.surface.groundY - 64,
            PALETTE.gold,
            18,
            170,
            0.55,
            4,
          );
          const empMsg = bay.staffId ? ` (${bay.staffId} hired automatically!)` : "";
          this.hud.toast(`Unlocked ${bay.name}!${empMsg}`, "good", 3400);
          this._syncHud();
        }
        return;
      }
      if (id === "cleaning_station") {
        const cleanX =
          this.surface.getInteractableById("cleaning_station")?.x ?? 1411;
        let didAction = false;
        if (this.inventory.cleanedReady.length > 0) {
          const collected = this.inventory.collectCleanedRelics();
          this.sound.pickup();
          this.particles.burst(
            cleanX + 26,
            this.surface.groundY - 72,
            PALETTE.gold,
            14,
            140,
            0.45,
            3.5,
          );
          this.hud.toast(
            `Collected ${collected.length} cleaned relic${collected.length > 1 ? "s" : ""} into your Inventory!`,
            "good",
            2800,
          );
          didAction = true;
        }
        if (this.inventory.dirtyVault.length > 0) {
          this.inventory.startCleaningBatch();
          this.sound.scrub();
          this.particles.burst(
            cleanX,
            this.surface.groundY - 72,
            PALETTE.tombAmberBright,
            10,
            120,
            0.4,
            3,
          );
          didAction = true;
        }
        if (didAction) {
          this._syncHud();
        }
        return;
      }

      if (id === "identifier") {
        if (this.inventory.unknownChest.length > 0) {
          this.inventory.startIdentifyBatch();
          this.sound.scrub();
          const idX = this.surface.getInteractableById("identifier")?.x ?? 1105;
          this.particles.burst(
            idX,
            this.surface.groundY - 72,
            PALETTE.tombAmberBright,
            10,
            120,
            0.4,
            3,
          );
          this._syncHud();
        }
        return;
      }

      if (id === "wing_exorcist") {
        if (this.inventory.curseQueue.length > 0) {
          this.inventory.startExorciseBatch();
          this.sound.tilePulse();
          const exX =
            this.surface.getInteractableById("wing_exorcist")?.x ?? 189;
          this.particles.burst(
            exX,
            this.surface.groundY - 72,
            PALETTE.curseViolet,
            10,
            120,
            0.4,
            3,
          );
          this._syncHud();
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
      } else if (id === "pedestal_0" || id === "pedestal_1") {
        this.modals.openPedestals();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_sell") {
        this.modals.openMarket("sell", "buyer");
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_buy") {
        this.modals.openMarket("buy", "outfitter");
        this.modals.setGamepadFocus(gpMode);
      } else if (this._nearestInteractable.comingSoon) {
        this.sound.pickup();
        const reqLevel = this.inventory
          .getAllLevels()
          .find((s) => s.requiredStationId === id);
        this.hud.toast(
          reqLevel
            ? `${this._nearestInteractable.label} is staffed! Use the Pyramid Guide to chart ${reqLevel.name}.`
            : `${this._nearestInteractable.label} is staffed and active.`,
          "info",
          3200,
        );
      }
    }
  }

  _updateTomb(dt, stats) {
    // Drop last satchel slot shortcut
    if (
      this.input.justPressed("KeyX") &&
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

    // Pickaxe hits: Scarabs, Curse Stalkers, Pogo-Pick spikes
    const swingBox = this.player.getPickaxeHitbox();
    if (swingBox) {
      const canPogo =
        stats.gear.pickaxe === "pogo_pick" &&
        !this.player.onGround &&
        this.player.swingAngle > 0.9 &&
        this.player.swingAngle < 2.25;
      const isBowling = stats.gear.pickaxe === "bowling_bash_pickaxe";
      const kbMult = isBowling ? 1.65 : 1;

      // Enemies
      for (const s of this.scarabs) {
        if (!s.alive || this.player.swingHitIds.has(`s_${s.id}`)) continue;
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
        if (rectsOverlap(swingBox, sBox)) {
          this.player.swingHitIds.add(`s_${s.id}`);
          const dir = s.x >= this.player.x ? 1 : -1;
          const died = s.takeDamage(
            stats.pickaxeDamage,
            dir * stats.pickaxeKnockback * kbMult,
            -210,
          );
          if (isBowling && !died) {
            s.bowlingTimer = 1.1;
          }
          if (canPogo) {
            this.player.vy = stats.jumpVelocity * 0.88;
            this.player.airJumpsLeft = stats.extraJumps;
            this.sound.boostJump();
          }
          if (died) {
            this._onEnemyKilled(s);
          } else {
            this.sound.enemyHit();
            this.particles.burst(s.cx, s.cy, PALETTE.gold, 7, 120, 0.3, 3);
          }
          this.particles.floatText(s.x, s.y - s.h - 6, `-${stats.pickaxeDamage}`, "#f3c169");
        }
      }

      // Pogo-Pick bounce off floor spikes
      if (canPogo && !this.player.swingHitIds.has("pogo_spike")) {
        const stx0 = Math.floor(swingBox.x / TILE);
        const stx1 = Math.floor((swingBox.x + swingBox.w) / TILE);
        const sty0 = Math.floor(swingBox.y / TILE);
        const sty1 = Math.floor((swingBox.y + swingBox.h) / TILE);
        let hitSpike = false;
        for (let ty = sty0; ty <= sty1 && !hitSpike; ty++) {
          for (let tx = stx0; tx <= stx1; tx++) {
            if (this.tomb.tileMap.isSpike(tx, ty)) {
              hitSpike = true;
              break;
            }
          }
        }
        if (hitSpike) {
          this.player.swingHitIds.add("pogo_spike");
          this.player.vy = stats.jumpVelocity * 0.92;
          this.player.airJumpsLeft = stats.extraJumps;
          this.sound.rockHit();
          this.particles.burst(this.player.x, this.player.y, PALETTE.gold, 6, 110, 0.25, 2.5);
        }
      }

      // Pogo-Pick bounce off swinging bronze pendulum blades
      if (canPogo && this.tomb?.pendulums) {
        for (const p of this.tomb.pendulums) {
          if (p.latched || this.player.swingHitIds.has(`pogo_pend_${p.id}`)) continue;
          const bBox = {
            x: p.bladeX - p.bladeRadius,
            y: p.bladeY - p.bladeRadius,
            w: p.bladeRadius * 2,
            h: p.bladeRadius * 2,
          };
          if (rectsOverlap(swingBox, bBox)) {
            this.player.swingHitIds.add(`pogo_pend_${p.id}`);
            this.player.vy = stats.jumpVelocity * 0.96;
            this.player.airJumpsLeft = stats.extraJumps;
            this.sound.rockHit();
            this.particles.burst(p.bladeX, p.bladeY, PALETTE.gold, 10, 150, 0.3, 3);
            this.particles.floatText(p.bladeX, p.bladeY - 24, "POGO!", PALETTE.gold);
          }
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
        const burstCol =
          detonated.variant === "eclipse"
            ? "#a29bfe"
            : detonated.variant === "brimstone"
              ? "#ff6b57"
              : PALETTE.tombAmberBright;
        this.particles.burst(detonated.x, detonated.y, burstCol, 16, 200, 0.45, 3.5);

        if (detonated.variant === "eclipse") {
          const hostRoom = this.tomb.rooms.find(
            (r) =>
              detonated.x >= r.x * TILE &&
              detonated.x <= (r.x + r.w) * TILE &&
              detonated.y >= r.y * TILE &&
              detonated.y <= (r.y + r.h) * TILE,
          );
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            const inRoom = hostRoom
              ? s.cx >= hostRoom.x * TILE &&
                s.cx <= (hostRoom.x + hostRoom.w) * TILE &&
                s.cy >= hostRoom.y * TILE &&
                s.cy <= (hostRoom.y + hostRoom.h) * TILE
              : Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= 600;
            if (inRoom) {
              s.stun(detonated.stunDuration + 0.8);
              this.particles.floatText(s.x, s.y - s.h - 8, "ECLIPSED!", "#a29bfe");
            }
          }
          for (const st of this.stalkers) {
            st.stun(detonated.stunDuration + 0.8);
            this.particles.floatText(st.x, st.y - 58, "STALLED!", "#a29bfe");
          }
          this.diveTimer.stall(3.0);
          this.hud.toast("Eclipse-Breaker! Room stunned & tomb timer stalled 3s!", "good", 2600);
        } else {
          for (const s of this.scarabs) {
            if (
              s.alive &&
              Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= detonated.stunRadius
            ) {
              s.stun(detonated.stunDuration);
              if (detonated.variant === "brimstone") {
                const dir = s.cx >= detonated.x ? 1 : -1;
                s.vx = dir * 340 * s.knockResist;
                s.vy = -220 * s.knockResist;
              }
              this.particles.floatText(s.x, s.y - s.h - 8, "STUNNED!", PALETTE.tombAmberBright);
            }
          }
          for (const st of this.stalkers) {
            if (Math.hypot(st.cx - detonated.x, st.cy - detonated.y) <= detonated.stunRadius) {
              st.stun(detonated.stunDuration + 0.4);
              this.particles.floatText(st.x, st.y - 58, "STUNNED!", PALETTE.tombAmberBright);
            }
          }
        }
      });
      if (f.variant === "sun_track" && !f.dead && f.trailTimer <= 0) {
        f.trailTimer = 0.08;
        this.groundTrails.push({
          kind: "sun",
          x: f.x,
          y: f.y,
          life: 4.5,
          maxLife: 4.5,
        });
      }
      if (f.dead) this.flares.splice(i, 1);
    }

    // Grapple hooks
    const avariceHook = stats.gear.grapple === "avarice_hook";
    const serpentHook = stats.gear.grapple === "serpent_fang_grapple";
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
          this.player.grappleZip = {
            anchorX: ax,
            anchorY: ay,
            startY: this.player.cy,
            timer: 0.75,
            diveKick: serpentHook && g.dirY > 0.45,
          };
          this.particles.burst(ax, ay, PALETTE.gold, 8, 120, 0.3, 3);
          this._syncHud();
        },
        (loot) => {
          if (avariceHook) {
            if (this._collectPickup(loot, stats)) {
              const idx = this.pickups.indexOf(loot);
              if (idx !== -1) this.pickups.splice(idx, 1);
              g.dead = true;
              this.particles.floatText(loot.x, loot.y - 26, "AVARICE!", PALETTE.gold);
            }
          } else {
            this.inventory.consumables.grapple = Math.max(
              0,
              this.inventory.consumables.grapple - 1,
            );
            this.sound.grappleLatch();
            this.particles.floatText(g.x, g.y - 16, "YANK!", PALETTE.verdigris);
          }
          this._syncHud();
        },
      );
      if (g.dead) this.grapples.splice(i, 1);
    }

    // Enemies & Fight Rooms
    const fightRoomById = new Map(this.tomb.fightRooms.map((fr) => [fr.id, fr]));
    const activeDecoy = this.decoys[0] || null;
    for (let i = this.scarabs.length - 1; i >= 0; i--) {
      const s = this.scarabs[i];
      const hostRoom = s.roomId ? fightRoomById.get(s.roomId) : null;
      if (hostRoom && !hostRoom.locked && !hostRoom.cleared) {
        s.animTime += dt;
        s.animTimer += dt;
        continue;
      }
      if (
        (s.kind === "scarab" || s.kind === "brazier_beetle") &&
        s.alive &&
        Math.abs(s.vx) > 25 &&
        Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy) < 260
      ) {
        this.sound.bugCrawl();
      }
      s.update(
        dt,
        this.tomb.tileMap,
        this.player,
        (scarab, dmg) => {
          this.particles.floatText(scarab.x, scarab.y - scarab.h - 6, `FALL -${dmg}`, "#ff9470");
          if (stats.passives.has("bone_shrapnel") && scarab._shrapnelCooldown <= 0) {
            scarab._shrapnelCooldown = 0.5;
            this._spawnBoneShrapnel(scarab.cx, scarab.cy);
          }
          if (!scarab.alive) {
            this._onEnemyKilled(scarab);
          } else {
            this.sound.enemyHit();
          }
        },
        (ev) => {
          if (ev.type === "wall_slam") {
            if (stats.passives.has("bone_shrapnel") && ev.enemy._shrapnelCooldown <= 0) {
              ev.enemy._shrapnelCooldown = 0.5;
              this._spawnBoneShrapnel(ev.enemy.cx, ev.enemy.cy);
            }
          } else if (ev.type === "explode") {
            this.sound.rockBreak?.();
            this.sound.burn();
            this.camera.shake(7, 0.25);
            const r = ev.radius || 68;
            this.shockwaves.push({
              x: ev.x,
              y: ev.y,
              maxRadius: r,
              color: "#ff6b2b",
              life: 0.35,
              maxLife: 0.35,
            });
            this.particles.burst(ev.x, ev.y, "#ff9f1a", 18, 220, 0.45, 4);
            this.particles.burst(ev.x, ev.y, "#ff4d29", 10, 150, 0.35, 3);
            const dist = Math.hypot(this.player.cx - ev.x, this.player.cy - ev.y);
            if (dist <= r) {
              const kDir = this.player.cx >= ev.x ? 1 : -1;
              this._damagePlayer(ev.damage || 1, kDir * 290, -260, "#ff6b2b", 9);
            }
          } else if (ev.type === "spit") {
            this.sound.venomSpit(ev.enemy?.kind, ev.projectileKind);
            const isSolar = ev.projectileKind === "solar_fire";
            const isIon = ev.projectileKind === "ion_bolt";
            this.projectiles.push({
              x: ev.x,
              y: ev.y,
              vx: ev.vx,
              vy: ev.vy,
              radius: isSolar ? 7 : isIon ? 5 : 6,
              life: 2.2,
              damage: ev.enemy.damage,
              kind: ev.projectileKind || "venom",
              animTime: 0,
            });
            this.particles.burst(
              ev.x,
              ev.y,
              isSolar ? "#ffaa33" : isIon ? PALETTE.hullCyanBright : "#7dff4f",
              6,
              90,
              0.22,
              2.5,
            );
          } else if (ev.type === "blink") {
            // Blink-Sentinel phase teleport — cyan shimmer at both ends.
            this.particles.burst(ev.x, ev.y - 20, PALETTE.hullCyan, 14, 190, 0.4, 3);
            this.particles.burst(
              ev.enemy.cx,
              ev.enemy.cy - 24,
              PALETTE.hullCyanBright,
              14,
              190,
              0.4,
              3,
            );
            this.sound.tilePulse();
          } else if (ev.type === "melee_strike") {
            const en = ev.enemy;
            this.sound.enemySlash(en.kind);
            if (en.def.fieryMelee) {
              this.sound.burn();
              this.particles.burst(
                en.x + en.facing * 36,
                en.y - en.h * 0.5,
                "#ff8822",
                12,
                160,
                0.35,
                3.5,
              );
            }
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
              h: this.player.bottom - this.player.top - 4,
            };
            if (rectsOverlap(slashBox, pBox)) {
              const hit = this._damagePlayer(
                en.damage,
                en.facing * en.def.knockX,
                en.def.knockY,
                PALETTE.curseViolet,
                7,
              );
              if (hit && en.def.inflictsDamp) {
                this._applyDamp(1);
              }
              if (hit && en.def.inflictsBurn) {
                this._applyBurn();
              }
            }
          }
        },
        activeDecoy,
      );

      // Bowling-Bash enemy-vs-enemy billiard shatter
      if (s.alive && s.bowlingTimer > 0) {
        for (const other of this.scarabs) {
          if (!other.alive || other === s) continue;
          if (Math.hypot(s.cx - other.cx, s.cy - other.cy) < 34) {
            s.takeDamage(99, 0, -180);
            other.takeDamage(99, 0, -180);
            this._onEnemyKilled(s);
            this._onEnemyKilled(other);
            this.player.sprintBurstTimer = 1.8;
            this.camera.shake(7, 0.25);
            this.particles.floatText(other.x, other.y - 40, "STRIKE!", PALETTE.gold);
            break;
          }
        }
      }

      // Ka-Decoy contact shatter
      if (s.alive && activeDecoy && activeDecoy.life > 0) {
        const dBox = {
          x: activeDecoy.x - activeDecoy.w * 0.5,
          y: activeDecoy.y - activeDecoy.h,
          w: activeDecoy.w,
          h: activeDecoy.h,
        };
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
        if (rectsOverlap(dBox, sBox)) {
          activeDecoy.life = 0;
          this.sound.rockBreak();
          this.particles.burst(activeDecoy.cx, activeDecoy.cy, PALETTE.surfaceSandMid, 16, 170, 0.45, 4);
          for (const en of this.scarabs) {
            if (en.alive && Math.hypot(en.cx - activeDecoy.cx, en.cy - activeDecoy.cy) <= 140) {
              en.stun(2.6);
              this.particles.floatText(en.x, en.y - en.h - 8, "SHATTER STUN!", PALETTE.surfaceSand);
            }
          }
        }
      }

      if (s.alive && s.stunTimer <= 0) {
        const pBox = {
          x: this.player.left + 2,
          y: this.player.top + 4,
          w: this.player.w - 4,
          h: this.player.bottom - this.player.top - 4,
        };
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };

        // Khepri Spring-Straps head stomp
        if (
          stats.gear.boots === "khepri_spring_straps" &&
          this.player.vy > 40 &&
          this.player.y <= s.y - s.h + 18 &&
          Math.abs(this.player.x - s.x) < s.w * 0.6 + 10
        ) {
          this.player.vy = stats.jumpVelocity * 1.38;
          this.player.rollCooldownTimer = 0;
          this.player.rollsLeft = 1 + (stats.extraRolls || 0);
          const died = s.takeDamage(1, 0, 80);
          if (died) this._onEnemyKilled(s);
          else this.sound.enemyHit();
          this.sound.boostJump();
          this.particles.floatText(s.x, s.y - s.h - 10, "STOMP!", PALETTE.gold);
        } else if (
          stats.gear.boots === "jackal_stride_boots" &&
          this.player.isRolling() &&
          !this.player.rollHitIds.has(s.id) &&
          rectsOverlap(pBox, sBox)
        ) {
          // Jackal-Stride Boots roll-through snap
          this.player.rollHitIds.add(s.id);
          this.player.x = s.x + this.player.facing * (s.w * 0.5 + 18);
          this.player.sprintBurstTimer = 1.5;
          this.particles.burst(this.player.cx, this.player.cy, PALETTE.gold, 8, 130, 0.3, 3);
        } else if (rectsOverlap(pBox, sBox)) {
          const knockDir = this.player.x >= s.x ? 1 : -1;
          if (
            this._damagePlayer(
              s.damage,
              knockDir * s.def.knockX,
              s.def.knockY,
              "#c94a38",
              6,
            )
          ) {
            if (s.def.inflictsBurn) {
              this._applyBurn();
            }
            if (s.attackAnimTimer <= 0 && !s.def.ranged && s.def.attackRange === 0) {
              s.attackAnimTimer = 0.36;
            }
          }
        }
      }
      if (s.dead) this.scarabs.splice(i, 1);
    }

    // Projectiles (shotgun pellets, scorpion/snake venom spit, arrows, waves & kinetic/relic projectiles)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.animTime = (p.animTime || 0) + dt;

      if (p.kind === "wave") {
        p.age = (p.age || 0) + dt;
        if (p.crashing) {
          p.crashTimer -= dt;
          if (p.crashTimer <= 0) {
            this.projectiles.splice(i, 1);
          }
          continue;
        }
        p.x += p.vx * dt;
        p.life -= dt;
        const aheadSolid = this.tomb.tileMap.isSolid(
          Math.floor((p.x + p.dir * 20) / TILE),
          Math.floor((p.y - 18) / TILE),
        );
        if (aheadSolid || p.life <= 0) {
          p.crashing = true;
          p.crashTimer = 0.38;
          p.animTime = 0;
          p.vx = 0;
          this.sound.splash();
          this.particles.burst(p.x, p.y - 14, "#48dbfb", 10, 140, 0.3, 3);
          continue;
        }

        const waveBox = {
          x: p.x - p.w * 0.42,
          y: p.y - p.h + 6,
          w: p.w * 0.84,
          h: p.h - 6,
        };
        const pBox = {
          x: this.player.left + 2,
          y: this.player.top + 4,
          w: this.player.w - 4,
          h: this.player.bottom - this.player.top - 4,
        };
        if (!p.hitPlayer && rectsOverlap(pBox, waveBox)) {
          p.hitPlayer = true;
          const wasRolling = this.player.isRolling();
          this._damagePlayer(1, p.dir * 260, -240, "#48dbfb", 6, { ignoreRoll: true });
          this._applyDamp(1);
          if (wasRolling) {
            this.particles.floatText(this.player.x, this.player.top - 24, "JUMP!", "#ff7675");
          }
        }
        continue;
      }

      if (p.kind === "homing_scarab") {
        let nearest = null;
        let bestD = 360;
        for (const s of this.scarabs) {
          if (!s.alive) continue;
          const d = Math.hypot(s.cx - p.x, s.cy - p.y);
          if (d < bestD) {
            bestD = d;
            nearest = s;
          }
        }
        if (nearest) {
          const dx = nearest.cx - p.x;
          const dy = nearest.cy - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = 320;
          p.vx += ((dx / dist) * speed - p.vx) * Math.min(1, dt * 7);
          p.vy += ((dy / dist) * speed - p.vy) * Math.min(1, dt * 7);
        }
      }

      const steps =
        p.kind === "pellet" || p.kind === "arrow" || p.kind === "bullet" ? 2 : 1;
      const stepDt = dt / steps;
      let removed = false;

      for (let stIdx = 0; stIdx < steps && !removed; stIdx++) {
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.life -= stepDt;
        const hitWall =
          p.kind !== "homing_scarab" &&
          p.kind !== "wind" &&
          this.tomb.tileMap.isSolid(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
        if (p.life <= 0 || hitWall) {
          this.particles.burst(
            p.x,
            p.y,
            p.kind === "pellet" || p.kind === "arrow" || p.kind === "bullet"
              ? PALETTE.tombSandstone
              : p.kind === "arcane" || p.kind === "crescent"
                ? "#b39ddb"
                : "#7dff4f",
            p.kind === "pellet" || p.kind === "bullet" ? 4 : 6,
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
          let ricocheted = false;
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            if (p.hitIds && p.hitIds.has(s.id)) continue;
            const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
            if (rectsOverlap(sBox, projBox)) {
              const dir = Math.sign(p.vx || 1);
              if (p.kind === "bandage") {
                s.vx = dir * 380 * s.knockResist;
                s.vy = -160 * s.knockResist;
                s.stun(1.6);
                this.particles.floatText(s.x, s.y - s.h - 6, "PINNED!", "#efe0c0");
                removed = true;
                break;
              }
              if (p.kind === "wind") {
                p.hitIds?.add(s.id);
                s.vx = dir * 320 * s.knockResist;
                s.vy = -160 * s.knockResist;
                this.particles.floatText(s.x, s.y - s.h - 6, "GUST!", "#dff9fb");
                continue;
              }
              const kbX = p.kind === "bone" ? dir * 160 : dir * 95;
              const kbY = p.kind === "bone" ? -110 : -55;
              const died = s.takeDamage(p.damage, kbX, kbY);
              if (p.kind === "homing_scarab" && !died) {
                s.stun(1.0);
              }
              if (died) {
                this._onEnemyKilled(s);
              } else {
                this.sound.enemyHit();
                this.particles.burst(p.x, p.y, PALETTE.gold, 5, 110, 0.24, 2.5);
              }
              this.particles.floatText(s.x, s.y - s.h - 6, `-${p.damage}`, "#f3c169");
              // Scepter chain: 1 dmg once to the nearest other enemy.
              if (p.kind === "arcane" && p.chain && !p.chainUsed) {
                p.chainUsed = true;
                let chainTarget = null;
                let bestD = 420;
                for (const o of this.scarabs) {
                  if (!o.alive || o.id === s.id || p.hitIds.has(o.id)) continue;
                  const d = Math.hypot(o.cx - p.x, o.cy - p.y);
                  if (d < bestD) {
                    bestD = d;
                    chainTarget = o;
                  }
                }
                if (chainTarget) {
                  const chainDied = chainTarget.takeDamage(1, Math.sign(p.vx || 1) * 95, -55);
                  this.particles.floatText(
                    chainTarget.x,
                    chainTarget.y - chainTarget.h - 6,
                    "-1",
                    "#b39ddb",
                  );
                  this.particles.burst(chainTarget.cx, chainTarget.cy, "#b39ddb", 5, 110, 0.24, 2.5);
                  if (chainDied) this._onEnemyKilled(chainTarget);
                  else this.sound.enemyHit();
                }
              }
              // Scepter pierce: keep flying through, remember the hit so
              // it doesn't re-hit.
              if (p.kind === "arcane" && p.pierce) {
                p.hitIds?.add(s.id);
                continue;
              }
              // Pistol ricochet: bounce once toward the nearest other enemy.
              if (p.kind === "bullet" && p.ricochet && !p.ricochetUsed) {
                p.ricochetUsed = true;
                p.hitIds?.add(s.id);
                let target = null;
                let bestD = 460;
                for (const o of this.scarabs) {
                  if (!o.alive || o.id === s.id || p.hitIds.has(o.id)) continue;
                  const d = Math.hypot(o.cx - p.x, o.cy - p.y);
                  if (d < bestD) {
                    bestD = d;
                    target = o;
                  }
                }
                if (target) {
                  const dx = target.cx - p.x;
                  const dy = target.cy - p.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const speed = Math.hypot(p.vx, p.vy) || 980;
                  p.vx = (dx / dist) * speed;
                  p.vy = (dy / dist) * speed;
                  this.particles.burst(p.x, p.y, "#f3c169", 6, 130, 0.22, 2.5);
                  ricocheted = true;
                  break;
                }
              }
              removed = true;
              break;
            }
          }
          if (removed || ricocheted) break;

          for (const st of this.stalkers) {
            const stBox = { x: st.x - st.w * 0.5, y: st.y - st.h, w: st.w, h: st.h };
            if (rectsOverlap(stBox, projBox)) {
              st.bump(Math.sign(p.vx || 1) * 35, -10);
              const key = `${p.shotId}_${st.id}`;
              if (p.shotId && !this._stalkerImmuneShotIds.has(key)) {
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
            h: this.player.bottom - this.player.top - 4,
          };
          if (rectsOverlap(pBox, projBox) && !this.player.isRolling()) {
            if (p.kind === "crescent") {
              // Heavy spectral launch — the crescent hurls the player clear
              this._damagePlayer(
                p.damage,
                Math.sign(p.vx || 1) * 520,
                -320,
                PALETTE.curseViolet,
                12,
              );
            } else {
              if (p.kind === "solar_fire") {
                this.sound.burn();
              }
              this._damagePlayer(
                p.damage,
                Math.sign(p.vx || 1) * 200,
                -200,
                p.kind === "arrow" ? "#e74c3c" : "#7dff4f",
                5,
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
          h: this.player.bottom - this.player.top - 4,
        };
        const stBox = { x: st.x - st.w * 0.5, y: st.y - st.h, w: st.w, h: st.h };
        if (rectsOverlap(pBox, stBox)) {
          const knockDir = this.player.x >= st.x ? 1 : -1;
          this._damagePlayer(
            st.damage,
            knockDir * 290,
            -270,
            PALETTE.curseViolet,
            9,
          );
        }
      }
    }

    // Spikes check on player feet
    if (
      !this.player.dead &&
      this.player.invulnTimer <= 0 &&
      !this.player.isRolling() &&
      this.player.sandFormTimer <= 0
    ) {
      const txL = Math.floor((this.player.left + 4) / TILE);
      const txR = Math.floor((this.player.right - 4) / TILE);
      const tyFoot = Math.floor((this.player.y - 2) / TILE);
      for (let tx = txL; tx <= txR; tx++) {
        if (this.tomb.tileMap.isSpike(tx, tyFoot)) {
          this._damagePlayer(1, -this.player.facing * 180, -320, "#c94a38", 5);
          break;
        }
      }
    }

    // Drop-Shaft Bandolier (free stun-flare on entering a new room)
    if (stats.gear.satchel === "drop_shaft_bandolier") {
      const curRoom = this.tomb.rooms.find(
        (r) =>
          this.player.cx >= r.x * TILE &&
          this.player.cx <= (r.x + r.w) * TILE &&
          this.player.cy >= r.y * TILE &&
          this.player.cy <= (r.y + r.h) * TILE,
      );
      if (curRoom && !this._visitedRooms.has(curRoom.id)) {
        this._visitedRooms.add(curRoom.id);
        this.sound.flareToss();
        this.flares.push(
          new Flare(
            this.player.cx - this.player.facing * 14,
            this.player.cy,
            -this.player.facing * 90,
            -40,
            stats.flareStunRadius,
            stats.flareStunDuration,
          ),
        );
      }
    }

    // Oil-Soaked Funerary Lamp (Burning Trail)
    if (
      stats.passives.has("burning_trail") &&
      this.player.onGround &&
      Math.abs(this.player.vx) >= stats.moveSpeed * 0.9
    ) {
      this._oilTrailTimer -= dt;
      if (this._oilTrailTimer <= 0) {
        this._oilTrailTimer = 0.09;
        this.groundTrails.push({
          kind: "fire",
          x: this.player.x - this.player.facing * 8,
          y: this.player.y,
          life: 2.0,
          maxLife: 2.0,
        });
      }
    }

    // Update ground trails (Sun-Track speed + Burning Trail scorch)
    let onSun = false;
    for (let i = this.groundTrails.length - 1; i >= 0; i--) {
      const tr = this.groundTrails[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.groundTrails.splice(i, 1);
        continue;
      }
      if (
        tr.kind === "sun" &&
        Math.abs(this.player.x - tr.x) < 28 &&
        Math.abs(this.player.y - tr.y) < 24
      ) {
        onSun = true;
      } else if (tr.kind === "fire") {
        for (const s of this.scarabs) {
          if (
            s.alive &&
            s.burnCooldown <= 0 &&
            Math.abs(s.x - tr.x) < 22 &&
            Math.abs(s.y - tr.y) < 24
          ) {
            s.burnCooldown = 0.6;
            const died = s.takeDamage(1, 0, -90);
            if (died) this._onEnemyKilled(s);
            else this.sound.enemyHit();
            this.particles.floatText(s.x, s.y - s.h - 6, "-1 🔥", "#ff7f50");
          }
        }
      }
    }
    this.player.onSunTrail = onSun;

    // Update shockwaves, decoys, tetherFx & ghost hands (Haunted Satchel curse)
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].life -= dt;
      if (this.shockwaves[i].life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      this.decoys[i].life -= dt;
      if (this.decoys[i].life <= 0) this.decoys.splice(i, 1);
    }
    for (let i = this.tetherFx.length - 1; i >= 0; i--) {
      this.tetherFx[i].life -= dt;
      if (this.tetherFx[i].life <= 0) this.tetherFx.splice(i, 1);
    }

    const activeCurses = this.inventory.getActiveCurseIds();
    for (let i = this.ghostHands.length - 1; i >= 0; i--) {
      const gh = this.ghostHands[i];
      gh.life -= dt;
      if (gh.hitCooldown > 0) gh.hitCooldown = Math.max(0, gh.hitCooldown - dt);
      if (gh.life <= 0) {
        this.ghostHands.splice(i, 1);
        continue;
      }
      if (
        activeCurses.has("haunted_satchel") &&
        this.player.standStillTimer > 2.0 &&
        gh.hitCooldown <= 0
      ) {
        gh.hitCooldown = 2.0;
        this.player.standStillTimer = 0;
        this._damagePlayer(1, -this.player.facing * 120, -180, PALETTE.curseViolet, 5);
        this.particles.floatText(this.player.x, this.player.top, "HAUNTED!", PALETTE.curseViolet);
      }
    }

    // Whispering Gold curse (mimic Stalker audio near unopened relics)
    if (activeCurses.has("whispering_gold") && this.pickups.length > 0) {
      this._whisperTimer -= dt;
      if (this._whisperTimer <= 0) {
        this._whisperTimer = 7 + Math.random() * 6;
        const nearby = this.pickups.find(
          (lp) =>
            !lp.collected &&
            Math.hypot(lp.x - this.player.cx, lp.y - this.player.cy) < 420,
        );
        if (nearby) {
          this.sound.stalkerSpawn();
          this.shockwaves.push({
            x: nearby.x,
            y: nearby.y - 12,
            maxRadius: 65,
            color: PALETTE.curseViolet,
            life: 0.45,
            maxLife: 0.45,
          });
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
          const levelId = this._getCurrentLevelId();
          const reward = this.inventory.rollBatch1Loot(levelId);
          this.pickups.push(new LootPickup(fr.rewardPos.x, fr.rewardPos.y, reward));
          this.particles.burst(fr.rewardPos.x, fr.rewardPos.y - 12, PALETTE.gold, 16, 170, 0.5, 4);
          this._awardMomentum(0.08, "FIGHT");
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

    // Simon Says Puzzle Rooms, Red Arrow / Wave Traps, Water Pits, Rising-Tide Vaults, Plinth Gauntlets & Locked Tomb Trials
    this._updatePuzzles(dt, stats);
    this._updateArrowTraps(dt, stats);
    this._updateWaterPits(dt);
    this._updateFlameGrates(dt);
    this._updatePendulums(dt, stats);
    this._updateStage4Hazards(dt);
    this._updateStage5Hazards(dt);
    this._updatePlinthGauntlets(dt);
    this._updateRisingTideRooms(dt);
    this._updateLockedTombs(dt, stats);

    // Loot pickups (plus Lodestone Jackal Idol magnet pull — disabled on Plinth Gauntlet pedestals)
    const hasMagnet = stats.passives.has("cursed_magnet");
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.update(dt);
      if (item.collected) continue;
      const dx = this.player.cx - item.x;
      const dy = this.player.cy - (item.y - 10);
      const dist = Math.hypot(dx, dy);
      if (hasMagnet && !item.plinthRoomId && dist > 26 && dist < 520) {
        const pull = 380 * dt;
        item.x += (dx / dist) * pull;
        item.y += (dy / dist) * pull;
      }
      if (dist < 28) {
        if (this._collectPickup(item, stats)) {
          this.pickups.splice(i, 1);
        } else {
          this.hud.toast("Satchel full (6/6)! Press [X] or click a slot to drop an item.", "warn", 2200);
        }
      }
    }

    // Nearest tomb interactable: Extraction Rope / Star-Gate Portal or Sealed Sarcophagus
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
        label: this.tomb.starGate
          ? "Enter Star-Gate Portal (Bank Loot)"
          : "Climb Extraction Rope (Bank Loot)",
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
    this.hud.toast(
      `Obelisk awakened! Watch the ${pr.glyphs.length} glyphs and step on them in order!`,
      "info",
      3200,
    );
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
              const levelId = this._getCurrentLevelId();
              const reward = this.inventory.rollBatch1Loot(levelId, {
                minRarity: "royal",
              });
              this.pickups.push(new LootPickup(pr.rewardPos.x, pr.rewardPos.y, reward));
              const burstColor =
                reward.rarity === "mythic"
                  ? "#7ef9ff"
                  : reward.rarity === "royal"
                    ? "#e056fd"
                    : PALETTE.gold;
              const tierWord =
                reward.rarity === "mythic"
                  ? "Mythic"
                  : reward.rarity === "royal"
                    ? "Royal"
                    : "Gilded";
              this.particles.burst(pr.rewardPos.x, pr.rewardPos.y - 12, burstColor, 16, 170, 0.5, 4);
              // Solving the Obelisk fills momentum to the cap — instant max
              // speed, same reward as a sealed Locked Tomb trial.
              this._awardMomentum(0.10, "PUZZLE", { toCap: true });
              this.hud.toast(
                this.player.maxSpeedActive
                  ? `Puzzle solved! MAX SPEED! A ${tierWord} relic${reward.cursed ? " (Cursed!)" : ""} materializes!`
                  : `Puzzle solved! A ${tierWord} relic${reward.cursed ? " (Cursed!)" : ""} materializes!`,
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

      const isWaveTrap = trap.kind === "wave";
      const onPad =
        this.player.onGround &&
        (isWaveTrap || !this.player.isRolling()) &&
        Math.abs(this.player.x - trap.padX) < 20 &&
        Math.abs(this.player.y - trap.padY) < 16;

      if (onPad && !trap.playerOnPad && trap.cooldownTimer <= 0) {
        if (isWaveTrap) {
          this.projectiles.push({
            x: trap.emitterX + trap.dir * 16,
            y: trap.padY,
            vx: trap.dir * 310,
            vy: 0,
            dir: trap.dir,
            w: 54,
            h: 44,
            radius: 20,
            life: 3.0,
            age: 0,
            animTime: 0,
            crashing: false,
            crashTimer: 0,
            damage: 1,
            kind: "wave",
            fromPlayer: false,
            ignoreRoll: true,
            hitPlayer: false,
          });
          trap.cooldownTimer = 2.2;
          trap.litTimer = 0.65;
          trap.fireFlashTimer = 0.35;
          this.sound.waveSurge();
          this.particles.burst(
            trap.emitterX + trap.dir * 10,
            trap.padY - 12,
            "#48dbfb",
            10,
            140,
            0.28,
            3,
          );
        } else {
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
      }
      trap.playerOnPad = onPad;
    }
  }

  _updateWaterPits(dt) {
    const pBox = {
      x: this.player.left + 3,
      y: this.player.top + 4,
      w: this.player.w - 6,
      h: this.player.bottom - this.player.top - 4,
    };

    for (const row of this.tomb.waterPitRows || []) {
      if (row.splashTimer > 0) {
        row.splashTimer = Math.max(0, row.splashTimer - dt);
      }
      const cycleT = (this.time + row.phase) % row.period;
      const wasGushing = row.isGushing;
      row.isTelegraph = cycleT >= row.telegraphStart && cycleT < row.gushStart;
      row.isGushing = cycleT >= row.gushStart && cycleT < row.gushEnd;
      if (row.isGushing && !wasGushing) {
        const midX = ((row.txStart + row.txEnd + 1) * 0.5) * TILE;
        const dist = Math.hypot(midX - this.player.cx, row.ty * TILE - this.player.cy);
        if (dist < 420) {
          this.sound.splash();
          this.particles.burst(midX, row.ty * TILE - 4, "#48dbfb", 6, 110, 0.28, 2.8);
        }
      }

      const pitBox = {
        x: row.txStart * TILE + 3,
        y: row.ty * TILE + 6,
        w: (row.txEnd - row.txStart + 1) * TILE - 6,
        h: TILE - 6,
      };
      if (rectsOverlap(pBox, pitBox)) {
        if (this.player.vy > 140) this.player.vy *= 0.65;
        if (this.player.dampHitCooldown <= 0) {
          row.splashTimer = 0.45;
          this._applyDamp(1);
        }
      } else if (row.isGushing) {
        const gushBox = {
          x: row.txStart * TILE + 4,
          y: row.ty * TILE - TILE * 1.15,
          w: (row.txEnd - row.txStart + 1) * TILE - 8,
          h: TILE * 1.15,
        };
        if (rectsOverlap(pBox, gushBox) && this.player.dampHitCooldown <= 0) {
          row.splashTimer = 0.45;
          this._applyDamp(1);
        }
      }
    }
  }

  _updateRisingTideRooms(dt) {
    this.player.submerged = false;
    for (const rt of this.tomb.risingTideRooms || []) {
      if (rt.state === "flooding") {
        rt.waterY = Math.max(rt.minWaterY, rt.waterY - rt.riseSpeed * dt);
        if (rt.waterY <= rt.minWaterY) {
          rt.state = "flooded";
        }
      }

      if (rt.state === "idle") continue;

      const inRoom =
        this.player.cx >= rt.x &&
        this.player.cx <= rt.x + rt.w &&
        this.player.cy >= rt.y &&
        this.player.cy <= rt.y + rt.h;
      if (!inRoom) {
        if (rt.wasInside && !rt.escapedRewarded) {
          rt.escapedRewarded = true;
          this._awardMomentum(0.12, "TIDE ESCAPE");
          const levelId = this._getCurrentLevelId();
          const tideReward = this.inventory.rollBatch1Loot(levelId);
          this.pickups.push(
            new LootPickup(this.player.cx, this.player.y - 6, tideReward),
          );
          this.particles.burst(this.player.cx, this.player.y - 14, "#48dbfb", 14, 160, 0.5, 4);
          this.hud.toast(
            `Tide escaped! A clean ${tideReward.name} surfaces with you!`,
            "good",
            3200,
          );
        }
        rt.wasInside = false;
        rt.drownTimer = 0;
        continue;
      }
      rt.wasInside = true;

      if (this.player.bottom - 10 > rt.waterY) {
        this.player.submerged = true;
      }

      if (this.player.top + 8 > rt.waterY) {
        rt.drownTimer = (rt.drownTimer || 0) + dt;
        if (rt.drownTimer >= 1.6) {
          rt.drownTimer = 0;
          this._damagePlayer(1, 0, -120, "#48dbfb", 4, { ignoreRoll: true });
          this.particles.floatText(this.player.x, this.player.top - 10, "DROWNING!", "#48dbfb");
        }
      } else {
        rt.drownTimer = 0;
      }
    }
  }

  _triggerPlinthGauntlet(pg, pickedItem) {
    pg.triggered = true;
    pg.chosenTier = pickedItem.plinthTier;
    pg.chosenIndex = pickedItem.plinthIndex;

    // Lock the other two pedestals behind brass cages & remove their pickups
    for (const pl of pg.plinths) {
      if (pl.index === pickedItem.plinthIndex) {
        pl.chosen = true;
        continue;
      }
      pl.locked = true;
      pl.cageAnim = 0;
      const otherPickupIdx = this.pickups.findIndex(
        (lp) => !lp.collected && lp.plinthRoomId === pg.id && lp.plinthIndex === pl.index,
      );
      if (otherPickupIdx !== -1) {
        pl.lockedRelic = this.pickups[otherPickupIdx].relic;
        this.pickups[otherPickupIdx].collected = true;
        this.pickups.splice(otherPickupIdx, 1);
      }
      this.particles.burst(pl.x, pl.topY - 8, PALETTE.gold, 14, 170, 0.45, 3.5);
    }

    this.sound.doorSlam();
    this.camera.shake(pickedItem.plinthTier === "cursed" ? 12 : 8, 0.45);

    // 1. Rare, Mythic, Cursed -> Enhanced Brazier Flame-Grates (alternating wave)
    for (const g of this.tomb?.flameGrates || []) {
      if (g.plinthRoomId !== pg.id) continue;
      g.dormant = false;
      const cycle = g.telegraphDuration + g.activeDuration + g.dormantDuration;
      g.phase = g.waveGroup === 0 ? 0 : cycle * 0.5;
      g.state = "telegraph";
    }

    // 2. Mythic, Cursed -> Unlatch Bronze Pendulums across mid-air jump lane
    const wakePendulums =
      pickedItem.plinthTier === "mythic" || pickedItem.plinthTier === "cursed";
    if (wakePendulums) {
      for (const p of this.tomb?.pendulums || []) {
        if (p.plinthRoomId !== pg.id) continue;
        p.latched = false;
        p.snapFlash = 0.35;
        p.phase = p.startPhase || 0;
      }
    }

    // 3. Cursed Only -> Enhanced Bastet-Dancer drops from ceiling rafters with zero leash
    if (pickedItem.plinthTier === "cursed") {
      for (const s of this.scarabs) {
        if (s.plinthRoomId === pg.id && s.alive) {
          s.wakeFromPerch();
          this.shockwaves.push({
            x: s.cx,
            y: s.cy,
            maxRadius: 96,
            color: "#e74c3c",
            life: 0.45,
            maxLife: 0.45,
          });
        }
      }
      this.sound.stalkerSpawn();
      this.hud.toast(
        "CURSED RELIC TAKEN! Flame-Grates, Pendulums & Enhanced Bastet-Dancer unleashed — RUN!",
        "warn",
        4600,
      );
    } else if (pickedItem.plinthTier === "mythic") {
      this.hud.toast(
        "MYTHIC RELIC TAKEN! Flame-Grates & Bronze Pendulums snapped free — sprint to the exit!",
        "warn",
        4200,
      );
    } else {
      this.hud.toast(
        "RARE RELIC TAKEN! Enhanced Flame-Grates ignited — reach the open exit shaft!",
        "warn",
        3800,
      );
    }
  }

  _updatePlinthGauntlets(dt) {
    if (!this.tomb?.plinthGauntlets) return;
    for (const pg of this.tomb.plinthGauntlets) {
      for (const pl of pg.plinths) {
        if (pl.locked && pl.cageAnim < 1) {
          pl.cageAnim = Math.min(1, pl.cageAnim + dt / 0.18);
        }
      }
      if (pg.triggered && !pg.escapedRewarded) {
        const droppedOut =
          this.player.y > pg.y + pg.h + 10 &&
          this.player.x >= pg.exitShaftX - 24 &&
          this.player.x <= pg.exitShaftX + pg.exitShaftW + 24;
        if (droppedOut) {
          pg.escapedRewarded = true;
          const bonus =
            pg.chosenTier === "cursed"
              ? 0.18
              : pg.chosenTier === "mythic"
                ? 0.12
                : 0.08;
          this._awardMomentum(bonus, "GAUNTLET");
          const levelId = this._getCurrentLevelId();
          const gauntletReward = this.inventory.rollBatch1Loot(levelId);
          this.pickups.push(
            new LootPickup(this.player.cx, this.player.y - 6, gauntletReward),
          );
          this.hud.toast(
            `Gauntlet survived! A clean ${gauntletReward.name} drops at your feet!`,
            "good",
            3200,
          );
        }
      }
    }
  }

  _updateFlameGrates(dt) {
    if (!this.tomb?.flameGrates) return;
    const stats = this._getCurrentStats();
    const speedMult = stats.trapSpeedMult || 1;
    const dormantBonus = stats.flameDormantBonus || 0;
    const pBox = {
      x: this.player.left + 3,
      y: this.player.top + 4,
      w: this.player.w - 6,
      h: this.player.bottom - this.player.top - 4,
    };
    const viewRect = this.camera.getVisibleWorldRect();
    let touchedFlame = false;

    for (const g of this.tomb.flameGrates) {
      if (g.dormant) {
        g.state = "dormant";
        continue;
      }
      const teleDur = g.telegraphDuration / speedMult;
      const actDur = g.activeDuration / speedMult;
      const dormDur = (g.dormantDuration + dormantBonus) / speedMult;
      const cycle = teleDur + actDur + dormDur;
      g.phase = (g.phase + dt) % cycle;
      if (g.phase < teleDur) {
        g.state = "telegraph";
      } else if (g.phase < teleDur + actDur) {
        g.state = "active";
      } else {
        g.state = "cooldown";
      }

      if (
        (g.state === "telegraph" || g.state === "active") &&
        g.x >= viewRect.left - 140 &&
        g.x <= viewRect.right + 140 &&
        g.floorY >= viewRect.top - 180 &&
        g.floorY <= viewRect.bottom + 240
      ) {
        g.emberTimer -= dt;
        if (g.emberTimer <= 0) {
          g.emberTimer = g.state === "active" ? 0.08 : 0.18;
          this.particles.burst(
            g.x + (Math.random() - 0.5) * 26,
            g.floorY - (g.state === "active" ? 28 : 8),
            g.state === "active" ? "#ff9f1a" : "#ff6b2b",
            1,
            45,
            0.28,
            2.2,
          );
        }
      }

      if (g.state === "active") {
        const fBox = {
          x: g.x - g.w * 0.45,
          y: g.floorY - g.h,
          w: g.w * 0.9,
          h: g.h,
        };
        if (rectsOverlap(pBox, fBox)) {
          touchedFlame = true;
          const hasGrace = (stats.flameGraceWindow || 0) > 0 && Math.abs(this.player.vx) > 60;
          if (!hasGrace || this._flameGraceTimer >= stats.flameGraceWindow) {
            if (this._damagePlayer(1, (this.player.facing || 1) * -140, -320, "#ff6b2b", 7)) {
              this.sound.burn();
            }
          }
        }
      }
    }
    if (touchedFlame) {
      this._flameGraceTimer = (this._flameGraceTimer || 0) + dt;
    } else {
      this._flameGraceTimer = 0;
    }
  }

  _updatePendulums(dt) {
    if (!this.tomb?.pendulums) return;
    const stats = this._getCurrentStats();
    const speedMult = stats.pendulumSpeedMult || 1;
    const pBox = {
      x: this.player.left + 3,
      y: this.player.top + 4,
      w: this.player.w - 6,
      h: this.player.bottom - this.player.top - 4,
    };

    for (const p of this.tomb.pendulums) {
      if (p.snapFlash > 0) p.snapFlash = Math.max(0, p.snapFlash - dt);
      if (p.latched) {
        p.angle = -p.maxArc;
        p.bladeX = p.pivotX + Math.sin(p.angle) * p.length;
        p.bladeY = p.pivotY + Math.cos(p.angle) * p.length;
        continue;
      }
      p.phase += p.speed * speedMult * dt;
      p.angle = Math.sin(p.phase) * p.maxArc;
      p.bladeX = p.pivotX + Math.sin(p.angle) * p.length;
      p.bladeY = p.pivotY + Math.cos(p.angle) * p.length;

      if (!this.player.isRolling() && !(stats.phaseBlink && this.player.isRolling())) {
        const nearX = Math.max(pBox.x, Math.min(p.bladeX, pBox.x + pBox.w));
        const nearY = Math.max(pBox.y, Math.min(p.bladeY, pBox.y + pBox.h));
        const dx = p.bladeX - nearX;
        const dy = p.bladeY - nearY;
        const hitR = p.bladeRadius * 0.78;
        if (dx * dx + dy * dy <= hitR * hitR) {
          const swingDir = Math.cos(p.phase) >= 0 ? 1 : -1;
          this._damagePlayer(1, swingDir * 310, -270, PALETTE.gold, 8);
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // Level 4 — The Hollowed Court dedicated hazards
  // ------------------------------------------------------------------
  _updateStage4Hazards(dt) {
    this._updateCursePlates(dt);
    this._updateVesselPlinths(dt);
    this._updateWeepingMasks(dt);
  }

  // --------------------------------------------------------------
  // Stage 5 — The Uncharted Hull: wall-mounted laser sweeps (crimson
  // beams that slide along a span and burn on contact) and floor-mounted
  // grav-flux vents (periodic cyan updrafts that launch the player).
  // --------------------------------------------------------------
  _updateStage5Hazards(dt) {
    for (const laser of this.tomb.laserSweeps || []) {
      laser.animTimer = (laser.animTimer || 0) + dt;
      const t = laser.animTimer;
      // Beam tip slides back and forth across its span.
      const sweep = 0.5 + 0.5 * Math.sin(laser.phase + t * laser.sweepSpeed);
      laser.beamX = laser.x + laser.dir * laser.span * sweep;

      if (this.player.dead) continue;
      const beamMin = Math.min(laser.x, laser.beamX);
      const beamMax = Math.max(laser.x, laser.beamX);
      const hitX =
        this.player.cx > beamMin - 8 && this.player.cx < beamMax + 8;
      const hitY =
        this.player.cy > laser.y - 14 && this.player.cy < laser.y + 14;
      if (hitX && hitY) {
        const kDir = this.player.cx >= laser.x ? 1 : -1;
        this._damagePlayer(1, kDir * 300, -280, PALETTE.hullCrimson, 9);
        this.particles.burst(
          this.player.cx,
          this.player.cy,
          PALETTE.hullCrimson,
          14,
          190,
          0.4,
          3.5,
        );
        this.sound.burn();
      }
    }

    // Vent SFX & particles only fire while the vent is on-screen (the run
    // shares one timer, so without a throttle a 3-tile run stacks three
    // identical surges in the same frame).
    this._gravVentSfxTimer = (this._gravVentSfxTimer || 0) - dt;
    const camHalfW = this.camera.viewWidth / (2 * this.camera.zoom) + 96;
    const camHalfH = this.camera.viewHeight / (2 * this.camera.zoom) + 128;
    const ventOnScreen = (vent) =>
      Math.abs(vent.x - this.camera.x) <= camHalfW &&
      Math.abs(vent.floorY - 60 - this.camera.y) <= camHalfH;

    for (const vent of this.tomb.gravVents || []) {
      vent.animTimer = (vent.animTimer || 0) + dt;
      if (vent.state === "erupting") {
        vent.timer -= dt;
        if (vent.timer <= 0) {
          vent.state = "idle";
          vent.timer = vent.idleDuration;
        }
        // Updraft column: accelerate anything (player only for now) upward.
        if (!this.player.dead) {
          const inX = Math.abs(this.player.cx - vent.x) < 30;
          const inY =
            this.player.bottom > vent.floorY - 190 &&
            this.player.bottom < vent.floorY + 10;
          if (inX && inY) {
            this.player.vy = Math.max(this.player.vy - 3000 * dt, -380);
            this.player.onGround = false;
          }
        }
        if (ventOnScreen(vent)) {
          if (Math.random() < dt * 22) {
            this.particles.burst(
              vent.x + (Math.random() - 0.5) * 26,
              vent.floorY - 10 - Math.random() * 120,
              PALETTE.hullCyan,
              2,
              60,
              0.5,
              2.5,
            );
          }
        }
      } else {
        vent.timer -= dt;
        if (vent.timer <= 0) {
          vent.state = "erupting";
          vent.timer = vent.eruptDuration;
          if (ventOnScreen(vent) && this._gravVentSfxTimer <= 0) {
            this.sound.gravVent();
            this._gravVentSfxTimer = 0.2;
          }
          if (ventOnScreen(vent)) {
            this.particles.burst(
              vent.x,
              vent.floorY - 12,
              PALETTE.hullCyanBright,
              12,
              140,
              0.45,
              3,
            );
          }
        } else if (vent.timer < 0.6) {
          // Pre-eruption sputter tell — only while on screen.
          if (ventOnScreen(vent)) {
            if (Math.random() < dt * 6 && this._gravVentSfxTimer <= 0) {
              this.sound.gravVentSputter();
              this._gravVentSfxTimer = 0.12;
            }
            if (Math.random() < dt * 10) {
              this.particles.burst(
                vent.x + (Math.random() - 0.5) * 18,
                vent.floorY - 6,
                PALETTE.hullCyan,
                1,
                40,
                0.35,
                2,
              );
            }
          }
        }
      }
    }

    // Ceiling spike strips above vent runs — the updraft throws you into
    // them. Overlap deals 2 damage and slams you back down to the deck.
    for (const spike of this.tomb.ceilingSpikes || []) {
      const spikeBottom = spike.y + spike.h;
      if (
        this.player.cx > spike.x0 - 6 &&
        this.player.cx < spike.x1 + 6 &&
        this.player.top < spikeBottom &&
        this.player.bottom > spike.y
      ) {
        const midX = (spike.x0 + spike.x1) / 2;
        const kDir = this.player.cx >= midX ? 1 : -1;
        this._damagePlayer(2, kDir * 220, 340, PALETTE.hullCrimson, 8);
      }
    }
  }

  _updateCursePlates(dt) {
    if (!this.tomb?.cursePlates) return;
    for (const plate of this.tomb.cursePlates) {
      if (plate.cooldownTimer > 0) {
        plate.cooldownTimer = Math.max(0, plate.cooldownTimer - dt);
      }
      if (plate.triggerTimer > 0) {
        plate.triggerTimer = Math.max(0, plate.triggerTimer - dt);
        plate.animTime = (plate.animTime || 0) + dt;
        if (plate.triggerTimer <= 0) {
          this._summonCursePlateStalker(plate);
        }
        continue;
      }

      const onPlate =
        this.player.onGround &&
        Math.abs(this.player.x - plate.x) < 22 &&
        Math.abs(this.player.y - plate.floorY) < 16;
      if (onPlate && plate.cooldownTimer <= 0) {
        plate.triggerTimer = 0.6; // 6-frame trigger clip @ 10fps
        plate.animTime = 0;
        plate.cooldownTimer = 7;
        this._playTilePulse();
        this.particles.burst(plate.x, plate.floorY - 8, PALETTE.curseViolet, 12, 150, 0.4, 3);
        this.particles.floatText(plate.x, plate.floorY - 34, "CURSE!", PALETTE.curseViolet);
      }
    }
  }

  _summonCursePlateStalker(plate) {
    // Curse plates briefly wake a Stalker that hunts the player until extract.
    if (this.stalkers.length >= 2) return;
    this.sound.stalkerSpawn();
    this.camera.shake(7, 0.4);
    const st = new CurseStalker(plate.x, plate.floorY - 70);
    this.stalkers.push(st);
    this.particles.burst(
      plate.x,
      plate.floorY - 40,
      PALETTE.curseViolet,
      22,
      240,
      0.55,
      4,
    );
    this.hud.toast(
      "The plate's curse wakes a Stalker! Flares [Q] stun it — keep moving to the rope!",
      "danger",
      4200,
    );
  }

  _updateVesselPlinths(dt) {
    if (!this.tomb?.vesselPlinths) return;
    for (const vp of this.tomb.vesselPlinths) {
      if (vp.state === "gone") continue;

      if (vp.state === "detonating") {
        vp.animTime = (vp.animTime || 0) + dt;
        if (vp.animTime >= 0.7) {
          vp.state = "gone";
        }
        continue;
      }

      if (vp.state === "fuse") {
        vp.fuseTimer -= dt;
        vp.animTime = (vp.animTime || 0) + dt;
        if (vp.fuseTimer <= 0) {
          vp.state = "detonating";
          vp.animTime = 0;
          this.sound.rumble();
          this.camera.shake(11, 0.5);
          this.particles.burst(vp.x, vp.floorY - 44, PALETTE.curseViolet, 30, 320, 0.6, 5);
          this.particles.burst(vp.x, vp.floorY - 20, PALETTE.gold, 16, 240, 0.45, 4);
          const dx = this.player.cx - vp.x;
          const dy = this.player.cy - (vp.floorY - 30);
          if (Math.hypot(dx, dy) < 115) {
            const kDir = Math.sign(dx) || (this.player.facing || 1) * -1;
            this._damagePlayer(2, kDir * 340, -320, PALETTE.curseViolet, 10);
          }
        }
        continue;
      }

      // idle — proximity fuse
      const near =
        Math.abs(this.player.cx - vp.x) < 54 &&
        Math.abs(this.player.bottom - vp.floorY) < 46;
      if (near && !this.player.dead) {
        vp.state = "fuse";
        vp.fuseTimer = 0.85;
        vp.animTime = 0;
        this.particles.floatText(vp.x, vp.floorY - 96, "FUSE!", "#e74c3c");
        this._playTilePulse();
      }
    }
  }

  _updateWeepingMasks(dt) {
    if (!this.tomb?.weepingMasks) return;
    for (const mask of this.tomb.weepingMasks) {
      if (mask.cooldownTimer > 0) {
        mask.cooldownTimer = Math.max(0, mask.cooldownTimer - dt);
      }
      if (mask.animTimer > 0) {
        mask.animTimer = Math.max(0, mask.animTimer - dt);
      }
      if (mask.cooldownTimer > 0 || this.player.dead) continue;

      const dx = this.player.cx - mask.x;
      const dy = this.player.cy - (mask.y - 48);
      const dist = Math.hypot(dx, dy);
      if (dist > 430 || dist < 46) continue;
      // Effigies only face their mounting side — close shots hit regardless
      if (Math.sign(dx) !== mask.dir && dist > 150) continue;
      if (!this._hasClearShot(mask.x, mask.y - 48, this.player.cx, this.player.cy))
        continue;

      const ang = Math.atan2(dy, dx);
      const speed = 250;
      this.projectiles.push({
        x: mask.x + mask.dir * 30,
        y: mask.y - 48,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        radius: 64,
        life: 2.8,
        damage: 1,
        kind: "crescent",
        fromPlayer: false,
      });
      mask.cooldownTimer = 3.4;
      mask.animTimer = 0.6;
      this.particles.burst(mask.x + mask.dir * 24, mask.y - 48, "#8e44ad", 12, 150, 0.32, 3.5);
    }
  }

  _hasClearShot(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(dist / (TILE * 0.5)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (
        this.tomb.tileMap.isSolid(
          Math.floor((x1 + (x2 - x1) * t) / TILE),
          Math.floor((y1 + (y2 - y1) * t) / TILE),
        )
      ) {
        return false;
      }
    }
    return true;
  }

  _startLockedTomb(lt, stats) {
    if (!lt || lt.state !== "sealed") return;
    const mult = stats?.tileLitMult || stats?.puzzleShowMult || 1;
    lt.state = "active";
    lt.stepIndex = 0;
    lt.lastSteppedIndex = -1;
    lt.activeTileIndex = lt.sequence[0];
    lt.stepDuration = lt.baseWindow * mult;
    lt.stepTimer = lt.stepDuration;
    this._playTilePulse();
    this.camera.shake(4, 0.2);
    this.hud.toast(
      "Cursed Sarcophagus stirred! Step only on the glowing glyph — avoid the others!",
      "warn",
      3200,
    );
  }

  _failLockedTomb(lt, reason, wrongGlyph = null) {
    lt.state = "failed";
    lt.activeTileIndex = -1;
    lt.lastSteppedIndex = -1;
    lt.openAnimTime = 0;

    if (lt.doorTiles && lt.doorTiles.length > 0) {
      const doorTx = lt.doorTiles[0].tx;
      const doorCenterX = (doorTx + 0.5) * TILE;
      if (Math.abs(this.player.x - doorCenterX) < TILE * 0.75) {
        this.player.x =
          lt.sarcophagus.x > doorCenterX
            ? doorCenterX + TILE * 0.9
            : doorCenterX - TILE * 0.9;
      }
      for (const dtTile of lt.doorTiles) {
        this.tomb.tileMap.set(dtTile.tx, dtTile.ty, TILES.DOOR_LOCKED);
      }
      lt.locked = true;
      this.sound.doorSlam();
    }

    this.sound.tombSeal();
    this.camera.shake(10, 0.38);

    const guardianKind =
      this.tomb?.level === 5
        ? "elite_aegis_automaton"
        : this.tomb?.level === 4
          ? "elite_husked_pharaoh"
          : this.tomb?.level === 3
            ? "elite_gilded_sphinx"
            : this.tomb?.level === 2
              ? "elite_spearcroc"
              : "elite_anubis";
    const elite = new Scarab(
      lt.sarcophagus.x,
      lt.sarcophagus.y,
      null,
      guardianKind,
    );
    this.scarabs.push(elite);
    // Guardians unleashed by a failed trial award no momentum — max speed is
    // earned by solving the puzzle, not by killing the elite afterwards.
    elite.tombGuardian = true;
    lt.guardian = elite;

    if (reason === "wrong_tile" && wrongGlyph) {
      this.particles.burst(wrongGlyph.x, wrongGlyph.y - 10, "#e74c3c", 14, 150, 0.4, 3.5);
      this.particles.floatText(wrongGlyph.x, wrongGlyph.y - 28, "WRONG TILE!", "#e74c3c");
    }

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
      reason === "wrong_tile"
        ? "Wrong glyph! The tomb seals shut and an Elite Guardian awakens!"
        : "Too slow! The tomb seals shut and an Elite Guardian awakens!",
      "danger",
      3800,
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
        lt.openAnimTime = (lt.openAnimTime || 0) + dt;
        continue;
      }
      if (lt.state === "failed") {
        lt.openAnimTime = (lt.openAnimTime || 0) + dt;
        if (lt.locked) {
          const guardianAlive = Boolean(
            lt.guardian && this.scarabs.some((s) => s === lt.guardian && s.alive),
          );
          if (!guardianAlive) {
            lt.locked = false;
            lt.guardian = null;
            for (const dtTile of lt.doorTiles || []) {
              this.tomb.tileMap.set(dtTile.tx, dtTile.ty, TILES.EMPTY);
            }
            this.sound.doorOpen();
            this.hud.toast("Elite Guardian defeated! The tomb gate unseals.", "good", 2800);
          }
        }
        continue;
      }
      if (lt.state !== "active") continue;

      if (lt.lastSteppedIndex !== -1) {
        const prev = lt.glyphs[lt.lastSteppedIndex];
        const stillOnPrev =
          prev &&
          this.player.onGround &&
          Math.abs(this.player.x - prev.x) < 26 &&
          Math.abs(this.player.y - prev.y) < 22;
        if (!stillOnPrev) {
          lt.lastSteppedIndex = -1;
        }
      }

      lt.stepTimer -= dt;
      const targetGlyph = lt.glyphs[lt.activeTileIndex];
      const steppedTarget =
        targetGlyph &&
        this.player.onGround &&
        Math.abs(this.player.x - targetGlyph.x) < 24 &&
        Math.abs(this.player.y - targetGlyph.y) < 20;

      if (steppedTarget) {
        targetGlyph.litTimer = 0.35;
        lt.lastSteppedIndex = targetGlyph.index;
        this.particles.burst(targetGlyph.x, targetGlyph.y - 10, "#c39bd3", 8, 120, 0.3, 3);
        this._playTilePulse();
        lt.stepIndex += 1;

        if (lt.stepIndex >= lt.sequence.length) {
          lt.state = "opened";
          lt.activeTileIndex = -1;
          lt.lastSteppedIndex = -1;
          this.sound.tombUnlock();
          this.camera.shake(7, 0.3);
          // Solving the trial fills momentum to the cap — instant max speed.
          this._awardMomentum(0.15, "TOMB", { toCap: true });
          const levelId = this._getCurrentLevelId();
          const r1 = this.inventory.rollBatch1Loot(levelId, {
            minRarity: "royal",
          });
          const r2 = this.inventory.rollBatch1Loot(levelId);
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
            this.player.maxSpeedActive
              ? "Curse broken! MAX SPEED! Two ancient relics rise from the sarcophagus!"
              : "Curse broken! Two ancient relics rise from the sarcophagus!",
            "good",
            3600,
          );
        } else {
          lt.activeTileIndex = lt.sequence[lt.stepIndex];
          lt.stepDuration = lt.baseWindow * mult;
          lt.stepTimer = lt.stepDuration;
        }
      } else {
        if (this.player.onGround && !this.player.isRolling()) {
          let wrongGlyph = null;
          for (const g of lt.glyphs) {
            if (g.index === lt.activeTileIndex || g.index === lt.lastSteppedIndex) {
              continue;
            }
            if (Math.abs(this.player.x - g.x) < 18 && Math.abs(this.player.y - g.y) < 18) {
              wrongGlyph = g;
              break;
            }
          }
          if (wrongGlyph) {
            this._failLockedTomb(lt, "wrong_tile", wrongGlyph);
            continue;
          }
        }
        if (lt.stepTimer <= 0) {
          this._failLockedTomb(lt, "timeout");
        }
      }
    }
  }

  _render() {
    const dpr = this._renderDpr || this.camera.dpr || 1;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Camera.applyTransform resets to 1:1; apply dpr scale cleanly inside a save block
    ctx.save();
    if (this.mode === "SURFACE") {
      this.worldRenderer.renderSurface(
        ctx,
        this.surface,
        this.camera,
        {
          inventory: this.inventory,
          compoundFx: this.compoundFx,
          player: this.player,
          modalsOpen: this.modals.isOpen(),
          hireRejectStationId:
            this._hireRejectTimer > 0 ? this._hireRejectStationId : null,
          hireRejectTimer: this._hireRejectTimer,
        },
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
      const visibleRect = this.camera.getVisibleWorldRect();
      const stats = this._getCurrentStats();
      this.entityRenderer.renderGroundTrails(ctx, this.groundTrails, this.time, visibleRect);
      this.entityRenderer.renderDecoys(ctx, this.decoys);
      this.entityRenderer.renderGhostHands(ctx, this.ghostHands, this.time);
      this.entityRenderer.renderLootPickups(ctx, this.pickups, this.time, visibleRect);
      this.entityRenderer.renderFlares(ctx, this.flares, this.time, visibleRect);
      this.entityRenderer.renderGrapples(ctx, this.grapples, this.player);
      this.entityRenderer.renderScarabs(ctx, this.scarabs, this.time, visibleRect);
      this.entityRenderer.renderProjectiles(ctx, this.projectiles, this.time, visibleRect);
      this.entityRenderer.renderCurseStalkers(ctx, this.stalkers, this.time, visibleRect);
      this.entityRenderer.renderPlayer(
        ctx,
        this.player,
        {
          satchelRatio: Math.min(1, this.inventory.getSatchelUsedSlots() / 6),
          cursedLoot: this.inventory.hasCursedInSatchel(),
          dreadIntensity,
          aimStick: this.input.getAimStick(),
          inTomb: true,
          sandForm: this.player.sandFormTimer > 0,
          plunging: this.player.plunging,
          meteorReady:
            this.player.airFallTimer > 1.0 && stats.passives.has("canopic_meteor"),
          sliding: this.player.sliding,
        },
        this.time,
      );
      this.worldRenderer.renderTombForeground(ctx, this.tomb, this.camera, this.time);
      this.entityRenderer.renderShockwaves(ctx, this.shockwaves);
      this.entityRenderer.renderTetherFx(ctx, this.tetherFx);
      this.entityRenderer.renderParticles(ctx, this.particles, visibleRect);
    }
    ctx.restore();
  }
}

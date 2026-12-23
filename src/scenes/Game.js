import relicsData from "../data/relics_batch1.json";
import gearData from "../data/gear.json";
import levelsData from "../data/levels.json";

import { PALETTE, TILE, TILES, SPEED_PLATFORM_MOMENTUM } from "../world/Constants.js";
import { SurfaceWorld } from "../world/SurfaceWorld.js";
import { TombGenerator } from "../world/TombGenerator.js";

import { Input } from "../systems/Input.js";
import { Economy } from "../systems/Economy.js";
import { Inventory, isPassiveRarity, getStageDropProfile } from "../systems/Inventory.js";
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
import {
  applyBurn as applyEnemyBurn,
  applyScar,
  applyVenom,
  addBrittleStack,
  applyExposed,
  applyScorch,
  applyDamp as applyEnemyDamp,
  applyBleed,
  applyShockStack,
  clearPrimers,
  clearBrittle,
  clearAllStatuses,
  hasVenom,
  consumeExposedAmp,
  tickStatuses,
} from "../systems/StatusEffects.js";
import {
  computeEnemyHit,
  enemyGoldValue,
  everyNth,
  rollCrit,
  pistolCritChance,
  pistolCritMultiplier,
  fmtDmg,
  nearestEnemies,
  shotgunFalloffMult,
  isOnBeat,
  flashStunDuration,
  tryJamTrigger,
  addKickbackMomentum,
} from "../systems/RelicHooks.js";

import { Camera } from "../render/Camera.js";
import { SpriteAtlas } from "../render/SpriteAtlas.js";
import { WorldRenderer } from "../render/WorldRenderer.js";
import { EntityRenderer } from "../render/EntityRenderer.js";
import { registerRelicDefs } from "../render/RelicIcons.js";
import { relicSheetLibrary } from "../render/RelicSheetLibrary.js";

import { HUD } from "../ui/HUD.js";
import { Modals } from "../ui/Modals.js";

// Starting-gold "coin injection" toggle. The 100k injection is a temporary
// testing convenience so shops & unlocks can be tried instantly (HANDOFF §7);
// the designed starting purse is 60g. Toggled from the OPTIONS screen
// (Main Menu / Pause Menu) and persisted with the other settings.
const TEST_STARTING_GOLD = 100000;
const DESIGNED_STARTING_GOLD = 60;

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
    // Settings load first: the persisted "coin injection" toggle seeds the
    // starting gold, so the Economy must be built from it at boot.
    this.settings = this._loadSettings();
    this.economy = new Economy(
      this.settings.coinInjection ? TEST_STARTING_GOLD : DESIGNED_STARTING_GOLD,
    );
    this.inventory = new Inventory(relicsData, gearData, levelsData);
    // The icon-sheet roster is the whole game now: register the defs so both
    // the HTML and canvas icon paths can resolve sheet cells, and warm the
    // sheet cache while the title screen is up.
    registerRelicDefs([
      ...this.inventory.relicsData.relics,
      ...this.inventory.getTreasurePool(),
    ]);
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
    this.tetherFx = [];
    this.compoundFx = [];
    this._visitedRooms = new Set();
    this._oilTrailTimer = 0;
    this._hireRejectTimer = 0;
    this._hireRejectStationId = null;

    // Batch-1 relic runtime state (reset on entering a dive).
    this._resetRelicDiveState();
    this.camera = new Camera();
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
    this._weaponTap = null;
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

  _resetRelicDiveState() {
    this._scepterCastCount = 0;
    // Batch-2 per-dive counters.
    this._shotgunShotCount = 0;
    this._pistolShotCount = 0;
    this._pickSwingCount = 0;
    this._kickbackMagTotal = 0;
    this._blinkReadyAt = 0;
    this._pickBeats = false;
    this._scepterScars = [];
    this.tethers = [];
    this._mirageCounts = {};
    this._floodWakeTimer = 0;
    this._dewCooldown = 0;
    this._wakeKickCooldown = 0;
    this._brandIcd = 0;
    this._glyphEchoIcd = 0;
    this._pyreFxTimer = 0;
    this._featherAbsorbRoom = null;
    this._arrowCatchRoom = {};
    this._vaultSaveUsedThisDive = false;
    this._spiteHits = 0;
    this.overclock = { enemyId: null, stacks: 0, timer: 0 };
    this.divePointBlankShotgunKills = 0;
  }

  _relicFx(stats, id) {
    return stats?.relicFx?.(id) || null;
  }

  _hasRelic(stats, id) {
    return Boolean(stats?.activeRelics?.[id]);
  }

  /** Room key for per-room limits (room id, or a corridor bucket). */
  _roomKeyAt(x, y) {
    for (const r of this.tomb?.rooms || []) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return `room:${r.id}`;
    }
    return `corridor:${Math.floor(x / 320)}:${Math.floor(y / 320)}`;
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
    const enchantments = this.inventory.getSocketedRelics();
    const inTomb = this.mode === "TOMB";

    const upg = Object.entries(ownedUpgrades)
      .map(([k, v]) => `${k}:${v}`)
      .join(",");
    const sock = enchantments.map((r) => (r ? r.uid : "-")).join(",");
    const key = `${upg}|${sock}|${inTomb ? 1 : 0}|${this.inventory.selectedWeapon}`;
    if (this._statsCache.key === key && this._statsCache.value) {
      return this._statsCache.value;
    }

    const computed = this.playerStats.compute({
      ownedUpgrades,
      enchantments,
      inTomb,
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
      coinInjection: true,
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
        coinInjection: parsed.coinInjection !== false,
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
    const prevCoinInjection = this.settings.coinInjection;
    this.settings = { ...this.settings, ...patch };
    this.sound.muted = Boolean(this.settings.muted);
    this.sound.setVolume(this.settings.volume ?? 1);
    this.sound.musicMuted = Boolean(this.settings.musicMuted);
    this.sound.setMusicVolume(this.settings.musicVolume ?? 0.45);
    this.camera.setShakeEnabled(this.settings.screenShake !== false);
    this._saveSettings();
    this._syncHud();
    if (
      patch.coinInjection !== undefined &&
      patch.coinInjection !== prevCoinInjection
    ) {
      this._applyCoinInjection(patch.coinInjection);
    }
  }

  // Flipping the injection toggle before the expedition starts (e.g. from the
  // Title Screen) reseeds the wallet right away — nothing has been earned or
  // spent yet. Mid-run it only applies to the next expedition: Reset
  // Expedition / START reload the page and the constructor re-reads settings.
  _applyCoinInjection(enabled) {
    if (!this._hasStartedExpedition) {
      this.economy.gold = enabled ? TEST_STARTING_GOLD : DESIGNED_STARTING_GOLD;
      this.economy.totalGoldEarned = 0;
      this.economy.totalGoldSpent = 0;
      this.hud?.toast?.(
        enabled
          ? "Coin Injection ON — the next expedition starts with 100,000g test gold."
          : "Coin Injection OFF — the next expedition starts with the designed 60g.",
        "info",
        4200,
      );
    } else {
      this.hud?.toast?.(
        "Coin Injection applies to your next expedition — Options → Reset Expedition to restart with it.",
        "info",
        5200,
      );
    }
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
      speedBracket:
        this.mode === "TOMB"
          ? this.inventory.getSpeedBracket(
              this._getCurrentLevelId(),
              this.diveTimer.elapsed,
            )
          : null,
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
    // Curse-Anchor Harness: momentum builds 20% slower while a curse rides in the satchel.
    const curseStats = this._getCurrentStats();
    const harnessFx = this._relicFx(curseStats, "curse_anchor_harness");
    if (harnessFx && this.inventory.hasCursedInSatchel?.()) {
      pct = (pct || 0) * (1 - (harnessFx.cursedMomentumPenaltyPct ?? 0.2));
    }
    // toCap fills momentum straight to the 85% cap, latching the max-speed
    // overdrive (rainbow burst + permanent +10%) instead of a flat gain.
    const fillToCap = toCap && !this.player.maxSpeedActive;
    const amount = fillToCap ? 0.85 : pct;
    if (!amount || amount <= 0) return;
    const res = this.player.addMomentum(amount, false);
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

  _onEnemyKilled(s, ctx = {}) {
    const killStats = this.mode === "TOMB" ? this._getCurrentStats() : null;
    const killSource = ctx.source || s?.lastHitSource || "other";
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
      // Batch-2: Auctioneer's Flare — enemy bounties are this game's "scrap",
      // so the elite bounty routes through _awardKillGold for the +25% bid-up.
      const eliteGold = this._awardKillGold(40, killStats);
      const levelId = this._getCurrentLevelId();
      const eliteProfile = getStageDropProfile(
        this.inventory.getLevelDef(levelId)?.index ?? 1,
      );
      const bonus = this.inventory.rollRandomLoot(levelId, {
        gildedChance: eliteProfile.eliteChance,
      });
      this.pickups.push(new LootPickup(s.x, s.y, bonus));
      this.particles.floatText(s.x, s.y - s.h - 24, `+${eliteGold}g ELITE!`, PALETTE.gold);
      this.hud.toast(
        `Elite Guardian defeated! +${eliteGold}g & bonus relic!`,
        "good",
        3400,
      );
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

      if (this._hasRelic(killStats, "venom_siphon_slide") && (ctx.fromVenom || killSource === "venom")) {
        const siphonFx = this._relicFx(killStats, "venom_siphon_slide");
        const gain = siphonFx.venomKillMomentum ?? 0.1;
        this._awardMomentum(gain, "VENOM");
        this.particles.floatText(s.x, s.y - s.h - 26, `☠ +${Math.round(gain * 100)}% SIPHON`, "#7dff4f");
      }

      // Soul-Tax Scepter: scepter kills siphon a cut of the enemy's Gold value.
      const soulFx = this._relicFx(killStats, "soul_tax_scepter");
      if (soulFx && killSource === "scepter") {
        const tax = Math.max(1, Math.round(enemyGoldValue(s) * (soulFx.soulTaxGoldPct ?? 0.1)));
        // Batch-2: routed through _awardKillGold so Auctioneer's Flare amplifies.
        const taxPaid = this._awardKillGold(tax, stats);
        this.particles.floatText(s.x, s.y - s.h - 10, `+${taxPaid}g SOUL TAX`, PALETTE.gold);
        this._syncHud();
      }

      // Gem-Chipper Pick (redesigned: no mineable veins exist — pickaxe kills chip bonus Gold).
      const chipperFx = this._relicFx(killStats, "gem_chipper_pick");
      if (chipperFx && killSource === "pickaxe") {
        const chipGold = 5 * (chipperFx.gemChipBonus ?? 1);
        // Batch-2: routed through _awardKillGold so Auctioneer's Flare amplifies.
        const chipPaid = this._awardKillGold(chipGold, stats);
        this.particles.floatText(s.x, s.y - s.h - 34, `+${chipPaid}g GEM CHIP`, PALETTE.verdigris);
        this._syncHud();
      }

      // Batch-2 cursed kill payouts (card text retargeted — no gold-carrying
      // enemies exist in the tomb):
      const greedFx = this._relicFx(killStats, "greed_edged_pick");
      if (greedFx && killSource === "pickaxe") {
        // Greed-Edged Pick: +5 bonus Gold on every pickaxe kill.
        const greedPaid = this._awardKillGold(greedFx.greedBonusGold ?? 5, stats);
        this.particles.floatText(s.x, s.y - s.h - 46, `+${greedPaid}g MIDAS`, PALETTE.gold);
      }

      const smugglerFx = this._relicFx(killStats, "smugglers_choke");
      if (
        smugglerFx &&
        killSource === "shotgun" &&
        Math.random() < (smugglerFx.smugglerCoinChance ?? 0.2)
      ) {
        // Smuggler's Choke: shotgun kills spit a contraband coin 20% of the time.
        const coinPaid = this._awardKillGold(smugglerFx.smugglerCoinGold ?? 15, stats);
        this.sound.coin();
        this.particles.floatText(
          s.x,
          s.y - s.h - 58,
          `+${coinPaid}g CONTRABAND`,
          PALETTE.gold,
        );
      }

      const bloodFx = this._relicFx(killStats, "blood_brass_cylinder");
      if (bloodFx && killSource === "pistol") {
        // Blood-Brass Cylinder: every pistol kill drains 2% of max HP. Direct
        // subtraction (the curse bypasses defensive relics & i-frames), clamped
        // to 1 HP so the drain is never a killing blow.
        const drain = Math.max(
          1,
          Math.round(this.player.maxHp * (bloodFx.bloodKillHpDrainPct ?? 0.02)),
        );
        const lost = Math.min(drain, Math.max(0, this.player.hp - 1));
        if (lost > 0) {
          this.player.hp -= lost;
          this.particles.floatText(
            this.player.x,
            this.player.top - 18,
            `-${lost} THIN BLOOD`,
            PALETTE.curseViolet,
          );
          this._syncHud();
        }
      }

      // Mask-Breaker Choke: shattered masked elites spray damaging shards.
      const breakerFx = this._relicFx(killStats, "mask_breaker_choke");
      if (breakerFx && s.isElite) {
        const shardDmg = Number(((breakerFx.maskShardDamagePct ?? 0.4) * 2).toFixed(2));
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          this.projectiles.push({
            x: s.cx,
            y: s.cy,
            vx: Math.cos(a) * 430,
            vy: Math.sin(a) * 430,
            radius: 4,
            life: 0.5,
            damage: shardDmg,
            kind: "shard",
            fromPlayer: true,
            hitIds: new Set(),
          });
        }
        this.particles.floatText(s.x, s.y - s.h - 22, "MASK SHARDS!", PALETTE.gold);
      }

      // Solar-Brand Prism: point-blank shotgun kills brand the nearest enemy Exposed.
      const brandFx = this._relicFx(killStats, "solar_brand_prism");
      if (brandFx && killSource === "shotgun" && ctx.pointBlank && this._brandIcd <= 0) {
        const nearest = nearestEnemies(this.scarabs, s.cx, s.cy, { maxDist: 260, count: 1 })[0];
        if (nearest) {
          applyExposed(nearest.enemy, {
            duration: brandFx.exposedDuration ?? 4,
            amp: brandFx.exposedAmpPct ?? 0.2,
          });
          this._brandIcd = brandFx.brandIcd ?? 3;
          this.shockwaves.push({
            x: nearest.enemy.cx,
            y: nearest.enemy.cy,
            maxRadius: 46,
            color: "#ffd166",
            life: 0.3,
            maxLife: 0.3,
          });
          this.particles.floatText(
            nearest.enemy.x,
            nearest.enemy.y - nearest.enemy.h - 10,
            "BRANDED!",
            "#ffd166",
          );
        }
      }

      // Glyph-Echo Stone: purges echo a golden glyph halo along the facing lane.
      if (this._hasRelic(killStats, "glyph_echo_stone")) {
        this._emitGlyphEcho(s.cx, s.cy, this.player.facing, killStats);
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
    { ignoreRoll = false, attacker = null, projectile = false } = {},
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

    // Batch-2: Vault-Insurance Vest — the first fatal hit each dive leaves 1 HP.
    if (
      this.mode === "TOMB" &&
      this._relicFx(stats, "vault_insurance_vest") &&
      !this._vaultSaveUsedThisDive &&
      this.player.hp - amount <= 0
    ) {
      this._vaultSaveUsedThisDive = true;
      this.player.hp = 1;
      this.player.invulnTimer = 1.6;
      this.player.vx = knockX * 0.3;
      this.player.vy = -180;
      this.sound.tombUnlock?.();
      this.hud.toast(
        "Vault-Insurance Vest! The dial clicks — you live at 1 HP. The vest voids.",
        "warn",
        3800,
      );
      this._syncHud();
      return false;
    }

    // Batch-2: Arrow-Catcher Vest — brass plate catches the first projectile
    // hit each room and negates its damage entirely.
    if (projectile && this.mode === "TOMB" && this.tomb) {
      const catchFx = this._relicFx(stats, "arrow_catcher_vest");
      if (catchFx) {
        const roomKey = this._roomKeyAt(this.player.cx, this.player.cy);
        this._arrowCatchRoom = this._arrowCatchRoom || {};
        const perRoom = catchFx.projectileCatchPerRoom ?? 1;
        if ((this._arrowCatchRoom[roomKey] || 0) < perRoom) {
          this._arrowCatchRoom[roomKey] = (this._arrowCatchRoom[roomKey] || 0) + 1;
          this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.4);
          this.particles.floatText(this.player.x, this.player.top - 20, "CAUGHT!", "#f7dc6f");
          this.particles.burst(this.player.cx, this.player.cy, "#f7dc6f", 8, 120, 0.25, 3);
          return false;
        }
      }
    }

    // Feather-Weave Vest: the first hit taken in each room deals no knockback.
    let effKnockX = knockX;
    let effKnockY = knockY;
    const featherFx = this._relicFx(stats, "feather_weave_vest");
    if (featherFx && this.mode === "TOMB" && this.tomb) {
      const roomKey = this._roomKeyAt(this.player.cx, this.player.cy);
      if (this._featherAbsorbRoom !== roomKey) {
        this._featherAbsorbRoom = roomKey;
        effKnockX = 0;
        effKnockY = 0;
        this.particles.floatText(this.player.x, this.player.top - 20, "FEATHER GUARD!", "#efe0c0");
      }
    }

    // Batch-2: Slipstream Harness wind-shield softens projectile hits by 20%.
    if (projectile && (this.player.slipstreamTimer || 0) > 0) {
      const slipFx = this._relicFx(stats, "slipstream_harness");
      if (slipFx) amount *= 1 - (slipFx.slipstreamProjReductionPct ?? 0.2);
    }
    // Batch-2: Anchor-Weight Greaves — diving boots ignore knockback entirely.
    // (The card's "+15% fall damage" half is inert: player fall damage does
    // not exist in this game.)
    if (this._relicFx(stats, "anchor_weight_greaves")) {
      effKnockX = 0;
      effKnockY = 0;
    }

    const hit = this.player.takeDamage(amount, effKnockX, effKnockY, { ignoreRoll });
    if (!hit) return false;

    const lostMomentum = this.player.resetMomentum?.() || 0;
    if (lostMomentum > 0) {
      this.particles.burst(this.player.cx, this.player.cy, "#ff7675", 10, 140, 0.35, 3);
      this.particles.floatText(this.player.x, this.player.top - 22, "SPEED LOST!", "#ff7675");
    }

    this.sound.hurt();
    this.camera.shake(shakeMag, 0.24);
    this.particles.burst(this.player.cx, this.player.cy, burstColor, 12, 150, 0.4, 3.5);

    if (this.mode === "TOMB" && stats) {
      // Brimstone Lining: taking damage releases a burning ignition ring.
      const brimFx = this._relicFx(stats, "brimstone_lining");
      if (brimFx) this._brimstoneRing(stats, brimFx);

      // Spite-Plate Cuirass: every 3rd hit taken blasts a reflective nova.
      const spiteFx = this._relicFx(stats, "spite_plate_cuirass");
      if (spiteFx) {
        this._spiteHits += 1;
        const every = Math.max(1, spiteFx.reflectEveryHits ?? 3);
        if (this._spiteHits % every === 0) {
          this._spiteNova(stats, spiteFx, amount);
        }
      }

      // Batch-2: Viper-Silk Vest — attackers take a Venom stack.
      if (attacker && attacker.alive) {
        const viperFx = this._relicFx(stats, "viper_silk_vest");
        if (viperFx) {
          applyVenom(attacker, viperFx.venomOnHitTakenStacks ?? 1, {
            duration: viperFx.venomDuration ?? 3,
            maxStacks: viperFx.venomMaxStacks ?? 3,
          });
          this.particles.floatText(
            attacker.x,
            attacker.y - attacker.h - 16,
            "VENOM!",
            "#7dff4f",
          );
        }
      }

      // Batch-2: Martyr's Plastron — below 30% HP, hits reflect a holy nova.
      const martyrFx = this._relicFx(stats, "martyrs_plastron");
      if (
        martyrFx &&
        this.player.hp / Math.max(1, this.player.maxHp) <=
          (martyrFx.martyrThresholdHpPct ?? 0.3)
      ) {
        this._martyrNova(stats, martyrFx, amount);
      }
    }

    return true;
  }

  // Batch-2: Martyr's Plastron — cracks glow white-hot and reflect a holy nova.
  _martyrNova(stats, fx, amountTaken) {
    const novaBase = Math.max(1, amountTaken * (fx.martyrReflectPct ?? 0.25));
    this.shockwaves.push({
      x: this.player.cx,
      y: this.player.cy,
      maxRadius: 130,
      color: "#fffde7",
      life: 0.3,
      maxLife: 0.3,
    });
    this.camera.shake(4, 0.18);
    for (const s of this.scarabs) {
      if (!s.alive) continue;
      if (Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy) > 130) continue;
      const dir = s.cx >= this.player.cx ? 1 : -1;
      const dmg = computeEnemyHit({ base: novaBase, target: s, stats, source: "other" });
      const died = this._enemyTakeHit(s, dmg, dir * 220, -160, stats, { source: "other" });
      this.particles.floatText(s.x, s.y - s.h - 6, `-${fmtDmg(dmg)} HOLY`, "#fffde7");
      if (died) this._onEnemyKilled(s, { source: "other" });
    }
  }

  _brimstoneRing(stats, fx) {
    const radius = fx.ringRadius ?? 90;
    const burnDur = fx.ringBurnDuration ?? 2;
    this.shockwaves.push({
      x: this.player.cx,
      y: this.player.cy,
      maxRadius: radius,
      color: "#ff6b2b",
      life: 0.36,
      maxLife: 0.36,
    });
    this.particles.burst(this.player.cx, this.player.cy, "#ff9f1a", 16, 200, 0.4, 3.5);
    this.particles.floatText(this.player.x, this.player.top - 26, "BRIMSTONE!", "#ff6b2b");
    for (const s of this.scarabs) {
      if (!s.alive) continue;
      if (Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy) > radius) continue;
      const dir = s.cx >= this.player.cx ? 1 : -1;
      s.vx = dir * 320 * s.knockResist;
      s.vy = -220 * s.knockResist;
      applyEnemyBurn(s, burnDur);
    }
  }

  _spiteNova(stats, fx, hitAmount) {
    const radius = 150;
    const novaDmg = Math.max(0.5, (Number(hitAmount) || 0) * (fx.reflectDamagePct ?? 0.8));
    this.shockwaves.push({
      x: this.player.cx,
      y: this.player.cy,
      maxRadius: radius,
      color: "#ffd166",
      life: 0.4,
      maxLife: 0.4,
    });
    this.particles.burst(this.player.cx, this.player.cy, "#ff4d6d", 18, 220, 0.42, 4);
    this.particles.floatText(this.player.x, this.player.top - 30, "SPITE NOVA!", "#ff4d6d");
    this.sound.rockBreak?.();
    for (const s of this.scarabs) {
      if (!s.alive) continue;
      if (Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy) > radius) continue;
      const dir = s.cx >= this.player.cx ? 1 : -1;
      const dmg = computeEnemyHit({ base: novaDmg, target: s, stats, source: "other" });
      s.lastHitSource = "spite";
      const died = this._enemyTakeHit(s, dmg, dir * 300, -240, stats, { source: "spite" });
      this.particles.floatText(s.x, s.y - s.h - 6, `-${fmtDmg(dmg)}`, "#ff4d6d");
      if (died) this._onEnemyKilled(s, { source: "spite" });
    }
  }

  /** Deal a modified hit to an enemy; consumes Exposed and triggers steam bursts. */
  _enemyTakeHit(target, dmg, kbX, kbY, stats, { source = "other" } = {}) {
    if (!target || !target.alive) return false;
    target.lastHitSource = source;
    consumeExposedAmp(target);
    const died = target.takeDamage(dmg, kbX, kbY);
    if (!died && target.alive) this._maybeSteamBurst(target, dmg, stats);
    return died;
  }

  /** Thermal-Shock Core: hitting a Damp + Scorched enemy triggers a steam burst. */
  _maybeSteamBurst(target, hitDmg, stats) {
    const fx = this._relicFx(stats, "thermal_shock_core");
    if (!fx || !target || !target.alive) return;
    if ((target.steamIcd || 0) > 0) return;
    const st = target.statuses;
    if (!st || !(st.scorch > 0) || !(st.damp > 0)) return;
    target.steamIcd = fx.steamIcd ?? 2.5;
    clearPrimers(target);
    const radius = 120;
    this.shockwaves.push({
      x: target.cx,
      y: target.cy,
      maxRadius: radius,
      color: "#dff9fb",
      life: 0.35,
      maxLife: 0.35,
    });
    this.particles.burst(target.cx, target.cy, "#e8f6ff", 18, 220, 0.42, 3.5);
    this.particles.floatText(target.x, target.y - target.h - 10, "STEAM BURST!", "#dff9fb");
    this.sound.splash?.();
    const burstDmg = Math.max(0.5, (Number(hitDmg) || 0) * (fx.steamBurstAmpPct ?? 0.7));
    for (const e of this.scarabs) {
      if (!e.alive || e === target) continue;
      if (Math.hypot(e.cx - target.cx, e.cy - target.cy) > radius) continue;
      const dir = e.cx >= target.cx ? 1 : -1;
      const dmg = computeEnemyHit({ base: burstDmg, target: e, stats, source: "steam" });
      e.lastHitSource = "steam";
      consumeExposedAmp(e);
      const died = e.takeDamage(dmg, dir * 220, -200);
      this.particles.floatText(e.x, e.y - e.h - 6, `-${fmtDmg(dmg)} STEAM`, "#dff9fb");
      if (died) this._onEnemyKilled(e, { source: "steam" });
    }
  }

  /** Apply on-hit relic statuses (burn, brittle, venom) after a player hit lands. */
  _applyRelicHitStatuses(target, stats, source, ctx = {}) {
    if (!target || !target.alive) return;
    if (source === "shotgun") {
      const wad = this._relicFx(stats, "dragon_breath_wadding");
      if (wad) applyEnemyBurn(target, wad.pelletBurnDuration ?? 2.5);
      const salt = this._relicFx(stats, "alkali_salt_cartridge");
      if (salt) {
        const stacks = salt.brittlePerHit ?? 1;
        let res = { shattered: false };
        for (let i = 0; i < stacks; i++) {
          res = addBrittleStack(target, {
            duration: 4,
            maxStacks: salt.brittleMaxStacks ?? 3,
            ampPerStack: salt.brittleAmpPct ?? 0.15,
          });
          if (res.shattered) break;
        }
        if (res.shattered) {
          const burst = Math.max(0.5, 0.9 * (ctx.baseDamage || 1));
          this.particles.burst(target.cx, target.cy, "#dfe6e9", 16, 200, 0.4, 3.5);
          this.shockwaves.push({
            x: target.cx,
            y: target.cy,
            maxRadius: 80,
            color: "#dfe6e9",
            life: 0.28,
            maxLife: 0.28,
          });
          for (const e of this.scarabs) {
            if (!e.alive) continue;
            const d = Math.hypot(e.cx - target.cx, e.cy - target.cy);
            if (e !== target && d > 80) continue;
            const dmg = e === target ? burst : burst * 0.5;
            e.lastHitSource = "shatter";
            const died = e.takeDamage(dmg, 0, e === target ? -120 : -160);
            this.particles.floatText(e.x, e.y - e.h - 6, `SHATTER -${fmtDmg(dmg)}`, "#dfe6e9");
            if (died) this._onEnemyKilled(e, { source: "shatter" });
          }
        }
      }
    }
    if (source === "pistol" && ctx.crit) {
      const gland = this._relicFx(stats, "scorpion_gland_oil");
      if (gland && gland.venomOnCrit !== false) {
        applyVenom(target, 1, {
          duration: gland.venomDuration ?? 3,
          maxStacks: gland.venomMaxStacks ?? 3,
        });
        this.particles.floatText(target.x, target.y - target.h - 22, "VENOM!", "#7dff4f");
      }
    }
  }

  _emitGlyphEcho(x, y, dir, stats) {
    const fx = this._relicFx(stats, "glyph_echo_stone");
    if (!fx || this._glyphEchoIcd > 0) return;
    this._glyphEchoIcd = 0.25;
    const length = 200;
    const halfH = 38;
    const d = dir >= 0 ? 1 : -1;
    this.tetherFx.push({
      x1: x,
      y1: y,
      x2: x + d * length,
      y2: y,
      color: "#ffd166",
      life: 0.42,
      maxLife: 0.42,
    });
    this.shockwaves.push({
      x,
      y,
      maxRadius: 54,
      color: "#ffd166",
      life: 0.3,
      maxLife: 0.3,
    });
    this.particles.floatText(x, y - 26, "GLYPH ECHO", "#ffd166");
    for (const e of this.scarabs) {
      if (!e.alive) continue;
      if (Math.abs(e.cy - y) > halfH) continue;
      const dx = (e.cx - x) * d;
      if (dx < -20 || dx > length) continue;
      applyExposed(e, { duration: 4, amp: fx.echoExposedAmpPct ?? 0.2 });
      this.particles.floatText(e.x, e.y - e.h - 10, "EXPOSED!", "#ffd166");
    }
  }

  _onGrappleLatchEnemy(enemy, stats) {
    if (!enemy) return;
    const pitch = this._relicFx(stats, "pitch_dipped_grapple");
    const plague = this._relicFx(stats, "plague_tether_reel");
    const curse = this._relicFx(stats, "tether_curse_hook");

    // Batch-2: Storm-Spool Grapple — the latch discharges the spool: 45%
    // damage (pickaxe baseline; the grapple has no damage stat of its own)
    // and a 0.8s stun on the target.
    const spool = this._relicFx(stats, "storm_spool_grapple");
    if (spool && enemy.alive) {
      const zapDmg = computeEnemyHit({
        base: stats.pickaxeDamage * (spool.spoolZapDamagePct ?? 0.45),
        target: enemy,
        stats,
        source: "other",
      });
      const died = this._enemyTakeHit(
        enemy,
        zapDmg,
        (enemy.cx >= this.player.cx ? 1 : -1) * 180,
        -140,
        stats,
        { source: "other" },
      );
      this.tetherFx.push({
        x1: this.player.cx,
        y1: this.player.cy,
        x2: enemy.cx,
        y2: enemy.cy,
        color: "#f7dc6f",
        life: 0.22,
        maxLife: 0.22,
      });
      this.particles.floatText(
        enemy.x,
        enemy.y - enemy.h - 6,
        `-${fmtDmg(zapDmg)} SPOOL ZAP`,
        "#f7dc6f",
      );
      if (died) this._onEnemyKilled(enemy, { source: "other" });
      else enemy.stun(spool.spoolZapStun ?? 0.8);
    }

    // Batch-2: Decoy-Anchor Hook — the latch drops a chime-ringing scarab
    // decoy at the latch point that draws enemy fire for 3s.
    const decoyHook = this._relicFx(stats, "decoy_anchor_hook");
    if (decoyHook && enemy.alive) {
      const life = decoyHook.hookDecoyDuration ?? 3;
      this.decoys.push({
        x: enemy.cx,
        y: enemy.y,
        cx: enemy.cx,
        cy: enemy.y - 21,
        w: 24,
        h: 42,
        life,
        maxLife: life,
        // Pure distraction: exempt from the Ka-Decoy contact shatter so it
        // survives its full life and keeps drawing fire (it spawns right on
        // top of the latched enemy, so a contact shatter would eat it instantly).
        anchor: true,
      });
      this.particles.floatText(enemy.x, enemy.y - enemy.h - 22, "CHIME!", "#f39c12");
    }

    // Batch-2: Vampiric-Hook Coil — the latch opens a blood tether that
    // leeches 2 HP per 0.5s while connected. The card names no duration, so
    // the tether outlasts the 0.6s grapple zip (2.5s ≈ 5 leech ticks).
    const vamp = this._relicFx(stats, "vampiric_hook_coil");
    if (vamp && enemy.alive) {
      this.tethers.push({
        enemy,
        life: 2.5,
        tick: 0,
        interval: vamp.hookLeechInterval ?? 0.5,
        hasLeech: true,
        leechHp: vamp.hookLeechHp ?? 2,
        color: "#e74c3c",
      });
    }

    if (pitch) enemy.applySlow?.(pitch.tetherSlowPct ?? 0.4, pitch.tetherDuration ?? 2);
    if (curse) enemy.yankAmpTimer = curse.yankAmpDuration ?? 3;
    if (pitch || plague || curse) {
      this.tethers.push({
        enemy,
        life: Math.max(pitch?.tetherDuration ?? 2, curse?.yankAmpDuration ?? 2),
        tick: 0,
        interval: plague?.tetherVenomInterval ?? 0.8,
        hasPlague: Boolean(plague),
        color: curse ? "#a29bfe" : plague ? "#66ff66" : "#f39c12",
      });
    }
  }

  _scepterOverchargeSlam(x, y, primary, stats) {
    const fx = this._relicFx(stats, "overcharge_capacitor");
    if (!fx) return;
    const radius = 86;
    const slamBase = 2 * (fx.overchargeDamageMult ?? 1.5);
    this.shockwaves.push({
      x,
      y,
      maxRadius: radius,
      color: "#b39ddb",
      life: 0.36,
      maxLife: 0.36,
    });
    this.camera.shake(5, 0.16);
    this.particles.burst(x, y, "#d1c4e9", 16, 200, 0.4, 3.5);
    for (const e of this.scarabs) {
      if (!e.alive || e === primary) continue;
      if (Math.hypot(e.cx - x, e.cy - y) > radius) continue;
      const dir = e.cx >= x ? 1 : -1;
      const dmg = computeEnemyHit({ base: slamBase, target: e, stats, source: "scepter" });
      const died = this._enemyTakeHit(e, dmg, dir * 160, -120, stats, { source: "scepter" });
      this.particles.floatText(e.x, e.y - e.h - 6, `-${fmtDmg(dmg)} OVERCHARGE`, "#d1c4e9");
      if (died) this._onEnemyKilled(e, { source: "scepter" });
    }
  }

  // Batch-2: Echo-Bell Finial — scepter hits ring a slow bell wave (AoE + stagger).
  _scepterBellWave(primary, hitDmg, stats) {
    const fx = this._relicFx(stats, "echo_bell_finial");
    if (!fx || !primary) return;
    const radius = fx.bellWaveRadius ?? 90;
    const waveBase = hitDmg * (fx.bellWaveDamagePct ?? 0.35);
    this.shockwaves.push({
      x: primary.cx,
      y: primary.cy,
      maxRadius: radius,
      color: "#ffe082",
      life: 0.3,
      maxLife: 0.3,
    });
    for (const e of this.scarabs) {
      if (!e.alive || e === primary) continue;
      if (Math.hypot(e.cx - primary.cx, e.cy - primary.cy) > radius) continue;
      const dir = e.cx >= primary.cx ? 1 : -1;
      const dmg = computeEnemyHit({ base: waveBase, target: e, stats, source: "scepter" });
      const died = this._enemyTakeHit(e, dmg, dir * 120, -80, stats, { source: "scepter" });
      this.particles.floatText(e.x, e.y - e.h - 6, `-${fmtDmg(dmg)} BELL`, "#ffe082");
      if (died) this._onEnemyKilled(e, { source: "scepter" });
      else if (fx.bellWaveStagger) e.stun(0.5);
    }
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
      // Pyre-Heart Vest: the wearer takes +10% burn damage.
      const burnFx = this._relicFx(this._getCurrentStats(), "pyre_heart_vest");
      const burnDmg = 1 * (1 + (burnFx?.burnDamageTakenPct ?? 0));
      if (this.player.takeBurnDamage(burnDmg)) {
        this.sound.burn();
        this.camera.shake(3, 0.15);
        this.particles.burst(this.player.cx, this.player.cy, "#ff6b2b", 10, 150, 0.35, 3);
        this.particles.floatText(this.player.x, this.player.top - 12, "1 🔥", "#ff8822");
        this._syncHud();
      }
    }
  }

  /**
   * Batch-2: Vacuum-Bore Barrel — shotgun blasts vacuum loose loot pickups
   * ("scrap") within `radius` px toward the player. Instant nudge toward the
   * pickup radius so the magnet step collects it next frame.
   */
  _vacuumScrapToPlayer(player, radius) {
    for (const item of this.pickups) {
      if (item.collected || item.plinthRoomId) continue;
      const dx = player.cx - item.x;
      const dy = player.cy - (item.y - 10);
      const dist = Math.hypot(dx, dy);
      if (dist < 26 || dist > radius) continue;
      item.x += (dx / dist) * Math.min(dist - 24, 140);
      item.y += (dy / dist) * Math.min(dist - 24, 140);
    }
  }

  /**
   * Batch-2: gold earned during a dive runs through here so the Auctioneer's
   * Flare ("scrap pickups bid up while a flare burns — +25% Gold from all
   * scrap") can amplify kill bounties. Enemies are this game's scrap: the
   * elite bounty and per-kill coins are the only Gold an enemy pays out.
   */
  _awardKillGold(amount, stats) {
    let gold = Math.max(0, Math.round(amount));
    const auctionFx = this._relicFx(stats, "auctioneers_flare");
    if (auctionFx) {
      const flareLit = this.flares.some((f) => f.detonated && !f.dead);
      if (flareLit) gold = Math.round(gold * (1 + (auctionFx.auctionScrapGoldPct ?? 0.25)));
    }
    if (gold > 0) this.economy.earn(gold);
    return gold;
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
        : item.relic.treasure
          ? "+TREASURE!"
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
        this.inventory.discoveredEnemies.add(sp.kind || "scarab");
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
      this.tetherFx = [];
      this._visitedRooms = new Set();
      if (this.tomb.rooms[0]?.id) this._visitedRooms.add(this.tomb.rooms[0].id);
      this._oilTrailTimer = 0;
      this._bailoutUsedThisDive = false;
      this._resetRelicDiveState();

      this.diveTimer.start(
        {
          divesCompleted: this.divesCompleted,
          ownedUpgradeTiers: this.inventory.getOwnedUpgradeTierCount(),
          socketedEnchantments: this.inventory.getSocketedCount(),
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
    const levelId = this._getCurrentLevelId();
    // Speed-bracket extraction bonus: finish the dive fast for a bonus relic
    // (swift bracket = min Gilded with a scaled Mythic chance, fast = normal
    // stage table). Added to the satchel so it banks with the rest.
    const speedBonus = this.inventory.rollSpeedBracketBonus(
      levelId,
      this.diveTimer.elapsed,
    );
    if (speedBonus.relic) this.inventory.addToSatchel(speedBonus.relic);
    const stats = this._getCurrentStats();
    // Bank-time relic bonuses stamped onto each extracted relic instance.
    const greedFx = this._relicFx(stats, "greed_weighted_boots");
    const caliberFx = this._relicFx(stats, "high_caliber_appraisal");
    const appraisedOk =
      caliberFx && (this.divePointBlankShotgunKills || 0) >= 3;
    for (const r of this.inventory.satchel) {
      if (greedFx) {
        r.goldBonusPct = Math.max(r.goldBonusPct || 0, greedFx.extractedSellPct ?? 0.3);
      }
      if (appraisedOk) {
        r.appraisedPct = Math.max(r.appraisedPct || 0, caliberFx.appraisedSellPct ?? 0.12);
      }
    }
    const banked = this.inventory.bankSatchel();
    this.diveKills = 0;
    this.divesCompleted += 1;
    // Fresh delivery for the Antiquities Buyer between dives.
    this.inventory.restockShop();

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
        speedBonus,
      );
      this.modals.setGamepadFocus(this.input.inputMode === "gamepad");
    });
  }

  _failTombRun() {
    this.diveTimer.stop();
    this.sound.death();
    this.sound.setMusicTrack("town");
    this.diveKills = 0;
    // The dealer restocks whether you made it out or not.
    this.inventory.restockShop();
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
        this.modals.clickBySelector("#sell-all-treasure");
        return;
      }
    }

    if (this.modals.activeType === "loadout") {
      // X (gamepad X button / keyboard X) toggles the expanded enchantment
      // details on the highlighted Loadout card.
      if (this.input.gpJustPressed("attack") || this.input.justPressed("KeyX")) {
        this.modals.toggleFocusedLoadoutDetails();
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

  // Quick D-Pad Left/Right tap in town = cycle main weapon. The tap window is
  // short (<= 0.2s) and only starts while the player is standing still on the
  // surface; if the direction is held past the window it becomes a normal walk.
  // Returns the horizontal direction to ignore this frame (-1, 0, 1) so the
  // tap doesn't scoot the player around.
  _updateSurfaceWeaponTap(dt) {
    const TAP_MAX_SEC = 0.2;
    const p = this.player;
    const owned = this.inventory.getOwnedWeapons();
    const eligible =
      this.mode === "SURFACE" &&
      !this._transitioning &&
      Boolean(p) &&
      !p.dead &&
      owned.length > 1;

    const tap = this._weaponTap;
    if (tap) {
      if (!eligible) {
        this._weaponTap = null;
        return 0;
      }
      const dirName = tap.dir < 0 ? "dpadLeft" : "dpadRight";
      if (this.input.gpJustReleased(dirName)) {
        this._weaponTap = null;
        if (tap.t <= TAP_MAX_SEC) {
          this._cycleMainWeapon(tap.dir);
        }
        return 0;
      }
      if (!this.input.gpDown(dirName)) {
        this._weaponTap = null;
        return 0;
      }
      tap.t += dt;
      if (tap.t > TAP_MAX_SEC) {
        // Held past the tap window: treat it as walking from now on.
        this._weaponTap = null;
        return 0;
      }
      return tap.dir;
    }

    if (!eligible) return 0;
    if (!p.onGround || p.isRolling() || p.grappleZip || Math.abs(p.vx) > 30) return 0;
    if (this.input.gpJustPressed("dpadLeft")) {
      this._weaponTap = { dir: -1, t: 0 };
      return -1;
    }
    if (this.input.gpJustPressed("dpadRight")) {
      this._weaponTap = { dir: 1, t: 0 };
      return 1;
    }
    return 0;
  }

  _cycleMainWeapon(dir) {
    const owned = this.inventory.getOwnedWeapons();
    if (owned.length <= 1) return;
    const idx = owned.indexOf(this.inventory.selectedWeapon);
    const next = owned[(Math.max(0, idx) + dir + owned.length) % owned.length];
    if (this.inventory.selectMainWeapon(next)) {
      const label = next === "pistol" ? "Pistol" : next === "scepter" ? "Scepter" : "Shotgun";
      this.sound.pickup?.();
      this.hud.toast(`${label} equipped — locked in for your next dive`, "info", 1400);
      this._syncHud();
    }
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
      },
      onLand: (p, info) => {
        this.sound.land();
        this.particles.burst(p.x, p.y, PALETTE.surfaceSandDark, 4, 70, 0.22, 2.5);
        if (this.mode === "TOMB" && info) {
          if (info.fallTime > 1.0 && stats.passives.has("canopic_meteor")) {
            this.sound.rockBreak();
            this._triggerShockwave(
              p.cx,
              p.y,
              140,
              2,
              "#f39c12",
              420,
            );
          }
          // Vault-Strider Greaves: heavy landings bank bonus momentum.
          const vaultFx = this._relicFx(stats, "vault_strider_greaves");
          if (vaultFx && info.fallTime >= 0.55) {
            this._awardMomentum(vaultFx.highLandMomentum ?? 0.08, "LANDING");
          }
          // Batch-2: Salt-Crust Greaves — landing from a great height cracks a
          // salt ring. The card's "30% damage" scales off the standard
          // heavy-landing impact baseline (2 damage, matching Canopic-Meteor's
          // shockwave), floored to 1; the ring also applies Exposed.
          const saltFx = this._relicFx(stats, "salt_crust_greaves");
          if (saltFx && info.fallTime >= 0.75) {
            const saltR = saltFx.saltRingRadius ?? 100;
            const saltDmg = Math.max(1, 2 * (saltFx.saltRingDamagePct ?? 0.3));
            for (const s of this.scarabs) {
              if (!s.alive) continue;
              if (Math.hypot(s.cx - p.cx, s.cy - p.y) > saltR) continue;
              applyExposed(s, { duration: 4, amp: saltFx.saltExposedAmpPct ?? 0.2 });
              const dmg = computeEnemyHit({
                base: saltDmg,
                target: s,
                stats,
                source: "other",
              });
              const died = this._enemyTakeHit(
                s,
                dmg,
                (s.cx >= p.cx ? 1 : -1) * 160,
                -140,
                stats,
                { source: "other" },
              );
              this.particles.floatText(s.x, s.y - s.h - 6, `-${fmtDmg(dmg)} SALT`, "#efe0c0");
              if (died) this._onEnemyKilled(s, { source: "other" });
            }
            this.shockwaves.push({
              x: p.cx,
              y: p.y,
              maxRadius: saltR,
              color: "#efe0c0",
              life: 0.3,
              maxLife: 0.3,
            });
            this.particles.floatText(p.x, p.top - 18, "SALT RING!", "#efe0c0");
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
        // Oasis-Dew Insoles: dodge-rolls leave a slowing dew puddle.
        const dewFx = this._relicFx(stats, "oasis_dew_insoles");
        if (this.mode === "TOMB" && dewFx && this._dewCooldown <= 0) {
          this._dewCooldown = dewFx.puddleCooldown ?? 3;
          const life = dewFx.puddleDuration ?? 3;
          this.groundTrails.push({
            kind: "dew",
            x: p.x,
            y: p.y,
            life,
            maxLife: life,
            radius: 40,
          });
          this.particles.burst(p.x, p.y - 4, "#48dbfb", 9, 100, 0.35, 2.6);
        }
      },
      onSwing: (p) => {
        this.sound.swing();
        // Mining-Rhythm Pick: swings timed to the metronome deal bonus damage.
        const rhythmFx = this._relicFx(stats, "mining_rhythm_pick");
        this._pickBeats = Boolean(rhythmFx && isOnBeat(this.time));
        if (this._pickBeats) {
          this.particles.floatText(p.x, p.top - 18, "♪ ON BEAT!", PALETTE.gold);
        }
        // Batch-2: Copper-Wire Head — every 3rd swing discharges static to 1
        // nearby enemy for 30% pickaxe damage.
        this._pickSwingCount = (this._pickSwingCount || 0) + 1;
        const wireFx = this._relicFx(stats, "copper_wire_head");
        if (wireFx && everyNth(this._pickSwingCount, wireFx.staticEverySwings ?? 3)) {
          const targets = nearestEnemies(this.scarabs, p.cx, p.cy - 20, {
            maxDist: 160,
            count: wireFx.staticChainTargets ?? 1,
          });
          for (const { enemy: t } of targets) {
            const dmg = computeEnemyHit({
              base: stats.pickaxeDamage * (wireFx.staticChainDamagePct ?? 0.3),
              target: t,
              stats,
              source: "pickaxe",
            });
            const died = this._enemyTakeHit(
              t,
              dmg,
              (t.cx >= p.cx ? 1 : -1) * stats.pickaxeKnockback * 0.5,
              -120,
              stats,
              { source: "pickaxe" },
            );
            this.tetherFx.push({
              x1: p.cx,
              y1: p.cy - 20,
              x2: t.cx,
              y2: t.cy,
              color: "#f7dc6f",
              life: 0.18,
              maxLife: 0.18,
            });
            this.particles.floatText(t.x, t.y - t.h - 6, `-${fmtDmg(dmg)} ZAP`, "#f7dc6f");
            if (died) this._onEnemyKilled(t, { source: "pickaxe" });
          }
        }
      },
      onWallKick: (p) => {
        this.sound.boostJump?.();
        this.particles.burst(p.cx, p.cy + 6, PALETTE.tombAmberBright, 9, 150, 0.3, 3);
        this.particles.floatText(p.x, p.top - 18, "WALL KICK!", PALETTE.gold);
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
        if (zip.diveKick) {
          this.sound.rockBreak();
          this._triggerShockwave(
            p.cx,
            p.y,
            120,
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
        const chokeFx = this._relicFx(stats, "grave_iron_choke");
        const halfSpread = 0.16 * (chokeFx ? Math.max(0.4, 1 - (chokeFx.spreadRangePct ?? 0.25)) : 1);
        const speed = 780;
        // Batch-2: Flechette-Reed Shell — every 3rd blast makes hit enemies bleed.
        this._shotgunShotCount = (this._shotgunShotCount || 0) + 1;
        const barbFx = this._relicFx(stats, "flechette_reed_shell");
        const barbPct =
          barbFx && everyNth(this._shotgunShotCount, barbFx.barbEveryShots ?? 3)
            ? barbFx.barbBleedPct ?? 0.25
            : 0;
        // Batch-2: Hair-Trigger Sawed-Off — the first (leftmost) pellet of each
        // blast lands a +50% focused hit.
        const hairFx = this._relicFx(stats, "hair_trigger_sawed_off");
        for (let i = 0; i < pelletCount; i++) {
          const t = pelletCount === 1 ? 0 : (i / (pelletCount - 1)) * 2 - 1;
          const jitter = (Math.random() - 0.5) * 0.035;
          const a = angle + t * halfSpread + jitter;
          this.projectiles.push({
            x: muzzleX,
            y: muzzleY,
            startX: muzzleX,
            startY: muzzleY,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            radius: 3.5,
            life: 0.42,
            damage: Math.max(1, Number((1 * (stats.shotgunDamageMult || 1)).toFixed(2))),
            kind: "pellet",
            fromPlayer: true,
            shotId,
            firstPellet: i === 0 && Boolean(hairFx),
            barbBleedPct: barbPct,
          });
        }
        // Batch-2: Vacuum-Bore Barrel — the blast vacuums loose scrap toward the
        // player and drags light (non-elite) enemies 60px inward.
        const vacuumFx = this._relicFx(stats, "vacuum_bore_barrel");
        if (vacuumFx) {
          const suctionR = vacuumFx.suctionRadius ?? 60;
          if (vacuumFx.vacuumScrap) this._vacuumScrapToPlayer(p, suctionR * 3);
          for (const s of this.scarabs) {
            if (!s.alive || s.isElite) continue;
            const d = Math.hypot(s.cx - p.cx, s.cy - p.cy);
            if (d > 160 || d < 1) continue;
            // Nudge light enemies `suctionRadius` px toward the player, clamped
            // so they never overshoot past the player's position.
            const step = Math.min(suctionR, Math.max(0, d - 28));
            s.x += ((p.cx - s.cx) / d) * step;
            s.y += ((p.cy - s.cy) / d) * step;
          }
          this.particles.burst(muzzleX, muzzleY, "#b0a08a", 8, 120, 0.25, 2.5);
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
        // Hollow-Point Brass drawback: shots lose 1 tile of travel (pierce/range).
        const hollowFx = this._relicFx(stats, "hollow_point_brass");
        const bulletLife = Math.max(0.25, 0.5 - ((hollowFx?.piercePenaltyTiles ?? 0) * TILE) / speed);
        const bullet = {
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3,
          life: bulletLife,
          damage: 1,
          kind: "bullet",
          fromPlayer: true,
          ricochet: Boolean(stats.pistolRicochet),
          ricochetUsed: false,
          hitIds: new Set(),
        };
        // Batch-2: Pendulum-Weight Cylinder — every 4th shot swings the pendulum.
        this._pistolShotCount = (this._pistolShotCount || 0) + 1;
        const pendFx = this._relicFx(stats, "pendulum_weight_cylinder");
        if (pendFx && everyNth(this._pistolShotCount, pendFx.swingEveryShots ?? 4)) {
          bullet.swingShot = true;
          bullet.swingDamageMult = pendFx.swingDamageMult ?? 2;
          bullet.swingKnockbackPct = pendFx.swingKnockbackPct ?? 0.6;
        }
        this.projectiles.push(bullet);
        // Batch-2: Kickback-Slide Pistol — shots vent recoil into +8% momentum
        // (capped at +24% per magazine; reset on reload).
        const kickFx = this._relicFx(stats, "kickback_slide_pistol");
        if (kickFx) {
          const before = this._kickbackMagTotal || 0;
          const after = addKickbackMomentum(before, kickFx);
          this._kickbackMagTotal = after;
          if (after > before) this._awardMomentum(after - before, "KICKBACK");
        }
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
        this._scepterCastCount += 1;
        const castIndex = this._scepterCastCount;
        const sunFx = this._relicFx(stats, "sun_lance_focusing_crystal");
        const isSunLance = Boolean(
          sunFx && everyNth(castIndex, sunFx.sunLanceEveryShots ?? 4),
        );
        const ocFx = this._relicFx(stats, "overcharge_capacitor");
        const isOvercharge = Boolean(
          ocFx && everyNth(castIndex, ocFx.overchargeEveryCasts ?? 3),
        );
        const widthMult = 1 + (ocFx?.waveWidthPct ?? 0);
        const proj = {
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 11 * widthMult,
          life: 1.5,
          damage: isOvercharge ? Number((2 * (ocFx.overchargeDamageMult ?? 1.5)).toFixed(2)) : 2,
          kind: "arcane",
          fromPlayer: true,
          pierce: Boolean(stats.scepterPierce),
          chain: Boolean(stats.scepterChain),
          chainUsed: false,
          hitIds: new Set(),
          arcHitIds: new Set(),
          sunLance: isSunLance,
          overcharge: isOvercharge,
          slamDone: false,
        };
        // Phase-Step Focus: airborne casts slow the fall and leave a ghost-blur decoy.
        const phaseFx = this._relicFx(stats, "phase_step_focus");
        if (phaseFx && !p.onGround) {
          p.castFallSlowTimer = 0.42;
          const ghostLife = phaseFx.ghostBlurDuration ?? 1.5;
          this.decoys.push({
            x: p.x,
            y: p.y,
            cx: p.x,
            cy: p.y - 21,
            w: 24,
            h: 42,
            life: ghostLife,
            maxLife: ghostLife,
            ghost: true,
          });
          this.particles.burst(p.x, p.y - 22, "#b39ddb", 10, 120, 0.35, 3);
        }
        this.projectiles.push(proj);
        const castColor = isSunLance ? PALETTE.gold : isOvercharge ? "#d1c4e9" : "#b39ddb";
        this.particles.burst(muzzleX, muzzleY, castColor, isSunLance || isOvercharge ? 12 : 8, 120, 0.25, 2.5);
        if (isSunLance) {
          this.particles.floatText(p.x, p.top - 20, "SUN-LANCE!", PALETTE.gold);
        } else if (isOvercharge) {
          this.particles.floatText(p.x, p.top - 20, "OVERCHARGE!", "#d1c4e9");
        }
        // Batch-2: Prism-Split Scepter — every 4th cast refracts into two angled beams.
        const splitFx = this._relicFx(stats, "prism_split_scepter");
        if (splitFx && everyNth(castIndex, splitFx.splitEveryCasts ?? 4)) {
          const splitDmg = Number((2 * (splitFx.splitBeamDamagePct ?? 0.5)).toFixed(2));
          for (const off of [-0.38, 0.38]) {
            this.projectiles.push({
              x: muzzleX,
              y: muzzleY,
              vx: Math.cos(angle + off) * speed,
              vy: Math.sin(angle + off) * speed,
              radius: 7,
              life: 1.1,
              damage: splitDmg,
              kind: "arcane",
              fromPlayer: true,
              hitIds: new Set(),
              splitBeam: true,
            });
          }
          this.particles.floatText(p.x, p.top - 34, "PRISM SPLIT!", "#7ef9ff");
        }
        // Batch-2: Blink-Beam Finial — casting blinks you toward the aim (6s cooldown),
        // leaving prism sparkles that slow nearby chasers.
        const blinkFx = this._relicFx(stats, "blink_beam_finial");
        if (blinkFx && this.time >= (this._blinkReadyAt || 0)) {
          this._blinkReadyAt = this.time + (blinkFx.blinkCooldown ?? 6);
          const tileMap = this.tomb?.tileMap;
          const tiles = blinkFx.blinkTiles ?? 4;
          let destX = p.cx;
          let destY = p.y;
          if (tileMap) {
            const stepX = Math.cos(angle) >= 0 ? 1 : -1;
            const vertical = Math.abs(Math.cos(angle)) < 0.3 ? (Math.sin(angle) < 0 ? -1 : 1) : 0;
            for (let t = tiles; t >= 1; t--) {
              const tx = Math.floor((p.cx + stepX * t * TILE) / TILE);
              const ty = Math.floor((p.y + vertical * t * TILE) / TILE);
              const bodyClear =
                !tileMap.isSolid(tx, ty) &&
                !tileMap.isSolid(tx, ty - 1) &&
                !(tileMap.isWaterPit && tileMap.isWaterPit(tx, ty));
              if (bodyClear) {
                destX = p.cx + stepX * t * TILE;
                destY = p.y + vertical * t * TILE;
                break;
              }
            }
          }
          if (destX !== p.cx || destY !== p.y) {
            this.particles.burst(p.cx, p.cy - 20, "#7ef9ff", 10, 160, 0.3, 3);
            p.x = destX - p.w / 2;
            p.y = destY;
            p.vx = Math.cos(angle) * 120;
            this.particles.burst(p.cx, p.cy - 20, "#b39ddb", 10, 160, 0.3, 3);
            const sparkSlow = blinkFx.blinkSparkSlowPct ?? 0.2;
            for (const s of this.scarabs) {
              if (s.alive && Math.hypot(s.cx - p.cx, s.cy - p.cy) <= 120) {
                s.applySlow(sparkSlow, 1.5);
              }
            }
            this.particles.floatText(p.x, p.top - 20, "BLINK!", "#7ef9ff");
          }
        }
        this._syncHud();
      },
      onPistolReloadStart: () => {
        this.sound.pistolReload();
        // Batch-2: Kickback-Slide Pistol momentum budget resets each magazine.
        this._kickbackMagTotal = 0;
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

        const vx = dir.x * 480 + p.vx * 0.25;
        const vy = dir.y * 480 - 90;

        this.flares.push(
          new Flare(
            p.cx,
            p.cy - 4,
            vx,
            vy,
            stats.flareStunRadius,
            stats.flareStunDuration,
            "standard",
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
          new GrappleHook(p.cx, p.cy, dir.x, dir.y, stats.grappleRange, {
            lootRadius: 36,
            // Tether relics (Pitch-Dipped / Plague-Tether / Tether-Curse) need the
            // hook to latch enemies mid-flight; vanilla grappling stays wall-only.
            // Batch-2 grapple payoffs (Storm-Spool / Decoy-Anchor / Vampiric-Hook)
            // also resolve their latch effects on enemy contact.
            hitEnemies:
              this._hasRelic(stats, "pitch_dipped_grapple") ||
              this._hasRelic(stats, "plague_tether_reel") ||
              this._hasRelic(stats, "tether_curse_hook") ||
              this._hasRelic(stats, "storm_spool_grapple") ||
              this._hasRelic(stats, "decoy_anchor_hook") ||
              this._hasRelic(stats, "vampiric_hook_coil"),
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
                diveKick: dir.y > 0.45,
              };
              this.particles.burst(enemy.cx, enemy.cy, PALETTE.gold, 8, 120, 0.3, 3);
              this._onGrappleLatchEnemy(enemy, stats);
              this._syncHud();
            },
          }),
        );
      },
    };

    // Surface-only D-pad weapon swap: a quick tap of D-Pad Left/Right while
    // standing still cycles the main weapon; holding walks normally. During a
    // dive (and during transitions) the weapon stays locked.
    callbacks.blockMoveDir = this._updateSurfaceWeaponTap(dt);

    // Overclocked Chamber: fire-rate stacks feed the pistol firing interval.
    this.player.overclockStacks = this._hasRelic(stats, "overclocked_chamber")
      ? this.overclock.stacks
      : 0;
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

    const cleanX = this.surface.getInteractableById("cleaning_station")?.x ?? 435;
    const chestX = this.surface.unknownChestX ?? 205;
    const idX = this.surface.getInteractableById("identifier")?.x ?? 305;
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
      // Dead-key fix: PlayerStats.aggregate identifySpeedMult (from upgrades &
      // enchantments) was computed but never consumed — fold it into the desk
      // speed alongside a hired Identifier.
      const idStats = this._getCurrentStats();
      const idMult =
        (idStaffed ? this.inventory.getStaffDef("identifier").speedMult : 1) *
        (idStats.identifySpeedMult || 1);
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
            value: res.relic.value,
          });
          const burstCol =
            res.relic.rarity === "mythic"
              ? "#7ef9ff"
              : res.relic.rarity === "royal"
                ? "#e056fd"
                : res.relic.rarity === "gilded"
                  ? PALETTE.gold
                  : PALETTE.verdigris;
          this.particles.burst(idX, gY - 76, burstCol, 14, 150, 0.48, 3.5);
          if (isPassiveRarity(res.relic.rarity)) {
            this.sound.revealGilded();
          } else {
            this.sound.revealCommon();
          }
        }
        this._syncHud();
      }
    }

    // 3. Advance world-space Compound transit orbs & floating reveals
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
    } else if (rawNearest?.id === "enchanter") {
      const socketed = this.inventory.getSocketedCount();
      this._nearestInteractable = {
        ...rawNearest,
        subPrompt: `${socketed} enchantment${socketed === 1 ? "" : "s"} socketed • Bind identified relics into your gear`,
        subPromptAffordable: true,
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
          this.surface.getInteractableById("cleaning_station")?.x ?? 435;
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
            `Collected ${collected.length} cleaned relic${collected.length > 1 ? "s" : ""} into your Vault!`,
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
          const idX = this.surface.getInteractableById("identifier")?.x ?? 305;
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

      const gpMode = this.input.inputMode === "gamepad";
      this.input.clearAll();
      if (id === "tomb_entrance") {
        this._enterTomb();
      } else if (id === "pyramid_guide") {
        this.modals.openPyramidGuide();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "enchanter") {
        this.modals.openEnchanter();
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_sell") {
        this.modals.openMarket("sell", "buyer");
        this.modals.setGamepadFocus(gpMode);
      } else if (id === "market_buy") {
        this.modals.openMarket("supplies", "outfitter");
        this.modals.setGamepadFocus(gpMode);
      }
    }
  }

  _updateTomb(dt, stats) {
    // Batch-1 relic cooldowns / timers
    if (this._brandIcd > 0) this._brandIcd = Math.max(0, this._brandIcd - dt);
    if (this._glyphEchoIcd > 0) this._glyphEchoIcd = Math.max(0, this._glyphEchoIcd - dt);
    if (this._dewCooldown > 0) this._dewCooldown = Math.max(0, this._dewCooldown - dt);
    if (this._wakeKickCooldown > 0) this._wakeKickCooldown = Math.max(0, this._wakeKickCooldown - dt);
    if (this.overclock.timer > 0) {
      this.overclock.timer -= dt;
      if (this.overclock.timer <= 0) {
        this.overclock.stacks = 0;
        this.overclock.enemyId = null;
      }
    }
    // Curse-Anchored Satchel: each cursed relic adds dread pressure; the
    // Curse-Anchor Harness halves that severity.
    const cursedInSatchel = this.inventory.satchel.reduce((n, r) => n + (r.cursed ? 1 : 0), 0);
    if (cursedInSatchel > 0) {
      const harnessFx = this._relicFx(stats, "curse_anchor_harness");
      const severity = 1 - (harnessFx?.curseSeverityReductionPct ?? 0);
      this.diveTimer.advance(cursedInSatchel * 0.25 * severity * dt);
    }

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
        this.inventory.discoveredEnemies.add("stalker");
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
      const rhythmFx = this._relicFx(stats, "mining_rhythm_pick");
      const beatAmp = this._pickBeats && rhythmFx ? 1 + (rhythmFx.onBeatAmpPct ?? 0.3) : 1;
      const cleaverFx = this._relicFx(stats, "shatter_cleaver_pick");
      const parryFx = this._relicFx(stats, "pendulum_parry_head");
      // Enemies
      for (const s of this.scarabs) {
        if (!s.alive || this.player.swingHitIds.has(`s_${s.id}`)) continue;
        const sBox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };
        if (rectsOverlap(swingBox, sBox)) {
          this.player.swingHitIds.add(`s_${s.id}`);
          const dir = s.x >= this.player.x ? 1 : -1;
          const hadBrittle = Boolean(s.statuses?.brittle?.stacks > 0);
          const finalDmg = computeEnemyHit({
            base: stats.pickaxeDamage * beatAmp,
            target: s,
            stats,
            source: "pickaxe",
          });
          const died = this._enemyTakeHit(
            s,
            finalDmg,
            dir * stats.pickaxeKnockback,
            -210,
            stats,
            { source: "pickaxe" },
          );
          // Shatter-Cleaver Pick: shreds brittle salt armor on hit.
          if (cleaverFx && hadBrittle && s.alive) {
            clearBrittle(s);
            this.particles.floatText(s.x, s.y - s.h - 20, "ARMOR SHREDDED!", "#dfe6e9");
          }
          if (died) {
            this._onEnemyKilled(s, { source: "pickaxe" });
          } else {
            this.sound.enemyHit();
            this.particles.burst(s.cx, s.cy, PALETTE.gold, 7, 120, 0.3, 3);
            // Pendulum-Parry Head: pogo-burst off stunned enemies.
            if (parryFx && s.stunTimer > 0) {
              this.player.vy = -460;
              this.player.onGround = false;
              this.particles.floatText(this.player.x, this.player.top - 18, "POGO!", PALETTE.gold);
            }
          }
          this.particles.floatText(
            s.x,
            s.y - s.h - 6,
            `-${fmtDmg(finalDmg)}${beatAmp > 1 ? " ♪" : ""}`,
            "#f3c169",
          );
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
        this.particles.burst(
          detonated.x,
          detonated.y,
          PALETTE.tombAmberBright,
          16,
          200,
          0.45,
          3.5,
        );
        const frenzyFx = this._relicFx(stats, "frenzy_flare_idol");
        const burstBase = 1 * (1 + (frenzyFx?.flareDamagePct ?? 0));
        for (const s of this.scarabs) {
          if (!s.alive) continue;
          const d = Math.hypot(s.cx - detonated.x, s.cy - detonated.y);
          if (d <= detonated.stunRadius) {
            s.stun(detonated.stunDuration);
            const dmg = computeEnemyHit({ base: burstBase, target: s, stats, source: "flare" });
            const died = this._enemyTakeHit(s, dmg, 0, -140, stats, { source: "flare" });
            this.particles.floatText(
              s.x,
              s.y - s.h - (died ? 8 : 24),
              died ? "STUNNED!" : `STUNNED! -${fmtDmg(dmg)}`,
              PALETTE.tombAmberBright,
            );
            if (died) this._onEnemyKilled(s, { source: "flare" });
          }
        }
        // Frenzy-Flare Idol: outer chaotic shockwave ring at 60% burst damage.
        if (frenzyFx) {
          const ringR = detonated.stunRadius * 1.6;
          this.shockwaves.push({
            x: detonated.x,
            y: detonated.y,
            maxRadius: ringR,
            color: PALETTE.tombAmberBright,
            life: 0.4,
            maxLife: 0.4,
          });
          const outerBase = frenzyFx.frenzyShockwavePct ?? 0.6;
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            const d = Math.hypot(s.cx - detonated.x, s.cy - detonated.y);
            if (d > detonated.stunRadius && d <= ringR) {
              const dir = s.cx >= detonated.x ? 1 : -1;
              const dmg = computeEnemyHit({ base: outerBase, target: s, stats, source: "flare" });
              const died = this._enemyTakeHit(s, dmg, dir * 240, -200, stats, { source: "flare" });
              this.particles.floatText(s.x, s.y - s.h - 8, `-${fmtDmg(dmg)} RING!`, "#ffb142");
              if (died) this._onEnemyKilled(s, { source: "flare" });
            }
          }
        }
        // Flash-Pop Grenade: blinding flash stuns a small radius (elites half duration).
        const flashFx = this._relicFx(stats, "flash_pop_grenade");
        if (flashFx) {
          const fr = flashFx.flashStunRadius ?? 100;
          for (const s of this.scarabs) {
            if (s.alive && Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= fr) {
              s.stun(flashStunDuration(s, flashFx));
              this.particles.floatText(s.x, s.y - s.h - 26, "FLASHED!", "#ffffff");
            }
          }
          this.shockwaves.push({
            x: detonated.x,
            y: detonated.y,
            maxRadius: fr,
            color: "#ffffff",
            life: 0.26,
            maxLife: 0.26,
          });
        }
        // Batch-2: Gravity-Silt Flare — heavy silt cloud slows & grounds enemies.
        const siltFlareFx = this._relicFx(stats, "gravity_silt_flare");
        if (siltFlareFx) {
          const sr = detonated.stunRadius * 1.2;
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            if (Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= sr) {
              s.applySlow(siltFlareFx.siltSlowPct ?? 0.35, siltFlareFx.siltDuration ?? 3);
              if (siltFlareFx.siltBlocksLeap) {
                s.lockLeap(siltFlareFx.siltDuration ?? 3);
              }
            }
          }
          this.particles.floatText(detonated.x, detonated.y - 44, "SILT!", "#bcaaa4");
        }
        // Batch-2: Weighted-Switch Flare — cast-iron impact knocks chasers down.
        const knockFx = this._relicFx(stats, "weighted_switch_flare");
        if (knockFx) {
          const kr = knockFx.flareKnockdownRadius ?? 80;
          for (const s of this.scarabs) {
            if (!s.alive) continue;
            if (Math.hypot(s.cx - detonated.x, s.cy - detonated.y) <= kr) {
              s.stun(knockFx.flareKnockdownDuration ?? 1.2);
              this.particles.floatText(s.x, s.y - s.h - 26, "KNOCKED DOWN!", "#b0bec5");
            }
          }
        }
        // Batch-2: Draft-Chaser Flare — flash-draft leaves a burning wind trail.
        const draftFx = this._relicFx(stats, "draft_chaser_flare");
        if (draftFx) {
          const burnLife = draftFx.draftTrailBurnDuration ?? 2;
          for (let i = 0; i < 4; i++) {
            this.groundTrails.push({
              kind: "fire",
              x: detonated.x + (i - 1.5) * 26,
              y: detonated.y,
              life: burnLife,
              maxLife: burnLife,
            });
          }
          this.particles.floatText(detonated.x, detonated.y - 44, "DRAFT!", "#ff7f50");
        }
        // Mirage-Dust Pouch: one shimmering decoy per room, draws enemy fire.
        const mirageFx = this._relicFx(stats, "mirage_dust_pouch");
        if (mirageFx) {
          const roomKey = this._roomKeyAt(detonated.x, detonated.y);
          this._mirageCounts = this._mirageCounts || {};
          const perRoom = mirageFx.miragesPerRoom ?? 1;
          if ((this._mirageCounts[roomKey] || 0) < perRoom) {
            this._mirageCounts[roomKey] = (this._mirageCounts[roomKey] || 0) + 1;
            const life = mirageFx.mirageDuration ?? 4;
            this.decoys.push({
              x: detonated.x,
              y: detonated.y,
              cx: detonated.x,
              cy: detonated.y - 21,
              w: 24,
              h: 42,
              life,
              maxLife: life,
              mirage: true,
            });
            this.particles.floatText(detonated.x, detonated.y - 44, "MIRAGE!", "#7ef9ff");
          }
        }
        // Salvage-Flare Beacon: slows hidden dive-timer escalation & marks the way home.
        const beaconFx = this._relicFx(stats, "salvage_flare_beacon");
        if (beaconFx) {
          const dur = beaconFx.beaconDuration ?? 6;
          this.diveTimer.slowEscalation(beaconFx.beaconTimerSlowPct ?? 0.25, dur);
          const rope = this.tomb.extractionRope;
          this.tetherFx.push({
            x1: detonated.x,
            y1: detonated.y,
            x2: rope ? rope.x : detonated.x,
            y2: rope ? rope.bottomY : detonated.y,
            color: PALETTE.tombAmberBright,
            life: dur,
            maxLife: dur,
          });
          this.particles.floatText(detonated.x, detonated.y - 44, "BEACON LIT!", PALETTE.tombAmberBright);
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

    // Beacon-Sprint Flare: standing in a lit flare's amber light revs sprint speed.
    const beaconSprintFx = this._relicFx(stats, "beacon_sprint_flare");
    if (beaconSprintFx) {
      for (const f of this.flares) {
        if (f.detonated && !f.dead && Math.hypot(this.player.cx - f.x, this.player.cy - f.y) <= 100) {
          this.player.beaconSprintTimer = beaconSprintFx.litSprintDuration ?? 3;
          break;
        }
      }
    }

    // Pyre-Heart Vest: 70px ember aura applies Scorch to nearby enemies.
    const pyreFx = this._relicFx(stats, "pyre_heart_vest");
    if (pyreFx) {
      const auraR = pyreFx.emberAuraRadius ?? 70;
      this._pyreFxTimer -= dt;
      const emberPulse = this._pyreFxTimer <= 0;
      if (emberPulse) this._pyreFxTimer = 0.14;
      for (const s of this.scarabs) {
        if (!s.alive) continue;
        if (Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy) <= auraR) {
          applyScorch(s, 2.0);
        }
      }
      if (emberPulse && this.particles?.burst) {
        const a = Math.random() * Math.PI * 2;
        this.particles.burst(
          this.player.cx + Math.cos(a) * auraR * 0.8,
          this.player.cy + Math.sin(a) * auraR * 0.6,
          "#ff9f1a",
          1,
          34,
          0.4,
          2.2,
        );
      }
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
          this.player.grappleZip = {
            anchorX: ax,
            anchorY: ay,
            startY: this.player.cy,
            timer: 0.75,
            diveKick: g.dirY > 0.45,
          };
          // Wall-Kick Claws: latching a wall grants a wall-kick and shakes perched enemies loose.
          const wallKickFx = this._relicFx(stats, "wall_kick_claws");
          if (wallKickFx && Math.abs(g.dirX) > 0.35) {
            this.player.wallKickCharges = Math.max(1, wallKickFx.wallKickJumpsPerLatch ?? 1);
            this.player.wallKickDir = g.dirX > 0 ? -1 : 1;
            this.particles.floatText(this.player.x, this.player.top - 18, "WALL LATCH!", PALETTE.gold);
            for (const s of this.scarabs) {
              if (s.alive && (s.perched || s.dormant) && Math.hypot(s.cx - ax, s.cy - ay) <= 150) {
                s.wakeFromPerch?.();
                this.particles.floatText(s.x, s.y - s.h - 10, "SHAKEN LOOSE!", PALETTE.gold);
              }
            }
          }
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
      // Each scarab notices the nearest living decoy (mirage / ka-decoy /
      // phase-step ghost) — not just decoys[0], so a freshly dropped mirage
      // draws fire even when another decoy is already on the field.
      let activeDecoy = null;
      if (this.decoys.length > 0) {
        let decoyDist = Infinity;
        for (const d of this.decoys) {
          if (!d || d.life <= 0) continue;
          const dd = Math.hypot(d.cx - s.cx, d.cy - s.cy);
          if (dd < decoyDist) {
            decoyDist = dd;
            activeDecoy = d;
          }
        }
      }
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
                { attacker: en },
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

      // Batch-1 status effects: DoT ticks (Burn, Sun-Scar, Venom).
      // NOTE: Pyre-Heart's ember aura is applied radius-gated in the aura block
      // above — do NOT re-apply Scorch here or it would prime the whole map.
      if (s.alive && s.statuses) {
        const stRes = tickStatuses(s, dt);
        if (stRes.dot > 0) {
          this.particles.floatText(
            s.x,
            s.y - s.h - 6,
            `-${fmtDmg(stRes.dot)}`,
            stRes.diedFromVenom ? "#7dff4f" : "#ff9f1a",
          );
        }
        if (stRes.died || !s.alive) {
          this._onEnemyKilled(s, {
            source: stRes.diedFromVenom ? "venom" : "dot",
            fromVenom: stRes.diedFromVenom,
          });
        }
      }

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

      // Ka-Decoy contact shatter (anchor-hook decoys are `anchor: true` —
      // pure distractions that ride out enemy contact instead of shattering)
      if (s.alive && activeDecoy && activeDecoy.life > 0 && !activeDecoy.anchor) {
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

        if (rectsOverlap(pBox, sBox)) {
          // Batch-2: Pogo-Miner Pick — landing on an enemy's head while
          // falling bounces you for 50% pickaxe damage, negates the fall,
          // and banks momentum (no contact damage taken).
          const pogoFx = this._relicFx(stats, "pogo_miner_pick");
          if (
            pogoFx &&
            this.player.vy > 120 &&
            this.player.bottom <= s.y - s.h * 0.3
          ) {
            const pogoDmg = computeEnemyHit({
              base: stats.pickaxeDamage * (pogoFx.pogoBounceDamagePct ?? 0.5),
              target: s,
              stats,
              source: "pickaxe",
            });
            const pogoDied = this._enemyTakeHit(
              s,
              pogoDmg,
              (s.cx >= this.player.cx ? 1 : -1) * 120,
              -240,
              stats,
              { source: "pickaxe" },
            );
            this.player.vy = -460;
            this.player.onGround = false;
            this._awardMomentum(pogoFx.pogoMomentum ?? 0.05, "POGO");
            this.particles.floatText(this.player.x, this.player.top - 18, "POGO!", PALETTE.gold);
            this.particles.floatText(
              s.x,
              s.y - s.h - 6,
              `-${fmtDmg(pogoDmg)} POGO`,
              "#f3c169",
            );
            if (pogoDied) this._onEnemyKilled(s, { source: "pickaxe" });
            continue;
          }
          const knockDir = this.player.x >= s.x ? 1 : -1;
          if (
            this._damagePlayer(
              s.damage,
              knockDir * s.def.knockX,
              s.def.knockY,
              "#c94a38",
              6,
              { attacker: s },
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

    // Batch-1 tethers (Pitch-Dipped Grapple, Plague-Tether Reel, Tether-Curse Hook)
    for (let i = this.tethers.length - 1; i >= 0; i--) {
      const t = this.tethers[i];
      const e = t.enemy;
      if (!e || !e.alive || t.life <= 0) {
        this.tethers.splice(i, 1);
        continue;
      }
      t.life -= dt;
      // Batch-2: keep the tethered flag lit while any tether holds this enemy
      // (Tether-Vault Stock yank/amp + Silt-Plug Barrel CC synergy read it;
      // Scarab ticks it down, so it fades 0.2s after the tether drops).
      e.tetheredTimer = 0.2;
      this.tetherFx.push({
        x1: this.player.cx,
        y1: this.player.cy,
        x2: e.cx,
        y2: e.cy,
        color: t.color,
        life: 0.06,
        maxLife: 0.06,
      });
      if (t.hasPlague && t.life > 0) {
        t.tick -= dt;
        if (
          t.tick <= 0 &&
          Math.hypot(e.cx - this.player.cx, e.cy - this.player.cy) <= 340
        ) {
          t.tick += t.interval || 0.8;
          applyVenom(e, 1, { duration: 3, maxStacks: 3 });
          this.particles.floatText(e.x, e.y - e.h - 6, "+VENOM", "#7dff4f");
        }
      }
      // Batch-2: Vampiric-Hook Coil — the blood tether leaks vitality back
      // into the player while connected (2 HP per 0.5s, within reach).
      if (t.hasLeech && t.life > 0) {
        t.tick -= dt;
        if (
          t.tick <= 0 &&
          Math.hypot(e.cx - this.player.cx, e.cy - this.player.cy) <= 340
        ) {
          t.tick += t.interval || 0.5;
          const healed = Math.min(t.leechHp || 2, this.player.maxHp - this.player.hp);
          if (healed > 0) {
            this.player.hp += healed;
            this.particles.floatText(
              this.player.x,
              this.player.top - 18,
              `+${healed} HP LEECH`,
              "#e74c3c",
            );
            this._syncHud();
          }
        }
      }
    }
    for (let i = this._scepterScars.length - 1; i >= 0; i--) {
      this._scepterScars[i].life -= dt;
      if (this._scepterScars[i].life <= 0) this._scepterScars.splice(i, 1);
    }

    // Trap-Trigger Bolt: resolved once per frame; null when the relic isn't socketed.
    const trapJamFx = this._relicFx(stats, "trap_trigger_bolt");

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

        // Trap-Trigger Bolt: jam hazard trigger plates/pads. This MUST run
        // before the wall check below — pads sit flush in the floor, so a shot
        // dropping into the pad tile would otherwise be deleted by hitWall
        // before the jam ever sees it. Pistol bullets only (the relic is
        // boundItem:"pistol", and kind "bullet" is pistol-exclusive);
        // the per-target 10s ICD keeps it from being spammable.
        if (p.fromPlayer && p.kind === "bullet" && trapJamFx) {
          const jam = tryJamTrigger({
            x: p.x,
            y: p.y,
            radius: p.radius,
            cursePlates: this.tomb.cursePlates,
            arrowTraps: this.tomb.arrowTraps,
          });
          if (jam.jammed) {
            jam.target.cooldownTimer = trapJamFx.plateJamDuration ?? 6;
            jam.target.jamIcdTimer = trapJamFx.plateJamIcd ?? 10;
            if (jam.kind === "plate") {
              jam.target.triggerTimer = 0; // hijack: cancel a summon already in progress
              this.particles.floatText(
                jam.target.x,
                jam.target.floorY - 30,
                "PLATE JAMMED!",
                "#f3c169",
              );
            } else {
              jam.target.revealed = true;
              this.particles.floatText(
                jam.target.padX,
                jam.target.padY - 24,
                "TRAP JAMMED!",
                "#f3c169",
              );
            }
            this.particles.burst(p.x, p.y, "#f3c169", 8, 120, 0.25, 2.5);
            removed = true;
            break;
          }
        }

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
          if (p.kind === "arcane" && p.overcharge && !p.slamDone) {
            p.slamDone = true;
            this._scepterOverchargeSlam(p.x, p.y, null, stats);
          }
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
              // Batch-1: classify damage source & apply crit / falloff / status amps.
              const hitSource =
                p.kind === "pellet" || p.kind === "shard"
                  ? "shotgun"
                  : p.kind === "bullet"
                    ? "pistol"
                    : p.kind === "arcane"
                      ? "scepter"
                      : "other";
              let baseDmg = p.damage;
              let isCrit = false;
              if (p.kind === "bullet") {
                if (rollCrit(Math.random, pistolCritChance())) {
                  isCrit = true;
                  baseDmg *= pistolCritMultiplier(stats);
                  // Batch-2: Blood-Brass Cylinder — pistol crits deal +60% damage
                  // (cursed relic; the max-HP curse stays flavor-only per Batch-1).
                  const bloodFx = this._relicFx(stats, "blood_brass_cylinder");
                  if (bloodFx) baseDmg *= 1 + (bloodFx.bloodCritAmpPct ?? 0.6);
                }
              }
              if (p.kind === "pellet" && p.startX !== undefined) {
                const travelled = Math.hypot(p.x - p.startX, p.y - p.startY);
                baseDmg *= shotgunFalloffMult(travelled, this._relicFx(stats, "grave_iron_choke"));
              }
              // Batch-2: Hair-Trigger Sawed-Off — the focused first pellet of
              // each blast lands +50%.
              if (p.kind === "pellet" && p.firstPellet) {
                const hairFx = this._relicFx(stats, "hair_trigger_sawed_off");
                if (hairFx) baseDmg *= 1 + (hairFx.firstPelletAmpPct ?? 0.5);
              }
              // Batch-2 knockback modifiers (Lead-Dust Tip, Pendulum swing).
              let effKbX = kbX;
              let effKbY = kbY;
              if (p.kind === "bullet") {
                const leadFx = this._relicFx(stats, "lead_dust_tip");
                if (leadFx) {
                  baseDmg *= 1 + (leadFx.heavyRoundDamagePct ?? 0.25);
                  effKbX *= 1.25;
                  effKbY *= 1.25;
                }
                if (p.swingShot) {
                  baseDmg *= p.swingDamageMult || 2;
                  const swingKb = 1 + (p.swingKnockbackPct || 0.6);
                  effKbX *= swingKb;
                  effKbY *= swingKb;
                }
              }
              // Batch-2: Laser-Prism Finial — +20% to the FIRST enemy each bolt
              // hits, then the beam refracts a bonus 30% beam (see post-hit).
              if (p.kind === "arcane" && !p.firstHitDone) {
                const laserFx = this._relicFx(stats, "laser_prism_finial");
                if (laserFx) {
                  baseDmg *= 1 + (laserFx.focusFirstHitAmpPct ?? 0.2);
                  p.firstHitDone = true;
                }
              }
              const hitDmg = computeEnemyHit({ base: baseDmg, target: s, stats, source: hitSource });
              const hitDist = Math.hypot(s.cx - this.player.cx, s.cy - this.player.cy);
              const died = this._enemyTakeHit(s, hitDmg, effKbX, effKbY, stats, { source: hitSource });
              if (p.kind === "homing_scarab" && !died) {
                s.stun(1.0);
              }
              if (died) {
                const pointBlank = hitSource === "shotgun" && hitDist <= 110;
                if (pointBlank) {
                  this.divePointBlankShotgunKills = (this.divePointBlankShotgunKills || 0) + 1;
                }
                this._onEnemyKilled(s, { source: hitSource, pointBlank });
              } else {
                this.sound.enemyHit();
                this.particles.burst(p.x, p.y, PALETTE.gold, 5, 110, 0.24, 2.5);
                this._applyRelicHitStatuses(s, stats, hitSource, {
                  crit: isCrit,
                  baseDamage: p.damage,
                });
              }
              // ---- Batch-2 on-hit procs ------------------------------------
              if (!died) {
                // Flechette-Reed Shell: barbed blasts make survivors bleed.
                if (p.kind === "pellet" && p.barbBleedPct > 0) {
                  const barbFx = this._relicFx(stats, "flechette_reed_shell");
                  applyBleed(s, hitDmg * p.barbBleedPct, barbFx?.barbDuration ?? 2);
                  this.particles.floatText(s.x, s.y - s.h - 18, "BLEED", "#c0392b");
                }
                // Amber-Coil Cartridge: every shotgun hit adds a Shock stack.
                if (hitSource === "shotgun") {
                  const coilFx = this._relicFx(stats, "amber_coil_cartridge");
                  if (coilFx) {
                    const { stacks } = applyShockStack(s, {
                      maxStacks: coilFx.shockMaxStacks ?? 3,
                    });
                    if (stacks >= 2) {
                      this.particles.floatText(s.x, s.y - s.h - 30, `STATIC x${stacks}`, "#f7dc6f");
                    }
                  }
                }
                // Tether-Vault Stock: tethered targets get yanked closer.
                if (
                  p.kind === "pellet" &&
                  (s.tetheredTimer || 0) > 0 &&
                  this._hasRelic(stats, "tether_vault_stock")
                ) {
                  const yd = Math.hypot(this.player.cx - s.cx, this.player.cy - s.cy) || 1;
                  s.vx += ((this.player.cx - s.cx) / yd) * 240;
                  s.vy += ((this.player.cy - s.cy) / yd) * 120;
                }
              }
              if (p.kind === "arcane") {
                // Echo-Bell Finial: scepter hits ring a bell wave (AoE + stagger).
                this._scepterBellWave(s, hitDmg, stats);
                // Silt-Scepter Lens: scepter hits kick a silt wake that slows.
                const siltWakeFx = this._relicFx(stats, "silt_scepter_lens");
                if (siltWakeFx) {
                  for (const w of nearestEnemies(this.scarabs, s.cx, s.cy, {
                    maxDist: 80,
                    count: 4,
                  })) {
                    w.enemy.applySlow?.(siltWakeFx.siltWakeSlowPct ?? 0.25, siltWakeFx.siltWakeDuration ?? 1.5);
                  }
                }
                // Laser-Prism Finial: the focused first hit refracts a bonus beam.
                const laserFx = this._relicFx(stats, "laser_prism_finial");
                if (laserFx && p.firstHitDone && !p.refracted) {
                  p.refracted = true;
                  const refractBase = p.damage * (laserFx.refractBeamDamagePct ?? 0.3);
                  const targets = nearestEnemies(this.scarabs, s.cx, s.cy, {
                    excludeIds: new Set([s.id, ...(p.hitIds || [])]),
                    maxDist: 220,
                    count: 1,
                  });
                  for (const { enemy: rt } of targets) {
                    const rDmg = computeEnemyHit({ base: refractBase, target: rt, stats, source: "scepter" });
                    const rDied = this._enemyTakeHit(rt, rDmg, Math.sign(rt.cx - s.cx || 1) * 90, -50, stats, {
                      source: "scepter",
                    });
                    this.tetherFx.push({
                      x1: s.cx,
                      y1: s.cy,
                      x2: rt.cx,
                      y2: rt.cy,
                      color: "#7ef9ff",
                      life: 0.22,
                      maxLife: 0.22,
                    });
                    this.particles.floatText(rt.x, rt.y - rt.h - 6, `-${fmtDmg(rDmg)} PRISM`, "#7ef9ff");
                    if (rDied) this._onEnemyKilled(rt, { source: "scepter" });
                  }
                }
              }
              // Overclocked Chamber: consecutive pistol hits on one enemy stack fire rate.
              if (hitSource === "pistol" && this._hasRelic(stats, "overclocked_chamber")) {
                const ocFx = this._relicFx(stats, "overclocked_chamber");
                if (this.overclock.enemyId === s.id) {
                  this.overclock.stacks = Math.min(ocFx.maxStacks ?? 6, this.overclock.stacks + 1);
                } else {
                  this.overclock.enemyId = s.id;
                  this.overclock.stacks = 1;
                }
                this.overclock.timer = ocFx.decaySeconds ?? 3;
                this.player.overclockStacks = this.overclock.stacks;
              }
              this.particles.floatText(
                s.x,
                s.y - s.h - 6,
                `-${fmtDmg(hitDmg)}${isCrit ? " CRIT!" : ""}`,
                isCrit ? "#ffd166" : "#f3c169",
              );
              // Arc-Conduit Focus: scepter hits arc a chain bolt to nearby enemies.
              const arcFx = this._relicFx(stats, "arc_conduit_focus");
              if (p.kind === "arcane" && arcFx) {
                p.arcHitIds = p.arcHitIds || new Set();
                p.arcHitIds.add(s.id);
                const exclude = new Set(p.arcHitIds);
                if (p.hitIds) for (const id of p.hitIds) exclude.add(id);
                const arcList = nearestEnemies(this.scarabs, s.cx, s.cy, {
                  excludeIds: exclude,
                  maxDist: 260,
                  count: arcFx.arcTargets ?? 2,
                });
                for (const { enemy: arcTarget } of arcList) {
                  p.arcHitIds.add(arcTarget.id);
                  const arcDmg = computeEnemyHit({
                    base: p.damage * (arcFx.arcDamagePct ?? 0.45),
                    target: arcTarget,
                    stats,
                    source: "scepter",
                  });
                  const arcDied = this._enemyTakeHit(
                    arcTarget,
                    arcDmg,
                    Math.sign(p.vx || 1) * 80,
                    -45,
                    stats,
                    { source: "scepter" },
                  );
                  this.tetherFx.push({
                    x1: s.cx,
                    y1: s.cy,
                    x2: arcTarget.cx,
                    y2: arcTarget.cy,
                    color: "#b39ddb",
                    life: 0.2,
                    maxLife: 0.2,
                  });
                  this.particles.burst(arcTarget.cx, arcTarget.cy, "#b39ddb", 6, 120, 0.24, 2.5);
                  this.particles.floatText(
                    arcTarget.x,
                    arcTarget.y - arcTarget.h - 6,
                    `-${fmtDmg(arcDmg)} ARC`,
                    "#d1c4e9",
                  );
                  if (arcDied) this._onEnemyKilled(arcTarget, { source: "scepter" });
                  else this.sound.enemyHit();
                }
              }
              // Sun-Lance Focusing Crystal: every 4th bolt leaves a beam scar (DoT).
              if (p.kind === "arcane" && p.sunLance && !p.sunLanceDone) {
                p.sunLanceDone = true;
                const sunFx2 = this._relicFx(stats, "sun_lance_focusing_crystal");
                const scarTotal = p.damage * (sunFx2?.scarDamagePct ?? 0.6);
                const scarDur = sunFx2?.scarDuration ?? 1.5;
                // "Strips enemy shields": no enemy shield system exists, so the
                // scar is unconditional true damage that ignores armor/elite status.
                applyScar(s, scarTotal, scarDur);
                this._scepterScars.push({ x: s.cx, y: s.cy, life: scarDur, maxLife: scarDur });
                this.particles.floatText(s.x, s.y - s.h - 20, "SUN-SCAR!", PALETTE.gold);
              }
              // Overcharge Capacitor: overcharged bolts discharge a slam on impact.
              if (p.kind === "arcane" && p.overcharge && !p.slamDone) {
                p.slamDone = true;
                this._scepterOverchargeSlam(p.x, p.y, s, stats);
              }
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
                  chainTarget.lastHitSource = "scepter";
                  const chainDied = chainTarget.takeDamage(1, Math.sign(p.vx || 1) * 95, -55);
                  this.particles.floatText(
                    chainTarget.x,
                    chainTarget.y - chainTarget.h - 6,
                    "-1",
                    "#b39ddb",
                  );
                  this.particles.burst(chainTarget.cx, chainTarget.cy, "#b39ddb", 5, 110, 0.24, 2.5);
                  if (chainDied) this._onEnemyKilled(chainTarget, { source: "scepter" });
                  else this.sound.enemyHit();
                }
              }
              // Overcharged bolt wall/expiry slam happens when it hits a wall below.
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

          // Mask-Breaker Choke: projectiles shatter Weeping Mask effigies.
          if (
            !removed &&
            !ricocheted &&
            this._hasRelic(stats, "mask_breaker_choke") &&
            (p.kind === "pellet" || p.kind === "bullet" || p.kind === "arcane")
          ) {
            for (const mask of this.tomb.weepingMasks || []) {
              if (mask.destroyed) continue;
              if (
                Math.abs(p.x - mask.x) <= 26 &&
                p.y >= mask.y - 82 &&
                p.y <= mask.y - 12
              ) {
                mask.destroyed = true;
                this.particles.burst(mask.x, mask.y - 48, "#8e44ad", 18, 190, 0.4, 3.5);
                this.particles.floatText(mask.x, mask.y - 90, "EFFIGY SHATTERED!", PALETTE.gold);
                const breakerFx = this._relicFx(stats, "mask_breaker_choke");
                const shardDmg = Number(
                  ((breakerFx?.maskShardDamagePct ?? 0.4) * 2).toFixed(2),
                );
                for (let k = 0; k < 6; k++) {
                  const a = (Math.PI * 2 * k) / 6;
                  this.projectiles.push({
                    x: mask.x,
                    y: mask.y - 48,
                    vx: Math.cos(a) * 430,
                    vy: Math.sin(a) * 430,
                    radius: 4,
                    life: 0.5,
                    damage: shardDmg,
                    kind: "shard",
                    fromPlayer: true,
                    hitIds: new Set(),
                  });
                }
                removed = true;
                break;
              }
            }
            if (removed) break;
          }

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
            // Pendulum-Parry Head: timed pick swing parries incoming projectiles.
            if (this.player.swingParryTimer > 0) {
              this.player.swingParryTimer = 0;
              this.sound.tilePulse?.();
              this.particles.floatText(this.player.x, this.player.top - 22, "PARRY!", PALETTE.gold);
              this.particles.burst(p.x, p.y, PALETTE.gold, 12, 190, 0.3, 3);
              this.shockwaves.push({
                x: p.x,
                y: p.y,
                maxRadius: 44,
                color: PALETTE.gold,
                life: 0.22,
                maxLife: 0.22,
              });
              removed = true;
              break;
            }
            if (p.kind === "crescent") {
              // Heavy spectral launch — the crescent hurls the player clear
              this._damagePlayer(
                p.damage,
                Math.sign(p.vx || 1) * 520,
                -320,
                PALETTE.curseViolet,
                12,
                { projectile: true },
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
                { projectile: true },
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
      if (tr.kind === "dew" || tr.kind === "wake") {
        const rad = tr.radius || (tr.kind === "dew" ? 40 : 26);
        if (tr.kind === "dew") {
          // Dew puddles put out Burning Trail fires.
          for (let j = this.groundTrails.length - 1; j >= 0; j--) {
            const other = this.groundTrails[j];
            if (other.kind === "fire" && Math.hypot(other.x - tr.x, other.y - tr.y) <= rad) {
              this.groundTrails.splice(j, 1);
            }
          }
        }
        for (const s of this.scarabs) {
          if (!s.alive) continue;
          if (Math.hypot(s.cx - tr.x, s.cy - tr.y) <= rad) {
            s.applySlow?.(tr.kind === "dew" ? 0.4 : 0.22, 0.3);
            if (tr.kind === "dew") applyEnemyDamp(s, 1.2);
          }
        }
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

    // Update shockwaves, decoys & tetherFx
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
    this._updateSpeedPlatforms(dt);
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
      const scrapFx = this._relicFx(stats, "scrap_collectors_rig");
      const scrapRadius = 28 * (scrapFx ? 1 + (scrapFx.pickupRadiusPct ?? 0.4) : 1);
      if (
        scrapFx &&
        !item.plinthRoomId &&
        dist > 26 &&
        dist < scrapRadius * 3.2
      ) {
        const pull = 300 * dt;
        item.x += (dx / dist) * pull;
        item.y += (dy / dist) * pull;
      }
      if (hasMagnet && !item.plinthRoomId && dist > 26 && dist < 520) {
        const pull = 380 * dt;
        item.x += (dx / dist) * pull;
        item.y += (dy / dist) * pull;
      }
      if (dist < scrapRadius) {
        if (this._collectPickup(item, stats)) {
          this.pickups.splice(i, 1);
        } else {
          this.hud.toast("Satchel full (6/6)! Press [X] or click a slot to drop an item.", "warn", 2200);
        }
      }
    }

    // Riptide-Kick Greaves: rolling shoves nearby enemies in the facing cone.
    const riptideFx = this._relicFx(stats, "riptide_kick_greaves");
    if (
      riptideFx &&
      this.player._rollKickPending &&
      this._wakeKickCooldown <= 0
    ) {
      this.player._rollKickPending = false;
      const cone = riptideFx.wakeKnockbackCone ?? 120;
      const dir = this.player.facing || 1;
      let kicked = false;
      for (const s of this.scarabs) {
        if (!s.alive) continue;
        const sx = s.cx - this.player.cx;
        const sy = s.cy - this.player.cy;
        if (Math.abs(sy) > 70) continue;
        const d = Math.hypot(sx, sy);
        if (d > cone || sx * dir < -10) continue;
        s.vx = dir * 420 * (s.knockResist ?? 1);
        s.vy = -150 * (s.knockResist ?? 1);
        s.applySlow?.(0.3, 1.0);
        kicked = true;
      }
      if (kicked) {
        this._wakeKickCooldown = riptideFx.wakeIcd ?? 2.5;
        this.shockwaves.push({
          x: this.player.cx + dir * 30,
          y: this.player.cy + 10,
          maxRadius: cone,
          color: "#7ad7ff",
          life: 0.25,
          maxLife: 0.25,
        });
        this.particles.floatText(this.player.x, this.player.top - 18, "RIPTIDE KICK!", "#7ad7ff");
      }
    }

    // Flood-Skimmer Soles: moving through water leaves a dragging wake.
    const skimmerFx = this._relicFx(stats, "flood_skimmer_soles");
    if (skimmerFx && this.player.submerged && Math.abs(this.player.vx) > 40) {
      this._floodWakeTimer -= dt;
      if (this._floodWakeTimer <= 0) {
        this._floodWakeTimer = 0.18;
        this.groundTrails.push({
          kind: "wake",
          x: this.player.x,
          y: this.player.y,
          life: 1.6,
          maxLife: 1.6,
          radius: 30,
        });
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
              const reward = this.inventory.rollHardEventLoot(levelId);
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
      if (trap.jamIcdTimer > 0) trap.jamIcdTimer = Math.max(0, trap.jamIcdTimer - dt);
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
        // Geyser spray also Dampens enemies standing in the plume (Thermal-Shock primer).
        if (row.isGushing) {
          for (const s of this.scarabs) {
            if (
              s.alive &&
              s.cx >= gushBox.x &&
              s.cx <= gushBox.x + gushBox.w &&
              s.cy >= gushBox.y &&
              s.cy <= gushBox.y + gushBox.h + 20
            ) {
              applyEnemyDamp(s, 2.5);
            }
          }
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
            tideReward.treasure
              ? "Tide escaped! Pure treasure surfaces with you — clean it to sell!"
              : `Tide escaped! ${tideReward.name} surfaces with you — haul it to the Cleaning Shop!`,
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
            gauntletReward.treasure
              ? "Gauntlet survived! Pure treasure drops at your feet — clean it to sell!"
              : `Gauntlet survived! ${gauntletReward.name} drops at your feet — unclean, the Cleaning Shop awaits!`,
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
          // Grate-Quencher Coil: wearer takes 30% less damage from flame grates.
          const quenchFx = this._relicFx(stats, "grate_quencher_coil");
          const grateDmg = (quenchFx ? 1 - (quenchFx.fireDamageReductionPct ?? 0.3) : 1) *
            (1 + (this._relicFx(stats, "pyre_heart_vest")?.burnDamageTakenPct ?? 0));
          if (this._damagePlayer(grateDmg, (this.player.facing || 1) * -140, -320, "#ff6b2b", 7)) {
            this.sound.burn();
          }
        }
      }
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
  // Speed-boost platforms (every stage): standing on a recessed pad triggers
  // its lightning burst and instantly fills momentum to at least half of the
  // max-speed modifier (SPEED_PLATFORM_MOMENTUM). Awards route through
  // _awardMomentum so they share the gold burst, float text & SFX. (Grants
  // top out at +47.5%, so they can never cross the +85% cap themselves —
  // the 🌈 max-speed latch still comes from earned momentum.) A short
  // per-pad cooldown keeps the anim & audio from machine-gunning while the
  // player lingers.
  _updateSpeedPlatforms(dt) {
    if (!this.tomb?.speedPlatforms) return;
    for (const pad of this.tomb.speedPlatforms) {
      if (pad.burstTimer > 0) {
        pad.burstTimer = Math.max(0, pad.burstTimer - dt);
      }
      if (pad.cooldownTimer > 0) {
        pad.cooldownTimer = Math.max(0, pad.cooldownTimer - dt);
        continue;
      }
      const halfW = (pad.tiles * TILE) / 2;
      const onPad =
        this.player.onGround &&
        Math.abs(this.player.x - pad.x) < halfW + 4 &&
        Math.abs(this.player.y - pad.floorY) < 16;
      if (!onPad) continue;
      pad.burstTimer = 0.5; // 6-frame burst clip @ 14fps
      pad.cooldownTimer = 1.2;
      this.sound.speedPlatform();
      const delta = SPEED_PLATFORM_MOMENTUM - this.player.momentumPct;
      if (delta > 0.001) {
        this._awardMomentum(delta, "SPEED PAD");
      }
      // When no grant happens the pad's own zap (above) is the whole cue.
    }
  }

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
      if (plate.jamIcdTimer > 0) {
        plate.jamIcdTimer = Math.max(0, plate.jamIcdTimer - dt);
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
    this.inventory.discoveredEnemies.add("stalker");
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
    this.inventory.discoveredEnemies.add(guardianKind);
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
          const r1 = this.inventory.rollHardEventLoot(levelId);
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

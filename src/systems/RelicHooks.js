// Shared helpers for the Batch-1 and Batch-2 relic combat hooks.
// Everything here is pure (no DOM / Phaser / Phaser-like imports) so the same
// functions can be unit-tested in Node via scripts/test-relics.mjs.

import { hasVenom, getShockStacks } from "./StatusEffects.js";

export const PISTOL_CRIT_CHANCE = 0.2;
export const PISTOL_CRIT_BASE_MULT = 1.5;

export function relicFx(stats, id) {
  return stats?.activeRelics?.[id] || null;
}

export function hasRelic(stats, id) {
  return Boolean(stats?.activeRelics?.[id]);
}

/** True when a 1-based shot/cast counter is on the relic's Nth trigger. */
export function everyNth(count, n) {
  return n > 0 && count > 0 && count % n === 0;
}

export function rollCrit(rng = Math.random, chance = PISTOL_CRIT_CHANCE) {
  return rng() < chance;
}

export function pistolCritChance() {
  return PISTOL_CRIT_CHANCE;
}

export function pistolCritMultiplier(stats) {
  return PISTOL_CRIT_BASE_MULT + (relicFx(stats, "hollow_point_brass")?.critDamagePct || 0);
}

/** Rough "Gold value" of an enemy, used by Soul-Tax Scepter (and cursed sales). */
export function enemyGoldValue(enemy) {
  if (!enemy) return 0;
  const hp = Math.max(1, enemy.maxHp || enemy.hp || 1);
  return Math.max(2, Math.round(hp * 15 + (enemy.isElite ? 60 : 0)));
}

/**
 * Shotgun pellet damage falloff. Full damage out to `falloffStart` (170px),
 * tapering to 70% at max travel range (~340px). Grave-Iron Choke pushes the
 * falloff start out by `spreadRangePct` (25%) and tightens pellet spread.
 */
export function shotgunFalloffMult(distance, fx) {
  const start = 170 * (1 + (fx?.spreadRangePct ?? 0));
  const end = 340 * (1 + (fx?.spreadRangePct ?? 0));
  if (!(distance > start)) return 1;
  const t = Math.max(0, Math.min(1, (distance - start) / Math.max(1, end - start)));
  return 1 - t * 0.3;
}

/** Metronome timing for Mining-Rhythm Pick: on-beat near each beat pulse. */
export function isOnBeat(time, { period = 0.6, window = 0.12 } = {}) {
  const phase = ((time % period) + period) % period;
  return phase <= window || phase >= period - window;
}

/** Flash-Pop Grenade stun: full duration to regular enemies, half to elites. */
export function flashStunDuration(enemy, fx) {
  const base = fx?.flashStunDuration ?? 1.2;
  return enemy?.isElite ? base * 0.5 : base;
}

export function isMaskedElite(enemy) {
  return Boolean(enemy?.isElite);
}

/**
 * Compute the final damage of a single player hit against an enemy, folding in
 * every damage-amplifying relic and status on the target. Pure: does NOT consume
 * Exposed (the caller does that after the hit lands).
 *
 * `source` is one of: "shotgun" | "pistol" | "scepter" | "pickaxe" | "flare" | "other"
 */
export function computeEnemyHit({ base, target, stats, source = "other" }) {
  let dmg = Number(base) || 0;
  if (dmg <= 0 || !target) return dmg;
  const st = target.statuses;

  // Brittle stacks (Alkali-Salt Cartridge): +ampPerStack damage taken per stack.
  if (st?.brittle && st.brittle.stacks > 0) {
    dmg *= 1 + st.brittle.stacks * st.brittle.ampPerStack;
  }

  // Exposed (Solar-Brand Prism / Glyph-Echo Stone): next hit only.
  if (st?.exposed) {
    dmg *= 1 + (st.exposed.amp || 0);
  }

  // Tether-Curse Hook: yanked enemies take +25% from all sources.
  if (target.yankAmpTimer > 0) {
    dmg *= 1 + (relicFx(stats, "tether_curse_hook")?.yankAmpPct ?? 0.25);
  }

  // Venom-Etched Barrel: pistol shots vs Venom-primed targets.
  if (source === "pistol" && hasRelic(stats, "venom_etched_barrel") && hasVenom(target)) {
    dmg *= 1 + (relicFx(stats, "venom_etched_barrel")?.venomSynergyAmpPct ?? 0.2);
  }

  // Mask-Breaker Choke: +60% to masked elites.
  if (hasRelic(stats, "mask_breaker_choke") && isMaskedElite(target)) {
    dmg *= 1 + (relicFx(stats, "mask_breaker_choke")?.effigyAmpPct ?? 0.6);
  }

  // ---- Batch-2 amps ---------------------------------------------------------

  // Amber-Coil Cartridge: shocked targets take +10% per Shock stack from Scepters.
  if (source === "scepter" && hasRelic(stats, "amber_coil_cartridge")) {
    const coil = relicFx(stats, "amber_coil_cartridge");
    const stacks = getShockStacks(target);
    if (stacks > 0) dmg *= 1 + stacks * (coil.shockScepterAmpPct ?? 0.1);
  }

  // Abyss-Lens Scepter: +45% scepter damage (cursed relic — positive effect only).
  if (source === "scepter" && hasRelic(stats, "abyss_lens_scepter")) {
    dmg *= 1 + (relicFx(stats, "abyss_lens_scepter")?.abyssScepterAmpPct ?? 0.45);
  }

  // Silt-Plug Barrel: +15% shotgun damage to enemies already CC'd
  // (slowed, stunned, or tethered).
  if (source === "shotgun" && hasRelic(stats, "silt_plug_barrel") && isEnemyCCd(target)) {
    dmg *= 1 + (relicFx(stats, "silt_plug_barrel")?.ccSynergyShotgunAmpPct ?? 0.15);
  }

  // Tether-Vault Stock: +30% shotgun damage to tethered enemies.
  if (source === "shotgun" && hasRelic(stats, "tether_vault_stock") && (target.tetheredTimer || 0) > 0) {
    dmg *= 1 + (relicFx(stats, "tether_vault_stock")?.tetherShotgunAmpPct ?? 0.3);
  }

  if (source === "pickaxe") {
    // Shatter-Cleaver Pick: +50% pick damage to Brittle targets.
    if (st?.brittle && st.brittle.stacks > 0 && hasRelic(stats, "shatter_cleaver_pick")) {
      dmg *= 1 + (relicFx(stats, "shatter_cleaver_pick")?.brittleSlashAmpPct ?? 0.5);
    }
    // Executioner's Pick: +100% pick damage below 30% HP.
    const exec = relicFx(stats, "executioners_pick");
    if (exec && target.maxHp > 0 && target.hp / target.maxHp <= (exec.executeThresholdHpPct ?? 0.3)) {
      dmg *= 1 + (exec.executeAmpPct ?? 1);
    }
    // Pylon-Breaker Pick: +75% pick damage to "shielded" enemies. No shield
    // system exists, so elite guardians (the tomb's shield-bearers) count as
    // shielded — same reading Batch-1's Masked-elite amp uses.
    if (hasRelic(stats, "pylon_breaker_pick") && isMaskedElite(target)) {
      dmg *= 1 + (relicFx(stats, "pylon_breaker_pick")?.pylonShieldAmpPct ?? 0.75);
    }
    // Greed-Edged Pick: +80% pick damage to Gold-carrying enemies. Enemies
    // don't literally carry Gold, so elites (which pay the +40g elite bounty
    // and drop loot) count as Gold-carrying.
    if (hasRelic(stats, "greed_edged_pick") && isMaskedElite(target)) {
      dmg *= 1 + (relicFx(stats, "greed_edged_pick")?.goldCarrierPickAmpPct ?? 0.8);
    }
  }

  return Math.max(0.05, dmg);
}

/**
 * Batch-2 CC check (Silt-Plug Barrel): an enemy is "already slowed, rooted,
 * or tethered" when any of its crowd-control timers are running. `tetheredTimer`
 * is maintained by the Game-scene tether loop (Game.js).
 */
export function isEnemyCCd(enemy) {
  if (!enemy) return false;
  return (
    (enemy.slowTimer || 0) > 0 ||
    (enemy.stunTimer || 0) > 0 ||
    (enemy.tetheredTimer || 0) > 0
  );
}

/**
 * Batch-2: per-shot momentum from Kickback-Slide Pistol. Each pistol shot
 * vents recoil into +8% momentum, capped at +24% total (the stacks reset on
 * reload or weapon swap — handled by the caller).
 */
export function addKickbackMomentum(current, fx) {
  if (!fx) return current || 0;
  const per = fx.kickbackMomentumPerShot ?? 0.08;
  const cap = fx.kickbackMomentumCap ?? 0.24;
  return Math.min(cap, (current || 0) + per);
}

/**
 * Batch-2: Pendulum-Pin Slide perfect-window reload. A reload started within
 * `perfectWindow` seconds of the last shot loads `perfectReloadBonusRounds`
 * bonus rounds on top of the magazine.
 */
export function perfectReloadSecondsSinceShot(timeSinceLastShot, fx) {
  if (!fx) return false;
  const window = fx.perfectWindow ?? 0.3;
  return timeSinceLastShot >= 0 && timeSinceLastShot <= window;
}

/**
 * Batch-2: Broker's Slide bargain discount. Every 10 Gold spent haggles the
 * next relic purchase 2% cheaper, capped at 10%. Returns the discount ratio.
 */
export function bargainDiscount(goldSpent, fx) {
  if (!fx) return 0;
  const per = fx.bargainPerSpend ?? 0.02;
  const cap = fx.bargainCap ?? 0.1;
  const steps = Math.floor((goldSpent || 0) / 10);
  return Math.min(cap, steps * per);
}

/** Round damage for display / float text without losing fractional damage. */
export function fmtDmg(n) {
  return (Math.round(n * 100) / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function pointBlank(dist, threshold = 110) {
  return dist <= threshold;
}

/** The room (pixel-rect) containing a point, or null when in a corridor. */
export function findRoomAt(tomb, x, y) {
  if (!tomb?.rooms) return null;
  for (const r of tomb.rooms) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

/** Up to `count` nearest living enemies, excluding `excludeIds`. */
export function nearestEnemies(enemies, x, y, { excludeIds = null, maxDist = 400, count = 1 } = {}) {
  const out = [];
  for (const e of enemies || []) {
    if (!e || !e.alive) continue;
    if (excludeIds && excludeIds.has(e.id)) continue;
    const d = Math.hypot(e.cx - x, e.cy - y);
    if (d <= maxDist) out.push({ enemy: e, dist: d });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out.slice(0, count);
}

/** Map an [0,1] roll to a relic condition multiplier (used by Express Runner). */
export function expressRunStacks(timer, { stackInterval = 5, maxStacks = 3 } = {}) {
  return Math.max(0, Math.min(maxStacks, Math.floor(timer / stackInterval)));
}

/** Arc-Conduit Focus chain target count. */
export function arcTargets(fx) {
  return Math.max(0, Math.floor(fx?.arcTargets ?? 2));
}

/** Sun-Lance total damage of one scar. */
export function sunLanceScarTotal(boltDamage, fx) {
  return (Number(boltDamage) || 0) * (fx?.scarDamagePct ?? 0.6);
}

/** Overcharge Capacitor slam damage. */
export function overchargeBoltDamage(boltDamage, fx) {
  return (Number(boltDamage) || 0) * (fx?.overchargeDamageMult ?? 1.5);
}

/** Flare frenzy damage split: 1.0 base x1.5, of which outer ring is 60%. */
export function frenzyFlareDamage(fx) {
  const amp = 1 + (fx?.flareDamagePct ?? 0.5);
  const inner = 1 * amp;
  const outer = 1 * (fx?.frenzyShockwavePct ?? 0.6);
  return { inner, outer, extraInner: Math.max(0, inner - outer) };
}

// ---- Trap-Trigger Bolt geometry -------------------------------------------------
// Trigger pads/plates sit flush in the floor, but pistol shots fly at muzzle
// height (~26px above the ground). The jam volume must therefore cover the pad
// tile PLUS a column of air above it, and the caller must run this check BEFORE
// the bullet's wall-collision step — otherwise a shot dropping into the pad
// tile is deleted by hitWall before the jam ever sees it. (The original
// ±26px floor-level hitbox sat exactly at muzzle height and was unreachable.)
export const TRAP_JAM_REACH_PX = 44; // air column above the pad surface
export const TRAP_JAM_SINK_PX = 16; // half a tile below the surface (pads are recessed)
export const TRAP_JAM_HALF_WIDTH_PX = 22; // pad tile half-width (16) + aim slack

/**
 * Trap-Trigger Bolt: does a player projectile strike a jamable hazard trigger
 * (Stage 1/2 arrow & wave pads, Stage 4 curse plates)? Pure — returns
 * { jammed, target, kind }; the caller applies the jam/cooldown timers, the
 * per-plate ICD, and the feedback. Targets already on their own 10s jam
 * cooldown (`jamIcdTimer > 0`) are skipped: "1 jam per plate per 10s".
 */
export function tryJamTrigger({ x, y, radius = 3, cursePlates, arrowTraps }) {
  const halfW = TRAP_JAM_HALF_WIDTH_PX + Math.max(0, (Number(radius) || 0) - 3);
  for (const plate of cursePlates || []) {
    if ((plate.jamIcdTimer || 0) > 0) continue;
    if (
      Math.abs(x - plate.x) <= halfW &&
      y >= plate.floorY - TRAP_JAM_REACH_PX &&
      y <= plate.floorY + TRAP_JAM_SINK_PX
    ) {
      return { jammed: true, target: plate, kind: "plate" };
    }
  }
  for (const trap of arrowTraps || []) {
    if ((trap.jamIcdTimer || 0) > 0) continue;
    if (
      Math.abs(x - trap.padX) <= halfW &&
      y >= trap.padY - TRAP_JAM_REACH_PX &&
      y <= trap.padY + TRAP_JAM_SINK_PX
    ) {
      return { jammed: true, target: trap, kind: trap.kind === "wave" ? "wave" : "arrow" };
    }
  }
  return { jammed: false, target: null, kind: null };
}

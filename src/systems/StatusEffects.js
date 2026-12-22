// Enemy status effects for the Batch-1 + Batch-2 relics.
// Pure data + logic so it can be unit-tested in Node (see scripts/test-relics.mjs).
//
// Status container lives on each enemy as `enemy.statuses`:
//   burn:    { time, tick, dps }                          damage-over-time
//   scar:    { time, tick, dps }                          Sun-Lance beam scar DoT
//   venom:   { time, tick, stacks, dpsPerStack }          stacking damage-over-time
//   brittle: { time, stacks, maxStacks, ampPerStack }     amplifies damage taken
//   exposed: { time, amp }                                amplifies the NEXT hit only
//   scorch:  number (seconds)                             primer marker (thermal shock)
//   damp:    number (seconds)                             primer marker (thermal shock)
//   bleed:   { time, tick, dps }                          Batch-2: Flechette-Reed Shell DoT
//   shock:   { time, stacks, maxStacks }                  Batch-2: Amber-Coil Cartridge
//     (shocked enemies take shockScepterAmpPct extra scepter damage per stack)

export const BURN_DEFAULTS = { duration: 2.5, dps: 0.4, tick: 0.25 };
export const SCAR_DEFAULTS = { duration: 1.5, tick: 0.25 };
export const VENOM_DEFAULTS = { duration: 3, maxStacks: 3, dpsPerStack: 0.3, tick: 0.5 };
export const BRITTLE_DEFAULTS = { duration: 4, maxStacks: 3, ampPerStack: 0.15 };
export const BLEED_DEFAULTS = { duration: 2, tick: 0.5 };
export const SHOCK_DEFAULTS = { duration: 4, maxStacks: 3 };

export function statusOf(enemy) {
  if (!enemy.statuses) {
    enemy.statuses = {
      burn: null,
      scar: null,
      venom: null,
      brittle: null,
      exposed: null,
      scorch: 0,
      damp: 0,
      bleed: null,
      shock: null,
    };
  }
  // Tolerate older/partial containers.
  if (enemy.statuses.scar === undefined) enemy.statuses.scar = null;
  if (enemy.statuses.scorch === undefined) enemy.statuses.scorch = 0;
  if (enemy.statuses.damp === undefined) enemy.statuses.damp = 0;
  if (enemy.statuses.bleed === undefined) enemy.statuses.bleed = null;
  if (enemy.statuses.shock === undefined) enemy.statuses.shock = null;
  return enemy.statuses;
}

export function applyBurn(enemy, duration = BURN_DEFAULTS.duration, { dps = BURN_DEFAULTS.dps } = {}) {
  if (!enemy) return;
  const st = statusOf(enemy);
  const cur = st.burn;
  st.burn = {
    time: Math.max(duration, cur?.time || 0),
    tick: cur?.tick ?? BURN_DEFAULTS.tick,
    dps: Math.max(dps, cur?.dps || 0),
  };
}

/** Sun-Lance beam scar: deals `totalDamage` spread over `duration`. */
export function applyScar(enemy, totalDamage, duration = SCAR_DEFAULTS.duration) {
  if (!enemy || !(totalDamage > 0) || !(duration > 0)) return;
  const st = statusOf(enemy);
  st.scar = {
    time: duration,
    tick: SCAR_DEFAULTS.tick,
    dps: totalDamage / duration,
  };
}

export function applyVenom(enemy, stacks = 1, opts = {}) {
  if (!enemy) return;
  const st = statusOf(enemy);
  const cur = st.venom;
  const duration = opts.duration ?? VENOM_DEFAULTS.duration;
  const maxStacks = opts.maxStacks ?? VENOM_DEFAULTS.maxStacks;
  st.venom = {
    time: duration,
    tick: cur?.tick ?? VENOM_DEFAULTS.tick,
    stacks: Math.min(maxStacks, (cur?.stacks || 0) + stacks),
    dpsPerStack: opts.dpsPerStack ?? cur?.dpsPerStack ?? VENOM_DEFAULTS.dpsPerStack,
  };
}

export function applyBrittle(enemy, stacks = 1, opts = {}) {
  if (!enemy) return;
  const st = statusOf(enemy);
  const cur = st.brittle;
  const duration = opts.duration ?? BRITTLE_DEFAULTS.duration;
  const maxStacks = opts.maxStacks ?? cur?.maxStacks ?? BRITTLE_DEFAULTS.maxStacks;
  st.brittle = {
    time: duration,
    stacks: Math.min(maxStacks, (cur?.stacks || 0) + stacks),
    maxStacks,
    ampPerStack: opts.ampPerStack ?? cur?.ampPerStack ?? BRITTLE_DEFAULTS.ampPerStack,
  };
}

/**
 * Add one brittle stack (Alkali-Salt Cartridge). Stacks cap at `maxStacks`;
 * applying salt to an already-capped target shatters it instead, clearing the
 * stacks and returning `{ shattered: true }`.
 */
export function addBrittleStack(enemy, opts = {}) {
  if (!enemy) return { stacks: 0, shattered: false };
  const duration = opts.duration ?? BRITTLE_DEFAULTS.duration;
  const maxStacks = opts.maxStacks ?? BRITTLE_DEFAULTS.maxStacks;
  const ampPerStack = opts.ampPerStack ?? BRITTLE_DEFAULTS.ampPerStack;
  const cur = statusOf(enemy).brittle;
  const curStacks = cur?.stacks || 0;
  if (curStacks >= maxStacks) {
    statusOf(enemy).brittle = null;
    return { stacks: 0, shattered: true, burstStacks: maxStacks, ampPerStack };
  }
  applyBrittle(enemy, 1, { duration, maxStacks, ampPerStack });
  return { stacks: curStacks + 1, shattered: false };
}

export function clearBrittle(enemy) {
  if (!enemy) return;
  statusOf(enemy).brittle = null;
}

export function applyExposed(enemy, { duration = 4, amp = 0.2 } = {}) {
  if (!enemy) return;
  statusOf(enemy).exposed = { time: duration, amp };
}

export function applyScorch(enemy, duration = 2.5) {
  if (!enemy) return;
  const st = statusOf(enemy);
  st.scorch = Math.max(st.scorch || 0, duration);
}

export function applyDamp(enemy, duration = 2.5) {
  if (!enemy) return;
  const st = statusOf(enemy);
  st.damp = Math.max(st.damp || 0, duration);
}

/**
 * Flechette-Reed Shell (Batch-2): wall barbs planted by shotgun blasts make
 * the target bleed for `totalDamage` spread over `duration`.
 */
export function applyBleed(enemy, totalDamage, duration = BLEED_DEFAULTS.duration) {
  if (!enemy || !(totalDamage > 0) || !(duration > 0)) return;
  const st = statusOf(enemy);
  st.bleed = {
    time: duration,
    tick: BLEED_DEFAULTS.tick,
    dps: totalDamage / duration,
  };
}

/**
 * Amber-Coil Cartridge (Batch-2): induction static. Each shotgun hit adds one
 * Shock stack (cap `maxStacks`, refreshed duration). Shocked enemies take
 * extra Scepter damage per stack (see computeEnemyHit).
 */
export function applyShockStack(enemy, opts = {}) {
  if (!enemy) return { stacks: 0 };
  const duration = opts.duration ?? SHOCK_DEFAULTS.duration;
  const maxStacks = opts.maxStacks ?? SHOCK_DEFAULTS.maxStacks;
  const st = statusOf(enemy);
  const cur = st.shock;
  st.shock = {
    time: Math.max(duration, cur?.time || 0),
    stacks: Math.min(maxStacks, (cur?.stacks || 0) + 1),
    maxStacks,
  };
  return { stacks: st.shock.stacks };
}

export function getShockStacks(enemy) {
  const s = enemy?.statuses?.shock;
  return s ? s.stacks : 0;
}

export function clearPrimers(enemy) {
  if (!enemy) return;
  const st = statusOf(enemy);
  st.scorch = 0;
  st.damp = 0;
}

export function getBrittleAmp(enemy) {
  const b = enemy?.statuses?.brittle;
  return b ? b.stacks * b.ampPerStack : 0;
}

export function hasVenom(enemy) {
  return Boolean(enemy?.statuses?.venom && enemy.statuses.venom.stacks > 0);
}

export function isScorched(enemy) {
  return (enemy?.statuses?.scorch || 0) > 0;
}

export function isDamp(enemy) {
  return (enemy?.statuses?.damp || 0) > 0;
}

/** Consume the Exposed marker and return its damage amp (0 when absent). */
export function consumeExposedAmp(enemy) {
  const st = enemy?.statuses;
  if (!st?.exposed) return 0;
  const amp = st.exposed.amp || 0;
  st.exposed = null;
  return amp;
}

export function clearAllStatuses(enemy) {
  if (!enemy) return;
  enemy.statuses = null;
}

function tickDps(statusKey, interval, dt, enemy, out, onKill) {
  const st = enemy.statuses;
  const dot = st[statusKey];
  if (!dot) return;
  dot.time -= dt;
  dot.tick -= dt;
  // Small epsilon so the final tick isn't lost to float drift at expiry.
  if (dot.tick <= 1e-6 && enemy.alive) {
    dot.tick += interval;
    const dps = dot.dps ?? (dot.dpsPerStack || 0) * (dot.stacks || 1);
    const dmg = dps * interval;
    out.dot += dmg;
    const killed = enemy.takeDotDamage ? enemy.takeDotDamage(dmg) : false;
    if (killed || !enemy.alive) {
      out.died = true;
      if (onKill) onKill();
    }
  }
  if (dot.time <= 0 || !enemy.alive) st[statusKey] = null;
}

/**
 * Advance all status timers by `dt` and apply DoT ticks.
 * Calls `enemy.takeDotDamage(dmg)` when due. Returns:
 *   { dot, died, diedFromVenom }
 */
export function tickStatuses(enemy, dt) {
  const out = { dot: 0, died: false, diedFromVenom: false };
  if (!enemy || !enemy.statuses || !enemy.alive) return out;
  const st = enemy.statuses;

  tickDps("burn", BURN_DEFAULTS.tick, dt, enemy, out);
  if (enemy.alive) tickDps("scar", SCAR_DEFAULTS.tick, dt, enemy, out);
  if (enemy.alive) tickDps("bleed", BLEED_DEFAULTS.tick, dt, enemy, out);
  if (enemy.alive) {
    tickDps("venom", VENOM_DEFAULTS.tick, dt, enemy, out, () => {
      out.diedFromVenom = true;
    });
  }

  if (st.brittle) {
    st.brittle.time -= dt;
    if (st.brittle.time <= 0) st.brittle = null;
  }
  if (st.exposed) {
    st.exposed.time -= dt;
    if (st.exposed.time <= 0) st.exposed = null;
  }
  if (st.shock) {
    st.shock.time -= dt;
    if (st.shock.time <= 0) st.shock = null;
  }
  if (st.scorch > 0) st.scorch = Math.max(0, st.scorch - dt);
  if (st.damp > 0) st.damp = Math.max(0, st.damp - dt);

  return out;
}

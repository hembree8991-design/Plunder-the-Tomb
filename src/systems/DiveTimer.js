export class DiveTimer {
  constructor() {
    this.duration = 135;
    this.secondStalkerAt = 165;
    this.warn1Ratio = 0.55;
    this.warn2Ratio = 0.78;
    this.elapsed = 0;
    this.phase = 0; // 0: calm, 1: stirring, 2: approaching, 3: hunted
    this.stalkersSpawned = 0;
    this.active = false;
    this.stallTimer = 0;
  }

  start(
    { divesCompleted = 0, ownedUpgradeTiers = 0, socketedEnchantments = 0, extraSeconds = 0 } = {},
    timerConfig = {},
  ) {
    const base = timerConfig.baseSeconds ?? 135;
    const perDive = timerConfig.perDiveDelta ?? -5;
    const perUpgrade = timerConfig.perUpgradeDelta ?? -12;
    const perSocket = timerConfig.perSocketDelta ?? -5;
    const minSec = timerConfig.minSeconds ?? 75;

    const rawDuration =
      base +
      divesCompleted * perDive +
      ownedUpgradeTiers * perUpgrade +
      socketedEnchantments * perSocket;

    this.duration = Math.max(minSec, rawDuration) + Math.max(0, extraSeconds);
    this.secondStalkerAt =
      this.duration + (timerConfig.secondStalkerExtraSeconds ?? 30);
    this.warn1Ratio = timerConfig.warn1Ratio ?? 0.55;
    this.warn2Ratio = timerConfig.warn2Ratio ?? 0.78;

    this.elapsed = 0;
    this.phase = 0;
    this.stalkersSpawned = 0;
    this.active = true;
    this.stallTimer = 0;
    this.slowTimer = 0;
    this.slowPct = 0;
  }

  stall(seconds) {
    if (!this.active) return;
    this.stallTimer = Math.max(this.stallTimer, Math.max(0, seconds));
  }

  // Relic hook (Salvage-Flare Beacon): slow the hidden timer's escalation.
  slowEscalation(pct, seconds) {
    if (!this.active) return;
    this.slowPct = Math.max(0, Math.min(0.9, pct || 0));
    this.slowTimer = Math.max(this.slowTimer, Math.max(0, seconds || 0));
  }

  advance(seconds) {
    if (!this.active) return;
    this.elapsed += Math.max(0, seconds);
  }

  stop() {
    this.active = false;
    this.stallTimer = 0;
  }

  update(dt) {
    if (!this.active) return [];
    if (this.stallTimer > 0) {
      this.stallTimer = Math.max(0, this.stallTimer - dt);
      return [];
    }
    let step = dt;
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      step = dt * (1 - this.slowPct);
    }
    this.elapsed += step;
    const events = [];
    const ratio = this.elapsed / this.duration;

    if (this.phase === 0 && ratio >= this.warn1Ratio) {
      this.phase = 1;
      events.push("WARN_1");
    }
    if (this.phase === 1 && ratio >= this.warn2Ratio) {
      this.phase = 2;
      events.push("WARN_2");
    }
    if (this.phase < 3 && this.elapsed >= this.duration) {
      this.phase = 3;
      this.stalkersSpawned = 1;
      events.push("SPAWN_STALKER");
    }
    if (this.stalkersSpawned === 1 && this.elapsed >= this.secondStalkerAt) {
      this.stalkersSpawned = 2;
      events.push("SPAWN_STALKER_2");
    }

    return events;
  }

  getDreadIntensity() {
    if (!this.active || this.phase === 0) return 0;
    const start = this.duration * this.warn1Ratio;
    const span = Math.max(1, this.duration - start);
    return Math.min(1, Math.max(0, (this.elapsed - start) / span));
  }
}

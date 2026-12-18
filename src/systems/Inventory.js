const DEFAULT_PASSIVE_RELIC_CHANCE = 1 / 7;

export class Inventory {
  constructor(relicsData, gearData, strataData) {
    this.relicsData = relicsData;
    this.gearData = gearData;
    this.strataData = strataData;

    this.maxSatchelSlots = Infinity;
    this.satchel = [];
    this.dirtyVault = [];
    this.cleaningJob = null;
    this.unknownChest = [];
    this.revealedVault = [];
    this.maxPedestals = 2;
    this.pedestals = [
      {
        uid: "rel_test_mobility",
        defId: "woven_reed_sandals",
        name: "Zephyr Anklet (Test)",
        rarity: "gilded",
        stratum: 1,
        slots: 1,
        cleanTime: "medium",
        cleanSeconds: 2.6,
        cleanProgress: 1,
        state: "revealed",
        conditionId: "masterwork",
        conditionLabel: "Masterwork",
        value: 0,
        category: "Wind",
        boostLabel: "+20% jump, double jump & double roll (Test)",
        effect: { jumpVelocityPct: 0.2, extraJumps: 1, extraRolls: 1 },
        setTag: "Test Relic",
        curseEligible: false,
        cursed: false,
      },
    ];

    this.consumables = {
      flare: gearData.consumables.flare.start,
      grapple: gearData.consumables.grapple.start,
    };
    this.ownedUpgrades = {};
    this.unlockedStations = new Set([
      "cleaning_station",
      "pedestal_0",
      "identifier",
      "unknown_chest",
    ]);
    this.unlockedStratum = 1;
    this.selectedStratum = 1;
    this._nextUid = 1;
  }

  getAllStrata() {
    return this.strataData.strata;
  }

  isStationUnlocked(stationId) {
    return !stationId || this.unlockedStations.has(stationId);
  }

  unlockStation(stationId) {
    if (stationId) this.unlockedStations.add(stationId);
  }

  getNextStratumToUnlock() {
    return (
      this.strataData.strata.find((s) => s.index === this.unlockedStratum + 1) ||
      null
    );
  }

  getNextDelveOffer(gold = 0) {
    const next = this.getNextStratumToUnlock();
    const requirementMet = Boolean(
      next && this.isStationUnlocked(next.requiredStationId),
    );
    const canAfford = Boolean(next && gold >= (next.unlockGold || 0));
    return { next, requirementMet, canAfford };
  }

  unlockNextDelve(economy) {
    const { next, requirementMet } = this.getNextDelveOffer(economy.gold);
    if (!next) return { ok: false, reason: "maxed", stratum: null };
    if (!requirementMet) {
      return { ok: false, reason: "requirement", stratum: next };
    }
    const cost = next.unlockGold || 0;
    if (!economy.spend(cost)) {
      return { ok: false, reason: "gold", stratum: next };
    }
    this.unlockedStratum += 1;
    return { ok: true, stratum: next };
  }

  getStratumDef(stratumId = "outer_sand") {
    return (
      this.strataData.strata.find((s) => s.id === stratumId) ||
      this.strataData.strata[0]
    );
  }

  getRelicDef(defId) {
    return this.relicsData.relics.find((r) => r.id === defId) || null;
  }

  _rollCondition(rng = Math.random) {
    const list = this.relicsData.conditions;
    const totalWeight = list.reduce((sum, c) => sum + c.weight, 0);
    let roll = rng() * totalWeight;
    for (const cond of list) {
      roll -= cond.weight;
      if (roll <= 0) return cond;
    }
    return list[1] || list[0];
  }

  createRelicInstance(relicDef, stratumDef, rng = Math.random) {
    const condition = this._rollCondition(rng);
    const cleanSeconds =
      this.relicsData.cleanDurations[relicDef.cleanTime] || 2.6;
    const value = Math.max(5, Math.round(relicDef.baseGold * condition.mult));
    const cursed =
      Boolean(relicDef.curseEligible) &&
      (stratumDef?.curseChance || 0) > 0 &&
      rng() < stratumDef.curseChance;

    return {
      uid: `rel_${this._nextUid++}`,
      defId: relicDef.id,
      name: relicDef.name,
      rarity: relicDef.rarity,
      stratum: relicDef.stratum,
      slots: relicDef.slots || 1,
      cleanTime: relicDef.cleanTime,
      cleanSeconds,
      cleanProgress: 0,
      state: "dirty", // dirty -> unknown -> revealed
      conditionId: condition.id,
      conditionLabel: condition.label,
      value,
      category: relicDef.category,
      boostLabel: relicDef.boostLabel,
      effect: relicDef.effect || null,
      setTag: relicDef.setTag,
      curseEligible: Boolean(relicDef.curseEligible),
      cursed,
    };
  }

  rollRandomLoot(
    stratumId = "outer_sand",
    {
      guaranteedGilded = false,
      gildedChance = DEFAULT_PASSIVE_RELIC_CHANCE,
      rng = Math.random,
    } = {},
  ) {
    const stratumDef = this.getStratumDef(stratumId);
    const pool = this.relicsData.relics.filter(
      (r) => r.stratum === stratumDef.index,
    );
    const gildedPool = pool.filter((r) => r.rarity === "gilded");
    const commonPool = pool.filter((r) => r.rarity === "common");

    const pickGilded =
      guaranteedGilded || (gildedPool.length > 0 && rng() < gildedChance);
    const chosenPool =
      pickGilded && gildedPool.length > 0
        ? gildedPool
        : commonPool.length > 0
          ? commonPool
          : pool;
    const def = chosenPool[Math.floor(rng() * chosenPool.length)];
    return this.createRelicInstance(def, stratumDef, rng);
  }

  getSatchelUsedSlots() {
    return this.satchel.reduce((sum, item) => sum + (item.slots || 1), 0);
  }

  canAddToSatchel() {
    return true;
  }

  addToSatchel(relic) {
    if (!this.canAddToSatchel(relic)) return false;
    this.satchel.push(relic);
    return true;
  }

  dropFromSatchel(index) {
    if (index < 0 || index >= this.satchel.length) return null;
    const [removed] = this.satchel.splice(index, 1);
    return removed;
  }

  bankSatchel() {
    if (this.satchel.length === 0) return [];
    const banked = [...this.satchel];
    this.dirtyVault.push(...banked);
    this.satchel = [];
    return banked;
  }

  loseSatchel() {
    const lost = [...this.satchel];
    this.satchel = [];
    return lost;
  }

  startCleaningBatch() {
    if (this.dirtyVault.length === 0) {
      return {
        started: false,
        addedMore: false,
        addedCount: 0,
        totalItems: this.cleaningJob ? this.cleaningJob.items.length : 0,
        totalSeconds: this.cleaningJob ? this.cleaningJob.totalSeconds : 0,
      };
    }

    const batch = this.dirtyVault.splice(0, this.dirtyVault.length);
    const batchSeconds = batch.reduce(
      (sum, r) => sum + Math.max(0.4, r.cleanSeconds || 2.6),
      0,
    );

    if (this.cleaningJob) {
      this.cleaningJob.items.push(...batch);
      this.cleaningJob.totalSeconds += batchSeconds;
      return {
        started: true,
        addedMore: true,
        addedCount: batch.length,
        totalItems: this.cleaningJob.items.length,
        totalSeconds: this.cleaningJob.totalSeconds,
      };
    }

    this.cleaningJob = {
      items: batch,
      totalSeconds: batchSeconds,
      elapsedSeconds: 0,
    };
    return {
      started: true,
      addedMore: false,
      addedCount: batch.length,
      totalItems: batch.length,
      totalSeconds: batchSeconds,
    };
  }

  advanceCleaningBatch(deltaSec, cleanSpeedMult = 1) {
    if (!this.cleaningJob) {
      return { active: false, completed: false, count: 0, progress: 0 };
    }

    this.cleaningJob.elapsedSeconds += deltaSec * Math.max(0.1, cleanSpeedMult);
    const total = Math.max(0.1, this.cleaningJob.totalSeconds);
    const progress = Math.min(1, this.cleaningJob.elapsedSeconds / total);

    if (this.cleaningJob.elapsedSeconds >= total) {
      for (const r of this.cleaningJob.items) {
        r.cleanProgress = 1;
        r.state = "unknown";
        this.unknownChest.push(r);
      }
      const count = this.cleaningJob.items.length;
      this.cleaningJob = null;
      return { active: false, completed: true, count, progress: 1 };
    }

    return {
      active: true,
      completed: false,
      count: this.cleaningJob.items.length,
      progress,
    };
  }

  revealUnknown(uid) {
    const idx = this.unknownChest.findIndex((r) => r.uid === uid);
    if (idx === -1) return null;
    const [relic] = this.unknownChest.splice(idx, 1);
    relic.state = "revealed";
    this.revealedVault.push(relic);
    return relic;
  }

  revealNextUnknown() {
    if (this.unknownChest.length === 0) return null;
    return this.revealUnknown(this.unknownChest[0].uid);
  }

  getNextPedestalCost() {
    return 100 + Math.max(0, this.maxPedestals - 2) * 75;
  }

  canMountPedestal() {
    return this.getMountedPedestalCount() < this.maxPedestals;
  }

  buyPedestalSlot(economy) {
    const cost = this.getNextPedestalCost();
    if (!economy.spend(cost)) return { ok: false, reason: "gold", cost };
    this.maxPedestals += 1;
    return { ok: true, maxPedestals: this.maxPedestals, cost };
  }

  mountPedestal(uid) {
    if (!this.canMountPedestal()) return false;
    const idx = this.revealedVault.findIndex((r) => r.uid === uid);
    if (idx === -1) return false;
    const relic = this.revealedVault[idx];
    if (relic.rarity !== "gilded") return false;

    this.revealedVault.splice(idx, 1);
    this.pedestals.push(relic);
    return true;
  }

  unmountPedestal(slotIndex) {
    if (slotIndex < 0 || slotIndex >= this.pedestals.length) return null;
    const [existing] = this.pedestals.splice(slotIndex, 1);
    if (!existing) return null;
    this.revealedVault.push(existing);
    return existing;
  }

  removeRevealed(uid) {
    const idx = this.revealedVault.findIndex((r) => r.uid === uid);
    if (idx === -1) return null;
    const [removed] = this.revealedVault.splice(idx, 1);
    return removed;
  }

  getOwnedUpgradeTierCount() {
    let sum = 0;
    for (const val of Object.values(this.ownedUpgrades)) {
      sum += val || 0;
    }
    return sum;
  }

  getMountedPedestalCount() {
    return this.pedestals.filter(Boolean).length;
  }

  getNextUpgradeTier(upgradeId) {
    const def = this.gearData.upgrades.find((u) => u.id === upgradeId);
    if (!def) return null;
    const currentTier = this.ownedUpgrades[upgradeId] || 0;
    return def.tiers.find((t) => t.tier === currentTier + 1) || null;
  }

  buyUpgrade(upgradeId, economy) {
    const nextTier = this.getNextUpgradeTier(upgradeId);
    if (!nextTier) return { ok: false, reason: "maxed" };
    if (!economy.spend(nextTier.cost)) return { ok: false, reason: "gold" };
    this.ownedUpgrades[upgradeId] = nextTier.tier;
    return { ok: true, tier: nextTier };
  }

  buyConsumable(typeId, economy) {
    const def = this.gearData.consumables[typeId];
    if (!def) return { ok: false, reason: "invalid" };
    const current = this.consumables[typeId] || 0;
    if (current >= def.max) return { ok: false, reason: "full" };
    if (!economy.spend(def.cost)) return { ok: false, reason: "gold" };
    this.consumables[typeId] = current + 1;
    return { ok: true, count: this.consumables[typeId] };
  }

  hasCursedInSatchel() {
    return this.satchel.some((r) => r.cursed);
  }
}

import relicsBatch1 from "../data/relics_batch1.json";

const DEFAULT_PASSIVE_RELIC_CHANCE = 1 / 7;
const RARITY_RANK = { common: 0, gilded: 1, royal: 2, mythic: 3, cursed: 4 };
const NEXT_RARITY = { common: "gilded", gilded: "royal", royal: "mythic" };

export const KILL_RARITY_PER_KILL = 0.03;
export const KILL_RARITY_MAX = 0.60;

export const SHOP_STOCK_SIZE = 4;
export const SHOP_MIN_REFRESH_RUNS = 2;
export const SHOP_MAX_REFRESH_RUNS = 5;
export const SHOP_RARITY_WEIGHTS = { Fine: 60, Masterwork: 30, Legendary: 10 };
const GEAR_TIER_ORDER = { Fine: 0, Masterwork: 1, Legendary: 2 };
export const GEAR_SELL_RATIO = 0.5;
export const SHOP_RELIC_MARKUP = 1.5; // Antiquities Buyer sells relics at 1.5x base value

export const STAFF_DEFS = [
  { id: "cleaner", stationId: "cleaning_station", label: "Cleaner", cost: 100, speedMult: 3.5 },
  { id: "identifier", stationId: "identifier", label: "Identifier", cost: 150, speedMult: 3.5 },
  { id: "exorcist", stationId: "wing_exorcist", label: "Exorcist", cost: 220, speedMult: 3.5 },
];

export function isPassiveRarity(rarity) {
  return (
    rarity === "common" ||
    rarity === "gilded" ||
    rarity === "royal" ||
    rarity === "mythic" ||
    rarity === "cursed"
  );
}

export class Inventory {
  constructor(relicsData, gearData, levelsData) {
    this.relicsData = relicsData;
    this.gearData = gearData;
    this.levelsData = levelsData;
    this.batch1Data = relicsBatch1;

    // The sheet-art roster (relics_batch1.json) fully replaces the legacy
    // relic defs: every relic in the game — drops, shop stock, compendium,
    // kill-rarity upgrades — is a Batch 1 relic with sheet/VFX art.
    // relics.json still supplies shared `conditions` / `cleanDurations`.
    if (this.batch1Data?.relics?.length) {
      this.relicsData = { ...relicsData, relics: this.batch1Data.relics };
    }

    this.maxSatchelSlots = Infinity;
    this.satchel = [];
    this.dirtyVault = [];
    this.cleaningBatch = [];
    this.cleaningJob = null;
    this.cleanedReady = [];
    this.unknownChest = [];
    this.identifyBatch = [];
    this.identifyJob = null;
    this.curseQueue = [];
    this.exorciseBatch = [];
    this.exorciseJob = null;
    this.revealedVault = [];
    this.cabinet = [];
    this.staff = {
      cleaner: false,
      identifier: false,
      exorcist: false,
      watchguard: false,
      archivist: false,
      courier: false,
      accountant: false,
    };
    this.maxPedestals = 2;
    this.pedestals = [];

    this.consumables = {
      flare: gearData.consumables.flare.start,
      grapple: gearData.consumables.grapple.start,
    };
    this.ownedUpgrades = {};
    // Main weapon carried into dives. Shotgun is owned from the start;
    // pistol/scepter must be bought (tier 1 of their core upgrade) first,
    // after which they sit in the chest until selected on the surface.
    this.selectedWeapon = "shotgun";
    this.ownedGear = new Set();
    this.wares = new Set(); // kinetic gear ids queued for bulk sale at the buyer
    this.equippedGear = {
      boots: null,
      grapple: null,
      pickaxe: null,
      flares: null,
      satchel: null,
    };
    this.shopStock = [];
    this.shopRunsUntilRefresh = 0;
    this.runsCompleted = 0;
    this.shopJustRefreshed = false;
    this.unlockedStations = new Set(["cleaning_station"]);
    this.unlockedLevel = 1;
    this.selectedLevel = 1;
    this._nextUid = 1;
    this.refreshShopStock();
  }

  getAllLevels() {
    return this.levelsData.levels;
  }

  isStationUnlocked(stationId) {
    return !stationId || this.unlockedStations.has(stationId);
  }

  unlockStation(stationId) {
    if (stationId) this.unlockedStations.add(stationId);
  }

  getNextLevelToUnlock() {
    return (
      this.levelsData.levels.find((s) => s.index === this.unlockedLevel + 1) ||
      null
    );
  }

  getNextDelveOffer(gold = 0) {
    const next = this.getNextLevelToUnlock();
    const requirementMet = Boolean(
      next && this.isStationUnlocked(next.requiredStationId),
    );
    const canAfford = Boolean(next && gold >= (next.unlockGold || 0));
    return { next, requirementMet, canAfford };
  }

  unlockNextDelve(economy) {
    const { next, requirementMet } = this.getNextDelveOffer(economy.gold);
    if (!next) return { ok: false, reason: "maxed", level: null };
    if (!requirementMet) {
      return { ok: false, reason: "requirement", level: next };
    }
    const cost = next.unlockGold || 0;
    if (!economy.spend(cost)) {
      return { ok: false, reason: "gold", level: next };
    }
    this.unlockedLevel += 1;
    return { ok: true, level: next };
  }

  getLevelDef(levelId = "outer_sand") {
    return (
      this.levelsData.levels.find((s) => s.id === levelId) ||
      this.levelsData.levels[0]
    );
  }

  getLevelByIndex(index = 1) {
    return (
      this.levelsData.levels.find((s) => s.index === index) ||
      this.levelsData.levels[0]
    );
  }

  getSelectedLevelDef() {
    return this.getLevelByIndex(this.selectedLevel);
  }

  setSelectedLevel(index) {
    const def = this.levelsData.levels.find((s) => s.index === index);
    if (!def || def.index > this.unlockedLevel || !def.playable) return false;
    this.selectedLevel = def.index;
    return true;
  }

  getPlayableUnlockedLevels() {
    return this.levelsData.levels.filter(
      (s) => s.index <= this.unlockedLevel && s.playable,
    );
  }

  getRelicDef(defId) {
    return this.relicsData.relics.find((r) => r.id === defId) || null;
  }

  // ==================== Antiquities Buyer — Relic Shop ====================

  /** Full catalog the Antiquities Buyer has on hand (testing shop: all relics). */
  getShopRelicDefs() {
    return this.relicsData.relics;
  }

  getShopRelicCost(def) {
    return Math.max(5, Math.round(def.baseGold * SHOP_RELIC_MARKUP));
  }

  /** Buy a relic from the Antiquities Buyer — arrives revealed, vault-ready. */
  buyShopRelic(defId, economy) {
    const def = this.relicsData.relics.find((r) => r.id === defId);
    if (!def) return { ok: false };
    const cost = this.getShopRelicCost(def);
    if (!economy.spend(cost)) return { ok: false, reason: "gold" };
    const relic = this.createBatch1Instance(def, null);
    this.revealedVault.push(relic);
    return { ok: true, def, relic, cost };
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

  createRelicInstance(
    relicDef,
    levelDef,
    rng = Math.random,
    { forceCursed = false, forbidCursed = false } = {},
  ) {
    const condition = this._rollCondition(rng);
    const cleanSeconds =
      this.relicsData.cleanDurations[relicDef.cleanTime] || 2.6;
    const baseValue = Math.max(5, Math.round(relicDef.baseGold * condition.mult));
    const curseRate =
      levelDef?.curseChance || levelDef?.testCurseChance || 0;
    const cursed = relicDef.builtInCurse
      ? true
      : forceCursed
        ? true
        : forbidCursed
          ? false
          : Boolean(relicDef.curseEligible) && curseRate > 0 && rng() < curseRate;
    const value = forceCursed && !relicDef.builtInCurse ? Math.round(baseValue * 1.35) : baseValue;
    const curseList = this.relicsData.curses || [];
    const curseDef =
      !relicDef.builtInCurse && cursed && curseList.length > 0
        ? curseList[Math.floor(rng() * curseList.length)]
        : null;

    return {
      uid: `rel_${this._nextUid++}`,
      defId: relicDef.id,
      name: relicDef.name,
      rarity: relicDef.rarity,
      level: relicDef.level,
      slots: relicDef.slots || 1,
      cleanTime: relicDef.cleanTime,
      cleanSeconds,
      cleanProgress: 0,
      state: "dirty", // dirty -> unknown -> revealed
      conditionId: condition.id,
      conditionLabel: condition.label,
      value,
      category: relicDef.category,
      group: relicDef.group || null,
      boostLabel: relicDef.boostLabel,
      effect: relicDef.effect || null,
      curseEffect: relicDef.curseEffect || null,
      builtInCurse: Boolean(relicDef.builtInCurse),
      setTag: relicDef.setTag,
      curseEligible: Boolean(relicDef.curseEligible),
      cursed,
      curseId: relicDef.builtInCurse ? relicDef.id : curseDef ? curseDef.id : null,
      curseName: relicDef.builtInCurse ? relicDef.curseName : curseDef ? curseDef.name : null,
      curseSeverity: relicDef.builtInCurse ? "Forbidden" : curseDef ? curseDef.severity : null,
      curseDescription: relicDef.builtInCurse
        ? relicDef.curseDescription
        : curseDef
          ? curseDef.description
          : null,
    };
  }

  rollRandomLoot(
    levelId = "outer_sand",
    {
      guaranteedGilded = false,
      gildedChance = DEFAULT_PASSIVE_RELIC_CHANCE,
      minRarity = null,
      forceCursed = false,
      forbidCursed = false,
      rng = Math.random,
    } = {},
  ) {
    const levelDef = this.getLevelDef(levelId);
    const hasScalesOfMaat = this.hasMountedPassive("scales_of_maat");
    const mythicBonus = this.getMountedEffectSum("mythicDropBonus");

    // Force Forbidden/Cursed pool directly when rolling a Cursed plinth
    if (forceCursed) {
      const forbiddenPool = this.relicsData.relics.filter((r) => r.rarity === "cursed");
      if (forbiddenPool.length > 0) {
        const def = forbiddenPool[Math.floor(rng() * forbiddenPool.length)];
        return this.createRelicInstance(def, levelDef, rng, { forceCursed: true });
      }
    }

    let pool = this.relicsData.relics.filter(
      (r) => r.level <= levelDef.index && r.rarity !== "cursed",
    );
    if (pool.length === 0) {
      pool = this.relicsData.relics.filter((r) => r.level === 1 && r.rarity !== "cursed");
    }
    const passivePool = pool.filter((r) => r.rarity !== "common");
    const commonPool =
      hasScalesOfMaat && levelDef.index >= 3
        ? pool.filter((r) => r.rarity === "gilded")
        : pool.filter((r) => r.rarity === "common");

    const minRank =
      minRarity && RARITY_RANK[minRarity] !== undefined
        ? RARITY_RANK[minRarity]
        : null;

    let chosenPool = commonPool.length > 0 ? commonPool : pool;

    if (minRank !== null && minRank >= RARITY_RANK.royal && passivePool.length > 0) {
      const targetRarity =
        minRarity === "mythic"
          ? "mythic"
          : rng() < Math.max(0.45, 0.77 - mythicBonus)
            ? "royal"
            : "mythic";
      const targetPool = this.relicsData.relics.filter((r) => r.rarity === targetRarity);
      const minPool = this.relicsData.relics.filter(
        (r) => r.rarity !== "cursed" && (RARITY_RANK[r.rarity] || 0) >= minRank,
      );
      chosenPool =
        targetPool.length > 0
          ? targetPool
          : minPool.length > 0
            ? minPool
            : passivePool;
    } else {
      const pickPassive =
        guaranteedGilded ||
        minRank === RARITY_RANK.gilded ||
        (passivePool.length > 0 && rng() < gildedChance + mythicBonus);

      if (pickPassive && passivePool.length > 0) {
        const tierRoll = rng();
        const mythicCutoff = 0.08 + mythicBonus;
        const targetRarity =
          tierRoll < mythicCutoff ? "mythic" : tierRoll < mythicCutoff + 0.27 ? "royal" : "gilded";
        const tierPool = this.relicsData.relics.filter((r) => r.rarity === targetRarity);
        chosenPool = tierPool.length > 0 ? tierPool : passivePool;
      }
    }

    const def = chosenPool[Math.floor(rng() * chosenPool.length)];
    return this.createRelicInstance(def, levelDef, rng, {
      forceCursed,
      forbidCursed,
    });
  }

  // ==================== Batch 1 (Clean Event-Drop Relics) ====================

  getBatch1Pool() {
    return this.batch1Data?.relics || [];
  }

  /**
   * Batch-1 relics drop from event rooms fully revealed: clean, known effect,
   * no Cleaning Station / Identifier Desk visit. The `source: "batch1"` marker
   * routes extraction banking and kill-rarity upgrades through the batch-1 pool.
   */
  createBatch1Instance(relicDef, levelDef, rng = Math.random) {
    const condition = this._rollCondition(rng);
    const cleanSeconds =
      this.relicsData.cleanDurations[relicDef.cleanTime] || 2.6;
    const value = Math.max(5, Math.round(relicDef.baseGold * condition.mult));
    return {
      uid: `rel_${this._nextUid++}`,
      defId: relicDef.id,
      name: relicDef.name,
      rarity: relicDef.rarity,
      level: relicDef.level,
      slots: relicDef.slots || 1,
      cleanTime: relicDef.cleanTime,
      cleanSeconds,
      cleanProgress: 1,
      state: "revealed",
      source: "batch1",
      conditionId: condition.id,
      conditionLabel: condition.label,
      value,
      category: relicDef.category,
      group: relicDef.group || null,
      boostLabel: relicDef.boostLabel,
      effect: relicDef.effect || null,
      cooldown: relicDef.cooldown || null,
      boundItem: relicDef.boundItem || "universal",
      comboTags: relicDef.comboTags || [],
      curseEffect: relicDef.curseEffect || null,
      builtInCurse: Boolean(relicDef.builtInCurse),
      setTag: relicDef.setTag,
      curseEligible: Boolean(relicDef.curseEligible),
      cursed: Boolean(relicDef.builtInCurse),
      curseId: relicDef.builtInCurse ? relicDef.id : null,
      curseName: relicDef.builtInCurse ? relicDef.curseName : null,
      curseSeverity: relicDef.builtInCurse ? "Forbidden" : null,
      curseDescription: relicDef.builtInCurse
        ? relicDef.curseDescription
        : null,
    };
  }

  rollBatch1Loot(
    levelId = "outer_sand",
    { minRarity = null, rng = Math.random } = {},
  ) {
    const levelDef = this.getLevelDef(levelId);
    const all = this.getBatch1Pool();
    if (all.length === 0) return this.rollRandomLoot(levelId, { rng });

    const weights = { common: 44, gilded: 30, royal: 17, mythic: 7, cursed: 2 };
    let pool = all;
    if (minRarity && RARITY_RANK[minRarity] !== undefined) {
      const minRank = RARITY_RANK[minRarity];
      pool = all.filter(
        (r) => (RARITY_RANK[r.rarity] ?? 0) >= minRank && r.rarity !== "cursed",
      );
      if (pool.length === 0) {
        pool = all.filter((r) => r.rarity !== "cursed");
      }
    }

    const tiers = ["common", "gilded", "royal", "mythic", "cursed"];
    const allowed = tiers.filter((t) => pool.some((r) => r.rarity === t));
    if (allowed.length === 0) {
      allowed.push(...new Set(pool.map((r) => r.rarity)));
    }

    let roll = rng() * allowed.reduce((sum, t) => sum + weights[t], 0);
    let tier = allowed[allowed.length - 1];
    for (const t of allowed) {
      roll -= weights[t];
      if (roll <= 0) {
        tier = t;
        break;
      }
    }

    let tierPool = pool.filter((r) => r.rarity === tier);
    if (tierPool.length === 0) {
      for (const t of allowed) {
        tierPool = pool.filter((r) => r.rarity === t);
        if (tierPool.length > 0) break;
      }
    }
    const def = tierPool[Math.floor(rng() * tierPool.length)];
    return this.createBatch1Instance(def, levelDef, rng);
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

  getKillRarityChance(kills = 0) {
    return Math.min(KILL_RARITY_MAX, Math.max(0, kills) * KILL_RARITY_PER_KILL);
  }

  applyKillRarityBonus(kills = 0, levelId = "outer_sand", rng = Math.random) {
    const upgradeChance = this.getKillRarityChance(kills);
    if (upgradeChance <= 0 || this.satchel.length === 0) {
      return { kills, upgradeChance, upgradedCount: 0 };
    }

    const levelDef = this.getLevelDef(levelId);
    let pool = this.relicsData.relics.filter(
      (r) => r.level === levelDef.index,
    );
    if (pool.length === 0) {
      pool = this.relicsData.relics.filter((r) => r.level === 1);
    }

    let upgradedCount = 0;
    for (let i = 0; i < this.satchel.length; i++) {
      const item = this.satchel[i];
      const nextRarity = NEXT_RARITY[item.rarity];
      if (!nextRarity || rng() >= upgradeChance) continue;

      // Batch-1 relics upgrade within the batch-1 pool and stay revealed.
      const isBatch1 = item.source === "batch1";
      const sourcePool = isBatch1 ? this.getBatch1Pool() : pool;
      const candidates = sourcePool.filter((r) => r.rarity === nextRarity);
      if (candidates.length === 0) continue;

      const def = candidates[Math.floor(rng() * candidates.length)];
      const upgraded = isBatch1
        ? this.createBatch1Instance(def, levelDef, rng)
        : this.createRelicInstance(def, levelDef, rng);
      if (item.cursed) {
        upgraded.cursed = true;
        upgraded.curseId = item.curseId;
        upgraded.curseName = item.curseName;
        upgraded.curseSeverity = item.curseSeverity;
        upgraded.curseDescription = item.curseDescription;
      }
      upgraded.upgradedFrom = item.rarity;
      this.satchel[i] = upgraded;
      upgradedCount += 1;
    }

    return { kills, upgradeChance, upgradedCount };
  }

  bankSatchel() {
    if (this.satchel.length === 0) return [];
    const banked = [...this.satchel];
    // Batch-1 event relics arrive clean & revealed — they skip the
    // dirty -> clean -> identify flow and bank straight into the vault.
    const batch1 = banked.filter((r) => r.source === "batch1");
    const dirty = banked.filter((r) => r.source !== "batch1");
    this.dirtyVault.push(...dirty);
    this.revealedVault.push(...batch1);
    this.satchel = [];
    return banked;
  }

  loseSatchel() {
    const lost = [...this.satchel];
    this.satchel = [];
    return lost;
  }

  getActiveCleaningCount() {
    return (this.cleaningJob ? 1 : 0) + this.cleaningBatch.length;
  }

  startCleaningBatch() {
    if (this.dirtyVault.length === 0) {
      return {
        started: false,
        addedMore: false,
        addedCount: 0,
        activeCount: this.getActiveCleaningCount(),
      };
    }

    const batch = this.dirtyVault.splice(0, this.dirtyVault.length);
    const hadActive = Boolean(this.cleaningJob || this.cleaningBatch.length > 0);
    this.cleaningBatch.push(...batch);

    if (!this.cleaningJob && this.cleaningBatch.length > 0) {
      const nextItem = this.cleaningBatch.shift();
      this.cleaningJob = {
        item: nextItem,
        totalSeconds: Math.max(0.4, nextItem.cleanSeconds || 2.6),
        elapsedSeconds: 0,
      };
    }

    return {
      started: true,
      addedMore: hadActive,
      addedCount: batch.length,
      activeCount: this.getActiveCleaningCount(),
    };
  }

  advanceCleaningBatch(deltaSec, cleanSpeedMult = 1) {
    if (!this.cleaningJob && this.cleaningBatch.length > 0) {
      const nextItem = this.cleaningBatch.shift();
      this.cleaningJob = {
        item: nextItem,
        totalSeconds: Math.max(0.4, nextItem.cleanSeconds || 2.6),
        elapsedSeconds: 0,
      };
    }
    if (!this.cleaningJob) {
      return {
        active: false,
        completed: false,
        relic: null,
        readyCount: this.cleanedReady.length,
        progress: 0,
      };
    }

    this.cleaningJob.elapsedSeconds += deltaSec * Math.max(0.1, cleanSpeedMult);
    const total = Math.max(0.1, this.cleaningJob.totalSeconds);
    const progress = Math.min(1, this.cleaningJob.elapsedSeconds / total);

    if (this.cleaningJob.elapsedSeconds >= total) {
      const finishedItem = this.cleaningJob.item;
      finishedItem.cleanProgress = 1;
      finishedItem.state = "unknown";
      this.cleanedReady.push(finishedItem);
      this.cleaningJob = null;

      if (this.cleaningBatch.length > 0) {
        const nextItem = this.cleaningBatch.shift();
        this.cleaningJob = {
          item: nextItem,
          totalSeconds: Math.max(0.4, nextItem.cleanSeconds || 2.6),
          elapsedSeconds: 0,
        };
      }

      return {
        active: Boolean(this.cleaningJob),
        completed: true,
        relic: finishedItem,
        readyCount: this.cleanedReady.length,
        progress: 1,
      };
    }

    return {
      active: true,
      completed: false,
      relic: this.cleaningJob.item,
      readyCount: this.cleanedReady.length,
      progress,
    };
  }

  collectCleanedRelics() {
    if (this.cleanedReady.length === 0) return [];
    const collected = this.cleanedReady.splice(0, this.cleanedReady.length);
    this.unknownChest.push(...collected);
    return collected;
  }

  getIdentifySeconds(relic) {
    const map = { fast: 12, medium: 20, slow: 28, very_slow: 38 };
    return map[relic?.cleanTime] || 20;
  }

  getExorciseSeconds(relic) {
    const map = { fast: 24, medium: 36, slow: 50, very_slow: 65 };
    return map[relic?.cleanTime] || 36;
  }

  getActiveIdentifyCount() {
    return this.identifyBatch.length + (this.identifyJob ? 1 : 0);
  }

  getTotalIdentifyCount() {
    return this.unknownChest.length + this.getActiveIdentifyCount();
  }

  getActiveExorciseCount() {
    return this.exorciseBatch.length + (this.exorciseJob ? 1 : 0);
  }

  getTotalExorciseCount() {
    return this.curseQueue.length + this.getActiveExorciseCount();
  }

  _pullNextIdentifyJob() {
    if (this.identifyJob || this.identifyBatch.length === 0) return null;
    const item = this.identifyBatch.shift();
    this.identifyJob = {
      item,
      totalSeconds: this.getIdentifySeconds(item),
      elapsedSeconds: 0,
    };
    return this.identifyJob;
  }

  startIdentifyBatch() {
    if (this.unknownChest.length === 0) {
      return { started: false, addedCount: 0 };
    }
    const batch = this.unknownChest.splice(0, this.unknownChest.length);
    this.identifyBatch.push(...batch);
    this._pullNextIdentifyJob();
    return { started: true, addedCount: batch.length };
  }

  advanceIdentify(deltaSec, speedMult = 1) {
    if (!this.identifyJob && this.identifyBatch.length > 0) {
      this._pullNextIdentifyJob();
    }
    if (!this.identifyJob) {
      return {
        active: false,
        completed: false,
        relic: null,
        isCursed: false,
        progress: 0,
      };
    }

    this.identifyJob.elapsedSeconds += deltaSec * Math.max(0.1, speedMult);
    const total = Math.max(0.1, this.identifyJob.totalSeconds);
    const progress = Math.min(1, this.identifyJob.elapsedSeconds / total);

    if (this.identifyJob.elapsedSeconds >= total) {
      const relic = this.identifyJob.item;
      relic.state = "revealed";
      const isCursed = Boolean(relic.cursed);
      if (isCursed) {
        this.curseQueue.push(relic);
      } else {
        this.revealedVault.push(relic);
      }
      this.identifyJob = null;
      this._pullNextIdentifyJob();
      return {
        active: Boolean(this.identifyJob),
        completed: true,
        relic,
        isCursed,
        progress: 1,
      };
    }

    return {
      active: true,
      completed: false,
      relic: this.identifyJob.item,
      isCursed: Boolean(this.identifyJob.item.cursed),
      progress,
    };
  }

  _pullNextExorciseJob() {
    if (this.exorciseJob || this.exorciseBatch.length === 0) return null;
    const item = this.exorciseBatch.shift();
    this.exorciseJob = {
      item,
      totalSeconds: this.getExorciseSeconds(item),
      elapsedSeconds: 0,
    };
    return this.exorciseJob;
  }

  startExorciseBatch() {
    if (this.curseQueue.length === 0) {
      return { started: false, addedCount: 0 };
    }
    const batch = this.curseQueue.splice(0, this.curseQueue.length);
    this.exorciseBatch.push(...batch);
    this._pullNextExorciseJob();
    return { started: true, addedCount: batch.length };
  }

  advanceExorcise(deltaSec, speedMult = 1) {
    if (!this.exorciseJob && this.exorciseBatch.length > 0) {
      this._pullNextExorciseJob();
    }
    if (!this.exorciseJob) {
      return { active: false, completed: false, relic: null, progress: 0 };
    }

    this.exorciseJob.elapsedSeconds += deltaSec * Math.max(0.1, speedMult);
    const total = Math.max(0.1, this.exorciseJob.totalSeconds);
    const progress = Math.min(1, this.exorciseJob.elapsedSeconds / total);

    if (this.exorciseJob.elapsedSeconds >= total) {
      const relic = this.exorciseJob.item;
      relic.cursed = false;
      relic.curseId = null;
      relic.curseName = null;
      relic.curseSeverity = null;
      relic.curseDescription = null;
      relic.purified = true;
      this.revealedVault.push(relic);
      this.exorciseJob = null;
      this._pullNextExorciseJob();
      return {
        active: Boolean(this.exorciseJob),
        completed: true,
        relic,
        progress: 1,
      };
    }

    return {
      active: true,
      completed: false,
      relic: this.exorciseJob.item,
      progress,
    };
  }

  getStaffDef(staffId) {
    return STAFF_DEFS.find((s) => s.id === staffId) || null;
  }

  getStaffForStation(stationId) {
    return STAFF_DEFS.find((s) => s.stationId === stationId) || null;
  }

  hasStaff(staffId) {
    return Boolean(this.staff[staffId]);
  }

  hireStaff(staffId, economy) {
    const def = this.getStaffDef(staffId);
    if (!def) return { ok: false, reason: "invalid", def: null };
    if (this.hasStaff(staffId)) return { ok: false, reason: "owned", def };
    const discount =
      staffId === "cleaner" ? Math.min(0.5, this.getMountedEffectSum("cleanerDiscountPct")) : 0;
    const cost = Math.max(10, Math.round(def.cost * (1 - discount)));
    if (!economy.spend(cost)) return { ok: false, reason: "gold", def };
    this.staff[staffId] = true;
    return { ok: true, def, cost };
  }

  getCabinetCapacity() {
    return 6 + Math.max(0, this.maxPedestals - 2) * 2;
  }

  storeInCabinet(uid) {
    if (this.cabinet.length >= this.getCabinetCapacity()) return false;
    const idx = this.revealedVault.findIndex((r) => r.uid === uid);
    if (idx === -1) return false;
    const [relic] = this.revealedVault.splice(idx, 1);
    this.cabinet.push(relic);
    return true;
  }

  retrieveFromCabinet(uid) {
    const idx = this.cabinet.findIndex((r) => r.uid === uid);
    if (idx === -1) return null;
    const [relic] = this.cabinet.splice(idx, 1);
    this.revealedVault.push(relic);
    return relic;
  }

  mountFromCabinet(uid) {
    if (!this.canMountPedestal()) return false;
    const idx = this.cabinet.findIndex((r) => r.uid === uid);
    if (idx === -1) return false;
    const relic = this.cabinet[idx];
    if (!isPassiveRarity(relic.rarity)) return false;
    this.cabinet.splice(idx, 1);
    this.pedestals.push(relic);
    return true;
  }

  unmountToCabinet(slotIndex) {
    if (this.cabinet.length >= this.getCabinetCapacity()) return null;
    if (slotIndex < 0 || slotIndex >= this.pedestals.length) return null;
    const [existing] = this.pedestals.splice(slotIndex, 1);
    if (!existing) return null;
    this.cabinet.push(existing);
    return existing;
  }

  getMountedEffectSum(key) {
    let sum = 0;
    for (const r of this.pedestals) {
      if (r?.effect?.[key]) sum += r.effect[key];
      if (r?.curseEffect?.[key]) sum += r.curseEffect[key];
    }
    return sum;
  }

  hasMountedPassive(name) {
    return this.pedestals.some(
      (r) => r?.effect?.passive === name || r?.effect?.[name] === true,
    );
  }

  getUnidentifiedSellValue(relic) {
    return Math.max(10, Math.round((relic?.value || 25) * 0.4));
  }

  sellUnidentifiedRelic(uid, economy) {
    const idx = this.unknownChest.findIndex((r) => r.uid === uid);
    if (idx === -1) return { ok: false, gold: 0, relic: null };
    const [relic] = this.unknownChest.splice(idx, 1);
    const gold = this.getUnidentifiedSellValue(relic);
    economy.earn(gold);
    return { ok: true, gold, relic };
  }

  sellAllUnidentified(economy) {
    if (this.unknownChest.length === 0) return { count: 0, gold: 0 };
    let total = 0;
    const count = this.unknownChest.length;
    for (const relic of this.unknownChest) {
      total += this.getUnidentifiedSellValue(relic);
    }
    this.unknownChest = [];
    economy.earn(total);
    return { count, gold: total };
  }

  getNextPedestalCost() {
    const base = 100 + Math.max(0, this.maxPedestals - 2) * 75;
    const discount = Math.min(0.5, this.getMountedEffectSum("pedestalDiscountPct"));
    return Math.max(25, Math.round(base * (1 - discount)));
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
    if (!isPassiveRarity(relic.rarity)) return false;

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

  hasWeapon(weaponId) {
    if (weaponId === "shotgun") return true;
    if (weaponId === "pistol" || weaponId === "scepter") {
      return (this.ownedUpgrades[weaponId] || 0) >= 1;
    }
    return false;
  }

  getOwnedWeapons() {
    return ["shotgun", "pistol", "scepter"].filter((id) => this.hasWeapon(id));
  }

  // Surface-only: the selected weapon becomes the main weapon for the
  // next dive. Unowned weapons can't be selected (they stay locked in
  // the shop / chest until purchased).
  selectMainWeapon(weaponId) {
    if (!this.hasWeapon(weaponId)) return false;
    this.selectedWeapon = weaponId;
    return true;
  }

  buyUpgrade(upgradeId, economy) {
    const nextTier = this.getNextUpgradeTier(upgradeId);
    if (!nextTier) return { ok: false, reason: "maxed" };
    if (!economy.spend(nextTier.cost)) return { ok: false, reason: "gold" };
    this.ownedUpgrades[upgradeId] = nextTier.tier;
    // Buying a weapon's tier 1 unlock makes it take over as main weapon;
    // later tiers are enhancements only and never change the selection.
    if (nextTier.tier === 1 && this.hasWeapon(upgradeId)) {
      this.selectedWeapon = upgradeId;
    }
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

  getActiveCurseIds() {
    const ids = new Set();
    for (const r of this.satchel) {
      if (r?.cursed && r.curseId) ids.add(r.curseId);
    }
    for (const r of this.pedestals) {
      if (r?.cursed && r.curseId) ids.add(r.curseId);
    }
    return ids;
  }

  crackRandomSatchelRelic(rng = Math.random) {
    const conds = this.relicsData.conditions || [];
    const candidates = this.satchel.filter((r) => {
      const idx = conds.findIndex((c) => c.id === r.conditionId);
      return idx > 0;
    });
    if (candidates.length === 0) return null;
    const target = candidates[Math.floor(rng() * candidates.length)];
    const oldIdx = conds.findIndex((c) => c.id === target.conditionId);
    const oldLabel = target.conditionLabel;
    const newCond = conds[oldIdx - 1];
    target.conditionId = newCond.id;
    target.conditionLabel = newCond.label;
    const baseGold = this.getRelicDef(target.defId)?.baseGold ?? target.value;
    target.value = Math.max(5, Math.round(baseGold * newCond.mult));
    return { relic: target, oldLabel, newLabel: newCond.label };
  }

  removeHighestValueSatchelRelic() {
    if (this.satchel.length === 0) return null;
    let bestIdx = 0;
    for (let i = 1; i < this.satchel.length; i++) {
      if ((this.satchel[i].value || 0) > (this.satchel[bestIdx].value || 0)) {
        bestIdx = i;
      }
    }
    const [removed] = this.satchel.splice(bestIdx, 1);
    return removed || null;
  }

  getKineticGearList() {
    return this.gearData.kineticGear || [];
  }

  getKineticGearDef(id) {
    return this.getKineticGearList().find((g) => g.id === id) || null;
  }

  getKineticGearCost(def) {
    const mult = Math.max(0.5, 1 - this.getMountedEffectSum("marketDiscountPct"));
    return Math.max(10, Math.round((def?.cost || 0) * mult));
  }

  refreshShopStock(rng = Math.random) {
    const remaining = this.getKineticGearList().filter(
      (g) => !this.ownedGear.has(g.id),
    );
    const selected = [];
    const extraSlots = this.getMountedEffectSum("extraMarketSlots");
    const targetCount = Math.min(SHOP_STOCK_SIZE + extraSlots, remaining.length);

    while (selected.length < targetCount && remaining.length > 0) {
      const availableTiers = [];
      for (const g of remaining) {
        if (!availableTiers.includes(g.tier)) availableTiers.push(g.tier);
      }
      const totalWeight = availableTiers.reduce(
        (sum, t) => sum + (SHOP_RARITY_WEIGHTS[t] || 1),
        0,
      );
      let roll = rng() * totalWeight;
      let chosenTier = availableTiers[0];
      for (const t of availableTiers) {
        roll -= SHOP_RARITY_WEIGHTS[t] || 1;
        if (roll <= 0) {
          chosenTier = t;
          break;
        }
      }
      const tierCandidates = remaining.filter((g) => g.tier === chosenTier);
      const picked =
        tierCandidates[Math.floor(rng() * tierCandidates.length)] || remaining[0];
      selected.push(picked);
      const idx = remaining.indexOf(picked);
      if (idx !== -1) remaining.splice(idx, 1);
    }

    selected.sort(
      (a, b) =>
        (GEAR_TIER_ORDER[a.tier] ?? 9) - (GEAR_TIER_ORDER[b.tier] ?? 9) ||
        a.cost - b.cost,
    );
    this.shopStock = selected.map((g) => g.id);
    this.shopRunsUntilRefresh =
      SHOP_MIN_REFRESH_RUNS +
      Math.floor(
        rng() * (SHOP_MAX_REFRESH_RUNS - SHOP_MIN_REFRESH_RUNS + 1),
      );
    return {
      stock: [...this.shopStock],
      runsUntilRefresh: this.shopRunsUntilRefresh,
    };
  }

  getShopStockDefs() {
    return this.shopStock
      .map((id) => this.getKineticGearDef(id))
      .filter(Boolean);
  }

  recordRunCompleted(rng = Math.random) {
    this.runsCompleted += 1;
    const refreshEvery = this.hasMountedPassive("refreshEveryRun");
    this.shopRunsUntilRefresh = refreshEvery ? 0 : Math.max(0, this.shopRunsUntilRefresh - 1);
    if (this.shopRunsUntilRefresh <= 0) {
      this.refreshShopStock(rng);
      this.shopJustRefreshed = true;
      return {
        refreshed: true,
        runsUntilRefresh: this.shopRunsUntilRefresh,
        stock: [...this.shopStock],
      };
    }
    return {
      refreshed: false,
      runsUntilRefresh: this.shopRunsUntilRefresh,
      stock: [...this.shopStock],
    };
  }

  buyKineticGear(id, economy) {
    const def = this.getKineticGearDef(id);
    if (!def) return { ok: false, reason: "invalid" };
    if (this.ownedGear.has(id)) return { ok: false, reason: "owned", def };
    if (!this.shopStock.includes(id)) {
      return { ok: false, reason: "not_in_stock", def };
    }
    const price = this.getKineticGearCost(def);
    if (!economy.spend(price)) return { ok: false, reason: "gold", def, cost: price };
    const replacedId =
      this.equippedGear[def.slot] && this.equippedGear[def.slot] !== id
        ? this.equippedGear[def.slot]
        : null;
    this.ownedGear.add(id);
    this.equippedGear[def.slot] = def.id;
    return { ok: true, def, cost: price, replacedId };
  }

  equipKineticGear(slot, id) {
    if (!Object.prototype.hasOwnProperty.call(this.equippedGear, slot)) {
      return false;
    }
    if (id === null) {
      this.equippedGear[slot] = null;
      return true;
    }
    const def = this.getKineticGearDef(id);
    if (!def || def.slot !== slot || !this.ownedGear.has(id)) return false;
    this.equippedGear[slot] = id;
    return true;
  }

  getKineticGearSellValue(def) {
    return Math.max(5, Math.round((def?.cost || 0) * GEAR_SELL_RATIO));
  }

  // Selling any owned gear (equipped or not) — equipped pieces are
  // automatically unequipped first.
  sellKineticGear(id, economy) {
    if (!this.ownedGear.has(id)) return { ok: false, gold: 0, def: null };
    const def = this.getKineticGearDef(id);
    this.ownedGear.delete(id);
    for (const slot of Object.keys(this.equippedGear)) {
      if (this.equippedGear[slot] === id) this.equippedGear[slot] = null;
    }
    this.wares.delete(id);
    const gold = this.getKineticGearSellValue(def);
    economy.earn(gold);
    return { ok: true, gold, def };
  }

  toggleWare(id) {
    if (!this.ownedGear.has(id)) return false;
    if (this.wares.has(id)) this.wares.delete(id);
    else this.wares.add(id);
    return this.wares.has(id);
  }

  getWaresGearDefs() {
    return [...this.wares]
      .map((id) => this.getKineticGearDef(id))
      .filter((g) => g && this.ownedGear.has(g.id));
  }

  getWaresTotal() {
    return this.getWaresGearDefs().reduce(
      (sum, g) => sum + this.getKineticGearSellValue(g),
      0,
    );
  }

  sellAllWares(economy) {
    const defs = this.getWaresGearDefs();
    if (defs.length === 0) return { count: 0, gold: 0 };
    let gold = 0;
    for (const def of defs) {
      const res = this.sellKineticGear(def.id, economy);
      if (res.ok) gold += res.gold;
    }
    this.wares.clear();
    return { count: defs.length, gold };
  }
}

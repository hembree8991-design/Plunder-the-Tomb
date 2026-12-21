import relicsBatch1 from "../data/relics_batch1.json";
import enchantingData from "../data/enchanting.json";
import { IMPLEMENTED_EFFECT_KEYS } from "./PlayerStats.js";

const DEFAULT_PASSIVE_RELIC_CHANCE = 1 / 7;
const RARITY_RANK = { common: 0, gilded: 1, royal: 2, mythic: 3, cursed: 4 };
const NEXT_RARITY = { common: "gilded", gilded: "royal", royal: "mythic" };

export const KILL_RARITY_PER_KILL = 0.03;
export const KILL_RARITY_MAX = 0.60;

export const SHOP_RELIC_MARKUP = 1.5; // Antiquities Buyer sells relics at 1.5x base value

export const STAFF_DEFS = [
  { id: "cleaner", stationId: "cleaning_station", label: "Cleaner", cost: 100, speedMult: 3.5 },
  { id: "identifier", stationId: "identifier", label: "Identifier", cost: 150, speedMult: 3.5 },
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
    this.revealedVault = [];
    this.staff = {
      cleaner: false,
      identifier: false,
    };

    // ==================== Enchanter (socketed enchantments) ====================
    // Empowerment: repeatable per-item stat purchases ({ itemId: buys }).
    // Slots: purchased enchantment-slot counts per item ({ itemId: n }).
    // Sockets: identified relics installed per item ({ itemId: [relic, ...] }).
    this.enchantData = enchantingData;
    this.enchantEmpowers = {};
    this.enchantSlots = {};
    this.enchantSockets = {};

    this.consumables = {
      flare: gearData.consumables.flare.start,
      grapple: gearData.consumables.grapple.start,
    };
    this.ownedUpgrades = {};
    // Main weapon carried into dives. Shotgun is owned from the start;
    // pistol/scepter must be bought (tier 1 of their core upgrade) first,
    // after which they sit in the chest until selected on the surface.
    this.selectedWeapon = "shotgun";
    this.unlockedStations = new Set(["cleaning_station"]);
    this.unlockedLevel = 1;
    this.selectedLevel = 1;
    this._nextUid = 1;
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

  /** Full catalog the Antiquities Buyer has on hand (Forbidden relics are not for sale). */
  getShopRelicDefs() {
    return this.relicsData.relics.filter((r) => r.rarity !== "cursed");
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

  createRelicInstance(relicDef, levelDef, rng = Math.random) {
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
      cleanProgress: 0,
      state: "dirty", // dirty -> unknown -> revealed
      conditionId: condition.id,
      conditionLabel: condition.label,
      value,
      category: relicDef.category,
      group: relicDef.group || null,
      boostLabel: relicDef.boostLabel,
      boundItem: relicDef.boundItem || "universal",
      effect: relicDef.effect || null,
      curseEffect: relicDef.curseEffect || null,
      builtInCurse: Boolean(relicDef.builtInCurse),
      setTag: relicDef.setTag,
      cursed: Boolean(relicDef.builtInCurse),
      curseId: relicDef.builtInCurse ? relicDef.id : null,
      curseName: relicDef.builtInCurse ? relicDef.curseName : null,
      curseSeverity: relicDef.builtInCurse ? "Forbidden" : null,
      curseDescription: relicDef.builtInCurse ? relicDef.curseDescription : null,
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

    // Force the Forbidden pool directly when rolling a Cursed plinth
    // (in-dive Three-Plinth Gauntlet gamble).
    if (forceCursed) {
      const forbiddenPool = this.relicsData.relics.filter((r) => r.rarity === "cursed");
      if (forbiddenPool.length > 0) {
        const def = forbiddenPool[Math.floor(rng() * forbiddenPool.length)];
        return this.createRelicInstance(def, levelDef, rng);
      }
    }

    let pool = this.relicsData.relics.filter(
      (r) => r.level <= levelDef.index && r.rarity !== "cursed",
    );
    if (pool.length === 0) {
      pool = this.relicsData.relics.filter((r) => r.level === 1 && r.rarity !== "cursed");
    }
    const passivePool = pool.filter((r) => r.rarity !== "common");
    const commonPool = pool.filter((r) => r.rarity === "common");

    const minRank =
      minRarity && RARITY_RANK[minRarity] !== undefined
        ? RARITY_RANK[minRarity]
        : null;

    let chosenPool = commonPool.length > 0 ? commonPool : pool;

    if (minRank !== null && minRank >= RARITY_RANK.royal && passivePool.length > 0) {
      const targetRarity =
        minRarity === "mythic"
          ? "mythic"
          : rng() < 0.45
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
        minRarity === "gilded" ||
        (passivePool.length > 0 && rng() < gildedChance);

      if (pickPassive && passivePool.length > 0) {
        const tierRoll = rng();
        const mythicCutoff = 0.08;
        const targetRarity =
          tierRoll < mythicCutoff ? "mythic" : tierRoll < mythicCutoff + 0.27 ? "royal" : "gilded";
        const tierPool = this.relicsData.relics.filter((r) => r.rarity === targetRarity);
        chosenPool = tierPool.length > 0 ? tierPool : passivePool;
      }
    }

    const def = chosenPool[Math.floor(rng() * chosenPool.length)];
    return this.createRelicInstance(def, levelDef, rng);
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

    const weights = { common: 44, gilded: 30, royal: 17, mythic: 9 };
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

    const tiers = ["common", "gilded", "royal", "mythic"];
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

  getActiveIdentifyCount() {
    return this.identifyBatch.length + (this.identifyJob ? 1 : 0);
  }

  getTotalIdentifyCount() {
    return this.unknownChest.length + this.getActiveIdentifyCount();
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
        progress: 0,
      };
    }

    this.identifyJob.elapsedSeconds += deltaSec * Math.max(0.1, speedMult);
    const total = Math.max(0.1, this.identifyJob.totalSeconds);
    const progress = Math.min(1, this.identifyJob.elapsedSeconds / total);

    if (this.identifyJob.elapsedSeconds >= total) {
      const relic = this.identifyJob.item;
      relic.state = "revealed";
      this.revealedVault.push(relic);
      this.identifyJob = null;
      this._pullNextIdentifyJob();
      return {
        active: Boolean(this.identifyJob),
        completed: true,
        relic,
        progress: 1,
      };
    }

    return {
      active: true,
      completed: false,
      relic: this.identifyJob.item,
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
    if (!economy.spend(def.cost)) return { ok: false, reason: "gold", def };
    this.staff[staffId] = true;
    return { ok: true, def, cost: def.cost };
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

  removeRevealed(uid) {
    const idx = this.revealedVault.findIndex((r) => r.uid === uid);
    if (idx === -1) return null;
    const [removed] = this.revealedVault.splice(idx, 1);
    return removed;
  }

  // A relic is "gold only" (treasure) when it has no effect payload or none
  // of its effect keys are wired into gameplay yet. The Antiquities Buyer
  // bulk-sells treasure in one click; relics with real effects are sold
  // individually. As combat hooks get implemented (IMPLEMENTED_EFFECT_KEYS),
  // those relics automatically leave the treasure group.
  isGoldOnlyRelic(relic) {
    const effect = relic?.effect;
    if (!effect || typeof effect !== "object") return true;
    return !Object.keys(effect).some((key) => IMPLEMENTED_EFFECT_KEYS.has(key));
  }

  getOwnedUpgradeTierCount() {
    let sum = 0;
    for (const val of Object.values(this.ownedUpgrades)) {
      sum += val || 0;
    }
    return sum;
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

  // ==================== Enchanter ====================
  // Empowerment tracks: repeatable stat purchases with climbing cost.
  // Slot tracks: buy extra enchantment slots (1 by default, hard cap).
  // Sockets: identified vault relics installed as enchantments (fit-checked
  // against the item's `fits` list; `universal` relics fit everything).

  getEnchantItemDef(itemId) {
    return this.enchantData?.items?.find((it) => it.id === itemId) || null;
  }

  getEnchantItems() {
    return this.enchantData?.items || [];
  }

  getEmpowerBuys(itemId) {
    return this.enchantEmpowers[itemId] || 0;
  }

  getEmpowerCost(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return Infinity;
    const buys = this.getEmpowerBuys(itemId);
    return Math.round(def.baseCost * Math.pow(def.costMult, buys));
  }

  isEmpowerMaxed(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return true;
    return this.getEmpowerBuys(itemId) >= (def.maxBuys ?? Infinity);
  }

  // Gear items need their Outfitter tier 1 first; flare/grapple are always available.
  canEmpower(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return false;
    if (itemId === "flare" || itemId === "grapple") return true;
    return (this.ownedUpgrades[itemId] || 0) >= 1;
  }

  buyEmpower(itemId, economy) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return { ok: false, reason: "invalid" };
    if (!this.canEmpower(itemId)) return { ok: false, reason: "locked" };
    if (this.isEmpowerMaxed(itemId)) return { ok: false, reason: "maxed" };
    const cost = this.getEmpowerCost(itemId);
    if (!economy.spend(cost)) return { ok: false, reason: "gold", cost };
    this.enchantEmpowers[itemId] = this.getEmpowerBuys(itemId) + 1;
    return { ok: true, cost, count: this.enchantEmpowers[itemId], def };
  }

  getSlotCount(itemId) {
    const def = this.getEnchantItemDef(itemId);
    const base = def?.slots?.startSlots ?? this.enchantData?.slots?.startSlots ?? 1;
    return this.enchantSlots[itemId] || base;
  }

  getSlotBuys(itemId) {
    const def = this.getEnchantItemDef(itemId);
    const base = def?.slots?.startSlots ?? this.enchantData?.slots?.startSlots ?? 1;
    return Math.max(0, this.getSlotCount(itemId) - base);
  }

  getMaxSlots(itemId) {
    const def = this.getEnchantItemDef(itemId);
    return def?.slots?.maxSlots ?? this.enchantData?.slots?.maxSlots ?? 3;
  }

  isSlotMaxed(itemId) {
    return this.getSlotCount(itemId) >= this.getMaxSlots(itemId);
  }

  getSlotCost(itemId) {
    const cfg = this.enchantData?.slots || {};
    const base = cfg.baseCost ?? 250;
    const mult = cfg.costMult ?? 2.5;
    return Math.round(base * Math.pow(mult, this.getSlotBuys(itemId)));
  }

  buyEnchantSlot(itemId, economy) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return { ok: false, reason: "invalid" };
    if (!this.canEmpower(itemId)) return { ok: false, reason: "locked" };
    // Extra slots only unlock once the item's empowerment track is maxed.
    if (!this.isEmpowerMaxed(itemId)) return { ok: false, reason: "empower_first" };
    if (this.isSlotMaxed(itemId)) return { ok: false, reason: "maxed" };
    const cost = this.getSlotCost(itemId);
    if (!economy.spend(cost)) return { ok: false, reason: "gold", cost };
    this.enchantSlots[itemId] = this.getSlotCount(itemId) + 1;
    return { ok: true, cost, count: this.enchantSlots[itemId] };
  }

  isRelicSocketed(uid) {
    return Object.values(this.enchantSockets).some((list) =>
      list?.some((r) => r?.uid === uid),
    );
  }

  // A relic can socket into an item when the item's `fits` list contains the
  // relic's boundItem, or the relic is universal.
  relicFitsItem(relic, itemDef) {
    if (!relic || !itemDef) return false;
    const bound = relic.boundItem || "universal";
    if (bound === "universal") return true;
    return (itemDef.fits || []).includes(bound);
  }

  socketEnchantment(itemId, uid) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return { ok: false, reason: "invalid" };
    const sockets = this.enchantSockets[itemId] || (this.enchantSockets[itemId] = []);
    if (sockets.length >= this.getSlotCount(itemId)) {
      return { ok: false, reason: "full" };
    }
    const idx = this.revealedVault.findIndex((r) => r.uid === uid);
    if (idx === -1) return { ok: false, reason: "missing" };
    const relic = this.revealedVault[idx];
    if (!this.relicFitsItem(relic, def)) return { ok: false, reason: "fit" };
    this.revealedVault.splice(idx, 1);
    sockets.push(relic);
    return { ok: true, relic };
  }

  unsocketEnchantment(itemId, slotIndex) {
    const sockets = this.enchantSockets[itemId];
    if (!sockets || slotIndex < 0 || slotIndex >= sockets.length) {
      return { ok: false, reason: "missing" };
    }
    const [relic] = sockets.splice(slotIndex, 1);
    if (relic) this.revealedVault.push(relic);
    return { ok: true, relic };
  }

  getSocketedRelics(itemId = null) {
    if (itemId) return this.enchantSockets[itemId] || [];
    return Object.values(this.enchantSockets).flat();
  }

  getSocketedCount() {
    return Object.values(this.enchantSockets).reduce(
      (sum, list) => sum + (list?.length || 0),
      0,
    );
  }

  getEnchantTotalBuys() {
    return Object.values(this.enchantEmpowers).reduce(
      (sum, n) => sum + (n || 0),
      0,
    );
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

}

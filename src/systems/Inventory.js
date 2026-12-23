import relicsBatch1 from "../data/relics_batch1.json" with { type: "json" };
import relicsBatch2 from "../data/relics_batch2.json" with { type: "json" };
import relicsTreasure from "../data/relics_treasure.json" with { type: "json" };
import { IMPLEMENTED_EFFECT_KEYS } from "./PlayerStats.js";

const DEFAULT_PASSIVE_RELIC_CHANCE = 1 / 7;
const RARITY_RANK = { common: 0, gilded: 1, royal: 2, mythic: 3, cursed: 4 };

// ==================== Treasure (Jewelry) Drops ====================
// Flat probability applied to EVERY relic drop roll at every stage: floor
// pickups, elite bonuses, event rooms and hard events all draw jewelry-vs-
// effect first. When treasure wins, the item is a piece of jewelry from
// relics_treasure.json — no effect, never socketable, sells for gold. The
// cursed plinth (forceCursed) never rolls treasure. The one exception to
// "everything drops dirty" is the speed-bracket extraction bonus, which
// still arrives clean & revealed.
export const TREASURE_DROP_CHANCE = 0.4;

// ==================== Stage-Gated Rarity Profiles ====================
// Every normal relic drop scales with the delve stage: Stage 1 is almost
// all Common with only a sliver of Gilded, Stages 1-2 can never roll
// Mythic, and Stage 3 unlocks the first Mythic chance. Weights are
// percentages.
//   event       — event-room rolls (Fight Room, Tide escape, Gauntlet
//                 survival, Puzzle & Locked Tomb via rollHardEventLoot)
//   eliteChance — chance an elite kill bonus is non-common; the tier split
//                 is derived from `event`'s non-common weights
//   swift       — fastest speed-bracket extraction bonus (min Gilded,
//                 deliberately exempt from the stage Mythic ceiling —
//                 speed is the reward; tiny Mythic % in Stage 1, scaling)
export const STAGE_DROP_PROFILES = {
  1: {
    event: { common: 88, gilded: 12, royal: 0, mythic: 0 },
    eliteChance: 0.25,
    swift: { gilded: 84, royal: 13, mythic: 3 },
  },
  2: {
    event: { common: 72, gilded: 22, royal: 6, mythic: 0 },
    eliteChance: 0.32,
    swift: { gilded: 74, royal: 19, mythic: 7 },
  },
  3: {
    event: { common: 58, gilded: 27, royal: 12, mythic: 3 },
    eliteChance: 0.40,
    swift: { gilded: 63, royal: 25, mythic: 12 },
  },
  4: {
    event: { common: 45, gilded: 30, royal: 17, mythic: 8 },
    eliteChance: 0.48,
    swift: { gilded: 52, royal: 31, mythic: 17 },
  },
  5: {
    event: { common: 34, gilded: 32, royal: 22, mythic: 12 },
    eliteChance: 0.55,
    swift: { gilded: 42, royal: 36, mythic: 22 },
  },
};

// First delve stage where Mythic relics can drop from normal rolls.
export const MYTHIC_UNLOCK_STAGE = 3;

// Speed-bracket thresholds (seconds on the dive timer) used when a level
// doesn't define its own `speedBrackets` in levels.json.
export const SPEED_BRACKET_DEFAULTS = { swiftUnder: 120, fastUnder: 180 };

export function getStageDropProfile(levelIndex = 1) {
  return STAGE_DROP_PROFILES[levelIndex] || STAGE_DROP_PROFILES[1];
}

// Hard events (Puzzle obelisks & Locked Tomb trials) always beat the Common
// floor, but the floor itself scales: Gilded in Stages 1-2, Royal from 3.
export function getHardEventMinRarity(levelIndex = 1) {
  return levelIndex >= MYTHIC_UNLOCK_STAGE ? "royal" : "gilded";
}

// Derive the non-common tier split (gilded/royal/mythic) from a stage's
// event weights — used by generic loot spawns & elite bonuses.
function spawnTierWeights(profile) {
  const { gilded, royal, mythic } = profile.event;
  if (gilded + royal + mythic <= 0) return { gilded: 1, royal: 0, mythic: 0 };
  return { gilded, royal, mythic };
}

function pickWeightedTier(weights, rng) {
  const total = Object.values(weights).reduce((sum, w) => sum + w, 0);
  let roll = rng() * total;
  for (const [tier, w] of Object.entries(weights)) {
    roll -= w;
    if (roll <= 0) return tier;
  }
  return Object.keys(weights).at(-1);
}

export const SHOP_RELIC_MARKUP = 1.5; // Antiquities Buyer sells relics at 1.5x base value

// Per-slot rarity roll chances for the dealer's shelf (see rollShopStock).
// Every gear piece gets a slot; Common always arrives, higher tiers are luck.
export const SHOP_STOCK_FILL_CHANCE = { gilded: 0.55, royal: 0.25, mythic: 0.08 };

// The dealer always shelves one relic per gear piece, in this order:
// one Shotgun relic, one Pistol relic, one Boots relic, etc.
export const SHOP_GEAR_TYPES = [
  "shotgun",
  "pistol",
  "scepter",
  "pickaxe",
  "boots",
  "vest",
  "flare",
  "grapple",
];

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
    // Treasure roster lives OUTSIDE relicsData.relics: the shop shelf,
    // compendium and effect wiring never see it; only drop rolls and the
    // Sell All Treasure group do (see getTreasurePool).
    this.treasureData = relicsTreasure;

    // relics_batch1.json + relics_batch2.json are the ONLY relic rosters in
    // the game — the legacy 75-relic relics.json was deleted (2026-12-21).
    // Every relic source (drops, shop stock, compendium, speed-bracket
    // bonuses) rolls the merged 96 sheet-art defs (52 Batch-1 + 44 Batch-2),
    // and the batch-1 file still carries the shared `conditions` /
    // `cleanDurations` tables the dirty->clean->identify flow reads.
    // Force the merged roster here so no caller can re-inject legacy data.
    const batch2Relics = relicsBatch2?.relics || [];
    if (this.batch1Data?.relics?.length) {
      this.relicsData = batch2Relics.length
        ? { ...this.batch1Data, relics: [...this.batch1Data.relics, ...batch2Relics] }
        : this.batch1Data;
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
    // Antiquities Buyer's shelf — one relic per gear piece, restocked after
    // each dive (Game.js calls restockShop()); see rollShopStock for the odds.
    this.shopStock = [];
    this.restockShop();
    this.staff = {
      cleaner: false,
      identifier: false,
    };

    // ==================== Outfitter (gear levels & slots) / Enchanter (sockets) ====================
    // Every upgrade item in gear.json has a 4-level track (ownedUpgrades[id]
    // holds the current level 1-4). Once an item is Lv 4, socket-capable items
    // (anything with a `fits` list) can buy extra enchantment slots forever at
    // a steeply climbing price — the post-game gold sink.
    // Slots:  enchantment-slot counts per item ({ itemId: n }); starts at 1.
    // Sockets: identified relics installed per item ({ itemId: [relic, ...] }).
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
    // Compendium discovery tracking (session-only, like the rest of the
    // expedition state): enemy kinds spotted on floor generation, and relic
    // defs actually collected or bought. Undiscovered entries render as "???"
    // in the Compendium.
    this.discoveredEnemies = new Set();
    this.discoveredRelics = new Set();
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
    return (
      this.relicsData.relics.find((r) => r.id === defId) ||
      this.getTreasurePool().find((r) => r.id === defId) ||
      null
    );
  }

  /** Pure-jewelry roster (relics_treasure.json) — never socketable, gold only. */
  getTreasurePool() {
    return this.treasureData?.relics || [];
  }

  // Roll one treasure def for a drop. Respects the stage level gate and (for
  // hard-event / floor-guaranteed rolls) the minimum rarity; falls back to
  // the base jewelry set when the tier has nothing in that bracket.
  _rollTreasureDrop(levelDef, { minRarity = null, rng = Math.random } = {}) {
    const all = this.getTreasurePool();
    if (!all.length) return null;
    let pool = all.filter((r) => r.level <= (levelDef?.index ?? 1));
    if (pool.length === 0) pool = all.filter((r) => r.level === 1);
    if (minRarity && RARITY_RANK[minRarity] !== undefined) {
      const minRank = RARITY_RANK[minRarity];
      const higher = pool.filter((r) => (RARITY_RANK[r.rarity] ?? 0) >= minRank);
      if (higher.length > 0) pool = higher;
    }
    return pool[Math.floor(rng() * pool.length)] || null;
  }

  // ==================== Antiquities Buyer — Relic Shop ====================

  /** Full catalog the Antiquities Buyer has on hand (Forbidden relics are not
   *  for sale; treasure/jewelry is sell-only and never stocked). */
  getShopRelicDefs() {
    return this.relicsData.relics.filter((r) => r.rarity !== "cursed" && !r.treasure);
  }

  // ==================== Antiquities Buyer — Limited Stock ====================
  // The dealer shelves one relic per gear piece — always a Shotgun relic, a
  // Pistol relic, a Boots relic, etc. (SHOP_GEAR_TYPES, 8 slots). Each slot
  // rolls its rarity (Common always arrives; Gilded / Royal / Mythic are luck
  // rolls), then picks a relic bound to that gear piece. If the rolled rarity
  // has no relic for that piece, the slot falls through to the next tier down
  // so the shelf always has something worth buying. Cursed relics never stock;
  // universal relics stay tomb-only loot. Weights are fill chances (0-1).
  rollShopStock(rng = Math.random) {
    const tiers = [
      { rarity: "mythic", fill: SHOP_STOCK_FILL_CHANCE.mythic },
      { rarity: "royal", fill: SHOP_STOCK_FILL_CHANCE.royal },
      { rarity: "gilded", fill: SHOP_STOCK_FILL_CHANCE.gilded },
      { rarity: "common", fill: 1 },
    ];
    const byGear = new Map();
    for (const r of this.relicsData.relics) {
      // Cursed relics and treasure/jewelry never stock the shelf — the
      // Antiquities Buyer sells effect relics only.
      if (r.rarity === "cursed" || r.treasure) continue;
      const gear = r.boundItem || "universal";
      if (!byGear.has(gear)) byGear.set(gear, []);
      byGear.get(gear).push(r);
    }
    const stock = [];
    const usedIds = new Set();
    for (const gear of SHOP_GEAR_TYPES) {
      const pool = byGear.get(gear) || [];
      if (!pool.length) continue;
      let def = null;
      for (const tier of tiers) {
        if (rng() >= tier.fill) continue;
        const matches = pool.filter((r) => r.rarity === tier.rarity && !usedIds.has(r.id));
        if (!matches.length) continue;
        def = matches[Math.floor(rng() * matches.length)];
        break;
      }
      if (!def) continue;
      usedIds.add(def.id);
      stock.push(def);
    }
    return stock;
  }

  /** Fresh delivery for the Antiquities Buyer — called after every dive. */
  restockShop() {
    this.shopStock = this.rollShopStock();
  }

  getShopRelicCost(def, discount = 0) {
    // Batch-2: Broker's Slide bargain (haggle progress) and Merchant's Boots
    // price improvement arrive here as one discount ratio, computed in
    // Modals.js from the mounted relics. Clamped at 50% so no stack can
    // drive relic prices below half the Antiquities markup.
    const mult = Math.max(0.5, 1 - Math.max(0, discount || 0));
    return Math.max(5, Math.round(def.baseGold * SHOP_RELIC_MARKUP * mult));
  }

  /** Buy a relic from the Antiquities Buyer — must be on the current shelf,
   *  and it leaves the shelf once sold. Arrives revealed, vault-ready. */
  buyShopRelic(defId, economy, discount = 0) {
    const stockIdx = this.shopStock.findIndex((r) => r.id === defId);
    if (stockIdx === -1) return { ok: false };
    const def = this.shopStock[stockIdx];
    const cost = this.getShopRelicCost(def, discount);
    if (!economy.spend(cost)) return { ok: false, reason: "gold" };
    this.shopStock.splice(stockIdx, 1);
    this.discoveredRelics.add(def.id);
    const relic = this.createBatch1Instance(def, null);
    // Batch-2: Alchemist's Finial only boosts relics that went through the
    // cleaning station — shop-bought relics skip it, so they're flagged.
    relic.shopBought = true;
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
      treasure: Boolean(relicDef.treasure),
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

    // Jewelry-vs-effect draw (flat TREASURE_DROP_CHANCE). Cursed plinths
    // never roll treasure — forceCursed returns above.
    if (rng() < TREASURE_DROP_CHANCE) {
      const tDef = this._rollTreasureDrop(levelDef, { minRarity, rng });
      if (tDef) return this.createRelicInstance(tDef, levelDef, rng);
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

    const stageProfile = getStageDropProfile(levelDef?.index ?? 1);
    const mythicUnlocked = (levelDef?.index ?? 1) >= MYTHIC_UNLOCK_STAGE;

    if (minRank !== null && minRank >= RARITY_RANK.royal && passivePool.length > 0) {
      // Deep-plinth gamble (Rising-Tide vaults): Royal-or-better — but the
      // stage Mythic ceiling still applies, so pre-Stage-3 plinths top out
      // at Royal until Mythic unlocks.
      let targetRarity;
      if (!mythicUnlocked) {
        targetRarity = "royal";
      } else if (minRarity === "mythic") {
        targetRarity = "mythic";
      } else {
        targetRarity = rng() < 0.45 ? "royal" : "mythic";
      }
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
        // Stage-gated tier split: Mythic weight is 0 in Stages 1-2.
        const targetRarity = pickWeightedTier(spawnTierWeights(stageProfile), rng);
        const tierPool = this.relicsData.relics.filter((r) => r.rarity === targetRarity);
        chosenPool = tierPool.length > 0 ? tierPool : passivePool;
      }
    }

    const def = chosenPool[Math.floor(rng() * chosenPool.length)];
    return this.createRelicInstance(def, levelDef, rng);
  }

  // ==================== Clean Event-Drop Relics (Batch 1 + Batch 2) ====================

  /**
   * The pool event-room rewards, hard-event loot, and speed-bracket bonuses
   * draw from: the FULL merged sheet-art roster (Batch 1 + Batch 2, 96 defs).
   * Historically named `getBatch1Pool` and Batch-1-only — Batch-2 relics were
   * unrollable from every event path until this was merged (fixed 2026-12-22).
   * Treasure defs live in a separate roster and are NOT in this pool.
   */
  getEventRelicPool() {
    return this.relicsData.relics;
  }

  /**
   * Clean, fully-revealed instance creator. Since the treasure-rework
   * (2026-12-22) event drops fall DIRTY like every other drop; the only
   * in-dive source that produces revealed instances is the speed-bracket
   * extraction bonus. `createBatch1Instance` (historical name — it means
   * "clean revealed instance") now serves that bonus plus shop-bought
   * relics. The `source: "batch1"` marker routes extraction banking and
   * keepBestOnDeath through the revealed-vault path.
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
      treasure: Boolean(relicDef.treasure),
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
    { minRarity = null, rng = Math.random, clean = false } = {},
  ) {
    const levelDef = this.getLevelDef(levelId);
    const all = this.getEventRelicPool();
    if (all.length === 0) return this.rollRandomLoot(levelId, { rng });

    // Jewelry-vs-effect draw (flat TREASURE_DROP_CHANCE): when treasure
    // wins, an event room drops jewelry instead of an effect relic.
    if (rng() < TREASURE_DROP_CHANCE) {
      const tDef = this._rollTreasureDrop(levelDef, { minRarity, rng });
      if (tDef) {
        return clean
          ? this.createBatch1Instance(tDef, levelDef, rng)
          : this.createRelicInstance(tDef, levelDef, rng);
      }
    }

    // Stage-gated event-room weights (see STAGE_DROP_PROFILES): Stage 1 is
    // Common/Gilded only; Mythic first appears at Stage 3.
    const stageProfile = getStageDropProfile(levelDef?.index ?? 1);
    const weights = stageProfile.event;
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
    // Event drops fall DIRTY (cleanTime still applies); the speed-bracket
    // bonus passes `clean` to keep its clean-&-revealed contract.
    return clean
      ? this.createBatch1Instance(def, levelDef, rng)
      : this.createRelicInstance(def, levelDef, rng);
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
    // Collected it, catalogued it — the Compendium remembers.
    if (relic?.defId) this.discoveredRelics.add(relic.defId);
    return true;
  }

  dropFromSatchel(index) {
    if (index < 0 || index >= this.satchel.length) return null;
    const [removed] = this.satchel.splice(index, 1);
    return removed;
  }

  // ==================== Speed-Bracket Extraction Bonus ====================
  // Finishing a dive fast IS the extraction reward: the fastest bracket
  // ("swift") grants a bonus relic with a minimum of Gilded and an
  // explicitly scaled Mythic chance — deliberately exempt from the stage
  // Mythic ceiling (tiny in Stage 1, growing each stage). The "fast"
  // bracket gets one bonus relic at the normal stage event table.
  // Slower extractions get nothing.

  getSpeedBracket(levelId = "outer_sand", elapsedSec = 0) {
    const brackets = this.getLevelDef(levelId)?.speedBrackets || {};
    const swiftUnder = brackets.swiftUnder ?? SPEED_BRACKET_DEFAULTS.swiftUnder;
    const fastUnder = brackets.fastUnder ?? SPEED_BRACKET_DEFAULTS.fastUnder;
    if (elapsedSec <= swiftUnder) return "swift";
    if (elapsedSec <= fastUnder) return "fast";
    return null;
  }

  rollSpeedBracketBonus(
    levelId = "outer_sand",
    elapsedSec = 0,
    rng = Math.random,
  ) {
    const bracket = this.getSpeedBracket(levelId, elapsedSec);
    if (!bracket) return { bracket: null, relic: null, elapsedSec };

    const levelDef = this.getLevelDef(levelId);
    if (bracket === "fast") {
      return {
        bracket,
        relic: this.rollBatch1Loot(levelId, { rng, clean: true }),
        elapsedSec,
      };
    }

    // Swift: boosted tier table, min Gilded, ignores the stage Mythic ceiling.
    // The extraction bonus is the ONE clean-&-revealed drop source — jewelry
    // rolled here arrives pre-cleaned too.
    if (rng() < TREASURE_DROP_CHANCE) {
      const tDef = this._rollTreasureDrop(levelDef, {
        minRarity: "gilded",
        rng,
      });
      if (tDef) {
        return {
          bracket,
          relic: this.createBatch1Instance(tDef, levelDef, rng),
          elapsedSec,
        };
      }
    }
    const profile = getStageDropProfile(levelDef?.index ?? 1);
    const tier = pickWeightedTier(profile.swift, rng);
    const all = this.getEventRelicPool();
    const nonCursed = all.filter((r) => r.rarity !== "cursed");
    let tierPool = nonCursed.filter((r) => r.rarity === tier);
    if (tierPool.length === 0) {
      tierPool = nonCursed.filter(
        (r) => (RARITY_RANK[r.rarity] || 0) >= RARITY_RANK.gilded,
      );
    }
    const def =
      tierPool[Math.floor(rng() * tierPool.length)] || nonCursed[0] || null;
    if (!def) return { bracket, relic: null, elapsedSec };
    return {
      bracket,
      relic: this.createBatch1Instance(def, levelDef, rng),
      elapsedSec,
    };
  }

  // Hard-event reward (Puzzle obelisk / Locked Tomb trial): the stage-scaled
  // minimum rarity floor from getHardEventMinRarity.
  rollHardEventLoot(levelId = "outer_sand", rng = Math.random) {
    const levelDef = this.getLevelDef(levelId);
    return this.rollBatch1Loot(levelId, {
      minRarity: getHardEventMinRarity(levelDef?.index ?? 1),
      rng,
    });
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
      if (finishedItem.treasure) {
        // Jewelry auto-reveals the moment cleaning finishes — the
        // Identifier Desk is skipped entirely and it banks straight into
        // the revealed vault as sell-only treasure.
        finishedItem.state = "revealed";
        this.revealedVault.push(finishedItem);
        this.discoveredRelics.add(finishedItem.defId);
      } else {
        finishedItem.state = "unknown";
        this.cleanedReady.push(finishedItem);
      }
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
    // Treasure never reaches cleanedReady (advanceCleaningBatch banks it
    // straight into the revealed vault), but route defensively anyway.
    const treasure = collected.filter((r) => r.treasure);
    const unknown = collected.filter((r) => !r.treasure);
    for (const r of treasure) r.state = "revealed";
    this.revealedVault.push(...treasure);
    this.unknownChest.push(...unknown);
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

  // A relic is "gold only" (treasure) when it's jewelry from the treasure
  // roster (treasure flag) or when it has no effect payload / none of its
  // effect keys are wired into gameplay yet. The Antiquities Buyer
  // bulk-sells treasure in one click; relics with real effects are sold
  // individually. As combat hooks get implemented (IMPLEMENTED_EFFECT_KEYS),
  // those relics automatically leave the treasure group.
  isGoldOnlyRelic(relic) {
    if (relic?.treasure) return true;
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

  // ==================== Outfitter: Gear Levels, Slots & Sockets ====================
  // Every gear upgrade item has a 4-level track in gear.json. Level 1 is the
  // initial purchase; levels 2-4 are upgrades (tiers[].cost). Once an item
  // reaches its final level, socket-capable items (`fits` list present) sell
  // endless extra enchantment slots at the Outfitter — no cap, cost climbs
  // steeply per purchase (the post-game gold sink). Shell Loops has no `fits`
  // list: levels only, no sockets.
  // Sockets: identified vault relics installed at the Enchanter (fit-checked
  // against the item's `fits` list; `universal` relics fit everything).

  getEnchantItemDef(itemId) {
    return this.gearData?.upgrades?.find((it) => it.id === itemId) || null;
  }

  // Socket-capable gear items (everything with a `fits` list). Used by the
  // Enchanter's Workshop item tabs and the Loadout detail cards.
  getEnchantItems() {
    return (this.gearData?.upgrades || []).filter(
      (it) => Array.isArray(it.fits) && it.fits.length > 0,
    );
  }

  // An item can take sockets once it has been bought at least once (Lv 1).
  isSocketItemUnlocked(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def || !Array.isArray(def.fits) || def.fits.length === 0) return false;
    return (this.ownedUpgrades[itemId] || 0) >= 1;
  }

  getMaxItemLevel(itemId) {
    const def = this.getEnchantItemDef(itemId);
    return def ? def.tiers.length : 0;
  }

  isItemMaxLevel(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return true;
    return (this.ownedUpgrades[itemId] || 0) >= def.tiers.length;
  }

  canBuySlotsFor(itemId) {
    const def = this.getEnchantItemDef(itemId);
    if (!def || !Array.isArray(def.fits) || def.fits.length === 0) return false;
    return this.isItemMaxLevel(itemId);
  }

  _slotBase(itemId) {
    const def = this.getEnchantItemDef(itemId);
    return def?.slots?.startSlots ?? this.gearData?.slots?.startSlots ?? 1;
  }

  getSlotCount(itemId) {
    const base = this._slotBase(itemId);
    return this.enchantSlots[itemId] || base;
  }

  getSlotBuys(itemId) {
    const base = this._slotBase(itemId);
    return Math.max(0, this.getSlotCount(itemId) - base);
  }

  // Extra slots are endless — getMaxSlots stays Infinity unless the data
  // explicitly sets a cap. The cost curve is the only limit.
  getMaxSlots(itemId) {
    const def = this.getEnchantItemDef(itemId);
    return def?.slots?.maxSlots ?? this.gearData?.slots?.maxSlots ?? Infinity;
  }

  isSlotMaxed(itemId) {
    return this.getSlotCount(itemId) >= this.getMaxSlots(itemId);
  }

  getSlotCost(itemId) {
    const cfg = this.gearData?.slots || {};
    const base = cfg.baseCost ?? 2500;
    const mult = cfg.costMult ?? 2.5;
    return Math.round(base * Math.pow(mult, this.getSlotBuys(itemId)));
  }

  buyEnchantSlot(itemId, economy) {
    const def = this.getEnchantItemDef(itemId);
    if (!def) return { ok: false, reason: "invalid" };
    if (!Array.isArray(def.fits) || def.fits.length === 0) {
      return { ok: false, reason: "no_sockets" };
    }
    // Extra slots unlock only once the item is at its max level (Lv 4).
    if (!this.isItemMaxLevel(itemId)) return { ok: false, reason: "level_first" };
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
    // Jewelry is sell-only — it can never take a socket.
    if (relic.treasure) return { ok: false, reason: "treasure" };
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

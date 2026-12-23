import enchantingData from "../data/enchanting.json" with { type: "json" };

// Effect keys that `applyFx` below actually reads. Relic effect payloads use
// their own combat-hook vocabulary (see relics_batch1.json); until a hook is
// wired into gameplay its key does not appear here. `Inventory.isGoldOnlyRelic`
// uses this set to decide whether a relic is pure gold treasure (bulk-sellable)
// or a real effect relic (individual sale only). When you implement a new relic
// hook, add its effect key(s) here so those relics leave the treasure group.
export const IMPLEMENTED_EFFECT_KEYS = new Set([
  "moveSpeedPct",
  "tombMoveSpeedPct",
  "jumpVelocityPct",
  "extraJumps",
  "extraRolls",
  "pickaxeDamage",
  "pickaxeKnockbackPct",
  "maxHpBonus",
  "shotgunDamagePct",
  "shellBonus",
  "flareStunRadiusPct",
  "cleanSpeedPct",
  "identifySpeedPct",
  "saleTipChancePct",
  "theftReductionPct",
  "puzzleShowPct",
  "tileLitPct",
  "extraDiveSeconds",
  "grappleRangePct",
  "grappleSpeedPct",
  "trapSpeedPct",
  "pendulumSpeedPct",
  "flameDormantBonus",
  "eventGraceBonus",
  "freeMissedTile",
  "timerMult",
  "stalkerSpeedPct",
  "sellCommonRareBonus",
  "sellRarePlusBonus",
  "sellRoyalMythicBonus",
  "sellAllBonus",
  "marketDiscountPct",
  "extraMarketSlots",
  "dailyVaultInterest",
  "fightRoomExtraEnemies",
  "timerPauseInEventRooms",
  "freezeEarlyTimer",
  "noStalkersEarly",
  "deathBailout",
  "keepBestOnDeath",
  "openFightRoom",
  "extractionEarlier",
  "doubleSpillwayRelics",
  "refreshEveryRun",
  "passive",
  // Batch-1: Scepter
  "sunLanceEveryShots",
  "scarDamagePct",
  "scarDuration",
  "waveWidthPct",
  "overchargeEveryCasts",
  "overchargeDamageMult",
  "arcTargets",
  "arcDamagePct",
  "echoExposedAmpPct",
  "castFallSlowPct",
  "ghostBlurDuration",
  "soulTaxGoldPct",
  "cursedSellPenaltyPct",
  // Batch-1: Shotgun
  "pelletBurnDuration",
  "spreadRangePct",
  "brittlePerHit",
  "brittleMaxStacks",
  "brittleAmpPct",
  "exposedAmpPct",
  "exposedDuration",
  "brandIcd",
  "effigyAmpPct",
  "maskShardDamagePct",
  "airRecoilDashMult",
  "appraisedSellPct",
  // Batch-1: Pistol
  "fanHammerEveryShots",
  "burstShots",
  "fireRatePct",
  "critDamagePct",
  "piercePenaltyTiles",
  "venomOnCrit",
  "venomDuration",
  "venomMaxStacks",
  "venomSynergyAmpPct",
  "venomKillMomentum",
  "plateJamDuration",
  "plateJamIcd",
  "swapSpeedPct",
  "reloadSpeedPct",
  "stackedFireRatePct",
  "maxStacks",
  "decaySeconds",
  // Batch-1: Flare
  "mirageDuration",
  "miragesPerRoom",
  "flashStunRadius",
  "flashStunDuration",
  "litSprintSpeedPct",
  "litSprintDuration",
  "frenzyShockwavePct",
  "flareDamagePct",
  "beaconTimerSlowPct",
  "beaconDuration",
  // Batch-1: Grapple
  "tetherSlowPct",
  "tetherDuration",
  "tetherVenomInterval",
  "fallDamageImmune",
  "swingBrakePct",
  "wallKickJumpsPerLatch",
  "yankAmpPct",
  "yankAmpDuration",
  // Batch-1: Boots
  "puddleDuration",
  "puddleCooldown",
  "wakeKnockbackCone",
  "wakeIcd",
  "waterSpeedPct",
  "jumpHeightPct",
  "highLandMomentum",
  "extractedSellPct",
  "stackedMoveSpeedPct",
  "stackInterval",
  // Batch-1: Vest
  "ringRadius",
  "ringBurnDuration",
  "steamBurstAmpPct",
  "steamIcd",
  "reflectEveryHits",
  "reflectDamagePct",
  "curseSeverityReductionPct",
  "cursedMomentumPenaltyPct",
  "fallSpeedReductionPct",
  "emberAuraRadius",
  "burnDamageTakenPct",
  "fireDamageReductionPct",
  "grateDormantBonus",
  // Batch-1: Pickaxe
  "brittleSlashAmpPct",
  "parryWindow",
  "onBeatAmpPct",
  "executeThresholdHpPct",
  "executeAmpPct",
  "gemChipBonus",
  // Batch-1: Universal
  "showroomYieldPct",
  "pickupRadiusPct",
  "cursedSellBonusPct",
  // ==================== Batch-2 (hooks live in Game.js/Player.js/Modals.js;
  // shared procs in RelicHooks.js / StatusEffects.js) ====================
  // Flechette-Reed Shell (shotgun barb bleed DoT)
  "barbEveryShots",
  "barbBleedPct",
  "barbDuration",
  // Pendulum-Weight Cylinder (4th pistol shot swings)
  "swingEveryShots",
  "swingDamageMult",
  "swingKnockbackPct",
  // Prism-Split Scepter (4th cast splits beam)
  "splitEveryCasts",
  "splitBeamDamagePct",
  // Vacuum-Bore Barrel (shotgun vacuum scrap + drag light enemies)
  "suctionRadius",
  "vacuumScrap",
  // Gyro-Stabilized Slide (pistol recoil recovery + tighter move spread)
  "recoilRecoveryPct",
  "moveSpreadReductionPct",
  // Echo-Bell Finial (scepter-hit bell wave)
  "bellWaveRadius",
  "bellWaveDamagePct",
  "bellWaveStagger",
  // Amber-Coil Cartridge (shotgun static/shock stacks)
  "shockStacksPerHit",
  "shockMaxStacks",
  "shockScepterAmpPct",
  // Lead-Dust Tip (heavy pistol rounds)
  "heavyRoundDamagePct",
  "heavyRoundFireRatePct",
  // Copper-Wire Head (3rd pick swing static discharge)
  "staticEverySwings",
  "staticChainTargets",
  "staticChainDamagePct",
  // Gravity-Silt Flare (silt cloud slow + no-leap)
  "siltSlowPct",
  "siltDuration",
  "siltBlocksLeap",
  // Storm-Spool Grapple (latch zap + stun)
  "spoolZapDamagePct",
  "spoolZapStun",
  // Salt-Crust Greaves (great-fall salt ring)
  "saltRingDamagePct",
  "saltRingRadius",
  "saltExposedAmpPct",
  // Viper-Silk Vest (venom on attacker)
  "venomOnHitTakenStacks",
  // silt_scepter_lens (scepter silt wake slow)
  "siltWakeSlowPct",
  "siltWakeDuration",
  // Laser-Prism Finial (focused first hit + crit refraction)
  "focusFirstHitAmpPct",
  "refractBeamDamagePct",
  // Vent-Rider Soles (air control + glide)
  "airControlPct",
  "glideFallSlowPct",
  // Pylon-Breaker Pick (shield amp + strip)
  "pylonShieldAmpPct",
  "pylonShieldStrip",
  // Arrow-Catcher Vest (negate first projectile per room)
  "projectileCatchPerRoom",
  // Pendulum-Pin Slide (perfect-window reload bonus rounds)
  "perfectReloadBonusRounds",
  "perfectWindow",
  // Silt-Plug Barrel (shotgun amp vs CC'd enemies)
  "ccSynergyShotgunAmpPct",
  // Decoy-Anchor Hook (latch drops scarab decoy)
  "hookDecoyDuration",
  // Weighted-Switch Flare (heavy flare knockdown)
  "flareKnockdownRadius",
  "flareKnockdownDuration",
  // Slide-Loader Greaves (sprint reload speed)
  "sprintReloadSpeedPct",
  // Kickback-Slide Pistol (per-shot momentum stacks)
  "kickbackMomentumPerShot",
  "kickbackMomentumCap",
  // Tether-Vault Stock (shotgun amp + yank vs tethered)
  "tetherShotgunAmpPct",
  "tetherShotgunYank",
  // Draft-Chaser Flare (wind-trail burn)
  "draftTrailBurnDuration",
  // Chain-Zip Reel (reel + swing pull-in speed)
  "reelSpeedPct",
  "swingPullInPct",
  // Pogo-Miner Pick (enemy-stomp bounce)
  "pogoBounceDamagePct",
  "pogoMomentum",
  // Slipstream Harness (sprint wind-shield buff)
  "slipstreamSpeedPct",
  "slipstreamProjReductionPct",
  "slipstreamDuration",
  // Blink-Beam Finial (cast blink + slow sparkles)
  "blinkTiles",
  "blinkCooldown",
  "blinkSparkSlowPct",
  // Hair-Trigger Sawed-Off (trigger speed + first pellet amp)
  "triggerSpeedPct",
  "firstPelletAmpPct",
  // Blood-Brass Cylinder (crit amp + kill HP drain)
  "bloodCritAmpPct",
  "bloodKillHpDrainPct",
  // Abyss-Lens Scepter (scepter amp)
  "abyssScepterAmpPct",
  // Anchor-Weight Greaves (knockback immunity + fall amp)
  "knockbackImmune",
  "fallDamageAmpPct",
  // Martyr's Plastron (low-HP reflect nova)
  "martyrThresholdHpPct",
  "martyrReflectPct",
  // Vampiric-Hook Coil (tether leech heal)
  "hookLeechHp",
  "hookLeechInterval",
  // Greed-Edged Pick (gold-carrier amp + bonus gold)
  "goldCarrierPickAmpPct",
  "greedBonusGold",
  // Smuggler's Choke (bonus coin on shotgun kills)
  "smugglerCoinChance",
  "smugglerCoinGold",
  // Broker's Slide (spend-tracked purchase bargain)
  "bargainPerSpend",
  "bargainCap",
  // Alchemist's Finial (cleaned-relic appraisal bonus)
  "cleanedAppraisePct",
  // Appraiser's Chisel (fine-condition sale bonus)
  "fineConditionSellPct",
  // Merchant's Boots (shop price improvement; shopVisitTimePct is INERT —
  // no shop-visit timer exists in the game, so the card text was trimmed to
  // the shopPricePct half that Modals.js consumes for buy & sell prices)
  "shopVisitTimePct",
  "shopPricePct",
  // Vault-Insurance Vest (one death save per run)
  "deathSavePerRun",
  // Auctioneer's Flare (scrap gold bonus while flare burns)
  "auctionScrapGoldPct",
]);

export class PlayerStats {
  constructor(gearData) {
    this.gearData = gearData;
    this.enchantData = enchantingData;
  }

  compute({
    ownedUpgrades = {},
    enchantments = [],
    empowers = {},
    inTomb = false,
    selectedWeapon = "shotgun",
  } = {}) {
    let moveSpeedPct = 0;
    let tombMoveSpeedPct = 0;
    let jumpVelocityPct = 0;
    let extraJumps = 0;
    let extraRolls = 0;
    let pickaxeDamage = 1;
    let pickaxeKnockbackPct = 0;
    let maxHpBonus = 0;
    let shotgunDamagePct = 0;
    let shellBonus = 0;
    let flareStunRadiusPct = 0;
    let cleanSpeedPct = 0;
    let identifySpeedPct = 0;
    let saleTipChancePct = 0;
    let theftReductionPct = 0;
    let puzzleShowMult = 1;
    let extraDiveSeconds = 0;
    let grappleRangePct = 0;
    let grappleSpeedPct = 0;
    let trapSpeedPct = 0;
    let pendulumSpeedPct = 0;
    let flameDormantBonus = 0;
    let eventGraceBonus = 0;
    let freeMissedTile = 0;
    let timerMult = 1;
    let stalkerSpeedPct = 0;
    let sellCommonRareBonus = 0;
    let sellRarePlusBonus = 0;
    let sellRoyalMythicBonus = 0;
    let sellAllBonus = 0;
    let marketDiscountPct = 0;
    let extraMarketSlots = 0;
    let dailyVaultInterest = 0;
    let fightRoomExtraEnemies = 0;
    let timerPauseInEventRooms = false;
    let freezeEarlyTimer = false;
    let noStalkersEarly = false;
    let deathBailout = false;
    let keepBestOnDeath = false;
    let openFightRoom = false;
    let extractionEarlier = false;
    let doubleSpillwayRelics = false;
    let refreshEveryRun = false;
    const passives = new Set();

    const applyFx = (fx) => {
      if (!fx) return;
      if (fx.moveSpeedPct) moveSpeedPct += fx.moveSpeedPct;
      if (fx.tombMoveSpeedPct) tombMoveSpeedPct += fx.tombMoveSpeedPct;
      if (fx.jumpVelocityPct) jumpVelocityPct += fx.jumpVelocityPct;
      if (fx.extraJumps) extraJumps += fx.extraJumps;
      if (fx.extraRolls) extraRolls += fx.extraRolls;
      if (fx.pickaxeDamage) pickaxeDamage = Math.max(pickaxeDamage, fx.pickaxeDamage);
      if (fx.pickaxeKnockbackPct) pickaxeKnockbackPct += fx.pickaxeKnockbackPct;
      if (fx.maxHpBonus) maxHpBonus += fx.maxHpBonus;
      if (fx.shotgunDamagePct) shotgunDamagePct += fx.shotgunDamagePct;
      if (fx.shellBonus) shellBonus += fx.shellBonus;
      if (fx.flareStunRadiusPct) flareStunRadiusPct += fx.flareStunRadiusPct;
      if (fx.cleanSpeedPct) cleanSpeedPct += fx.cleanSpeedPct;
      if (fx.identifySpeedPct) identifySpeedPct += fx.identifySpeedPct;
      if (fx.saleTipChancePct) saleTipChancePct += fx.saleTipChancePct;
      if (fx.theftReductionPct) theftReductionPct += fx.theftReductionPct;
      if (fx.puzzleShowPct) puzzleShowMult += fx.puzzleShowPct;
      if (fx.tileLitPct) puzzleShowMult += fx.tileLitPct;
      if (fx.extraDiveSeconds) extraDiveSeconds += fx.extraDiveSeconds;
      if (fx.grappleRangePct) grappleRangePct += fx.grappleRangePct;
      if (fx.grappleSpeedPct) grappleSpeedPct += fx.grappleSpeedPct;
      // Batch-2: Chain-Zip Reel — the golden winch's +50% reel speed folds
      // into the same grapple-zip accumulator the upgrades use. (Its
      // swingPullInPct half is consumed at the dive-zip site in Player.js.)
      if (fx.reelSpeedPct) grappleSpeedPct += fx.reelSpeedPct;
      if (fx.trapSpeedPct) trapSpeedPct += fx.trapSpeedPct;
      if (fx.pendulumSpeedPct) pendulumSpeedPct += fx.pendulumSpeedPct;
      if (fx.flameDormantBonus) flameDormantBonus += fx.flameDormantBonus;
      if (fx.eventGraceBonus) eventGraceBonus += fx.eventGraceBonus;
      if (fx.freeMissedTile) freeMissedTile += fx.freeMissedTile;
      if (fx.timerMult) timerMult *= fx.timerMult;
      if (fx.stalkerSpeedPct) stalkerSpeedPct += fx.stalkerSpeedPct;
      if (fx.sellCommonRareBonus) sellCommonRareBonus += fx.sellCommonRareBonus;
      if (fx.sellRarePlusBonus) sellRarePlusBonus += fx.sellRarePlusBonus;
      if (fx.sellRoyalMythicBonus) sellRoyalMythicBonus += fx.sellRoyalMythicBonus;
      if (fx.sellAllBonus) sellAllBonus += fx.sellAllBonus;
      if (fx.marketDiscountPct) marketDiscountPct += fx.marketDiscountPct;
      if (fx.extraMarketSlots) extraMarketSlots += fx.extraMarketSlots;
      if (fx.dailyVaultInterest) dailyVaultInterest += fx.dailyVaultInterest;
      if (fx.fightRoomExtraEnemies) fightRoomExtraEnemies += fx.fightRoomExtraEnemies;
      if (fx.timerPauseInEventRooms) timerPauseInEventRooms = true;
      if (fx.freezeEarlyTimer) freezeEarlyTimer = true;
      if (fx.noStalkersEarly) noStalkersEarly = true;
      if (fx.deathBailout) deathBailout = true;
      if (fx.keepBestOnDeath) keepBestOnDeath = true;
      if (fx.openFightRoom) openFightRoom = true;
      if (fx.extractionEarlier) extractionEarlier = true;
      if (fx.doubleSpillwayRelics) doubleSpillwayRelics = true;
      if (fx.refreshEveryRun) refreshEveryRun = true;
      if (fx.passive) passives.add(fx.passive);
    };

    for (const upgradeDef of this.gearData.upgrades) {
      const tierNum = ownedUpgrades[upgradeDef.id] || 0;
      if (tierNum <= 0) continue;
      const tierDef = upgradeDef.tiers.find((t) => t.tier === tierNum);
      if (tierDef?.effect) applyFx(tierDef.effect);
    }

    // Weapon unlocks/enhancements stack cumulatively: tier 1 unlocks the
    // weapon, later tiers layer enhancements on top of it. (Unlike the
    // single-effect upgrades above, where only the highest tier applies.)
    let pistolUnlocked = false;
    let pistolRicochet = false;
    let pistolFireRatePct = 0;
    let pistolReloadPct = 0;
    let scepterUnlocked = false;
    let scepterPierce = false;
    let scepterChain = false;
    let scepterCooldownPct = 0;
    for (const upgradeDef of this.gearData.upgrades) {
      if (!upgradeDef.weapon) continue;
      const ownedTier = ownedUpgrades[upgradeDef.id] || 0;
      for (const tierDef of upgradeDef.tiers) {
        if (tierDef.tier > ownedTier) break;
        const fx = tierDef.effect || {};
        if (fx.pistolUnlocked) pistolUnlocked = true;
        if (fx.pistolRicochet) pistolRicochet = true;
        if (fx.pistolFireRatePct) pistolFireRatePct += fx.pistolFireRatePct;
        if (fx.pistolReloadPct) pistolReloadPct += fx.pistolReloadPct;
        if (fx.scepterUnlocked) scepterUnlocked = true;
        if (fx.scepterPierce) scepterPierce = true;
        if (fx.scepterChain) scepterChain = true;
        if (fx.scepterCooldownPct) scepterCooldownPct += fx.scepterCooldownPct;
      }
    }
    const ownedWeapons = ["shotgun"];
    if (pistolUnlocked) ownedWeapons.push("pistol");
    if (scepterUnlocked) ownedWeapons.push("scepter");
    const resolvedSelectedWeapon = ownedWeapons.includes(selectedWeapon)
      ? selectedWeapon
      : "shotgun";

    // Outfitter empowerment tracks: each purchase of an item's repeatable
    // track adds `amount` of its stat. Weapon-specific keys fold into the
    // pistol/scepter accumulators above; everything else goes through applyFx.
    for (const itemDef of this.enchantData?.items || []) {
      const buys = empowers[itemDef.id] || 0;
      if (buys <= 0) continue;
      const total = itemDef.amount * buys;
      if (itemDef.stat === "pistolFireRatePct") pistolFireRatePct += total;
      else if (itemDef.stat === "scepterCooldownPct") scepterCooldownPct += total;
      else applyFx({ [itemDef.stat]: total });
    }

    // Socketed enchantments: identified relics installed in gear slots.
    // Only their positive `effect` applies (built-in curse effects are inert).
    // Batch-1 relics carry their own effect vocabulary; keep the whole payload
    // keyed by relic def id so gameplay hooks can query every socketed relic.
    const activeRelics = {};
    for (const relic of enchantments) {
      if (!relic) continue;
      applyFx(relic.effect);
      const id = relic.defId || relic.id;
      if (id && relic.effect && typeof relic.effect === "object") {
        activeRelics[id] = relic.effect;
      }
    }

    // Batch-1 passives that fold into the existing stat fields.
    const grateFx = activeRelics.grate_quencher_coil;
    if (grateFx) flameDormantBonus += grateFx.grateDormantBonus ?? 2;

    const grappleRange = Math.round(350 * (1 + grappleRangePct));
    const grappleSpeed = Math.round(780 * (1 + grappleSpeedPct));
    const totalMoveMult = 1 + moveSpeedPct + (inTomb ? tombMoveSpeedPct : 0);

    return {
      moveSpeed: Math.round(260 * totalMoveMult),
      moveSpeedPct,
      tombMoveSpeedPct,
      jumpVelocity: Math.round(-520 * (1 + jumpVelocityPct)),
      jumpVelocityPct,
      extraJumps,
      extraRolls,
      gravity: 1350,
      maxFallSpeed: 780,
      maxHp: 5 + maxHpBonus,
      pickaxeDamage,
      shotgunDamageMult: 1 + shotgunDamagePct,
      maxShells: 2 + shellBonus,
      // Main-weapon selection: only the selected (owned) weapon is carried
      // into a dive; pistol/scepter live in the chest until selected.
      ownedWeapons,
      selectedWeapon: resolvedSelectedWeapon,
      pistolUnlocked,
      pistolRicochet,
      pistolFireInterval: Math.max(0.06, 0.14 * (1 - pistolFireRatePct)),
      pistolReloadDuration: 1.05 * (1 - pistolReloadPct),
      scepterUnlocked,
      scepterPierce,
      scepterChain,
      scepterCooldownDuration: 0.85 * (1 - scepterCooldownPct),
      pickaxeKnockback: Math.round(350 * (1 + pickaxeKnockbackPct)),
      pickaxeKnockbackPct,
      flareStunRadius: Math.round(155 * (1 + flareStunRadiusPct)),
      flareStunRadiusPct,
      flareStunDuration: 3.2,
      rollSpeed: Math.round(500 * (1 + moveSpeedPct * 0.4)),
      rollDuration: 0.24,
      rollCooldown: 0.65,
      grappleRange,
      grappleSpeed,
      cleanSpeedMult: Math.max(0.25, 1 + cleanSpeedPct),
      cleanSpeedPct,
      identifySpeedMult: Math.max(0.25, 1 + identifySpeedPct),
      saleTipChance: saleTipChancePct,
      theftReduction: theftReductionPct,
      puzzleShowMult: Math.max(0.4, puzzleShowMult),
      tileLitMult: Math.max(0.4, puzzleShowMult),
      extraDiveSeconds,
      trapSpeedMult: Math.max(0.5, 1 + trapSpeedPct),
      pendulumSpeedMult: Math.max(0.5, 1 + pendulumSpeedPct + trapSpeedPct),
      flameDormantBonus,
      eventGraceBonus,
      freeMissedTile,
      timerMult,
      stalkerSpeedMult: Math.max(0.4, 1 + stalkerSpeedPct),
      sellCommonRareBonus,
      sellRarePlusBonus,
      sellRoyalMythicBonus,
      sellAllBonus,
      marketDiscountPct,
      extraMarketSlots,
      dailyVaultInterest,
      fightRoomExtraEnemies,
      timerPauseInEventRooms,
      freezeEarlyTimer,
      noStalkersEarly,
      deathBailout,
      keepBestOnDeath,
      openFightRoom,
      extractionEarlier,
      doubleSpillwayRelics,
      refreshEveryRun,
      passives,
      // Batch-1 relic lookup: id -> effect payload, plus helpers.
      activeRelics,
      hasRelic: (id) => Boolean(activeRelics[id]),
      relicFx: (id) => activeRelics[id] || null,
    };
  }
}

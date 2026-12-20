export class PlayerStats {
  constructor(gearData) {
    this.gearData = gearData;
  }

  compute({
    ownedUpgrades = {},
    pedestals = [],
    equippedGear = {},
    inTomb = false,
    satchelSlotsUsed = 0,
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
    let pedestalDiscountPct = 0;
    let cleanerDiscountPct = 0;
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
    let shatterBound = false;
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
      if (fx.pedestalDiscountPct) pedestalDiscountPct += fx.pedestalDiscountPct;
      if (fx.cleanerDiscountPct) cleanerDiscountPct += fx.cleanerDiscountPct;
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
      if (fx.shatterBound) shatterBound = true;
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

    for (const relic of pedestals) {
      if (!relic) continue;
      applyFx(relic.effect);
      applyFx(relic.curseEffect);
    }

    const boots = equippedGear?.boots || null;
    const grapple = equippedGear?.grapple || null;
    const pickaxe = equippedGear?.pickaxe || null;
    const flares = equippedGear?.flares || null;
    const satchel = equippedGear?.satchel || null;

    if (boots === "khepri_spring_straps") extraJumps += 1;
    if (boots === "linen_runners_wraps") moveSpeedPct += 0.08;
    if (boots === "wind_walker_anklets") extraJumps += 1;

    let maxFallSpeed = 780;
    let plungeRadiusBonus = 0;
    if (satchel === "heavy_haul_rig") {
      maxFallSpeed += satchelSlotsUsed * 65;
      plungeRadiusBonus = Math.min(140, satchelSlotsUsed * 16);
    }

    let grappleRange = 350;
    let grappleSpeed = 780;
    if (grapple === "avarice_hook") grappleRange = 490;
    if (grapple === "braided_hemp_line") grappleRange = Math.round(grappleRange * 1.25);
    if (grapple === "quick_spool_reel") grappleSpeed = Math.round(grappleSpeed * 1.3);
    grappleRange = Math.round(grappleRange * (1 + grappleRangePct));
    grappleSpeed = Math.round(grappleSpeed * (1 + grappleSpeedPct));

    const maxFlaresBonus = satchel === "canvas_utility_belt" ? 2 : 0;
    const knockbackTakenMult = satchel === "padded_shoulder_guard" ? 0.5 : 1.0;
    const rollDuration = satchel === "counter_balance_pack" ? 0.36 : 0.24;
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
      maxFallSpeed,
      plungeRadiusBonus,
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
      maxFlaresBonus,
      knockbackTakenMult,
      rollSpeed: Math.round(500 * (1 + moveSpeedPct * 0.4)),
      rollDuration,
      rollCooldown: 0.65,
      grappleRange,
      grappleSpeed,
      grappleCooldownMult: grapple === "quick_spool_reel" ? 0.5 : 1.0,
      grappleInvuln: grapple === "solar_tether_reel",
      grapplePendulumLatch: grapple === "pendulum_catch_line",
      waterSlowImmune: boots === "silt_cleaver_sandals",
      flameGraceWindow: boots === "ember_tread_sabatons" ? 0.4 : 0,
      phaseBlink: boots === "duat_phase_sandals",
      uncappedMomentum: satchel === "pharaohs_kinetic_frame",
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
      pedestalDiscountPct,
      cleanerDiscountPct,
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
      shatterBound,
      refreshEveryRun,
      gear: { ...equippedGear },
      passives,
      // Active gear shorthand flags
      boots,
      grapple,
      pickaxe,
      flares,
      satchel,
    };
  }
}

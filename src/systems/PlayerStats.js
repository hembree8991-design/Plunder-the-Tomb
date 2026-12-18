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
  } = {}) {
    let moveSpeedPct = 0;
    let tombMoveSpeedPct = 0;
    let jumpVelocityPct = 0;
    let extraJumps = 0;
    let extraRolls = 0;
    let pickaxeKnockbackPct = 0;
    let flareStunRadiusPct = 0;
    let cleanSpeedPct = 0;
    let saleTipChancePct = 0;
    let theftReductionPct = 0;
    let puzzleShowMult = 1;
    let extraDiveSeconds = 0;
    const passives = new Set();

    for (const upgradeDef of this.gearData.upgrades) {
      const tierNum = ownedUpgrades[upgradeDef.id] || 0;
      if (tierNum <= 0) continue;
      const tierDef = upgradeDef.tiers.find((t) => t.tier === tierNum);
      if (!tierDef || !tierDef.effect) continue;

      const fx = tierDef.effect;
      if (fx.moveSpeedPct) moveSpeedPct += fx.moveSpeedPct;
      if (fx.jumpVelocityPct) jumpVelocityPct += fx.jumpVelocityPct;
      if (fx.extraJumps) extraJumps += fx.extraJumps;
      if (fx.extraRolls) extraRolls += fx.extraRolls;
      if (fx.pickaxeKnockbackPct) pickaxeKnockbackPct += fx.pickaxeKnockbackPct;
      if (fx.puzzleShowPct) puzzleShowMult += fx.puzzleShowPct;
      if (fx.tileLitPct) puzzleShowMult += fx.tileLitPct;
      if (fx.extraDiveSeconds) extraDiveSeconds += fx.extraDiveSeconds;
    }

    for (const relic of pedestals) {
      if (!relic || !relic.effect) continue;
      const fx = relic.effect;
      if (fx.jumpVelocityPct) jumpVelocityPct += fx.jumpVelocityPct;
      if (fx.extraJumps) extraJumps += fx.extraJumps;
      if (fx.extraRolls) extraRolls += fx.extraRolls;
      if (fx.flareStunRadiusPct) flareStunRadiusPct += fx.flareStunRadiusPct;
      if (fx.cleanSpeedPct) cleanSpeedPct += fx.cleanSpeedPct;
      if (fx.tombMoveSpeedPct) tombMoveSpeedPct += fx.tombMoveSpeedPct;
      if (fx.saleTipChancePct) saleTipChancePct += fx.saleTipChancePct;
      if (fx.pickaxeKnockbackPct) pickaxeKnockbackPct += fx.pickaxeKnockbackPct;
      if (fx.theftReductionPct) theftReductionPct += fx.theftReductionPct;
      if (fx.puzzleShowPct) puzzleShowMult += fx.puzzleShowPct;
      if (fx.tileLitPct) puzzleShowMult += fx.tileLitPct;
      if (fx.extraDiveSeconds) extraDiveSeconds += fx.extraDiveSeconds;
      if (fx.passive) passives.add(fx.passive);
    }

    if (equippedGear?.boots === "khepri_spring_straps") {
      extraJumps += 1;
    }
    if (inTomb && passives.has("light_footed_greed")) {
      const emptySlots = Math.max(0, 6 - satchelSlotsUsed);
      tombMoveSpeedPct += emptySlots * 0.08;
    }

    let maxFallSpeed = 780;
    let plungeRadiusBonus = 0;
    if (equippedGear?.satchel === "heavy_haul_rig") {
      maxFallSpeed += satchelSlotsUsed * 65;
      plungeRadiusBonus = Math.min(140, satchelSlotsUsed * 16);
    }

    const grappleRange = equippedGear?.grapple === "avarice_hook" ? 490 : 350;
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
      maxHp: 5,
      pickaxeDamage: 1,
      pickaxeKnockback: Math.round(350 * (1 + pickaxeKnockbackPct)),
      pickaxeKnockbackPct,
      flareStunRadius: Math.round(155 * (1 + flareStunRadiusPct)),
      flareStunRadiusPct,
      flareStunDuration: 3.2,
      rollSpeed: Math.round(500 * (1 + moveSpeedPct * 0.4)),
      rollDuration: 0.24,
      rollCooldown: 0.65,
      grappleRange,
      grappleSpeed: 780,
      cleanSpeedMult: 1 + cleanSpeedPct,
      cleanSpeedPct,
      saleTipChance: saleTipChancePct,
      theftReduction: theftReductionPct,
      puzzleShowMult,
      tileLitMult: puzzleShowMult,
      extraDiveSeconds,
      gear: { ...equippedGear },
      passives,
    };
  }
}

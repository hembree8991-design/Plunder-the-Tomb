export class Economy {
  constructor(initialGold = 60) {
    this.gold = initialGold;
    this.totalGoldEarned = 0;
    this.totalGoldSpent = 0;
    // Batch-2: Broker's Slide — Gold spent accumulates haggle progress (2% per
    // 10 Gold, capped by the relic). The earned discount is consumed (this
    // resets to 0) on the next successful relic purchase — see Modals.js.
    this.bargainGoldSpent = 0;
  }

  canAfford(amount) {
    return this.gold >= amount;
  }

  spend(amount) {
    if (amount < 0 || this.gold < amount) return false;
    this.gold -= amount;
    this.totalGoldSpent += amount;
    this.bargainGoldSpent += amount;
    return true;
  }

  earn(amount) {
    if (amount <= 0) return 0;
    this.gold += amount;
    this.totalGoldEarned += amount;
    return amount;
  }

  sellRelic(relic, saleTipChance = 0, rng = Math.random) {
    const base = relic.value || 0;
    const tipped = saleTipChance > 0 && rng() < saleTipChance;
    const tip = tipped ? Math.max(5, Math.round(base * 0.2)) : 0;
    const total = base + tip;
    this.earn(total);
    return { total, base, tip };
  }
}

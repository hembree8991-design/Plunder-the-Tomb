export class SurfaceWorld {
  constructor() {
    this.width = 3760;
    this.height = 760;
    this.groundY = 540;
    this.spawnX = 2250;

    // Compound sits on the left; future milestones start at unlockedBays = 2 (Cleaning + Display)
    // and expand leftward toward Exorcist. All 8 bays are unlocked right now for full preview.
    this.compound = {
      left: 80,
      width: 1440,
      height: 269,
      bayCount: 8,
      unlockedBays: 8,
    };

    this.pyramid = {
      centerX: 2250,
      width: 720,
      height: 411,
    };

    this.guide = {
      x: 2395,
      y: this.groundY,
    };

    this.market = {
      centerX: 3260,
      width: 640,
      height: 226,
    };

    this.compoundBays = [
      { id: "wing_exorcist", x: 189, title: "EXORCIST" },
      { id: "wing_accountant", x: 364, title: "VAULT" },
      { id: "wing_courier", x: 538, title: "COURIER" },
      { id: "wing_scholar", x: 713, title: "ARCHIVE" },
      { id: "wing_tea", x: 887, title: "TEA HOUSE" },
      { id: "identifier", x: 1060, title: "IDENTIFIER" },
      { id: "pedestal_0", x: 1236, title: "DISPLAY" },
      { id: "cleaning_station", x: 1411, title: "CLEANING" },
    ];

    this.interactables = [
      {
        id: "wing_exorcist",
        x: 189,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Exorcist Shrine",
        zone: "COMPOUND",
        comingSoon: true,
      },
      {
        id: "wing_accountant",
        x: 364,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Accountant's Vault",
        zone: "COMPOUND",
        comingSoon: true,
      },
      {
        id: "wing_courier",
        x: 538,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Courier Post",
        zone: "COMPOUND",
        comingSoon: true,
      },
      {
        id: "wing_scholar",
        x: 713,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Scholar's Archive",
        zone: "COMPOUND",
        comingSoon: true,
      },
      {
        id: "wing_tea",
        x: 887,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Tea House & Guards",
        zone: "COMPOUND",
        comingSoon: true,
      },
      {
        id: "unknown_chest",
        x: 1015,
        y: this.groundY - 62,
        w: 72,
        h: 62,
        label: "Unknown Chest",
        zone: "COMPOUND",
      },
      {
        id: "identifier",
        x: 1105,
        y: this.groundY - 78,
        w: 92,
        h: 78,
        label: "Identifier Desk",
        zone: "COMPOUND",
      },
      {
        id: "pedestal_0",
        x: 1236,
        y: this.groundY - 68,
        w: 116,
        h: 68,
        label: "Relic Display Pedestals",
        zone: "COMPOUND",
      },
      {
        id: "cleaning_station",
        x: 1411,
        y: this.groundY - 76,
        w: 110,
        h: 76,
        label: "Cleaning Station",
        zone: "COMPOUND",
      },
      {
        id: "tomb_entrance",
        x: 2250,
        y: this.groundY - 140,
        w: 140,
        h: 140,
        label: "Descend into Tomb (Stratum 1)",
        zone: "TOMB",
      },
      {
        id: "pyramid_guide",
        x: 2395,
        y: this.groundY - 82,
        w: 68,
        h: 82,
        label: "Speak with Pyramid Guide",
        zone: "TOMB",
      },
      {
        id: "market_sell",
        x: 3058,
        y: this.groundY - 110,
        w: 120,
        h: 110,
        label: "Antiquities Buyer (Sell)",
        zone: "MARKET",
      },
      {
        id: "market_buy",
        x: 3462,
        y: this.groundY - 110,
        w: 120,
        h: 110,
        label: "Expedition Outfitter (Gear)",
        zone: "MARKET",
      },
    ];

    this.npcAnchors = [
      ...this.compoundBays.map((b) => ({ id: b.id, x: b.x, y: this.groundY })),
      { id: "pyramid_guide", x: 2395, y: this.groundY },
      { id: "market_sell", x: 3058, y: this.groundY },
      { id: "market_buy", x: 3462, y: this.groundY },
    ];
  }

  getInteractableById(id) {
    return this.interactables.find((i) => i.id === id) || null;
  }

  getMinWalkX() {
    if (this.compound.unlockedBays >= this.compound.bayCount) return 48;
    const lockedBays = Math.max(0, this.compound.bayCount - this.compound.unlockedBays);
    return Math.max(
      48,
      Math.round(
        this.compound.left + lockedBays * (this.compound.width / this.compound.bayCount),
      ),
    );
  }

  getNearestInteractable(px, py, maxDist = 72) {
    const minX = this.getMinWalkX();
    let best = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
      if (item.x < minX) continue;
      const dx = Math.abs(px - item.x);
      const dy = Math.abs(py - this.groundY);
      if (dx <= maxDist && dy <= 100 && dx < bestDist) {
        best = item;
        bestDist = dx;
      }
    }
    return best;
  }
}

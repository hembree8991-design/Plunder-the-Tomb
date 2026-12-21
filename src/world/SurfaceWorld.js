export class SurfaceWorld {
  constructor() {
    this.width = 3760;
    this.height = 760;
    this.groundY = 540;
    this.spawnX = 2250;

    // Compound sits on the left; starts with ONLY the Cleaning Shop (unlockedBays = 1)
    // and expands leftward one facility at a time (each unlock includes its employee operator).
    this.compound = {
      left: 80,
      width: 1440,
      height: 269,
      bayCount: 8,
      unlockedBays: 1,
    };

    this.bayUnlockOrder = [
      { id: "cleaning_station", name: "Cleaning Shop", cost: 0, staffId: null },
      { id: "pedestal_0", name: "Showroom Display Hall", cost: 120, staffId: null },
      { id: "identifier", name: "Identifier Desk", cost: 200, staffId: "identifier" },
      { id: "wing_tea", name: "Tea House & Guards", cost: 320, staffId: "watchguard" },
      { id: "wing_scholar", name: "Scholar's Archive", cost: 480, staffId: "archivist" },
      { id: "wing_courier", name: "Courier Post", cost: 650, staffId: "courier" },
      { id: "wing_accountant", name: "Accountant's Vault", cost: 850, staffId: "accountant" },
      { id: "wing_exorcist", name: "Exorcist Shrine", cost: 1100, staffId: "exorcist" },
    ];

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

    this.unknownChestX = 1015;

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
        label: "Descend into Tomb (Level 1)",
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
        label: "Antiquities Buyer (Sell & Buy)",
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

  getNextLockedBay() {
    if (this.compound.unlockedBays >= this.compound.bayCount) return null;
    return this.bayUnlockOrder[this.compound.unlockedBays] || null;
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
    const dy = Math.abs(py - this.groundY);
    let best = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
      if (item.x < minX) continue;
      const dx = Math.abs(px - item.x);
      if (dx <= maxDist && dy <= 100 && dx < bestDist) {
        best = item;
        bestDist = dx;
      }
    }
    const nextBay = this.getNextLockedBay();
    if (nextBay && dy <= 100) {
      const shutterDist = Math.abs(px - (minX + 26));
      if (shutterDist <= 68 && shutterDist < bestDist) {
        const staffTag = nextBay.staffId ? " + Staff" : "";
        return {
          id: "unlock_next_bay",
          x: minX + 18,
          y: this.groundY - 76,
          w: 76,
          h: 76,
          bay: nextBay,
          label: `Unlock ${nextBay.name}${staffTag} (${nextBay.cost}g)`,
          zone: "COMPOUND",
        };
      }
    }
    return best;
  }
}

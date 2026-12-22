export class SurfaceWorld {
  constructor() {
    this.width = 3760;
    this.height = 760;
    this.groundY = 540;
    this.spawnX = 2250;

    // Compound sits on the left; starts with ONLY the Cleaning Shop (unlockedBays = 1)
    // and expands leftward one facility at a time (bay unlocks with a staffed
    // desk include its employee operator automatically).
    // Art: input/ui_redesign/compound.jpeg packed at 1200x586 (2026-12-22);
    // drawn at 450x220 (~0.37 scale) so bay doors sit at character scale
    // (doors read ~2.5x the 66px characters, not 5x).
    // Bay centers land at ~0.19 / 0.50 / 0.79 of the drawn width.
    this.compound = {
      left: 80,
      width: 450,
      height: 220,
      bayCount: 3,
      unlockedBays: 1,
    };

    this.bayUnlockOrder = [
      { id: "cleaning_station", name: "Cleaning Shop", cost: 0, staffId: null },
      { id: "identifier", name: "Identifier Desk", cost: 200, staffId: "identifier" },
      { id: "enchanter", name: "Enchanter's Workshop", cost: 350, staffId: null },
    ];

    // Art: input/ui_redesign/pyrimid.jpeg packed at 1075x720 (2026-12-22).
    this.pyramid = {
      centerX: 2250,
      width: 720,
      height: 482,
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

    this.unknownChestX = 205;

    this.compoundBays = [
      { id: "enchanter", x: 167, title: "ENCHANTER" },
      { id: "identifier", x: 305, title: "IDENTIFIER" },
      { id: "cleaning_station", x: 435, title: "CLEANING" },
    ];

    this.interactables = [
      {
        id: "enchanter",
        x: 167,
        y: this.groundY - 76,
        w: 80,
        h: 76,
        label: "Enchanter's Workshop",
        zone: "COMPOUND",
      },
      {
        id: "identifier",
        x: 305,
        y: this.groundY - 78,
        w: 76,
        h: 78,
        label: "Identifier Desk",
        zone: "COMPOUND",
      },
      {
        id: "cleaning_station",
        x: 435,
        y: this.groundY - 76,
        w: 80,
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
    // Confine the player to the right of the right-most locked bay so locked
    // desks can't be interacted with; the unlock shutter sits just inside.
    const nextLocked = this.bayUnlockOrder[this.compound.unlockedBays];
    if (!nextLocked) return 48;
    const bay = this.compoundBays.find((b) => b.id === nextLocked.id);
    const bayX = bay ? bay.x : this.compound.left + this.compound.width;
    return Math.max(48, bayX + 60);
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

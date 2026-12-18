export class SurfaceWorld {
  constructor() {
    this.width = 3600;
    this.height = 760;
    this.groundY = 540;
    this.spawnX = 1800;

    // Base move speed is 260 px/s -> 1040 px is exactly a ~4-second walk left or right from Tomb (1800).
    this.interactables = [
      {
        id: "pedestal_0",
        x: 240,
        y: this.groundY - 56,
        w: 58,
        h: 56,
        label: "Pedestal I",
        zone: "COMPOUND",
      },
      {
        id: "pedestal_1",
        x: 345,
        y: this.groundY - 56,
        w: 58,
        h: 56,
        label: "Pedestal II",
        zone: "COMPOUND",
      },
      {
        id: "identifier",
        x: 490,
        y: this.groundY - 78,
        w: 96,
        h: 78,
        label: "Identifier Desk",
        zone: "COMPOUND",
      },
      {
        id: "unknown_chest",
        x: 625,
        y: this.groundY - 58,
        w: 76,
        h: 58,
        label: "Unknown Chest",
        zone: "COMPOUND",
      },
      {
        id: "cleaning_station",
        x: 760,
        y: this.groundY - 76,
        w: 108,
        h: 76,
        label: "Cleaning Station",
        zone: "COMPOUND",
      },
      {
        id: "tomb_entrance",
        x: 1800,
        y: this.groundY - 140,
        w: 140,
        h: 140,
        label: "Descend into Tomb (Stratum 1)",
        zone: "TOMB",
      },
      {
        id: "market_sell",
        x: 2840,
        y: this.groundY - 110,
        w: 118,
        h: 110,
        label: "Antiquities Buyer (Sell)",
        zone: "MARKET",
      },
      {
        id: "market_buy",
        x: 3040,
        y: this.groundY - 114,
        w: 126,
        h: 114,
        label: "Expedition Outfitter (Gear)",
        zone: "MARKET",
      },
    ];

    this.signposts = [
      { x: 1280, textLeft: "← COMPOUND", textRight: "TOMB →" },
      { x: 2320, textLeft: "← TOMB", textRight: "CAIRO MARKET →" },
    ];
  }

  getNearestInteractable(px, py, maxDist = 88) {
    let best = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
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

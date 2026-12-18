export class LootPickup {
  constructor(x, y, relicInstance) {
    this.x = x;
    this.y = y; // base floor position
    this.relic = relicInstance;
    this.bobOffset = Math.random() * Math.PI * 2;
    this.collected = false;
  }

  update(dt) {
    this.bobOffset += dt * 3.1;
  }
}

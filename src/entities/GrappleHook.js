export class GrappleHook {
  constructor(x, y, dirX, dirY, maxRange, opts = {}) {
    this.originX = x;
    this.originY = y;
    this.x = x;
    this.y = y;
    const len = Math.hypot(dirX, dirY) || 1;
    this.dirX = dirX / len;
    this.dirY = dirY / len;
    this.speed = 1220;
    this.maxRange = maxRange;

    this.lootRadius = opts.lootRadius || 36;
    this.hitEnemies = Boolean(opts.hitEnemies);
    this.enemies = opts.enemies || [];
    this.onLatchEnemy = opts.onLatchEnemy || null;

    this.state = "extending"; // extending | retracting | pulling_loot
    this.pulledLoot = null;
    this.dead = false;
  }

  update(dt, tileMap, player, lootPickups, onLatchTile, onGrabLoot) {
    if (this.dead) return;
    this.originX = player.cx;
    this.originY = player.cy;

    if (this.state === "extending") {
      const nextX = this.x + this.dirX * this.speed * dt;
      const nextY = this.y + this.dirY * this.speed * dt;

      // Check loot yank along flight path
      for (const loot of lootPickups) {
        if (loot.collected) continue;
        const d = Math.hypot(loot.x - nextX, loot.y - 12 - nextY);
        if (d <= this.lootRadius) {
          this.pulledLoot = loot;
          this.state = "pulling_loot";
          onGrabLoot?.(loot);
          return;
        }
      }

      // Optional enemy latch (e.g. Serpent-Fang Grapple)
      if (this.hitEnemies) {
        for (const e of this.enemies) {
          if (!e || !e.alive) continue;
          if (Math.hypot(e.cx - nextX, e.cy - nextY) <= 26) {
            this.x = e.cx;
            this.y = e.cy;
            this.dead = true;
            this.onLatchEnemy?.(e);
            return;
          }
        }
      }

      // Raycast solid tiles so hook never tunnels
      const hit = tileMap.raycastSolid(this.x, this.y, nextX, nextY, 5);
      if (hit) {
        this.x = hit.x;
        this.y = hit.y;
        this.dead = true;
        onLatchTile?.(hit.x, hit.y);
        return;
      }

      this.x = nextX;
      this.y = nextY;
      if (Math.hypot(this.x - this.originX, this.y - this.originY) >= this.maxRange) {
        this.state = "retracting";
      }
    } else if (this.state === "pulling_loot" || this.state === "retracting") {
      const dx = this.originX - this.x;
      const dy = this.originY - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 26) {
        this.dead = true;
        return;
      }
      const step = this.speed * 1.15 * dt;
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;

      if (this.pulledLoot && !this.pulledLoot.collected) {
        this.pulledLoot.x = this.x;
        this.pulledLoot.y = this.y + 10;
      }
    }
  }
}

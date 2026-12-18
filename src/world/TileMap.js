import { TILE, TILES } from "./Constants.js";

export class TileMap {
  constructor(width, height, fillTile = TILES.SOLID) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint8Array(width * height);
    this.crackedHp = new Uint8Array(width * height);
    if (fillTile !== 0) {
      this.tiles.fill(fillTile);
    }
  }

  inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  index(tx, ty) {
    return ty * this.width + tx;
  }

  get(tx, ty) {
    if (!this.inBounds(tx, ty)) return TILES.BEDROCK;
    return this.tiles[this.index(tx, ty)];
  }

  set(tx, ty, tileId) {
    if (!this.inBounds(tx, ty)) return;
    const idx = this.index(tx, ty);
    this.tiles[idx] = tileId;
    if (tileId === TILES.CRACKED) {
      this.crackedHp[idx] = 2;
    } else {
      this.crackedHp[idx] = 0;
    }
  }

  isSolid(tx, ty) {
    const t = this.get(tx, ty);
    return (
      t === TILES.SOLID ||
      t === TILES.BEDROCK ||
      t === TILES.CRACKED ||
      t === TILES.DOOR_LOCKED
    );
  }

  isPlatform(tx, ty) {
    return this.get(tx, ty) === TILES.PLATFORM;
  }

  isSpike(tx, ty) {
    return this.get(tx, ty) === TILES.SPIKE;
  }

  getCrackedHp(tx, ty) {
    if (!this.inBounds(tx, ty)) return 0;
    return this.crackedHp[this.index(tx, ty)];
  }

  damageCracked(tx, ty, power = 1) {
    if (!this.inBounds(tx, ty)) return { hit: false, broken: false };
    const idx = this.index(tx, ty);
    if (this.tiles[idx] !== TILES.CRACKED) return { hit: false, broken: false };

    const nextHp = this.crackedHp[idx] - Math.max(1, power);
    if (nextHp <= 0) {
      this.tiles[idx] = TILES.EMPTY;
      this.crackedHp[idx] = 0;
      return { hit: true, broken: true };
    }
    this.crackedHp[idx] = nextHp;
    return { hit: true, broken: false };
  }

  fillRect(x, y, w, h, tileId) {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        this.set(tx, ty, tileId);
      }
    }
  }

  raycastSolid(x0, y0, x1, y1, step = 6) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-4) return null;
    const steps = Math.ceil(dist / step);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const wx = x0 + dx * t;
      const wy = y0 + dy * t;
      const tx = Math.floor(wx / TILE);
      const ty = Math.floor(wy / TILE);
      if (this.isSolid(tx, ty)) {
        return { x: wx, y: wy, tx, ty, t };
      }
    }
    return null;
  }
}

import { TILE, TILES } from "./Constants.js";

export class TileMap {
  constructor(width, height, fillTile = TILES.SOLID) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint8Array(width * height);
    if (fillTile !== 0) {
      this.tiles.fill(fillTile);
    }
    this.version = 0;
    this._dirtyChunks = new Set();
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
    // changeLog is attached by WorldRenderer once the map is on screen; it lets
    // the cached tile layer re-bake just the chunks a runtime edit touches.
    if (this.changeLog && this.tiles[idx] !== tileId) this.changeLog.push(idx);
    this.tiles[idx] = tileId;
    this.version++;
    const cx = tx >> 4;
    const cy = ty >> 4;
    this._dirtyChunks.add(`${cx},${cy}`);
    if ((ty & 15) === 15 && ty + 1 < this.height) {
      this._dirtyChunks.add(`${cx},${(ty + 1) >> 4}`);
    }
  }

  consumeDirtyChunks() {
    if (this._dirtyChunks.size === 0) return null;
    const dirty = Array.from(this._dirtyChunks);
    this._dirtyChunks.clear();
    return dirty;
  }

  isSolid(tx, ty) {
    const t = this.get(tx, ty);
    return (
      t === TILES.SOLID ||
      t === TILES.BEDROCK ||
      t === TILES.DOOR_LOCKED
    );
  }

  isPlatform(tx, ty) {
    return this.get(tx, ty) === TILES.PLATFORM;
  }

  isSpike(tx, ty) {
    return this.get(tx, ty) === TILES.SPIKE;
  }

  isWaterPit(tx, ty) {
    return this.get(tx, ty) === TILES.WATER_PIT;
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

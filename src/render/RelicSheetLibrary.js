import sheetManifest from "../data/relic_sheets_manifest.json";

/**
 * RelicSheetLibrary — runtime loader for the raw Gemini relic art sheets.
 *
 * The raw green-screen JPEGs live under public/assets/relics_animations/icon_animations/
 * and are gitignored (local-only until curated + packed). This loader:
 *   1. fetches each sheet lazily by id (icon_1..icon_7, vfx_1..vfx_4),
 *   2. chroma-keys the #00FF00 background to alpha (with green-spill cleanup),
 *   3. slices the uniform grid into cells (icons: sheet+cell, vfx: sheet+row+frame).
 *
 * Missing files resolve to null so the Relic Lab and any consumer degrade
 * gracefully in deployed builds where raw art is not present.
 */

const CHROMA = { r: 0, g: 255, b: 0 };

function chromaKeyCanvas(source) {
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxRB = Math.max(r, b);
    if (g > 90 && g > maxRB * 1.45) {
      // Pure chroma green -> transparent
      d[i + 3] = 0;
    } else if (g > 70 && g > maxRB * 1.1) {
      // Greenish edge/spill -> suppress the green channel, keep partial alpha
      d[i + 1] = maxRB;
      const spill = Math.min(1, (g - maxRB) / 120);
      d[i + 3] = Math.round(d[i + 3] * (1 - spill * 0.85));
    }
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${url}`));
    img.src = url;
  });
}

/** Copy an already-transparent image onto a canvas without chroma keying. */
function keyCanvasPlain(source) {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d").drawImage(source, 0, 0);
  return canvas;
}

class RelicSheetLibrary {
  constructor() {
    const rawBase = import.meta.env?.BASE_URL || "./";
    this.baseUrl = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    this.sheets = new Map(); // id -> { promise, canvas, cols, rows, cellW, cellH, fps, rowNames }
    this.missing = new Set();
    this._loadedListeners = new Set();
  }

  _sheetDef(sheetId) {
    return sheetManifest.sheets[sheetId] || null;
  }

  /**
   * Resolve a sheet descriptor, or null if unknown/missing. Caches the load
   * promise. Prefers the packed (chroma-keyed, tracked) webp from
   * `npm run pack-relic-art` so deployed builds get real art; falls back to
   * the raw local-only green-screen JPEG when no packed file exists.
   */
  load(sheetId) {
    if (this.missing.has(sheetId)) return Promise.resolve(null);
    if (this.sheets.has(sheetId)) return this.sheets.get(sheetId).promise;
    const def = this._sheetDef(sheetId);
    if (!def) {
      this.missing.add(sheetId);
      return Promise.resolve(null);
    }
    const packedBase = sheetManifest.packedBasePath || "";
    const packedUrl = def.packedFile
      ? `${this.baseUrl}${packedBase}${def.packedFile}`
      : null;
    const rawUrl = `${this.baseUrl}${sheetManifest.basePath}${def.file}`;
    const entry = {
      canvas: null,
      cols: def.cols,
      rows: def.rows,
      cellW: def.width / def.cols,
      cellH: def.height / def.rows,
      fps: def.fps || 10,
      rowNames: def.rowNames || null,
      kind: def.kind,
      iconUrls: new Map(), // cell -> data URL (lazily sliced)
    };
    const finish = (img, preKeyed) => {
      // Packed sheets are already chroma-keyed at pack time; raw sheets get
      // keyed at runtime.
      entry.canvas = preKeyed ? keyCanvasPlain(img) : chromaKeyCanvas(img);
      this._loadedListeners.forEach((cb) => {
        try {
          cb(sheetId);
        } catch {
          /* listener errors never break loading */
        }
      });
      return entry;
    };
    entry.promise = (packedUrl
      ? loadImage(packedUrl)
          .then((img) => finish(img, true))
          .catch(() => loadImage(rawUrl).then((img) => finish(img, false)))
      : loadImage(rawUrl).then((img) => finish(img, false))
    ).catch(() => {
      this.missing.add(sheetId);
      this.sheets.delete(sheetId);
      return null;
    });
    this.sheets.set(sheetId, entry);
    return entry.promise;
  }

  /** Subscribe to sheet-load completions. Returns an unsubscribe function. */
  onLoaded(cb) {
    this._loadedListeners.add(cb);
    return () => this._loadedListeners.delete(cb);
  }

  /** Kick off loading every icon sheet listed in the manifest. */
  preloadIconSheets() {
    for (const id of Object.keys(sheetManifest.sheets)) {
      if (id.startsWith("icon_")) this.load(id);
    }
  }

  /**
   * Synchronous data-URL for one icon cell (for <img> tags in HTML UI).
   * Returns null while the sheet is still loading or missing — the caller
   * should keep its SVG fallback and re-render via onLoaded().
   */
  iconUrl(sheetId, cell) {
    const entry = this.sheets.get(sheetId);
    if (!entry) {
      this.load(sheetId);
      return null;
    }
    if (!entry.canvas) return null;
    if (entry.iconUrls.has(cell)) return entry.iconUrls.get(cell);
    const col = cell % entry.cols;
    const row = Math.floor(cell / entry.cols);
    const c = document.createElement("canvas");
    c.width = Math.round(entry.cellW);
    c.height = Math.round(entry.cellH);
    c
      .getContext("2d")
      .drawImage(
        entry.canvas,
        col * entry.cellW,
        row * entry.cellH,
        entry.cellW,
        entry.cellH,
        0,
        0,
        c.width,
        c.height,
      );
    const url = c.toDataURL("image/png");
    entry.iconUrls.set(cell, url);
    return url;
  }

  isLoaded(sheetId) {
    const entry = this.sheets.get(sheetId);
    return Boolean(entry && entry.canvas);
  }

  isMissing(sheetId) {
    return this.missing.has(sheetId);
  }

  /**
   * Draw one icon cell onto ctx.
   * cell is 0-based, row-major (matches relics_batch1.json icon.cell).
   */
  drawIcon(ctx, sheetId, cell, x, y, width, height) {
    const entry = this.sheets.get(sheetId);
    if (!entry || !entry.canvas) return false;
    const col = cell % entry.cols;
    const row = Math.floor(cell / entry.cols);
    ctx.drawImage(
      entry.canvas,
      col * entry.cellW,
      row * entry.cellH,
      entry.cellW,
      entry.cellH,
      x,
      y,
      width,
      height,
    );
    return true;
  }

  /**
   * Draw one VFX frame. row is 0-based; frame advances with time at the
   * sheet's fps and loops across the row's columns (6 frames per spec sheet).
   */
  drawVfxFrame(ctx, sheetId, row, frameIndex, x, y, width, height) {
    const entry = this.sheets.get(sheetId);
    if (!entry || !entry.canvas) return false;
    const col = ((frameIndex % entry.cols) + entry.cols) % entry.cols;
    ctx.drawImage(
      entry.canvas,
      col * entry.cellW,
      row * entry.cellH,
      entry.cellW,
      entry.cellH,
      x,
      y,
      width,
      height,
    );
    return true;
  }

  /** Convenience: draw a looping VFX row given elapsed seconds. */
  drawVfxLoop(ctx, sheetId, row, elapsedSec, x, y, width, height) {
    const entry = this.sheets.get(sheetId);
    if (!entry) return false;
    const frame = Math.max(0, Math.floor(elapsedSec * entry.fps));
    return this.drawVfxFrame(ctx, sheetId, row, frame, x, y, width, height);
  }

  rowName(sheetId, row) {
    const def = this._sheetDef(sheetId);
    return def?.rowNames?.[row] || null;
  }
}

export const relicSheetLibrary = new RelicSheetLibrary();

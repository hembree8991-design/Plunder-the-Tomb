const PROP_FILES = {
  cleaning_station: "assets/sprites/cleaning_station.webp",
  identifier_desk: "assets/sprites/identifier_desk.webp",
  unknown_chest: "assets/sprites/unknown_chest.webp",
  buyer_desk: "assets/sprites/buyer_desk.webp",
  pedestal_set: "assets/sprites/pedestal_set.webp",
  tea_house: "assets/sprites/tea_house.webp",
  outfitter_table: "assets/sprites/outfitter_table.webp",
  tomb_sarcophagus: "assets/sprites/tomb_sarcophagus.webp",
  tomb_mummy_niche: "assets/sprites/tomb_mummy_niche.webp",
  tomb_canopic: "assets/sprites/tomb_canopic.webp",
  tomb_torch: "assets/sprites/tomb_torch.webp",
  tomb_crates: "assets/sprites/tomb_crates.webp",
  tomb_pots: "assets/sprites/tomb_pots.webp",
  compound: "assets/sprites/compound.webp",
  pyramid: "assets/sprites/pyramid.webp",
  market: "assets/sprites/market.webp",
};

export class SpriteAtlas {
  constructor() {
    const rawBase = import.meta.env?.BASE_URL || "./";
    this.baseUrl = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    this.sheets = {};
    this.images = {};
    this._sandPattern = null;
    this._sandPatternCtx = null;
    this._pyramidBgPattern = null;
    this._pyramidBgPatternCtx = null;
  }

  loadAll() {
    this._loadSheet("main_character", "assets/sprites/main_character");
    this._loadSheet("player_shotgun", "assets/sprites/player_shotgun");
    this._loadSheet("scarab", "assets/sprites/scarab");
    this._loadSheet("anubis", "assets/sprites/anubis");
    this._loadSheet("mummy", "assets/sprites/mummy");
    this._loadSheet("scorpion", "assets/sprites/scorpion");
    this._loadSheet("npc_accountant", "assets/sprites/townsfolk/accountant");
    this._loadSheet("npc_antiques_buyer", "assets/sprites/townsfolk/antiques_buyer");
    this._loadSheet("npc_archivist", "assets/sprites/townsfolk/archivist");
    this._loadSheet("npc_cleaner", "assets/sprites/townsfolk/cleaner");
    this._loadSheet("npc_courier", "assets/sprites/townsfolk/courier");
    this._loadSheet("npc_curse_remover", "assets/sprites/townsfolk/curse_remover");
    this._loadSheet("npc_identifier", "assets/sprites/townsfolk/identifier");
    this._loadSheet("npc_outfitter", "assets/sprites/townsfolk/outfitter");
    this._loadSheet("npc_site_guide", "assets/sprites/townsfolk/site_guide");
    this._loadSheet("npc_watchguard", "assets/sprites/townsfolk/watchguard");
    this._loadImage("sand", "assets/textures/sand.webp");
    this._loadImage("pyramid_bg", "assets/textures/pyramid_background.webp");

    for (const [key, rel] of Object.entries(PROP_FILES)) {
      this._loadImage(key, rel);
    }
  }

  _resolve(rel) {
    return `${this.baseUrl}${rel.replace(/^\/+/, "")}`;
  }

  _loadImage(key, relPath) {
    const img = new Image();
    const entry = { img, loaded: false };
    this.images[key] = entry;
    img.onload = () => {
      entry.loaded = true;
    };
    img.onerror = () => {
      entry.loaded = false;
    };
    img.src = this._resolve(relPath);
  }

  _loadSheet(name, relStem) {
    const entry = { img: new Image(), manifest: null, imgLoaded: false };
    this.sheets[name] = entry;

    entry.img.onload = () => {
      entry.imgLoaded = true;
    };
    entry.img.src = this._resolve(`${relStem}.webp`);

    fetch(this._resolve(`${relStem}.json`))
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) entry.manifest = json;
      })
      .catch(() => {});
  }

  isSheetReady(name) {
    const s = this.sheets[name];
    return Boolean(s && s.imgLoaded && s.manifest);
  }

  getImage(key) {
    const entry = this.images[key];
    return entry && entry.loaded ? entry.img : null;
  }

  getSandPattern(ctx) {
    const img = this.getImage("sand");
    if (!img) return null;
    if (this._sandPattern && this._sandPatternCtx === ctx) {
      return this._sandPattern;
    }
    const pat = ctx.createPattern(img, "repeat");
    if (pat && typeof DOMMatrix !== "undefined" && pat.setTransform) {
      pat.setTransform(new DOMMatrix().scale(0.45, 0.45));
    }
    this._sandPattern = pat;
    this._sandPatternCtx = ctx;
    return pat;
  }

  getPyramidBgPattern(ctx) {
    const img = this.getImage("pyramid_bg");
    if (!img) return null;
    if (this._pyramidBgPattern && this._pyramidBgPatternCtx === ctx) {
      return this._pyramidBgPattern;
    }
    const pat = ctx.createPattern(img, "repeat");
    this._pyramidBgPattern = pat;
    this._pyramidBgPatternCtx = ctx;
    return pat;
  }

  drawAnim(ctx, sheetName, animName, animTime, x, y, targetBodyH, flipX = false) {
    const s = this.sheets[sheetName];
    if (!s || !s.imgLoaded || !s.manifest) return false;
    const m = s.manifest;
    const clip = m.clips[animName] || Object.values(m.clips)[0];
    if (!clip) return false;

    const rawFrame = Math.floor(Math.max(0, animTime) * clip.fps);
    let localIdx = 0;
    if (clip.count <= 1) {
      localIdx = 0;
    } else if (clip.loop === "loop") {
      localIdx = rawFrame % clip.count;
    } else if (clip.loop === "pingpong") {
      const span = clip.count * 2 - 2;
      const mod = rawFrame % span;
      localIdx = mod < clip.count ? mod : span - mod;
    } else {
      localIdx = Math.min(clip.count - 1, rawFrame);
    }

    const frameIdx = clip.start + localIdx;
    const col = frameIdx % m.cols;
    const row = Math.floor(frameIdx / m.cols);
    const sx = col * m.cellW;
    const sy = row * m.cellH;

    const scale = targetBodyH / (m.bodyHeight || m.cellH);
    const dw = m.cellW * scale;
    const dh = m.cellH * scale;
    const ax = m.anchorX * scale;
    const ay = m.anchorY * scale;

    ctx.save();
    ctx.translate(x, y);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(s.img, sx, sy, m.cellW, m.cellH, -ax, -ay, dw, dh);
    ctx.restore();
    return true;
  }
}

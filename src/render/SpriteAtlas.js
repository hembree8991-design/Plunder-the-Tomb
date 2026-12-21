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
  relic_common: "assets/sprites/relic_common.webp",
  relic_gilded: "assets/sprites/relic_gilded.webp",
  relic_royal: "assets/sprites/relic_royal.webp",
  relic_mythic: "assets/sprites/relic_mythic.webp",
  relic_cursed: "assets/sprites/relic_cursed.webp",
  prop_anubis_statue: "assets/sprites/props/prop_anubis_statue.webp",
  prop_horus_statue: "assets/sprites/props/prop_horus_statue.webp",
  prop_mummy_statue: "assets/sprites/props/prop_mummy_statue.webp",
  prop_rope_ladder: "assets/sprites/props/prop_rope_ladder.webp",
  prop_coiled_rope: "assets/sprites/props/prop_coiled_rope.webp",
  prop_hoist_bucket: "assets/sprites/props/prop_hoist_bucket.webp",
  prop_wall_lantern: "assets/sprites/props/prop_wall_lantern.webp",
  prop_wall_sconce: "assets/sprites/props/prop_wall_sconce.webp",
  prop_wood_ladder: "assets/sprites/props/prop_wood_ladder.webp",
  prop_chest_large: "assets/sprites/props/prop_chest_large.webp",
  prop_chest_small: "assets/sprites/props/prop_chest_small.webp",
  prop_sifter: "assets/sprites/props/prop_sifter.webp",
  prop_work_table: "assets/sprites/props/prop_work_table.webp",
  prop_pots_cluster: "assets/sprites/props/prop_pots_cluster.webp",
  prop_broken_pot: "assets/sprites/props/prop_broken_pot.webp",
  prop_tool_basket: "assets/sprites/props/prop_tool_basket.webp",
  prop_broken_pillar: "assets/sprites/props/prop_broken_pillar.webp",
  prop_rubble_blocks: "assets/sprites/props/prop_rubble_blocks.webp",
  prop_sphinx: "assets/sprites/props/prop_sphinx.webp",
  prop_anubis_sarcophagus: "assets/sprites/props/prop_anubis_sarcophagus.webp",
  prop_stone_table: "assets/sprites/props/prop_stone_table.webp",
  prop_obelisk: "assets/sprites/props/prop_obelisk.webp",
  prop_banner: "assets/sprites/props/prop_banner.webp",
  prop_chains: "assets/sprites/props/prop_chains.webp",
  prop_cobweb_beam: "assets/sprites/props/prop_cobweb_beam.webp",
  prop_chair: "assets/sprites/props/prop_chair.webp",
  prop_cot: "assets/sprites/props/prop_cot.webp",
  prop_wheelbarrow: "assets/sprites/props/prop_wheelbarrow.webp",
  prop_supply_sacks: "assets/sprites/props/prop_supply_sacks.webp",
  prop_canopic_chest: "assets/sprites/props/prop_canopic_chest.webp",
  prop_gold_pile: "assets/sprites/props/prop_gold_pile.webp",
  prop_canteens: "assets/sprites/props/prop_canteens.webp",
  prop_surveyor: "assets/sprites/props/prop_surveyor.webp",
  prop_portcullis: "assets/sprites/props/prop_portcullis.webp",
  prop_skeleton: "assets/sprites/props/prop_skeleton.webp",
  prop_tent: "assets/sprites/props/prop_tent.webp",
  prop_s2_cattail: "assets/sprites/props/prop_s2_cattail.webp",
  prop_s2_reed_tall: "assets/sprites/props/prop_s2_reed_tall.webp",
  prop_s2_papyrus: "assets/sprites/props/prop_s2_papyrus.webp",
  prop_s2_reed_pair: "assets/sprites/props/prop_s2_reed_pair.webp",
  prop_s2_moss_bush: "assets/sprites/props/prop_s2_moss_bush.webp",
  prop_s2_leaf_bush: "assets/sprites/props/prop_s2_leaf_bush.webp",
  prop_s2_fern: "assets/sprites/props/prop_s2_fern.webp",
  prop_s2_vine_bush: "assets/sprites/props/prop_s2_vine_bush.webp",
  prop_s2_grass_clump: "assets/sprites/props/prop_s2_grass_clump.webp",
  prop_s2_lotus: "assets/sprites/props/prop_s2_lotus.webp",
  prop_s2_reed_clump: "assets/sprites/props/prop_s2_reed_clump.webp",
  prop_s2_marsh_patch: "assets/sprites/props/prop_s2_marsh_patch.webp",
  prop_s2_moss_rocks: "assets/sprites/props/prop_s2_moss_rocks.webp",
  prop_s2_tree_stump: "assets/sprites/props/prop_s2_tree_stump.webp",
  prop_s2_vines_a: "assets/sprites/props/prop_s2_vines_a.webp",
  prop_s2_vines_b: "assets/sprites/props/prop_s2_vines_b.webp",
  prop_s3_banquet_table: "assets/sprites/props/prop_s3_banquet_table.webp",
  prop_s3_canopic_trio: "assets/sprites/props/prop_s3_canopic_trio.webp",
  prop_s3_brazier_stand: "assets/sprites/props/prop_s3_brazier_stand.webp",
  prop_s3_chests_baskets: "assets/sprites/props/prop_s3_chests_baskets.webp",
  prop_s3_royal_stool: "assets/sprites/props/prop_s3_royal_stool.webp",
  prop_s3_broken_amphorae: "assets/sprites/props/prop_s3_broken_amphorae.webp",
  prop_s3_royal_banner: "assets/sprites/props/prop_s3_royal_banner.webp",
  prop_s3_lotus_sconce: "assets/sprites/props/prop_s3_lotus_sconce.webp",
  prop_s3_weapon_rack: "assets/sprites/props/prop_s3_weapon_rack.webp",
  prop_s3_chandelier: "assets/sprites/props/prop_s3_chandelier.webp",
  prop_s3_gold_chains: "assets/sprites/props/prop_s3_gold_chains.webp",
  prop_s3_crimson_drape: "assets/sprites/props/prop_s3_crimson_drape.webp",
  // Hollowed Court prop sheet (input/stage4/stage4_props_sheet.jpeg).
  // Vessel/pedestal-looking cells are deliberately NOT packed so decor
  // never gets confused with the detonating vessel hazard.
  prop_s4_shrouded_sarcophagus: "assets/sprites/props/prop_s4_shrouded_sarcophagus.webp",
  prop_s4_broken_canopic: "assets/sprites/props/prop_s4_broken_canopic.webp",
  prop_s4_pharaoh_bust: "assets/sprites/props/prop_s4_pharaoh_bust.webp",
  prop_s4_door_ring_plate: "assets/sprites/props/prop_s4_door_ring_plate.webp",
  prop_s4_banner: "assets/sprites/props/prop_s4_banner.webp",
  prop_s4_incense_bracket: "assets/sprites/props/prop_s4_incense_bracket.webp",
  prop_s4_broken_bolt: "assets/sprites/props/prop_s4_broken_bolt.webp",
  prop_s4_hanging_chains: "assets/sprites/props/prop_s4_hanging_chains.webp",
  prop_s4_hanging_bell: "assets/sprites/props/prop_s4_hanging_bell.webp",
  prop_s4_drape: "assets/sprites/props/prop_s4_drape.webp",
  prop_s4_rubble_corner: "assets/sprites/props/prop_s4_rubble_corner.webp",
  // Uncharted Hull prop sheet (input/stage5/stage5_props_sheet.jpeg).
  prop_s5_supply_crate: "assets/sprites/props/prop_s5_supply_crate.webp",
  prop_s5_nav_console: "assets/sprites/props/prop_s5_nav_console.webp",
  prop_s5_incubator_pod: "assets/sprites/props/prop_s5_incubator_pod.webp",
  prop_s5_pipe_bundle: "assets/sprites/props/prop_s5_pipe_bundle.webp",
  prop_s5_workbench: "assets/sprites/props/prop_s5_workbench.webp",
  prop_s5_hatch_round: "assets/sprites/props/prop_s5_hatch_round.webp",
  prop_s5_piston_actuator: "assets/sprites/props/prop_s5_piston_actuator.webp",
  prop_s5_claw_arm: "assets/sprites/props/prop_s5_claw_arm.webp",
  prop_s5_signal_strip: "assets/sprites/props/prop_s5_signal_strip.webp",
  prop_s5_ceiling_rail: "assets/sprites/props/prop_s5_ceiling_rail.webp",
  prop_s5_arch_truss: "assets/sprites/props/prop_s5_arch_truss.webp",
  prop_s5_cable_bundle: "assets/sprites/props/prop_s5_cable_bundle.webp",
  prop_s5_ceiling_light: "assets/sprites/props/prop_s5_ceiling_light.webp",
};

// Uncharted Hull platform kit (input/stage5/stage5_platforms_*.jpeg).
// Level 5 draws these sprite pieces over the procedural platform tiles so
// the hull decks replace the stone-block platforms of Stages 1-4. No JSON
// manifests — plain images sized at draw time.
const PLATFORM_FILES = {
  hull_deck_left: "assets/sprites/platforms/hull_deck_left.webp",
  hull_deck_mid: "assets/sprites/platforms/hull_deck_mid.webp",
  hull_deck_right: "assets/sprites/platforms/hull_deck_right.webp",
  hull_block_left: "assets/sprites/platforms/hull_block_left.webp",
  hull_block_mid: "assets/sprites/platforms/hull_block_mid.webp",
  hull_block_right: "assets/sprites/platforms/hull_block_right.webp",
  hull_block_corner: "assets/sprites/platforms/hull_block_corner.webp",
  hull_step_platform: "assets/sprites/platforms/hull_step_platform.webp",
  hull_strip_thin: "assets/sprites/platforms/hull_strip_thin.webp",
  hull_strip_thick: "assets/sprites/platforms/hull_strip_thick.webp",
  hull_strip_under: "assets/sprites/platforms/hull_strip_under.webp",
  hull_strip_support: "assets/sprites/platforms/hull_strip_support.webp",
};

export class SpriteAtlas {
  constructor() {
    const rawBase = import.meta.env?.BASE_URL || "./";
    this.baseUrl = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    this.sheets = {};
    this.images = {};
    this._sandPattern = null;
    this._sandPatternCtx = null;
    this._level2BgPattern = null;
    this._level2BgPatternCtx = null;
    this._level3BgPattern = null;
    this._level3BgPatternCtx = null;
    this._level4BgPattern = null;
    this._level4BgPatternCtx = null;
    this._veiledBgCache = {};
    this._flashCanvas = null;
    this._flashCtx = null;
  }

  loadAll() {
    this._loadSheet("main_character", "assets/sprites/main_character");
    this._loadSheet("player_shotgun", "assets/sprites/player_shotgun");
    this._loadSheet("player_pistol", "assets/sprites/player_pistol");
    this._loadSheet("player_scepter", "assets/sprites/player_scepter");
    this._loadSheet("scepter_bolt", "assets/sprites/scepter_bolt");
    this._loadSheet("max_speed", "assets/sprites/max_speed");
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
    this._loadSheet("elite_coffin", "assets/sprites/elite_coffin");
    this._loadSheet("water_pit", "assets/sprites/water_pit");
    this._loadSheet("wave_trap", "assets/sprites/wave_trap");
    this._loadSheet("croc", "assets/sprites/croc");
    this._loadSheet("damp_mummy", "assets/sprites/damp_mummy");
    this._loadSheet("spearcroc", "assets/sprites/spearcroc");
    this._loadSheet("snake", "assets/sprites/snake");
    this._loadSheet("snake_venom", "assets/sprites/snake_venom");
    this._loadSheet("toad", "assets/sprites/toad");
    this._loadSheet("fire_grates", "assets/sprites/fire_grates");
    this._loadSheet("swinging_blade", "assets/sprites/swinging_blade");
    this._loadSheet("gilded_sphinx", "assets/sprites/gilded_sphinx");
    this._loadSheet("bastet_dancer", "assets/sprites/bastet_dancer");
    this._loadSheet("censer_mummy", "assets/sprites/censer_mummy");
    this._loadSheet("painted_ushabti", "assets/sprites/painted_ushabti");
    this._loadSheet("brazier_beetle", "assets/sprites/brazier_beetle");
    // Level 4: The Hollowed Court (packed via `npm run pack-assets -- --only-stage4`)
    this._loadSheet("husked_pharaoh", "assets/sprites/husked_pharaoh");
    this._loadSheet("crowned_wraith", "assets/sprites/crowned_wraith");
    this._loadSheet("crown_amalgam", "assets/sprites/crown_amalgam");
    this._loadSheet("split_mask_cantor", "assets/sprites/split_mask_cantor");
    this._loadSheet("ossuary_wheel", "assets/sprites/ossuary_wheel");
    this._loadSheet("weeping_stele", "assets/sprites/weeping_stele");
    this._loadSheet("sovereign_reliquary", "assets/sprites/sovereign_reliquary");
    this._loadSheet("weeping_mask_effigy", "assets/sprites/weeping_mask_effigy");
    this._loadSheet("spirit_crescent", "assets/sprites/spirit_crescent");
    this._loadSheet("curse_trigger", "assets/sprites/curse_trigger");
    this._loadSheet("vessel_plinth", "assets/sprites/vessel_plinth");
    // Pursuing Curse wraith (all stages; packed via --only-cursechase)
    this._loadSheet("curse_chase", "assets/sprites/curse_chase");
    // Uncharted Hull (Stage 5) — enemies, hazards, portal & VFX
    // (packed via `npm run pack-stage5`).
    this._loadSheet("weld_skitter", "assets/sprites/weld_skitter");
    this._loadSheet("optic_orb", "assets/sprites/optic_orb");
    this._loadSheet("aegis_automaton", "assets/sprites/aegis_automaton");
    this._loadSheet("grav_mine", "assets/sprites/grav_mine");
    this._loadSheet("rail_cutter", "assets/sprites/rail_cutter");
    this._loadSheet("blink_sentinel", "assets/sprites/blink_sentinel");
    this._loadSheet("pulse_pylon", "assets/sprites/pulse_pylon");
    this._loadSheet("gate_arbiter", "assets/sprites/gate_arbiter");
    this._loadSheet("laser_sweep", "assets/sprites/laser_sweep");
    this._loadSheet("grav_flux_vent", "assets/sprites/grav_flux_vent");
    this._loadSheet("star_gate_portal", "assets/sprites/star_gate_portal");
    this._loadSheet("stage5_vfx", "assets/sprites/stage5_vfx");
    this._loadImage("sand", "assets/textures/sand.webp");
    this._loadImage("pyramid_bg", "assets/textures/pyramid_background.webp");
    this._loadImage("stage2_bg", "assets/textures/stage2_background.webp");
    this._loadImage("stage3_bg", "assets/textures/stage3_background.webp");
    this._loadImage("stage4_bg", "assets/textures/stage4_background.webp");
    this._loadImage("town_bg", "assets/textures/town_background.webp");

    for (const [key, rel] of Object.entries(PROP_FILES)) {
      this._loadImage(key, rel);
    }
    for (const [key, rel] of Object.entries(PLATFORM_FILES)) {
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

  // Tomb backdrops are baked once at a reduced resolution (longest side 1024)
  // with the dark veil pre-composited. Level 1 is drawn as a single
  // screen-locked cover blit; Levels 2 and 3 use the baked canvas as a
  // repeating, parallax-scrolling pattern.
  _getVeiledBgImage(key, veilColor, maxDim = 1024) {
    const entry = this.images[key];
    const img = entry && entry.loaded ? entry.img : null;
    if (!img) return null;
    const cached = this._veiledBgCache[key];
    if (cached) return cached;
    const srcW = img.naturalWidth || img.width || 1024;
    const srcH = img.naturalHeight || img.height || 576;
    const dimScale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(srcW * dimScale));
    canvas.height = Math.max(1, Math.round(srcH * dimScale));
    const g = canvas.getContext("2d");
    // Bake the subtle dark veil into the backdrop texture once so each frame
    // only needs a single opaque fill/blit instead of two full-screen passes.
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    g.fillStyle = veilColor;
    g.fillRect(0, 0, canvas.width, canvas.height);
    this._veiledBgCache[key] = canvas;
    return canvas;
  }

  getTombBgImage(stage) {
    if (stage === 4) {
      return this._getVeiledBgImage("stage4_bg", "rgba(18, 14, 26, 0.50)");
    }
    if (stage === 3) {
      return this._getVeiledBgImage("stage3_bg", "rgba(22, 16, 12, 0.50)");
    }
    if (stage === 2) {
      return this._getVeiledBgImage("stage2_bg", "rgba(16, 20, 26, 0.50)");
    }
    return this._getVeiledBgImage("pyramid_bg", "rgba(22, 24, 30, 0.56)");
  }

  getLevel2BgPattern(ctx) {
    const img = this._getVeiledBgImage("stage2_bg", "rgba(16, 20, 26, 0.50)");
    if (!img) return null;
    if (this._level2BgPattern && this._level2BgPatternCtx === ctx) {
      return this._level2BgPattern;
    }
    const pat = ctx.createPattern(img, "repeat");
    this._level2BgPattern = pat;
    this._level2BgPatternCtx = ctx;
    return pat;
  }

  getLevel3BgPattern(ctx) {
    const img = this._getVeiledBgImage("stage3_bg", "rgba(22, 16, 12, 0.50)");
    if (!img) return null;
    if (this._level3BgPattern && this._level3BgPatternCtx === ctx) {
      return this._level3BgPattern;
    }
    const pat = ctx.createPattern(img, "repeat");
    this._level3BgPattern = pat;
    this._level3BgPatternCtx = ctx;
    return pat;
  }

  getLevel4BgPattern(ctx) {
    const img = this._getVeiledBgImage("stage4_bg", "rgba(18, 14, 26, 0.50)");
    if (!img) return null;
    if (this._level4BgPattern && this._level4BgPatternCtx === ctx) {
      return this._level4BgPattern;
    }
    const pat = ctx.createPattern(img, "repeat");
    this._level4BgPattern = pat;
    this._level4BgPatternCtx = ctx;
    return pat;
  }

  drawFrame(ctx, sheetName, frameIdx, x, y, targetBodyH, flipX = false) {
    const s = this.sheets[sheetName];
    if (!s || !s.imgLoaded || !s.manifest) return false;
    const m = s.manifest;
    const idx = Math.max(0, Math.min(m.frameCount - 1, Math.floor(frameIdx)));
    const col = idx % m.cols;
    const row = Math.floor(idx / m.cols);
    const sx = col * m.cellW;
    const sy = row * m.cellH;
    const scale = targetBodyH / (m.bodyHeight || m.cellH);
    const dw = m.cellW * scale;
    const dh = m.cellH * scale;
    const ax = m.anchorX * scale;
    const ay = m.anchorY * scale;

    if (!flipX) {
      ctx.drawImage(s.img, sx, sy, m.cellW, m.cellH, x - ax, y - ay, dw, dh);
      return true;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(s.img, sx, sy, m.cellW, m.cellH, -ax, -ay, dw, dh);
    ctx.restore();
    return true;
  }

  _resolveAnimFrame(m, animName, animTime) {
    const clip = m.clips[animName] || Object.values(m.clips)[0];
    if (!clip) return null;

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
    return { sx: col * m.cellW, sy: row * m.cellH };
  }

  drawAnim(ctx, sheetName, animName, animTime, x, y, targetBodyH, flipX = false) {
    const s = this.sheets[sheetName];
    if (!s || !s.imgLoaded || !s.manifest) return false;
    const m = s.manifest;
    const frame = this._resolveAnimFrame(m, animName, animTime);
    if (!frame) return false;

    const scale = targetBodyH / (m.bodyHeight || m.cellH);
    const dw = m.cellW * scale;
    const dh = m.cellH * scale;
    const ax = m.anchorX * scale;
    const ay = m.anchorY * scale;

    if (!flipX) {
      ctx.drawImage(s.img, frame.sx, frame.sy, m.cellW, m.cellH, x - ax, y - ay, dw, dh);
      return true;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(s.img, frame.sx, frame.sy, m.cellW, m.cellH, -ax, -ay, dw, dh);
    ctx.restore();
    return true;
  }

  drawAnimFlashed(
    ctx,
    sheetName,
    animName,
    animTime,
    x,
    y,
    targetBodyH,
    flipX = false,
    flashAlpha = 0.55,
  ) {
    const s = this.sheets[sheetName];
    if (!s || !s.imgLoaded || !s.manifest) return false;
    const m = s.manifest;
    const frame = this._resolveAnimFrame(m, animName, animTime);
    if (!frame) return false;

    if (!this._flashCanvas) {
      this._flashCanvas = document.createElement("canvas");
      this._flashCtx = this._flashCanvas.getContext("2d");
    }
    const fc = this._flashCanvas;
    const fctx = this._flashCtx;
    if (fc.width < m.cellW) fc.width = m.cellW;
    if (fc.height < m.cellH) fc.height = m.cellH;

    fctx.globalCompositeOperation = "source-over";
    fctx.globalAlpha = 1;
    fctx.clearRect(0, 0, m.cellW, m.cellH);
    fctx.drawImage(s.img, frame.sx, frame.sy, m.cellW, m.cellH, 0, 0, m.cellW, m.cellH);
    fctx.globalCompositeOperation = "source-atop";
    fctx.fillStyle = "#ffffff";
    fctx.globalAlpha = flashAlpha;
    fctx.fillRect(0, 0, m.cellW, m.cellH);
    fctx.globalCompositeOperation = "source-over";
    fctx.globalAlpha = 1;

    const scale = targetBodyH / (m.bodyHeight || m.cellH);
    const dw = m.cellW * scale;
    const dh = m.cellH * scale;
    const ax = m.anchorX * scale;
    const ay = m.anchorY * scale;

    if (!flipX) {
      ctx.drawImage(fc, 0, 0, m.cellW, m.cellH, x - ax, y - ay, dw, dh);
      return true;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(fc, 0, 0, m.cellW, m.cellH, -ax, -ay, dw, dh);
    ctx.restore();
    return true;
  }
}

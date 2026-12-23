import { getRelicIconSvg } from "../render/RelicIcons.js";
import { ENEMY_DEFS } from "../entities/Scarab.js";
import { bargainDiscount } from "../systems/RelicHooks.js";
import { SHOP_GEAR_TYPES } from "../systems/Inventory.js";
import relicsBatch1 from "../data/relics_batch1.json";
import relicsBatch2 from "../data/relics_batch2.json";
import { relicSheetLibrary } from "../render/RelicSheetLibrary.js";

const RAW_BASE = import.meta.env?.BASE_URL || "./";
const ASSET_BASE = RAW_BASE.endsWith("/") ? RAW_BASE : `${RAW_BASE}/`;
const uiUrl = (file) => `${ASSET_BASE}assets/ui/${file}`;
const texUrl = (file) => `${ASSET_BASE}assets/textures/${file}`;

// Field-Journal UI kit: expose packed webp assets to CSS as custom properties
// (style.css can't resolve public/ paths safely on GitHub Pages subpaths).
if (typeof document !== "undefined") {
  const rootStyle = document.documentElement.style;
  const cssVars = {
    "--ui-console-frame": "ui_console_frame.webp",
    "--ui-scroll-panel": "ui_scroll_panel.webp",
    "--ui-pill-wide": "ui_pill_wide.webp",
    "--ui-pill-med": "ui_pill_med.webp",
    "--ui-pip-filled": "ui_pip_filled.webp",
    "--ui-pip-empty": "ui_pip_empty.webp",
    "--ui-pip-max": "ui_pip_max.webp",
    "--ui-btn-normal": "ui_btn_normal.webp",
    "--ui-btn-hover": "ui_btn_hover.webp",
    "--ui-btn-pressed": "ui_btn_pressed.webp",
    "--ui-btn-disabled": "ui_btn_disabled.webp",
    "--ui-stamp-neutral": "ui_btn_stamp_neutral.webp",
    "--ui-stamp-gold": "ui_btn_stamp_gold.webp",
    "--ui-stamp-danger": "ui_btn_stamp_danger.webp",
    "--ui-tab-idle": "ui_tab_idle.webp",
    "--ui-tab-active": "ui_tab_active.webp",
    "--ui-item-card": "ui_item_card.webp",
    "--ui-card-rect": "inv_card_rect.webp",
    "--ui-parchment-panel": "inv_panel_parchment.webp",
    "--ui-inset-well": "ui_inset_well.webp",
    "--ui-tab-rect": "inv_tab_rect.webp",
    "--ui-tab-small": "inv_tab_small.webp",
    "--ui-banner-ribbon": "inv_banner_ribbon.webp",
    "--ui-banner-swift": "ui_banner_swift.webp",
    "--ui-divider-brass": "ui_divider_brass.webp",
    "--ui-seal-gold": "ui_seal_gold.webp",
    "--ui-socket-empty": "ui_socket_empty.webp",
    "--ui-socket-filled": "ui_socket_filled.webp",
    "--ui-socket-locked": "ui_socket_locked.webp",
    "--ui-frame-common": "ui_frame_common.webp",
    "--ui-frame-gilded": "ui_frame_gilded.webp",
    "--ui-frame-royal": "ui_frame_royal.webp",
    "--ui-frame-mythic": "ui_frame_mythic.webp",
    "--ui-frame-cursed": "ui_frame_cursed.webp",
  };
  // Resolve to ABSOLUTE hrefs: relative url() tokens inside custom properties
  // resolve against the stylesheet that uses them (the built CSS bundle sits
  // in /assets/), which doubled the path to /assets/assets/ui/… → 404 on the
  // deployed site. Anchoring to document.baseURI keeps it correct everywhere.
  for (const [cssVar, file] of Object.entries(cssVars)) {
    const abs = new URL(uiUrl(file), document.baseURI).href;
    rootStyle.setProperty(cssVar, `url("${abs}")`);
  }
}

function rarityLabel(rarity) {
  if (rarity === "cursed") return "☠ FORBIDDEN";
  if (rarity === "mythic") return "✦ MYTHIC";
  if (rarity === "royal") return "★★ ROYAL";
  if (rarity === "gilded") return "★ RARE";
  return "COMMON";
}

// Compendium hazard gating: a hazard is only documented once the player has
// reached a stage its label references. "All Levels"/"Any Level" hazards are
// always known.
function hazardStageKnown(h, unlockedLevel) {
  const nums = (h.stage.match(/\d+/g) || []).map(Number);
  return nums.length === 0 || nums.every((n) => n <= unlockedLevel);
}

// ==================== Compendium Data ====================

// Display names for the gear pieces relics bind to.
const GEAR_LABELS = {
  shotgun: "Shotgun",
  pistol: "Pistol",
  scepter: "Scepter",
  pickaxe: "Pickaxe",
  boots: "Boots",
  vest: "Vest",
  flare: "Flare",
  grapple: "Grapple",
  universal: "Universal",
};

// Small at-a-glance glyphs for each gear track (outfitter cards + refills).
// Flare/grapple match the HUD tool badges so the whole game reads the same.
const GEAR_ICONS = {
  speed_shoes: "👟",
  jump_boots: "🥾",
  pickaxe: "⛏️",
  reinforced_vest: "🦺",
  shotgun_bore: "💥",
  shell_loops: "⛓️",
  pistol: "🔫",
  scepter: "🪄",
  flare: "🔥",
  grapple: "⚓",
};

// Which gear-card track (gear.json upgrade id) belongs to each gear card
// shown in the Loadout screen.
const LOADOUT_TRACK_BY_GEAR = {
  shotgun: "shotgun_bore",
  shotgun_bore: "shotgun_bore",
  pistol: "pistol",
  scepter: "scepter",
  speed_shoes: "speed_shoes",
  jump_boots: "jump_boots",
  pickaxe: "pickaxe",
  reinforced_vest: "reinforced_vest",
  flare: "flare",
  grapple: "grapple",
};

const COMPENDIUM_TABS = [
  { id: "bestiary", label: "Beasts" },
  { id: "hazards", label: "Hazards" },
  { id: "relics", label: "Relics" },
  { id: "gear", label: "Gear & Upgrades" },
  { id: "tombs", label: "Tombs & Dangers" },
];

const COMPENDIUM_BESTIARY_GROUPS = [
  { label: "Level 1 — Outer Sand", kinds: ["scarab", "mummy", "anubis", "scorpion", "elite_anubis"] },
  { label: "Level 2 — Flooded Vaults", kinds: ["croc", "spearcroc", "snake", "toad", "damp_mummy", "elite_spearcroc"] },
  {
    label: "Level 3 — Noble Tombs",
    kinds: ["painted_ushabti", "brazier_beetle", "bastet_dancer", "censer_mummy", "gilded_sphinx", "enhanced_bastet_dancer", "elite_gilded_sphinx"],
  },
  {
    label: "Level 4 — The Hollowed Court",
    kinds: ["husked_pharaoh", "crowned_wraith", "crown_amalgam", "split_mask_cantor", "ossuary_wheel", "weeping_stele", "elite_husked_pharaoh"],
  },
  {
    label: "Level 5 — The Uncharted Hull",
    kinds: ["weld_skitter", "optic_orb", "aegis_automaton", "grav_mine", "rail_cutter", "blink_sentinel", "pulse_pylon", "phase_bastet_dancer", "elite_aegis_automaton", "gate_arbiter"],
  },
];

const COMPENDIUM_BESTIARY = {
  scarab: {
    name: "Tomb Scarab",
    blurb: "A skittering husk that patrols in straight lines and charges the moment it spots you. Harmless alone, deadly in a swarm.",
  },
  mummy: {
    name: "Tomb Mummy",
    blurb: "A slow, bandaged bruiser with a long swing. Telegraph the swipe, step in, and punish the recovery.",
  },
  anubis: {
    name: "Jackal of Anubis",
    blurb: "An agile jackal-headed guardian with a fast lunge that hits for 2. Keep your distance or dodge-roll through it.",
  },
  scorpion: {
    name: "Tomb Scorpion",
    blurb: "Hangs back and fires stingers from across the room. Close the gap fast or strafe the bolts.",
  },
  elite_anubis: {
    name: "Elite Jackal Guard",
    blurb: "A towering elite guardian with 20 HP and brutal knockback. Elite Rooms stack it with the best Level 1 loot.",
  },
  croc: {
    name: "Vault Crocodile",
    blurb: "The fastest charger of the flooded level. Ambushes from the waterline — watch the shadows.",
  },
  spearcroc: {
    name: "Spear-Croc",
    blurb: "An armoured crocodile that thrusts a spear well beyond arm's reach. Too far to poke, too close to relax.",
  },
  snake: {
    name: "Venom Serpent",
    blurb: "Keeps its distance and spits venom bolts at range. Kill it early or fight it through cover.",
  },
  toad: {
    name: "Damp Toad",
    blurb: "Hops erratically to ruin your aim. Its touch inflicts Damp, stacking movement slow on your expedition.",
  },
  damp_mummy: {
    name: "Damp Mummy",
    blurb: "Soaked but tough (7 HP). Its swipes inflict Damp stacks that slow you to a crawl the longer you linger.",
  },
  elite_spearcroc: {
    name: "Elite Spear-Croc",
    blurb: "A 30-HP elite crocodile guarding Level 2's richest Elite Rooms. Bring the Shotgun Bore upgrades.",
  },
  painted_ushabti: {
    name: "Painted Ushabti",
    blurb: "A funerary figurine that stands perfectly still — until you come close. Then it wakes fast and hits fast.",
  },
  brazier_beetle: {
    name: "Brazier Beetle",
    blurb: "A living firebomb that explodes when it attacks and when it dies. Finish it with point-blank shotgun blasts from range.",
  },
  bastet_dancer: {
    name: "Bastet Dancer",
    blurb: "Clings motionless to a wall until you get close — then telegraphs and leaps a long way onto you. Don't let it follow you up floors.",
  },
  censer_mummy: {
    name: "Censer Mummy",
    blurb: "Swings a burning censer — fiery melee blows that hit for 3 and ignite BURNING (1 HP/s for 3s). Running into it burns too. Never trade hits with it.",
  },
  gilded_sphinx: {
    name: "Gilded Sphinx",
    blurb: "A hybrid nightmare: solar fire-breath at range, raking claws up close. Fight it at the range you control.",
  },
  enhanced_bastet_dancer: {
    name: "Enhanced Bastet Dancer",
    blurb: "Perched in the ceiling rafters with zero leash. Drops on you the instant you claim a Cursed relic — then never stops chasing, hopping up floors after you.",
  },
  elite_gilded_sphinx: {
    name: "Elite Gilded Sphinx",
    blurb: "A 40-HP elite sphinx — the toughest guardian in the pyramid. Full Shell Loops and Bore upgrades recommended.",
  },
  husked_pharaoh: {
    name: "Husked Pharaoh",
    blurb: "A hollow royal shell wrapped in tarnished gold. Heavy hits, heavy knockback resist — stun it and keep your distance when it winds up.",
  },
  crowned_wraith: {
    name: "Crowned Wraith",
    blurb: "A spectral king perched overhead. It telegraphs a long swoop before diving — sidestep the first leap and punish the landing.",
  },
  crown_amalgam: {
    name: "Crown Amalgam",
    blurb: "A scuttling mass of fused crowns. Fast and springy; it pounces from perch to floor. Never let it corner you.",
  },
  split_mask_cantor: {
    name: "Split Mask Cantor",
    blurb: "Keeps its distance and chants arcane bolts at you. Close the gap fast or strafe its cast — it can't fight up close.",
  },
  ossuary_wheel: {
    name: "Ossuary Wheel",
    blurb: "A rolling ring of bone that builds speed as it charges. Jump the roll, then strike while it's spinning down.",
  },
  weeping_stele: {
    name: "Weeping Stele",
    blurb: "A dormant carved sentinel leaking arcane tears. It sleeps until you approach — kill it before it wakes and summons.",
  },
  elite_husked_pharaoh: {
    name: "Elite Husked Pharaoh",
    blurb: "A 42-HP elite hollow king guarding Level 4's Elite Rooms. Bring full Shell Loops — its blows hit for 3.",
  },
  weld_skitter: {
    name: "Weld-Skitter",
    blurb: "A maintenance husk that sprints along deck plating and pounces with a crack of arc sparks. Fast but frail — kill it at range or dodge the leap.",
  },
  optic_orb: {
    name: "Optic Orb",
    blurb: "A hovering sniper drone that holds high altitude and rains ion bolts down on you. It backs off when crowded — rush it or strafe its shots.",
  },
  aegis_automaton: {
    name: "Aegis Automaton",
    blurb: "A slow tomb-guardian construct with near-total knockback resist. Its telegraphed swings hit for 2 — stun it, then punish the recovery.",
  },
  grav_mine: {
    name: "Grav-Mine",
    blurb: "A dormant tether-mine that detonates on attack and on death (86px blast). Kill it from outside the ring — never with a point-blank finisher.",
  },
  rail_cutter: {
    name: "Rail-Cutter",
    blurb: "A ceiling-mounted cutter that rides the rafters, then dive-slashes you and climbs back up. Sidestep the dive and strike while it hangs low.",
  },
  blink_sentinel: {
    name: "Blink-Sentinel",
    blurb: "A phase-shifting duelist that blinks straight to your flank from across the deck — it closes distance by teleporting, not walking. Track its cyan shimmer — the teleport always lands with an attack follow-up.",
  },
  phase_bastet_dancer: {
    name: "Phase Bastet Dancer",
    blurb: "The Treasure Gauntlet's rafter lurker returns, phase-shifted by hull tech: tougher, faster, and hitting harder than the Enhanced Bastet you faced below. Only the gauntlet's Cursed pedestal wakes it.",
  },
  pulse_pylon: {
    name: "Pulse-Pylon",
    blurb: "A dormant hull turret that wakes when you enter its sightline and slams ion volleys across the deck. Take it out before it charges — or use cover.",
  },
  elite_aegis_automaton: {
    name: "Elite Aegis Automaton",
    blurb: "A 46-HP elite guardian construct sealing Level 5's Locked Tombs. Hits for 3 with heavy knockback — full Shell Loops recommended.",
  },
  gate_arbiter: {
    name: "Gate-Arbiter",
    blurb: "The buried ship's arbiter, warden of the Star-Gates. (Not yet encountered — the hull's deepest systems still sleep.)",
  },
};

const COMPENDIUM_STALKER = {
  name: "Curse Stalker",
  stage: "Any Level",
  blurb:
    "The tomb's hidden countdown made flesh. When the dive timer runs out, the Stalker spawns and hunts you relentlessly. Stun it with a Magnesium Flare — or extract before it wakes.",
};

const COMPENDIUM_HAZARDS = [
  {
    icon: "🏹",
    name: "Wall Arrow Trap",
    stage: "Level 1",
    text: "Red-telegraphed pressure sensors trip volleys of arrows from the wall. Watch for the red glint before you step. The Brass Weight-Stone delays triggers by 0.25s; the Star-Chart Astrolabe shuts all traps off for 1s when they enter view.",
  },
  {
    icon: "🌊",
    name: "Wave Sluice Trap",
    stage: "Level 2",
    text: "Pressurised sluices fire wave-traps along the floor. Jump them — or eat the spray and lose your footing.",
  },
  {
    icon: "💦",
    name: "Gushing Water Pits",
    stage: "Level 2",
    text: "Flooded pits surge through the vaults. The Sandstone Wedge widens safe standing ledges by 1 tile; the Sluice-Master's Valve slows surge speed by 20%.",
  },
  {
    icon: "🔥",
    name: "Flame-Grates",
    stage: "Level 3",
    text: "Floor grates cycle: telegraph glow → flame burst → dormant window. The Bronze Counterweight stretches dormant windows by 0.3s. Looting a Rare-or-better relic re-ignites every nearby grate in alternating waves — run.",
  },
  {
    icon: "⚔️",
    name: "Bronze Pendulums",
    stage: "Level 3",
    text: "Swinging blades sweep the mid-air jump lanes. They snap free the moment a Mythic or Cursed relic is taken. The Bronze Counterweight slows them by 20%.",
  },
  {
    icon: "🌀",
    name: "Curse Trigger Plates",
    stage: "Level 4",
    text: "Hollowed glyph plates set into the court floors. Step on one and its curse flare briefly wakes a Curse Stalker that hunts you until you extract. Stun it with Flares [Q] — or simply don't stand on the shimmering plates.",
  },
  {
    icon: "🏺",
    name: "Detonating Vessel Plinths",
    stage: "Level 4",
    text: "Obsidian plinths crowned with sealed ritual vessels. Approach within a step and the fuse lights — back out fast or eat a 2-HP blast and heavy knockback. Each vessel detonates once, then the plinth is rubble.",
  },
  {
    icon: "🎭",
    name: "Weeping Mask Effigies",
    stage: "Level 4",
    text: "Masked effigies mounted on the court walls, weeping violet tears. When you enter their sightline they loose a spirit crescent that tracks your position. Break line of sight or roll through the crescent.",
  },
  {
    icon: "🔦",
    name: "Laser Sweeps",
    stage: "Level 5",
    text: "Wall-mounted emitters sweeping crimson beams across the hull corridors. The beam tip slides back and forth — time your crossing between sweeps, or drop to a lower deck.",
  },
  {
    icon: "🌀",
    name: "Grav-Flux Vents",
    stage: "Level 5",
    text: "Stacked floor grates that sputter cyan before erupting into an updraft column. Every vent run is rigged — riding one throws you at the ceiling spine strips or the flyers hovering overhead. Pick your launches carefully.",
  },
  {
    icon: "🔻",
    name: "Ceiling Spine Strips",
    stage: "Level 5",
    text: "Crimson-edged spike rails bolted to the hull ceiling directly above vent runs. A grav-flux launch that carries you too high slams you back down for 2 damage — drop short, roll through, or kill the flyers waiting up there.",
  },
  {
    icon: "🪦",
    name: "Cursed Crypts",
    stage: "All Levels",
    text: "Sealed sarcophagi guarded by a Simon-Says trial: step onto the glyph tiles in the order they flash (6–8 steps, tightening window per level). Succeed and MAX SPEED ignites as Royal-tier loot pours out; fail and an elite guardian unseals the gate (it drops loot, but no momentum).",
  },
  {
    icon: "🏛️",
    name: "Plinth Gauntlets",
    stage: "Level 3 & 4",
    text: "Three-Plinth vaults where grabbing loot escalates the tomb: Rare → enhanced Flame-Grates, Mythic → loose Pendulums, Cursed → everything at once plus a rafted Bastet-Dancer drop. Greed has a body count.",
  },
  {
    icon: "⏳",
    name: "The Stalker Timer",
    stage: "All Levels",
    text: "Every dive runs a hidden countdown that shrinks as your expedition grows. Let it hit zero and the Curse Stalker wakes. Sand-Dial of Thoth, Jackal's Warning Bell and Anubis's Incense Censer all buy extra seconds.",
  },
];

function escapeAttr(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function scrollBtnHtml({ id, img, hoverImg = null, label = null, focusKey = null, extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const labelHtml = label ? `<span class="scroll-btn-label">${label}</span>` : "";
  const aria = escapeAttr(label || id || "button");
  // Field-Journal stamp kit: dormant buttons rest on the neutral stamp and
  // light up with the gold stamp on hover (hoverImg overlay); danger keeps
  // its own art; anything else uses the parchment plate button.
  const variant = img.includes("stamp_gold")
    ? "btn-variant-gold"
    : img.includes("stamp_danger")
      ? "btn-variant-danger"
      : "btn-variant-plate";
  const hoverHtml = hoverImg
    ? `<img class="scroll-btn-hover-art" src="${uiUrl(hoverImg)}" alt="" draggable="false" />`
    : "";
  return `
    <button class="scroll-btn ${variant} ${extraClass}" ${id ? `id="${id}"` : ""} ${fk} type="button" aria-label="${aria}">
      <img src="${uiUrl(img)}" alt="" draggable="false" />
      ${hoverHtml}
      ${labelHtml}
    </button>
  `;
}

function iconBtnHtml({ id, img, title, focusKey = null, muted = false, glyph = "", extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const mutedTag = muted ? `<span class="icon-btn-strike" aria-hidden="true"></span>` : "";
  const glyphHtml = glyph ? `<span class="icon-btn-glyph" aria-hidden="true">${glyph}</span>` : "";
  return `
    <button class="icon-btn ${muted ? "is-muted" : ""} ${extraClass}" ${id ? `id="${id}"` : ""} ${fk} type="button" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}">
      <img src="${uiUrl(img)}" alt="" draggable="false" />
      ${glyphHtml}
      ${mutedTag}
    </button>
  `;
}

// Field-Journal asset-backed controls. Every modal button is drawn from
// public/assets/ui art: stamp plates for wide/primary/destructive actions,
// medallions for buy/sell/row actions, scarab-toggle levers for switches,
// keycaps for step controls, hanging-banner tabs for tab rows.

// Long parchment/brass plate button (ui_btn_stamp_neutral/gold/danger).
function plateBtnHtml({
  id = null,
  variant = "neutral",
  label,
  focusKey = null,
  extraClass = "",
  disabled = false,
  title = null,
}) {
  const img =
    variant === "gold"
      ? "ui_btn_stamp_gold.webp"
      : variant === "danger"
        ? "ui_btn_stamp_danger.webp"
        : "ui_btn_stamp_neutral.webp";
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const idAttr = id ? `id="${id}"` : "";
  const titleAttr = title ? `title="${escapeAttr(title)}"` : "";
  const aria = escapeAttr(title || String(label || "").replace(/<[^>]*>/g, ""));
  return `
    <button class="ui-plate-btn ui-plate-${variant} ${extraClass}" ${idAttr} ${fk} type="button" aria-label="${aria}" ${titleAttr} ${disabled ? "disabled" : ""}>
      <img class="ui-btn-art" src="${uiUrl(img)}" alt="" draggable="false" />
      <span class="ui-btn-text">${label}</span>
    </button>
  `;
}

// Round medallion button (gold = buy/primary, bronze = sell/secondary,
// close = dismiss/back). Text is printed on the disc.
function medallionBtnHtml({
  id = null,
  kind = "gold",
  labelHtml,
  focusKey = null,
  extraClass = "",
  disabled = false,
  title = null,
  ariaLabel = null,
}) {
  const img =
    kind === "bronze"
      ? "ui_medallion_bronze.webp"
      : kind === "close"
        ? "ui_medallion_close.webp"
        : "ui_medallion_gold.webp";
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const idAttr = id ? `id="${id}"` : "";
  const titleAttr = title ? `title="${escapeAttr(title)}"` : "";
  const aria = escapeAttr(ariaLabel || title || String(labelHtml || "").replace(/<[^>]*>/g, " "));
  return `
    <button class="ui-medallion-btn ui-medallion-${kind} ${extraClass}" ${idAttr} ${fk} type="button" aria-label="${aria}" ${titleAttr} ${disabled ? "disabled" : ""}>
      <img class="ui-medallion-art" src="${uiUrl(img)}" alt="" draggable="false" />
      <span class="ui-medallion-text">${labelHtml}</span>
    </button>
  `;
}

// Scarab-knob toggle (ui_toggle_on/off).
function toggleBtnHtml({ id = null, on, focusKey = null, title, extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const idAttr = id ? `id="${id}"` : "";
  return `
    <button class="ui-toggle-btn ${on ? "is-on" : "is-off"} ${extraClass}" ${idAttr} ${fk} type="button" role="switch" aria-checked="${on ? "true" : "false"}" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}">
      <img src="${uiUrl(on ? "ui_toggle_on.webp" : "ui_toggle_off.webp")}" alt="" draggable="false" />
    </button>
  `;
}

// Round keycap button (ui_keycap_round) with an overlaid glyph (− / +).
function keycapBtnHtml({ id, glyph, focusKey = null, title, extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  return `
    <button class="ui-keycap-btn ${extraClass}" ${id ? `id="${id}"` : ""} ${fk} type="button" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}">
      <img src="${uiUrl("ui_keycap_round.webp")}" alt="" draggable="false" />
      <span class="ui-keycap-glyph" aria-hidden="true">${glyph}</span>
    </button>
  `;
}

// Gold seal badge for the player's purse.
function goldBadgeHtml(gold) {
  return `<div class="market-gold-badge"><img class="market-gold-seal" src="${uiUrl("ui_seal_gold.webp")}" alt="" draggable="false" /><span>Gold: <b>${gold}g</b></span></div>`;
}

// Static gold cost tag — the gold seal indicates price only and is never a
// button. The surrounding card/row carries the actual click action.
function goldPriceTagHtml(labelHtml, title = null) {
  const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
  return `<span class="ui-price-tag gold-price-tag"${titleAttr}><img class="price-seal-icon" src="${uiUrl("ui_seal_gold.webp")}" alt="" draggable="false" /><b>${labelHtml}</b></span>`;
}

// Rarity frame art for relic card icons.
function rarityFrameFile(rarity) {
  if (rarity === "cursed") return "ui_frame_cursed.webp";
  if (rarity === "mythic") return "ui_frame_mythic.webp";
  if (rarity === "royal") return "ui_frame_royal.webp";
  if (rarity === "gilded") return "ui_frame_gilded.webp";
  return "ui_frame_common.webp";
}

// Parchment item-card row (ui_item_card.webp) with a rarity-framed relic icon.
function relicCardHtml({
  defId,
  state = "revealed",
  rarity = "common",
  titleHtml,
  subHtml = "",
  extraHtml = "",
  actionHtml = "",
  rowAttrs = "",
}) {
  return `
    <div class="ui-relic-row" data-rarity="${escapeAttr(rarity)}" ${rowAttrs}>
      <div class="ui-relic-icon" style="background-image:url('${uiUrl(rarityFrameFile(rarity))}')">
        ${getRelicIconSvg(defId, { state, size: 34 })}
      </div>
      <div class="ui-relic-info">
        <div class="ui-relic-title">${titleHtml}</div>
        ${subHtml ? `<div class="ui-relic-sub">${subHtml}</div>` : ""}
        ${extraHtml}
      </div>
      ${actionHtml ? `<div class="ui-relic-action">${actionHtml}</div>` : ""}
    </div>`;
}

// Level pips for a gear item (1..maxLevel): filled / empty, final level glows.
function levelPipsHtml(ownedLevel, maxLevel = 4) {
  const pips = [];
  for (let i = 1; i <= maxLevel; i++) {
    const file =
      i <= ownedLevel
        ? i === maxLevel
          ? "ui_pip_max.webp"
          : "ui_pip_filled.webp"
        : "ui_pip_empty.webp";
    pips.push(`<img class="ui-pip" src="${uiUrl(file)}" alt="" draggable="false" />`);
  }
  return `<div class="ui-pip-row" aria-label="Level ${ownedLevel} of ${maxLevel}">${pips.join("")}</div>`;
}

// Socket pips: filled / empty for owned items, locked for unowned items.
function socketPipsHtml({ used = 0, cap = 1, locked = false }) {
  const pips = [];
  if (locked) {
    for (let i = 0; i < cap; i++) {
      pips.push(`<img class="ui-socket-pip" src="${uiUrl("ui_socket_locked.webp")}" alt="" draggable="false" />`);
    }
  } else {
    for (let i = 0; i < cap; i++) {
      const filled = i < used;
      pips.push(
        `<img class="ui-socket-pip ${filled ? "is-filled" : ""}" src="${uiUrl(filled ? "ui_socket_filled.webp" : "ui_socket_empty.webp")}" alt="" draggable="false" />`,
      );
    }
  }
  return `<div class="ui-socket-strip" aria-label="${used} of ${cap} slots used">${pips.join("")}</div>`;
}

export class Modals {
  constructor(
    modalLayer,
    {
      atlas,
      economy,
      inventory,
      playerStats,
      sound,
      hud,
      onStateChange,
      onDiveNow,
      onRestartDive,
      onAbandonDive,
      onResetExpedition,
      onOpenMainMenu,
      onStartNewGame,
      onContinueGame,
      onReturnToTitle,
      getSettings,
      onUpdateSettings,
    },
  ) {
    this.modalLayer = modalLayer;
    this.atlas = atlas || null;
    this.economy = economy;
    this.inventory = inventory;
    this.playerStats = playerStats;
    this.sound = sound;
    this.hud = hud;
    this.onStateChange = onStateChange;
    this.onDiveNow = onDiveNow;
    this.onRestartDive = onRestartDive;
    this.onAbandonDive = onAbandonDive;
    this.onResetExpedition = onResetExpedition;
    this.onOpenMainMenu = onOpenMainMenu;
    this.onStartNewGame = onStartNewGame;
    this.onContinueGame = onContinueGame;
    this.onReturnToTitle = onReturnToTitle;
    this.getSettings = getSettings;
    this.onUpdateSettings = onUpdateSettings;

    this.activeType = null;
    this.locked = false;
    this._openedFromMenu = false;
    this._returnTo = null; // "title" | "menu" | null
    this._titleHasSession = false;
    this._confirmAction = null;

    this._marketTab = "sell";
    this._marketVendor = "buyer"; // "buyer" (Antiquities Buyer) | "outfitter" (Expedition Outfitter)
    this._sellSubTab = "identified";
    this._waresResizeHandler = null;
    this._compTab = "bestiary";
    this._compReturnTo = "title";
    this._invTab = "bag";
    this._invMode = "SURFACE";
    this._loadoutExpanded = new Set();
    this._summaryData = null;
    this._lostData = null;
    this._menuContext = null;

    this._relicLabReturnTo = "title";
    this._relicLabFilter = "all";
    this._relicLabSelectedId = null;
    this._relicLabMarks = this._loadRelicLabMarks();
    this._relicLabRaf = null;

    this._focusActive = true;
    this._gamepadFocusActive = true;
    this._focusIndex = 0;
    this._focusedEl = null;
    this._focusedKey = null;
    this._lastFocusedModalType = null;
    this._onFocusChanged = null;

    this._smokeAsset = null;
    this._smokePromise = null;
    this._smokeRaf = null;
    this._smokeStartTs = 0;

    // Relic sheet art loads async — when a sheet finishes loading, re-render
    // the icon-heavy modals so <img>/canvas icons swap in over their SVG
    // placeholders.
    relicSheetLibrary.onLoaded(() => {
      if (!this.isOpen()) return;
      if (this.activeType === "market") this._renderMarket();
      else if (this.activeType === "enchanter") this._renderEnchanter();
      else if (this.activeType === "compendium") {
        this.openCompendium({ returnTo: this._compReturnTo });
      } else if (this.activeType === "relicLab") this._renderRelicLab();
    });

    this.modalLayer.addEventListener("click", (e) => {
      if (e.target === this.modalLayer && !this.locked && this.activeType !== "title") {
        if (this._returnTo === "title") {
          this.openTitleScreen({ hasActiveSession: this._titleHasSession });
        } else if (this._returnTo === "menu" || this._openedFromMenu) {
          this.onOpenMainMenu?.();
        } else {
          this.close();
        }
      }
    });

    // Mouse hover no longer applies the gp-focus highlight box — button hover
    // feedback is handled purely in CSS (gold tint + slight grow). The gp-focus
    // ring remains for controller/keyboard navigation only.
  }

  _getFocusableElements() {
    return Array.from(
      this.modalLayer.querySelectorAll("button:not(:disabled), [data-focusable='true']"),
    ).filter((el) => {
      if (el.getAttribute("aria-disabled") === "true") return false;
      if (el.offsetParent === null) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }

  _getFocusKey(el) {
    if (!el) return null;
    return el.getAttribute("data-focus-key") || el.id || null;
  }

  _getCurrentFocusedElement(els = this._getFocusableElements()) {
    if (els.length === 0) return null;
    if (this._focusedEl && els.includes(this._focusedEl)) {
      return this._focusedEl;
    }
    if (this._focusedKey) {
      const byKey = els.find((el) => this._getFocusKey(el) === this._focusedKey);
      if (byKey) return byKey;
    }
    const idx = Math.max(0, Math.min(this._focusIndex, els.length - 1));
    return els[idx];
  }

  _setFocusedElement(el, { scroll = true, sound = false } = {}) {
    const els = this._getFocusableElements();
    this.modalLayer.querySelectorAll(".gp-focus").forEach((node) => {
      node.classList.remove("gp-focus");
    });
    if (!el || !els.includes(el)) {
      this._focusedEl = null;
      return;
    }
    this._focusedEl = el;
    this._focusedKey = this._getFocusKey(el);
    this._focusIndex = els.indexOf(el);
    el.classList.add("gp-focus");
    if (scroll) {
      el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
    if (sound) {
      this.sound?.uiMove?.();
    }
    this._onFocusChanged?.(el);
  }

  _applyFocusClass({ scroll = false } = {}) {
    const els = this._getFocusableElements();
    if (els.length === 0) {
      this.modalLayer.querySelectorAll(".gp-focus").forEach((n) => n.classList.remove("gp-focus"));
      this._focusedEl = null;
      return;
    }
    if (!this._focusActive) {
      this.modalLayer.querySelectorAll(".gp-focus").forEach((n) => n.classList.remove("gp-focus"));
      return;
    }
    const target = this._getCurrentFocusedElement(els);
    this._setFocusedElement(target, { scroll, sound: false });
  }

  setGamepadFocus(enabled) {
    // Keep the gold border cursor always visible in menus/title so keyboard and controller share it
    this._gamepadFocusActive = Boolean(enabled);
    this._focusActive = true;
    if (this.isOpen() && this._lastFocusedModalType !== this.activeType) {
      this._lastFocusedModalType = this.activeType;
      this._selectDefaultFocus();
    }
    this._applyFocusClass({ scroll: false });
  }

  _selectDefaultFocus() {
    const els = this._getFocusableElements();
    if (els.length === 0) {
      this._focusIndex = 0;
      this._focusedEl = null;
      this._focusedKey = null;
      return;
    }
    const preferredIds = [
      "title-continue-btn",
      "title-start-btn",
      "menu-resume-btn",
      "guide-unlock-btn",
      "summary-ok-btn",
      "lost-ok-btn",
    ];
    for (const id of preferredIds) {
      const idx = els.findIndex((b) => b.id === id);
      if (idx !== -1) {
        this._focusIndex = idx;
        this._focusedEl = els[idx];
        this._focusedKey = this._getFocusKey(els[idx]);
        return;
      }
    }
    const goldIdx = els.findIndex(
      (b) =>
        b.classList.contains("btn-gold") ||
        b.classList.contains("ui-plate-gold") ||
        b.classList.contains("ui-medallion-gold"),
    );
    this._focusIndex = goldIdx !== -1 ? goldIdx : 0;
    this._focusedEl = els[this._focusIndex];
    this._focusedKey = this._getFocusKey(this._focusedEl);
  }

  navigate(dir) {
    this._focusActive = true;
    const els = this._getFocusableElements();
    if (els.length === 0) return;

    const cur = this._getCurrentFocusedElement(els);
    if (!cur) {
      this._setFocusedElement(els[0], { scroll: true, sound: true });
      return;
    }

    const curRect = cur.getBoundingClientRect();
    const cx = curRect.left + curRect.width / 2;
    const cy = curRect.top + curRect.height / 2;
    const eps = 4;

    let best = null;
    let bestScore = Infinity;

    for (const el of els) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const tx = r.left + r.width / 2;
      const ty = r.top + r.height / 2;
      const dx = tx - cx;
      const dy = ty - cy;

      let score = Infinity;
      if (dir === "down") {
        if (dy > eps && r.top >= curRect.top + 2) {
          const primary = Math.max(0, r.top - curRect.bottom) + Math.abs(dy) * 0.5;
          const horizGap =
            r.right < curRect.left
              ? curRect.left - r.right
              : r.left > curRect.right
                ? r.left - curRect.right
                : 0;
          score = primary + horizGap * 2.6 + Math.abs(dx) * 0.35;
        }
      } else if (dir === "up") {
        if (dy < -eps && r.bottom <= curRect.bottom - 2) {
          const primary = Math.max(0, curRect.top - r.bottom) + Math.abs(dy) * 0.5;
          const horizGap =
            r.right < curRect.left
              ? curRect.left - r.right
              : r.left > curRect.right
                ? r.left - curRect.right
                : 0;
          score = primary + horizGap * 2.6 + Math.abs(dx) * 0.35;
        }
      } else if (dir === "right") {
        if (dx > eps && r.left >= curRect.left + 2) {
          const primary = Math.max(0, r.left - curRect.right) + Math.abs(dx) * 0.5;
          const vertGap =
            r.bottom < curRect.top
              ? curRect.top - r.bottom
              : r.top > curRect.bottom
                ? r.top - curRect.bottom
                : 0;
          score = primary + vertGap * 3.2 + Math.abs(dy) * 0.45;
        }
      } else if (dir === "left") {
        if (dx < -eps && r.right <= curRect.right - 2) {
          const primary = Math.max(0, curRect.left - r.right) + Math.abs(dx) * 0.5;
          const vertGap =
            r.bottom < curRect.top
              ? curRect.top - r.bottom
              : r.top > curRect.bottom
                ? r.top - curRect.bottom
                : 0;
          score = primary + vertGap * 3.2 + Math.abs(dy) * 0.45;
        }
      }

      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) {
      this._setFocusedElement(best, { scroll: true, sound: true });
      return;
    }

    // Edge behavior: wrap vertically on compact non-scrolling Title / Pause menus
    if ((this.activeType === "title" || this.activeType === "menu") && (dir === "up" || dir === "down")) {
      const sorted = [...els].sort(
        (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
      );
      const wrapTarget = dir === "down" ? sorted[0] : sorted[sorted.length - 1];
      if (wrapTarget && wrapTarget !== cur) {
        this._setFocusedElement(wrapTarget, { scroll: true, sound: true });
      }
      return;
    }

    // Otherwise nudge the nearest scrollable container if there is remaining padding/content
    if (dir === "down" || dir === "up") {
      const scroller = this._findModalScroller(cur);
      if (scroller) {
        scroller.scrollBy({ top: dir === "down" ? 96 : -96, behavior: "smooth" });
      }
    }
  }

  // Finds the scroll container to nudge when focus can't move further in a
  // direction. Works even when the focused element (header/footer buttons)
  // lives outside the scrollable body, so hold-down keeps scrolling the page.
  _findModalScroller(el) {
    const direct = el.closest?.(".modal-body, .relic-lab-list");
    if (direct && direct.scrollHeight > direct.clientHeight + 2) return direct;
    const candidates = Array.from(
      this.modalLayer.querySelectorAll(".modal-body, .relic-lab-list"),
    ).filter((n) => n.scrollHeight > n.clientHeight + 2);
    return candidates[0] || null;
  }

  activateFocused() {
    const els = this._getFocusableElements();
    if (els.length === 0) return;
    const target = this._getCurrentFocusedElement(els);
    if (target) {
      this.sound?.uiConfirm?.();
      target.click();
    }
  }

  clickBySelector(selector) {
    const el = this.modalLayer.querySelector(selector);
    if (el && !el.disabled) {
      el.click();
    }
  }

  _marketTabsForVendor() {
    return this._marketVendor === "buyer" ? ["sell", "relics"] : ["supplies"];
  }

  setMarketTab(tab) {
    if (this.activeType !== "market" || this._marketTab === tab) return;
    if (!this._marketTabsForVendor().includes(tab)) return;
    this._marketTab = tab;
    this._focusIndex = 0;
    this._focusedEl = null;
    this._focusedKey = `market-tab-${tab}`;
    this._renderMarket();
  }

  cycleMarketTab(delta) {
    if (this.activeType !== "market") return;
    const tabs = this._marketTabsForVendor();
    if (tabs.length <= 1) return;
    const idx = tabs.indexOf(this._marketTab);
    const next = tabs[(idx + delta + tabs.length) % tabs.length];
    this.setMarketTab(next);
  }

  refreshCurrentView() {
    if (!this.isOpen()) return;
    const savedKey = this._focusedKey;
    const savedIdx = this._focusIndex;
    if (this.activeType === "title") {
      this.openTitleScreen({ hasActiveSession: this._titleHasSession });
    } else if (this.activeType === "menu" && this._menuContext) {
      this.openMainMenu(this._menuContext);
    } else if (this.activeType === "options") {
      this.openOptions({ returnTo: this._returnTo || "menu" });
    } else if (this.activeType === "credits") {
      this.openCredits();
    } else if (this.activeType === "compendium") {
      this.openCompendium({ returnTo: this._compReturnTo });
    } else if (this.activeType === "relicLab") {
      this.openRelicLab({ returnTo: this._relicLabReturnTo });
    } else if (this.activeType === "loadout") {
      this.openLoadout({ returnTo: this._returnTo || "menu" });
    } else {
      return;
    }
    this._focusedKey = savedKey;
    this._focusIndex = savedIdx;
    this._applyFocusClass({ scroll: false });
  }

  isOpen() {
    return this.activeType !== null;
  }

  isTitleFlow() {
    return (
      this.activeType === "title" ||
      this.activeType === "credits" ||
      ((this.activeType === "options" || this.activeType === "help") && this._returnTo === "title")
    );
  }

  close() {
    this._stopTitleSmoke();
    this._stopRelicLabPreview();
    this._unbindWaresResize();
    this.activeType = null;
    this.locked = false;
    this._openedFromMenu = false;
    this._returnTo = null;
    this._confirmAction = null;
    this._onFocusChanged = null;
    this._focusedEl = null;
    this._focusedKey = null;
    this._focusIndex = 0;
    this._lastFocusedModalType = null;
    this.modalLayer.classList.remove("open", "title-screen-mode");
    this.modalLayer.innerHTML = "";
    this.onStateChange?.();
  }

  // ==================== Relic Lab (Batch 1 Art Curation) ====================

  static RELIC_LAB_MARKS_KEY = "ptt_relic_lab_marks_v1";
  static RELIC_LAB_MARK_LABELS = { like: "Like", dislike: "Dislike", approve: "Approve" };

  _loadRelicLabMarks() {
    try {
      const raw = localStorage.getItem(Modals.RELIC_LAB_MARKS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  _saveRelicLabMarks() {
    try {
      localStorage.setItem(
        Modals.RELIC_LAB_MARKS_KEY,
        JSON.stringify(this._relicLabMarks),
      );
    } catch {
      // Storage unavailable (private mode etc.) — marks stay session-only.
    }
  }

  _relicLabEntries() {
    const relics = [...relicsBatch1.relics, ...relicsBatch2.relics].map((r) => ({ ...r, kind: "relic" }));
    const pending = (relicsBatch1.artPending || []).map((r, i) => ({
      ...r,
      id: `pending_${i}`,
      kind: "pending",
      boostLabel: "Effect drafted in relics_update.md — icon/VFX art not generated yet.",
      cooldown: null,
      comboTags: [],
      icon: null,
      vfx: null,
    }));
    return [...relics, ...pending];
  }

  _relicLabVisibleEntries() {
    const entries = this._relicLabEntries();
    const filter = this._relicLabFilter;
    if (filter === "all") return entries;
    if (filter === "pending") return entries.filter((e) => e.kind === "pending");
    if (filter === "unmarked") {
      return entries.filter((e) => e.kind === "relic" && !this._relicLabMarks[e.id]);
    }
    return entries.filter((e) => this._relicLabMarks[e.id] === filter);
  }

  _relicLabSelected() {
    const entries = this._relicLabEntries();
    return entries.find((e) => e.id === this._relicLabSelectedId) || entries[0] || null;
  }

  _setRelicLabMark(id, mark) {
    if (this._relicLabMarks[id] === mark) {
      delete this._relicLabMarks[id];
    } else {
      this._relicLabMarks[id] = mark;
    }
    this._saveRelicLabMarks();
  }

  _downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  _exportRelicLab(format) {
    const entries = this._relicLabEntries();
    const marked = entries.filter((e) => this._relicLabMarks[e.id]);
    const counts = { like: 0, dislike: 0, approve: 0 };
    for (const e of marked) counts[this._relicLabMarks[e.id]] += 1;

    if (format === "json") {
      const payload = {
        exportedAt: new Date().toISOString(),
        summary: {
          totalRelics: entries.filter((e) => e.kind === "relic").length,
          artPending: entries.filter((e) => e.kind === "pending").length,
          marked: marked.length,
          ...counts,
        },
        marks: Object.fromEntries(
          marked.map((e) => [
            e.id,
            { name: e.name, mark: this._relicLabMarks[e.id], rarity: e.rarity, boundItem: e.boundItem },
          ]),
        ),
      };
      this._downloadTextFile("relic_lab_marks.json", JSON.stringify(payload, null, 2), "application/json");
      return;
    }

    const glyph = { like: "👍", dislike: "👎", approve: "⭐" };
    const lines = [
      "# Relic Lab — Batch 1 Curation Marks",
      "",
      `_Exported ${new Date().toLocaleString()}_`,
      "",
      `**Marked:** ${marked.length} / ${entries.filter((e) => e.kind === "relic").length} relics ` +
        `(👍 ${counts.like} · 👎 ${counts.dislike} · ⭐ ${counts.approve})`,
      "",
      "| Mark | Relic | Rarity | Bound Item |",
      "| --- | --- | --- | --- |",
    ];
    for (const e of marked.sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(
        `| ${glyph[this._relicLabMarks[e.id]]} | ${e.name} | ${e.rarity} | ${e.boundItem} |`,
      );
    }
    if (marked.length === 0) lines.push("| — | _no marks yet_ | — | — |");
    this._downloadTextFile("relic_lab_marks.md", lines.join("\n"), "text/markdown");
  }

  openRelicLab({ returnTo = "title" } = {}) {
    this._stopTitleSmoke();
    this._stopRelicLabPreview();
    this.activeType = "relicLab";
    this.locked = false;
    this._returnTo = returnTo;
    this._openedFromMenu = returnTo === "menu";
    this._relicLabReturnTo = returnTo;
    this._onFocusChanged = null;

    const entries = this._relicLabEntries();
    if (!entries.some((e) => e.id === this._relicLabSelectedId)) {
      this._relicLabSelectedId = entries[0]?.id || null;
    }
    // Warm the sheet cache for everything currently visible.
    for (const e of this._relicLabVisibleEntries()) {
      if (e.icon) relicSheetLibrary.load(e.icon.sheet);
      if (e.vfx) relicSheetLibrary.load(e.vfx.sheet);
    }

    this._renderRelicLab();
    this.onStateChange?.();
  }

  _renderRelicLab() {
    const entries = this._relicLabVisibleEntries();
    if (entries.length > 0 && !entries.some((e) => e.id === this._relicLabSelectedId)) {
      this._relicLabSelectedId = entries[0].id;
    }
    const sel = this._relicLabSelected();
    const mark = sel ? this._relicLabMarks[sel.id] : null;

    const FILTERS = [
      { id: "all", label: "All" },
      { id: "like", label: "👍 Liked" },
      { id: "dislike", label: "👎 Disliked" },
      { id: "approve", label: "⭐ Approved" },
      { id: "unmarked", label: "Unmarked" },
      { id: "pending", label: "Art Pending" },
    ];
    const markGlyph = { like: "👍", dislike: "👎", approve: "⭐" };

    const tabsHtml = FILTERS.map(
      (f) => `
        <button type="button" class="tab-btn tab-btn--sm relic-lab-tab ${this._relicLabFilter === f.id ? "active is-active" : ""}"
          data-focus-key="lab-filter-${f.id}" data-relic-lab-filter="${f.id}">${f.label}</button>`,
    ).join("");

    const listHtml =
      entries.length === 0
        ? `<p class="muted relic-lab-empty">No relics match this filter.</p>`
        : entries
            .map((e) => {
              const m = this._relicLabMarks[e.id];
              const isSel = sel && e.id === sel.id;
              return `
                <button type="button" class="relic-lab-row ${isSel ? "is-selected" : ""} ${e.kind === "pending" ? "is-pending" : ""}"
                  data-focus-key="lab-relic-${escapeAttr(e.id)}" data-relic-lab-select="${escapeAttr(e.id)}" role="option" aria-selected="${isSel}">
                  <span class="relic-lab-row-name">${escapeAttr(e.name)}</span>
                  <span class="relic-lab-row-meta">${e.kind === "pending" ? "ART PENDING" : escapeAttr(e.rarity)}</span>
                  ${m ? `<span class="relic-lab-row-mark" aria-hidden="true">${markGlyph[m]}</span>` : ""}
                </button>`;
            })
            .join("");

    const vfxName = sel?.vfx ? relicSheetLibrary.rowName(sel.vfx.sheet, sel.vfx.row) : null;
    const metaHtml = sel
      ? `
        <div class="relic-lab-meta-top">
          <h3 class="relic-lab-name">${escapeAttr(sel.name)}</h3>
          <span class="relic-lab-rarity rarity-${escapeAttr(sel.rarity)}">${rarityLabel(sel.rarity)}</span>
        </div>
        <p class="relic-lab-bind">Bound: <strong>${escapeAttr(sel.boundItem || "universal")}</strong>
          ${vfxName ? ` &bull; VFX: ${escapeAttr(vfxName)}` : sel.kind === "relic" ? " &bull; VFX: none" : ""}</p>
        <p class="relic-lab-effect-text">${escapeAttr(sel.boostLabel || "")}</p>
        ${sel.cooldown ? `<p class="relic-lab-cooldown">⏱ ${escapeAttr(sel.cooldown)}</p>` : ""}
        ${sel.comboTags?.length ? `<p class="relic-lab-tags">${sel.comboTags.map((t) => `<span class="relic-lab-tag">${escapeAttr(t)}</span>`).join(" ")}</p>` : ""}
        ${sel.builtInCurse ? `<p class="relic-lab-curse">☠ ${escapeAttr(sel.curseName || "Curse")}: ${escapeAttr(sel.curseDescription || "")}</p>` : ""}
      `
      : `<p class="muted">Select a relic to preview its icon and VFX.</p>`;

    const marksHtml =
      sel && sel.kind === "relic"
        ? `
          <div class="relic-lab-marks">
            ${["like", "dislike", "approve"]
              .map((m) =>
                plateBtnHtml({
                  variant: "neutral",
                  label: `${markGlyph[m]} ${Modals.RELIC_LAB_MARK_LABELS[m]}${mark === m ? " ✓" : ""}`,
                  focusKey: `lab-mark-${m}`,
                  extraClass: "ui-plate-sm relic-lab-mark",
                })
                  .replace("<button ", `<button data-relic-lab-mark="${m}" aria-pressed="${mark === m}" `)
                  .replace("class=\"ui-plate-btn", `class="relic-lab-mark ${mark === m ? "is-active" : ""} ui-plate-btn`),
              )
              .join("")}
          </div>`
        : "";

    const body = `
      <div class="relic-lab-layout">
        <div class="relic-lab-list-pane">
          <div class="relic-lab-tabs">${tabsHtml}</div>
          <div class="relic-lab-list" role="listbox" aria-label="Batch 1 relics">${listHtml}</div>
        </div>
        <div class="relic-lab-preview-pane">
          <div class="relic-lab-canvases">
            <div class="relic-lab-canvas-box">
              <canvas id="relic-lab-icon-canvas" aria-label="Relic icon preview"></canvas>
              <span class="relic-lab-canvas-label">Icon</span>
            </div>
            <div class="relic-lab-canvas-box">
              <canvas id="relic-lab-vfx-canvas" aria-label="Relic VFX preview"></canvas>
              <span class="relic-lab-canvas-label">VFX Loop</span>
            </div>
          </div>
          <div class="relic-lab-meta">${metaHtml}</div>
          ${marksHtml}
        </div>
      </div>
    `;

    const footer = `
      ${scrollBtnHtml({
        id: "relic-lab-export-json-btn",
        img: "ui_btn_normal.webp",
        label: "EXPORT JSON",
        focusKey: "lab-export-json",
      })}
      ${scrollBtnHtml({
        id: "relic-lab-export-md-btn",
        img: "ui_btn_normal.webp",
        label: "EXPORT MARKDOWN",
        focusKey: "lab-export-md",
      })}
      ${scrollBtnHtml({
        id: "relic-lab-back-btn",
        img: "ui_btn_normal.webp",
        label: "BACK",
        focusKey: "lab-back",
      })}
    `;

    const key = this._focusedKey;
    const idx = this._focusIndex;
    this._showFrame(
      "RELIC LAB",
      "Clean relics &bull; preview art, mark your picks",
      body,
      footer,
      { cardClass: "relic-lab-card" },
    );
    this._focusedKey = key;
    this._focusIndex = idx;
    this._applyFocusClass({ scroll: false });

    const layer = this.modalLayer;
    layer.querySelectorAll("[data-relic-lab-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._relicLabFilter = btn.getAttribute("data-relic-lab-filter");
        this._focusedKey = btn.getAttribute("data-focus-key");
        this._renderRelicLab();
      });
    });
    layer.querySelectorAll("[data-relic-lab-select]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._relicLabSelectedId = btn.getAttribute("data-relic-lab-select");
        this._focusedKey = btn.getAttribute("data-focus-key");
        const selEntry = this._relicLabSelected();
        if (selEntry?.icon) relicSheetLibrary.load(selEntry.icon.sheet);
        if (selEntry?.vfx) relicSheetLibrary.load(selEntry.vfx.sheet);
        this._renderRelicLab();
      });
    });
    layer.querySelectorAll("[data-relic-lab-mark]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const selEntry = this._relicLabSelected();
        if (!selEntry || selEntry.kind !== "relic") return;
        this._setRelicLabMark(selEntry.id, btn.getAttribute("data-relic-lab-mark"));
        this._focusedKey = btn.getAttribute("data-focus-key");
        this._renderRelicLab();
      });
    });
    layer.querySelector("#relic-lab-export-json-btn")?.addEventListener("click", () => {
      this._exportRelicLab("json");
    });
    layer.querySelector("#relic-lab-export-md-btn")?.addEventListener("click", () => {
      this._exportRelicLab("md");
    });
    layer.querySelector("#relic-lab-back-btn")?.addEventListener("click", () => {
      if (this._relicLabReturnTo === "menu" || this._openedFromMenu) {
        this.onOpenMainMenu?.();
      } else {
        this.openTitleScreen({ hasActiveSession: this._titleHasSession });
      }
    });

    this._startRelicLabPreview();
  }

  _stopRelicLabPreview() {
    if (this._relicLabRaf !== null) {
      cancelAnimationFrame(this._relicLabRaf);
      this._relicLabRaf = null;
    }
  }

  _drawPreviewPlaceholder(ctx, w, h, text) {
    ctx.fillStyle = "rgba(20, 16, 10, 0.55)";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(201, 154, 62, 0.5)";
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.setLineDash([]);
    ctx.fillStyle = "#c9b98a";
    ctx.font = `${Math.max(11, Math.floor(w / 22))}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2, w - 16);
  }

  _startRelicLabPreview() {
    this._stopRelicLabPreview();
    const iconCanvas = this.modalLayer.querySelector("#relic-lab-icon-canvas");
    const vfxCanvas = this.modalLayer.querySelector("#relic-lab-vfx-canvas");
    if (!iconCanvas || !vfxCanvas) return;
    const startTs = performance.now();

    const render = () => {
      if (this.activeType !== "relicLab" || !iconCanvas.isConnected) {
        this._stopRelicLabPreview();
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sel = this._relicLabSelected();

      for (const [canvas, draw] of [
        [iconCanvas, (ctx, w, h) => {
          if (sel?.icon) {
            const ok = relicSheetLibrary.drawIcon(ctx, sel.icon.sheet, sel.icon.cell, 0, 0, w, h);
            if (!ok) this._drawPreviewPlaceholder(ctx, w, h, relicSheetLibrary.isMissing(sel.icon.sheet) ? "ART MISSING" : "LOADING…");
          } else {
            this._drawPreviewPlaceholder(ctx, w, h, sel ? "ART PENDING" : "NO SELECTION");
          }
        }],
        [vfxCanvas, (ctx, w, h) => {
          if (sel?.vfx) {
            const elapsed = (performance.now() - startTs) / 1000;
            const ok = relicSheetLibrary.drawVfxLoop(ctx, sel.vfx.sheet, sel.vfx.row, elapsed, 0, 0, w, h);
            if (!ok) this._drawPreviewPlaceholder(ctx, w, h, relicSheetLibrary.isMissing(sel.vfx.sheet) ? "ART MISSING" : "LOADING…");
          } else {
            this._drawPreviewPlaceholder(ctx, w, h, sel ? "NO VFX ROW" : "NO SELECTION");
          }
        }],
      ]) {
        const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
        const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        draw(ctx, canvas.width, canvas.height);
      }

      this._relicLabRaf = requestAnimationFrame(render);
    };
    this._relicLabRaf = requestAnimationFrame(render);
  }

  // ==================== Title Screen & Smoke Animation ====================

  _stopTitleSmoke() {
    if (this._smokeRaf !== null) {
      cancelAnimationFrame(this._smokeRaf);
      this._smokeRaf = null;
    }
  }

  _loadSmokeAsset() {
    if (this._smokeAsset) return Promise.resolve(this._smokeAsset);
    if (this._smokePromise) return this._smokePromise;
    this._smokePromise = (async () => {
      const metaRes = await fetch(uiUrl("title_smoke.json"));
      const meta = await metaRes.json();
      const img = new Image();
      img.decoding = "async";
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = uiUrl("title_smoke.webp");
      });
      this._smokeAsset = { img, meta };
      return this._smokeAsset;
    })().catch((err) => {
      this._smokePromise = null;
      throw err;
    });
    return this._smokePromise;
  }

  _startTitleSmoke(canvas) {
    this._stopTitleSmoke();
    if (!canvas) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    this._loadSmokeAsset()
      .then(({ img, meta }) => {
        if (!canvas.isConnected || this.activeType !== "title") return;
        const ctx = canvas.getContext("2d");
        const { cellW, cellH, cols, frameCount, fps } = meta;
        const fadeFrames = Math.min(16, Math.floor(frameCount / 4));
        const loopLen = Math.max(1, frameCount - fadeFrames);
        this._smokeStartTs = performance.now();

        const drawFrame = (idx, alpha = 1) => {
          const i = ((idx % frameCount) + frameCount) % frameCount;
          const col = i % cols;
          const row = Math.floor(i / cols);
          ctx.globalAlpha = alpha;
          ctx.drawImage(
            img,
            col * cellW,
            row * cellH,
            cellW,
            cellH,
            0,
            0,
            canvas.width,
            canvas.height,
          );
        };

        const render = (now) => {
          if (!canvas.isConnected || this.activeType !== "title") {
            this._stopTitleSmoke();
            return;
          }
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
          const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (reducedMotion) {
            drawFrame(Math.floor(frameCount * 0.5), 0.92);
            ctx.globalAlpha = 1;
            return;
          }

          const elapsedSec = (now - this._smokeStartTs) / 1000;
          const f = (elapsedSec * fps) % loopLen;
          const frameA = Math.floor(f);

          if (frameA >= loopLen - fadeFrames) {
            const t = (f - (loopLen - fadeFrames)) / fadeFrames;
            const headIdx = frameA - (loopLen - fadeFrames);
            drawFrame(frameA, 1 - t);
            drawFrame(headIdx, t);
          } else {
            drawFrame(frameA, 0.96);
          }
          ctx.globalAlpha = 1;
          this._smokeRaf = requestAnimationFrame(render);
        };

        this._smokeRaf = requestAnimationFrame(render);
      })
      .catch(() => {
        // Silently ignore if smoke animation fails to load
      });
  }

  openTitleScreen({ hasActiveSession = false } = {}) {
    this._stopTitleSmoke();
    this.activeType = "title";
    this.locked = true;
    this._openedFromMenu = false;
    this._returnTo = null;
    this._confirmAction = null;
    this._onFocusChanged = null;
    this._titleHasSession = Boolean(hasActiveSession);

    const settings = this.getSettings?.() || {
      muted: this.sound.muted,
      musicMuted: this.sound.musicMuted,
    };

    const continueBtn = this._titleHasSession
      ? scrollBtnHtml({
          id: "title-continue-btn",
          img: "ui_btn_stamp_neutral.webp",
          hoverImg: "ui_btn_stamp_gold.webp",
          label: "CONTINUE EXPEDITION",
          focusKey: "title-continue",
        })
      : "";

    this.modalLayer.classList.add("open", "title-screen-mode");
    this.modalLayer.innerHTML = `
      <div class="title-screen" role="dialog" aria-modal="true" aria-label="Plunder the Tomb Title Menu">
        <div class="title-bg" style="background-image:url('${texUrl("title_bg.webp")}')"></div>
        <div class="title-vignette"></div>

        <div class="title-content">
          <div class="title-header">
            <h1 class="title-logo">PLUNDER THE TOMB</h1>
            <p class="title-subtitle">CAIRO RELIC EXPEDITION</p>
          </div>

          <div class="title-menu-stack">
            ${continueBtn}
            ${scrollBtnHtml({
              id: "title-start-btn",
              img: "ui_btn_stamp_neutral.webp",
              hoverImg: "ui_btn_stamp_gold.webp",
              label: "NEW EXPEDITION",
              focusKey: "title-start",
            })}
            ${scrollBtnHtml({
              id: "title-compendium-btn",
              img: "ui_btn_normal.webp",
              label: "COMPENDIUM",
              focusKey: "title-compendium",
            })}
            ${scrollBtnHtml({
              id: "title-options-btn",
              img: "ui_btn_normal.webp",
              label: "OPTIONS",
              focusKey: "title-options",
            })}
            ${scrollBtnHtml({
              id: "title-credits-btn",
              img: "ui_btn_normal.webp",
              label: "CREDITS",
              focusKey: "title-credits",
            })}
          </div>

          <div class="title-icon-row">
            ${iconBtnHtml({
              id: "title-sound-btn",
              img: "ui_medallion_bronze.webp",
              glyph: "🔊",
              title: settings.muted ? "Unmute SFX" : "Mute SFX",
              focusKey: "title-sound",
              muted: Boolean(settings.muted),
            })}
            ${iconBtnHtml({
              id: "title-music-btn",
              img: "ui_medallion_bronze.webp",
              glyph: "🎵",
              title: settings.musicMuted ? "Unmute Music" : "Mute Music",
              focusKey: "title-music",
              muted: Boolean(settings.musicMuted),
            })}
            ${iconBtnHtml({
              id: "title-help-btn",
              img: "ui_medallion_gold.webp",
              glyph: "❓",
              title: "Controls & Field Manual",
              focusKey: "title-help",
            })}
          </div>
        </div>

        <canvas id="title-smoke-canvas" class="title-smoke-canvas" aria-hidden="true"></canvas>
      </div>
    `;

    if (this._lastFocusedModalType !== "title") {
      this._lastFocusedModalType = "title";
      this._selectDefaultFocus();
    }
    this._applyFocusClass({ scroll: false });

    const smokeCanvas = this.modalLayer.querySelector("#title-smoke-canvas");
    this._startTitleSmoke(smokeCanvas);

    this.modalLayer.querySelector("#title-continue-btn")?.addEventListener("click", () => {
      this.onContinueGame?.();
    });
    this.modalLayer.querySelector("#title-start-btn")?.addEventListener("click", () => {
      this.onStartNewGame?.();
    });
    this.modalLayer.querySelector("#title-compendium-btn")?.addEventListener("click", () => {
      this.openCompendium({ returnTo: "title" });
    });
    this.modalLayer.querySelector("#title-options-btn")?.addEventListener("click", () => {
      this.openOptions({ returnTo: "title" });
    });
    this.modalLayer.querySelector("#title-credits-btn")?.addEventListener("click", () => {
      this.openCredits();
    });
    this.modalLayer.querySelector("#title-sound-btn")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ muted: !settings.muted });
      this.sound.unlock?.();
      this.refreshCurrentView();
    });
    this.modalLayer.querySelector("#title-music-btn")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ musicMuted: !settings.musicMuted });
      this.sound.unlock?.();
      this.refreshCurrentView();
    });
    this.modalLayer.querySelector("#title-help-btn")?.addEventListener("click", () => {
      this._returnTo = "title";
      this._openedFromMenu = false;
      this.openHelp({ divesCompleted: 0, mode: "SURFACE" });
    });

    this.onStateChange?.();
  }

  // ==================== Shared Options & Credits ====================

  openOptions({ returnTo = "menu" } = {}) {
    this._stopTitleSmoke();
    this.activeType = "options";
    this.locked = false;
    this._returnTo = returnTo;
    this._openedFromMenu = returnTo === "menu";
    this._onFocusChanged = null;

    const settings = this.getSettings?.() || {
      muted: this.sound.muted,
      volume: this.sound.volume ?? 1,
      musicMuted: this.sound.musicMuted,
      musicVolume: this.sound.musicVolume ?? 0.45,
      showBuffs: true,
      screenShake: true,
      coinInjection: true,
    };
    const volPct = Math.round((settings.volume ?? 1) * 100);
    const musicVolPct = Math.round((settings.musicVolume ?? 0.45) * 100);
    const isFs = Boolean(
      document.fullscreenElement || document.webkitFullscreenElement,
    );

    const resetRow =
      returnTo === "menu"
        ? `
          <div class="options-row options-row-danger">
            <span class="options-label">Reset Expedition</span>
            ${plateBtnHtml({
              id: "opt-reset-btn",
              variant: "danger",
              label: this._confirmAction === "reset" ? "Confirm Reset?" : "Reset",
              focusKey: "opt-reset",
              extraClass: "ui-plate-sm",
            })}
          </div>
        `
        : "";

    const body = `
      <div class="options-list">
        <div class="options-row">
          <span class="options-label">Sound Effects</span>
          ${toggleBtnHtml({
            id: "opt-toggle-mute",
            on: !settings.muted,
            focusKey: "opt-mute",
            title: settings.muted ? "Sound effects OFF — click to enable" : "Sound effects ON — click to mute",
          })}
        </div>
        <div class="options-row">
          <span class="options-label">SFX Volume</span>
          <div class="menu-vol-controls">
            ${keycapBtnHtml({ id: "opt-vol-down", glyph: "−", focusKey: "opt-vol-down", title: "Lower SFX volume" })}
            <span class="menu-vol-label">${volPct}%</span>
            ${keycapBtnHtml({ id: "opt-vol-up", glyph: "+", focusKey: "opt-vol-up", title: "Raise SFX volume" })}
          </div>
        </div>
        <div class="options-row">
          <span class="options-label">Music</span>
          ${toggleBtnHtml({
            id: "opt-toggle-music",
            on: !settings.musicMuted,
            focusKey: "opt-music",
            title: settings.musicMuted ? "Music OFF — click to enable" : "Music ON — click to mute",
          })}
        </div>
        <div class="options-row">
          <span class="options-label">Music Volume</span>
          <div class="menu-vol-controls">
            ${keycapBtnHtml({ id: "opt-mvol-down", glyph: "−", focusKey: "opt-mvol-down", title: "Lower music volume" })}
            <span class="menu-vol-label">${musicVolPct}%</span>
            ${keycapBtnHtml({ id: "opt-mvol-up", glyph: "+", focusKey: "opt-mvol-up", title: "Raise music volume" })}
          </div>
        </div>
        <div class="options-row">
          <span class="options-label">Fullscreen</span>
          ${toggleBtnHtml({
            id: "opt-toggle-fs",
            on: isFs,
            focusKey: "opt-fs",
            title: isFs ? "Fullscreen ON — click to exit" : "Fullscreen OFF — click to enter",
          })}
        </div>
        <div class="options-row">
          <span class="options-label">Show Relic Buffs on HUD</span>
          ${toggleBtnHtml({
            id: "opt-toggle-buffs",
            on: Boolean(settings.showBuffs),
            focusKey: "opt-buffs",
            title: "Show relic buffs on HUD",
          })}
        </div>
        <div class="options-row">
          <span class="options-label">Screen Shake</span>
          ${toggleBtnHtml({
            id: "opt-toggle-shake",
            on: Boolean(settings.screenShake),
            focusKey: "opt-shake",
            title: "Screen shake",
          })}
        </div>
        <div class="options-row">
          <span class="options-label">Coin Injection</span>
          ${toggleBtnHtml({
            id: "opt-toggle-injection",
            on: Boolean(settings.coinInjection),
            focusKey: "opt-injection",
            title: "ON: expeditions start with 100,000g test gold. OFF: the designed 60g purse.",
            extraClass: "ui-toggle-lg",
          })}
        </div>
        ${resetRow}
      </div>
    `;

    this._showFrame(
      "OPTIONS",
      returnTo === "title"
        ? "Audio, Display & Play Settings"
        : "Paused • Audio, Display & Play",
      body,
      `${iconBtnHtml({
        id: "opt-back-btn",
        img: "ui_medallion_close.webp",
        glyph: "←",
        extraClass: "icon-btn-back",
        title: "Back",
        focusKey: "opt-back",
      })}`,
      { cardClass: "compact-menu-card parchment-card", keepTitleBackdrop: returnTo === "title" },
    );

    const refresh = () => {
      const key = this._focusedKey;
      const idx = this._focusIndex;
      this.openOptions({ returnTo });
      this._focusedKey = key;
      this._focusIndex = idx;
      this._applyFocusClass({ scroll: false });
    };

    const goBack = () => {
      this._confirmAction = null;
      if (returnTo === "title") {
        this.openTitleScreen({ hasActiveSession: this._titleHasSession });
      } else {
        this.onOpenMainMenu?.();
      }
    };

    this.modalLayer.querySelector("#opt-back-btn")?.addEventListener("click", goBack);
    this.modalLayer.querySelector("#opt-toggle-mute")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ muted: !settings.muted });
      refresh();
    });
    this.modalLayer.querySelector("#opt-vol-down")?.addEventListener("click", () => {
      const nextVol = Math.max(0, Math.round(((settings.volume ?? 1) - 0.2) * 10) / 10);
      this.onUpdateSettings?.({ volume: nextVol });
      refresh();
    });
    this.modalLayer.querySelector("#opt-vol-up")?.addEventListener("click", () => {
      const nextVol = Math.min(1, Math.round(((settings.volume ?? 1) + 0.2) * 10) / 10);
      this.onUpdateSettings?.({ volume: nextVol });
      refresh();
    });
    this.modalLayer.querySelector("#opt-toggle-music")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ musicMuted: !settings.musicMuted });
      this.sound.unlock?.();
      refresh();
    });
    this.modalLayer.querySelector("#opt-mvol-down")?.addEventListener("click", () => {
      const nextVol = Math.max(0, Math.round(((settings.musicVolume ?? 0.45) - 0.1) * 10) / 10);
      this.onUpdateSettings?.({ musicVolume: nextVol });
      this.sound.unlock?.();
      refresh();
    });
    this.modalLayer.querySelector("#opt-mvol-up")?.addEventListener("click", () => {
      const nextVol = Math.min(1, Math.round(((settings.musicVolume ?? 0.45) + 0.1) * 10) / 10);
      this.onUpdateSettings?.({ musicVolume: nextVol });
      this.sound.unlock?.();
      refresh();
    });
    this.modalLayer.querySelector("#opt-toggle-buffs")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ showBuffs: !settings.showBuffs });
      refresh();
    });
    this.modalLayer.querySelector("#opt-toggle-shake")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ screenShake: !settings.screenShake });
      refresh();
    });
    this.modalLayer.querySelector("#opt-toggle-injection")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ coinInjection: !settings.coinInjection });
      refresh();
    });
    this.modalLayer.querySelector("#opt-toggle-fs")?.addEventListener("click", async () => {
      try {
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } else {
          const root = document.documentElement;
          if (root.requestFullscreen) await root.requestFullscreen();
          else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
        }
      } catch {
        this.hud?.toast?.(
          "Fullscreen was blocked by the browser. Try pressing F11.",
          "warn",
          2600,
        );
      }
      refresh();
    });
    this.modalLayer.querySelector("#opt-reset-btn")?.addEventListener("click", () => {
      if (this._confirmAction !== "reset") {
        this._confirmAction = "reset";
        refresh();
        return;
      }
      this.close();
      this.onResetExpedition?.();
    });
  }

  openCredits() {
    this._stopTitleSmoke();
    this.activeType = "credits";
    this.locked = false;
    this._returnTo = "title";
    this._openedFromMenu = false;
    this._onFocusChanged = null;

    const body = `
      <div class="credits-body">
        <p class="credits-lead">A fast-paced Cairo tomb-delving &amp; relic restoration expedition.</p>
        <div class="credits-grid">
          <div class="credits-item"><b>Design &amp; Direction</b><span>Plunder the Tomb Team</span></div>
          <div class="credits-item"><b>Engine</b><span>HTML5 Canvas 2D • Vite • Web Audio</span></div>
          <div class="credits-item"><b>Controls</b><span>Keyboard / Mouse &amp; Full Controller</span></div>
          <div class="credits-item"><b>Art &amp; Motion</b><span>Custom Egyptian Sprites, Scrolls &amp; Smoke FX</span></div>
        </div>
      </div>
    `;

    this._showFrame(
      "CREDITS",
      "Plunder the Tomb",
      body,
      `${iconBtnHtml({
        id: "credits-back-btn",
        img: "ui_medallion_close.webp",
        glyph: "←",
        extraClass: "icon-btn-back",
        title: "Back to Title",
        focusKey: "credits-back",
      })}`,
      { cardClass: "compact-menu-card parchment-card", keepTitleBackdrop: true },
    );

    this.modalLayer.querySelector("#credits-back-btn")?.addEventListener("click", () => {
      this.openTitleScreen({ hasActiveSession: this._titleHasSession });
    });
  }

  // ==================== Expedition Compendium ====================

  cycleCompendiumTab(delta) {
    const tabs = COMPENDIUM_TABS.map((t) => t.id);
    const idx = tabs.indexOf(this._compTab);
    this._compTab = tabs[(idx + delta + tabs.length) % tabs.length];
    this._focusedEl = null;
    this._focusIndex = 0;
    this.openCompendium({ returnTo: this._compReturnTo });
  }

  openCompendium({ returnTo = "title" } = {}) {
    this._stopTitleSmoke();
    this.activeType = "compendium";
    this.locked = false;
    this._compReturnTo = returnTo;
    this._returnTo = returnTo;
    this._openedFromMenu = false;
    this._onFocusChanged = null;

    // Discovery progress per tab — undiscovered entries render as "???" in
    // the tab bodies, so the counts make the collection gap visible.
    const inv = this.inventory;
    const relicDefs = inv.relicsData?.relics || [];
    const tombLevels = inv.levelsData?.levels || [];
    const bestiaryKinds = COMPENDIUM_BESTIARY_GROUPS.flatMap((g) => g.kinds).concat("stalker");
    const compCounts = {
      bestiary: [
        bestiaryKinds.filter((k) => inv.discoveredEnemies?.has(k)).length,
        bestiaryKinds.length,
      ],
      hazards: [
        COMPENDIUM_HAZARDS.filter((h) => hazardStageKnown(h, inv.unlockedLevel || 1)).length,
        COMPENDIUM_HAZARDS.length,
      ],
      relics: [
        relicDefs.filter((r) => inv.discoveredRelics?.has(r.id)).length,
        relicDefs.length,
      ],
      tombs: [
        Math.min(inv.unlockedLevel || 1, tombLevels.length),
        tombLevels.length,
      ],
    };

    const tabsHtml = `
      <div class="sub-filter-bar">
        <div class="modal-footer-row">
          ${COMPENDIUM_TABS.map(
            (t) => `
              <button class="tab-btn tab-btn--sm ${this._compTab === t.id ? "active" : ""}" data-comp-tab="${t.id}" data-focus-key="comp-tab-${t.id}" type="button">
                ${t.label}${compCounts[t.id] ? ` (${compCounts[t.id][0]}/${compCounts[t.id][1]})` : ""}
              </button>`,
          ).join("")}
        </div>
      </div>
    `;

    let tabBody = "";
    if (this._compTab === "bestiary") {
      tabBody = this._compendiumBestiaryHtml();
    } else if (this._compTab === "hazards") {
      tabBody = this._compendiumHazardsHtml();
    } else if (this._compTab === "relics") {
      tabBody = this._compendiumRelicsHtml();
    } else if (this._compTab === "gear") {
      tabBody = this._compendiumGearHtml();
    } else {
      tabBody = this._compendiumTombsHtml();
    }

    const backFromTitle = returnTo === "title";
    this._showFrame(
      "EXPEDITION COMPENDIUM",
      "Field Notes — Beasts, Hazards, Relics & Upgrades",
      `${tabsHtml}${tabBody}`,
      `${iconBtnHtml({
        id: "comp-back-btn",
        img: "ui_medallion_close.webp",
        glyph: "←",
        extraClass: "icon-btn-back",
        title: "Back",
        focusKey: "comp-back",
      })}${plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc / B]", extraClass: "ui-plate-sm" })}`,
      { keepTitleBackdrop: backFromTitle },
    );

    this.modalLayer.querySelector("#comp-back-btn")?.addEventListener("click", () => {
      if (backFromTitle) {
        this.openTitleScreen({ hasActiveSession: this._titleHasSession });
      } else {
        this.onOpenMainMenu?.();
      }
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-comp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._compTab = btn.getAttribute("data-comp-tab");
        this._focusedEl = null;
        this._focusIndex = 0;
        this.openCompendium({ returnTo });
      });
    });

    this._paintCompendiumSprites();
  }

  _compendiumBestiaryHtml() {
    const beastCard = (kind, stageLabel) => {
      const info = COMPENDIUM_BESTIARY[kind];
      const def = ENEMY_DEFS[kind];
      if (!info || !def) return "";
      if (!this.inventory.discoveredEnemies?.has(kind)) {
        return `
          <div class="shop-card compact-card">
            <div class="compendium-beast">
              <div class="compendium-portrait compendium-portrait-icon">❓</div>
              <div style="flex:1;min-width:0;">
                <div class="shop-title"><span>???</span> <span class="badge">${stageLabel}</span></div>
                <div class="muted" style="font-size:11.5px;line-height:1.35;">Unidentified — face it beneath the sand to fill in this page.</div>
              </div>
            </div>
          </div>`;
      }
      const traits = [`<span class="badge">❤ ${def.hp} HP</span>`, `<span class="badge">⚔ ${def.damage} dmg</span>`];
      if (def.ranged) traits.push(`<span class="badge">🏹 Ranged</span>`);
      if (def.elite) traits.push(`<span class="badge badge-curse">ELITE</span>`);
      if (def.enhanced) traits.push(`<span class="badge badge-curse">ENHANCED</span>`);
      if (def.inflictsDamp) traits.push(`<span class="badge">💧 Inflicts Damp</span>`);
      if (def.explodeOnDeath) traits.push(`<span class="badge">💥 Explodes</span>`);
      if (def.pouncer) traits.push(`<span class="badge">Pouncer</span>`);
      if (def.startsDormant) traits.push(`<span class="badge">Dormant Statue</span>`);
      if (def.startsPerched) traits.push(`<span class="badge">Raider Perch</span>`);
      if (def.hybridFireBreath) traits.push(`<span class="badge">🔥 Fire-Breath</span>`);
      return `
        <div class="shop-card compact-card">
          <div class="compendium-beast">
            <canvas class="compendium-portrait" data-sprite-sheet="${def.sheet}" width="126" height="92"></canvas>
            <div style="flex:1;min-width:0;">
              <div class="shop-title"><span>${info.name}</span> <span class="badge">${stageLabel}</span></div>
              <div class="muted" style="font-size:11.5px;line-height:1.35;">${info.blurb}</div>
              <div class="compendium-trait-row">${traits.join("")}</div>
            </div>
          </div>
        </div>`;
    };

    const groupsHtml = COMPENDIUM_BESTIARY_GROUPS.map(
      (g) => `
        <h4 class="compendium-section-title">${g.label}</h4>
        <div class="console-grid-2">${g.kinds.map((k) => beastCard(k, `Level ${g.label.match(/\d/)?.[0] || "?"}`)).join("")}</div>
      `,
    ).join("");

    return `
      ${groupsHtml}
      <h4 class="compendium-section-title">Any Level</h4>
      <div class="console-grid-2">
        <div class="shop-card compact-card">
          <div class="compendium-beast">
            <div class="compendium-portrait compendium-portrait-icon">${this.inventory.discoveredEnemies?.has("stalker") ? "👁" : "❓"}</div>
            <div style="flex:1;min-width:0;">
              <div class="shop-title"><span>${this.inventory.discoveredEnemies?.has("stalker") ? COMPENDIUM_STALKER.name : "???"}</span> <span class="badge">${COMPENDIUM_STALKER.stage}</span></div>
              <div class="muted" style="font-size:11.5px;line-height:1.35;">${this.inventory.discoveredEnemies?.has("stalker") ? COMPENDIUM_STALKER.blurb : "Something hunts you in the dark — survive a hunt to learn what it is."}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _compendiumHazardsHtml() {
    const unlocked = this.inventory.unlockedLevel || 1;
    return `
      <div class="console-grid-2">
        ${COMPENDIUM_HAZARDS.map((h) => {
          if (!hazardStageKnown(h, unlocked)) {
            return `
              <div class="shop-card compact-card">
                <div class="shop-title"><span>❓ ???</span> <span class="badge">UNCHARTED</span></div>
                <div class="muted" style="font-size:11.5px;line-height:1.35;">A danger waits in depths you have not charted.</div>
              </div>`;
          }
          return `
            <div class="shop-card compact-card">
              <div class="shop-title"><span>${h.icon} ${h.name}</span> <span class="badge">${h.stage}</span></div>
              <div class="muted" style="font-size:11.5px;line-height:1.35;">${h.text}</div>
            </div>`;
        }).join("")}
      </div>
    `;
  }

  _compendiumRelicsHtml() {
    const data = this.inventory.relicsData || {};
    const relics = data.relics || [];
    const conditions = (data.conditions || [])
      .map((c) => `${c.label} ×${c.mult}`)
      .join(" • ");
    const rows = relics
      .map((r) => {
        if (!this.inventory.discoveredRelics?.has(r.id)) {
          return `
            <div class="vault-row compact-row">
              ${getRelicIconSvg(r.id, { state: "unknown", size: 28 })}
              <div class="vault-info">
                <div><b>???</b> <span class="badge">UNCATALOGUED</span></div>
                <div class="muted" style="font-size:11px;">Recover or purchase this relic to fill in its page.</div>
              </div>
            </div>`;
        }
        const rowCls =
          r.rarity === "mythic"
            ? "mythic-row"
            : r.rarity === "royal"
              ? "royal-row"
              : r.rarity === "gilded"
                ? "gilded-row"
                : "";
        const curseTag = "";
        return `
          <div class="vault-row compact-row ${rowCls}">
            ${getRelicIconSvg(r.id, { state: "revealed", size: 28 })}
            <div class="vault-info">
              <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • Level ${r.level} • ${r.baseGold}g</span>${curseTag}</div>
              <div class="muted" style="font-size:11px;">${r.category} — ${r.boostLabel}</div>
            </div>
          </div>`;
      })
      .join("");
    const found = relics.filter((r) => this.inventory.discoveredRelics?.has(r.id)).length;

    return `
      <div class="shop-meta-bar">
        <div>Catalogued: <b>${found} / ${relics.length}</b> — Relic condition multiplies sale value: ${conditions}. Identified relics can be socketed at the Enchanter's Workshop.</div>
      </div>
      <div class="compendium-list">${rows}</div>
    `;
  }

  _compendiumGearHtml() {
    const gear = this.inventory.gearData || {};
    const consumables = Object.values(gear.consumables || {})
      .map(
        (c) => `
          <div class="shop-card compact-card">
            <div class="shop-title"><span>${c.name}</span> <span class="badge">${c.cost}g • max ${c.max}</span></div>
            <div class="muted" style="font-size:11.5px;">${c.description}</div>
          </div>`,
      )
      .join("");

    const upgrades = (gear.upgrades || [])
      .map((u) => {
        const slotsCfg = gear.slots || {};
        const slotLine =
          Array.isArray(u.fits) && u.fits.length > 0
            ? `Sockets: 1 free slot at Lv 1; extra slots unlock at Lv ${u.tiers.length} for ${slotsCfg.baseCost ?? 2500}g × ${slotsCfg.costMult ?? 2.5}^slots — endless.`
            : "Levels only — no enchantment sockets.";
        return `
          <div class="shop-card compact-card">
            <div class="shop-title"><span>${u.name}</span> <span class="badge">Lv 1–${u.tiers.length}</span></div>
            ${u.tiers
              .map(
                (t) =>
                  `<div class="muted" style="font-size:11px;line-height:1.4;">Lv ${t.tier}: <b>${t.name}</b> (${t.cost}g) — ${t.description}</div>`,
              )
              .join("")}
            <div class="muted" style="font-size:11px;line-height:1.4;">${slotLine}</div>
          </div>`;
      })
      .join("");

    const slotsCfg = gear.slots || {};

    return `
      <h4 class="compendium-section-title">Supplies — Expedition Outfitter</h4>
      <div class="console-grid-2">${consumables}</div>
      <h4 class="compendium-section-title">Gear Levels &amp; Sockets — Expedition Outfitter</h4>
      <div class="console-grid-3">${upgrades}</div>
      <div class="muted" style="font-size:11.5px;margin-top:8px;">Every gear item is bought once (Lv 1), then upgraded three times to Lv ${Math.max(...(gear.upgrades || []).map((u) => u.tiers.length))}. At Lv 4, socket-capable items sell endless extra enchantment slots at ${slotsCfg.baseCost ?? 2500}g × ${slotsCfg.costMult ?? 2.5} each — the post-game gold sink. Identified relics are socketed at the Enchanter's Workshop.</div>
    `;
  }

  _compendiumTombsHtml() {
    const unlocked = this.inventory.unlockedLevel || 1;
    const allLevels = this.inventory.levelsData?.levels || [];
    // Only charted tombs get a page; anything deeper collapses into a single
    // "???" card, matching the Pyramid Guide's mystery.
    const levels = allLevels
      .filter((s) => s.index <= unlocked)
      .map((s) => {
        const req = s.requiredStationName
          ? `Unlock: <b>${s.unlockGold}g</b> + ${s.requiredStationName}`
          : s.index === 1
            ? `Starting Bracket`
            : `Unlock: <b>${s.unlockGold}g</b> (gold only)`;
        return `
          <div class="shop-card compact-card">
            <div class="shop-title"><span>${s.name}</span></div>
            <div class="muted" style="font-size:11px;">${req}</div>
            <div class="muted" style="font-size:11.5px;line-height:1.35;">${s.description}</div>
            ${s.tileConfig?.summary ? `<div class="muted" style="font-size:11px;">Tiles: ${s.tileConfig.summary}</div>` : ""}
          </div>`;
      });
    if (allLevels.length > levels.length) {
      levels.push(`
        <div class="shop-card compact-card">
          <div class="shop-title"><span>???</span> <span class="badge">UNCHARTED</span></div>
          <div class="muted" style="font-size:11px;">Deeper tombs exist… the Guide will speak of them in time.</div>
        </div>`);
    }

    return `
      <h4 class="compendium-section-title">The Delve Levels</h4>
      <div class="console-grid-3">${levels.join("")}</div>
    `;
  }

  _paintCompendiumSprites() {
    const canvases = Array.from(
      this.modalLayer.querySelectorAll("canvas[data-sprite-sheet]"),
    ).filter((cv) => cv.dataset.spriteDone !== "1");
    if (!canvases.length) return;

    const paint = () => {
      let allDone = true;
      for (const cv of canvases) {
        const sheetName = cv.getAttribute("data-sprite-sheet");
        const entry = this.atlas?.sheets?.[sheetName];
        if (!entry || !entry.imgLoaded || !entry.manifest) {
          allDone = false;
          continue;
        }
        const m = entry.manifest;
        const clip = m.clips?.walk || Object.values(m.clips || {})[0];
        const frameIdx = clip ? clip.start : 0;
        const col = frameIdx % m.cols;
        const row = Math.floor(frameIdx / m.cols);
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, cv.width, cv.height);
        const scale = Math.min(cv.width / m.cellW, cv.height / m.cellH);
        const dw = m.cellW * scale;
        const dh = m.cellH * scale;
        ctx.drawImage(
          entry.img,
          col * m.cellW,
          row * m.cellH,
          m.cellW,
          m.cellH,
          (cv.width - dw) / 2,
          (cv.height - dh) / 2,
          dw,
          dh,
        );
        cv.dataset.spriteDone = "1";
      }
      if (!allDone && this.activeType === "compendium") {
        setTimeout(() => this._paintCompendiumSprites(), 250);
      }
    };
    paint();
  }

  // ==================== Consolidated In-Game Pause Menu ====================

  openMainMenu({ mode, player, divesCompleted }) {
    this._stopTitleSmoke();
    this.activeType = "menu";
    this.locked = false;
    this._openedFromMenu = false;
    this._returnTo = null;
    this._onFocusChanged = null;
    this._menuContext = { mode, player, divesCompleted };

    const settings = this.getSettings?.() || {
      muted: this.sound.muted,
      musicMuted: this.sound.musicMuted,
    };
    const selectedLevel = this.inventory.getSelectedLevelDef?.();
    const locationLabel =
      mode === "TOMB"
        ? selectedLevel?.name || "Level 1: Outer Sand"
        : "Cairo Hub";

    const tombScrollBtns =
      mode === "TOMB"
        ? `
          ${scrollBtnHtml({
            id: "menu-restart-dive-btn",
            img: "ui_btn_normal.webp",
            label: "RESTART DIVE",
            focusKey: "menu-restart",
          })}
          ${scrollBtnHtml({
            id: "menu-abandon-btn",
            img: this._confirmAction === "abandon" ? "ui_btn_stamp_danger.webp" : "ui_btn_normal.webp",
            label: this._confirmAction === "abandon" ? "CONFIRM ABANDON?" : "ABANDON RUN",
            focusKey: "menu-abandon",
            extraClass: this._confirmAction === "abandon" ? "scroll-btn-danger" : "",
          })}
        `
        : "";

    const body = `
      <div class="pause-scroll-stack">
        ${scrollBtnHtml({
          id: "menu-resume-btn",
          img: "ui_btn_stamp_neutral.webp",
          hoverImg: "ui_btn_stamp_gold.webp",
          label: "RESUME",
          focusKey: "menu-resume",
        })}
        ${scrollBtnHtml({
          id: "menu-compendium-btn",
          img: "ui_btn_normal.webp",
          label: "COMPENDIUM",
          focusKey: "menu-compendium",
        })}
        ${scrollBtnHtml({
          id: "menu-loadout-btn",
          img: "ui_btn_normal.webp",
          label: "LOADOUT",
          focusKey: "menu-loadout",
        })}
        ${scrollBtnHtml({
          id: "menu-options-btn",
          img: "ui_btn_normal.webp",
          label: "OPTIONS",
          focusKey: "menu-options",
        })}
        ${tombScrollBtns}
        ${scrollBtnHtml({
          id: "menu-exit-btn",
          img: "ui_btn_stamp_danger.webp",
          label: "MAIN MENU",
          focusKey: "menu-exit",
        })}
      </div>
      <div class="pause-icon-row">
        ${iconBtnHtml({
          id: "menu-sound-btn",
          img: "ui_medallion_bronze.webp",
          glyph: "🔊",
          title: settings.muted ? "Unmute SFX" : "Mute SFX",
          focusKey: "menu-sound",
          muted: Boolean(settings.muted),
        })}
        ${iconBtnHtml({
          id: "menu-music-btn",
          img: "ui_medallion_bronze.webp",
          glyph: "🎵",
          title: settings.musicMuted ? "Unmute Music" : "Mute Music",
          focusKey: "menu-music",
          muted: Boolean(settings.musicMuted),
        })}
        ${iconBtnHtml({
          id: "menu-help-btn",
          img: "ui_medallion_gold.webp",
          glyph: "❓",
          title: "Controls & Field Manual",
          focusKey: "menu-help",
        })}
      </div>
    `;

    this._showFrame(
      "PAUSED",
      `${locationLabel} &bull; HP ${player.hp}/${player.maxHp} &bull; ${this.economy.gold}g`,
      body,
      `<span class="muted" style="font-size:11.5px;">D-Pad / Arrows &bull; A / Enter Select &bull; B / Esc Resume</span>`,
      { cardClass: "pause-menu-card" },
    );

    const refreshMenu = () => {
      const key = this._focusedKey;
      const idx = this._focusIndex;
      this.openMainMenu({ mode, player, divesCompleted });
      this._focusedKey = key;
      this._focusIndex = idx;
      this._applyFocusClass({ scroll: false });
    };

    this.modalLayer.querySelector("#menu-resume-btn")?.addEventListener("click", () => {
      this.close();
    });
    this.modalLayer.querySelector("#menu-compendium-btn")?.addEventListener("click", () => {
      this.openCompendium({ returnTo: "menu" });
    });
    this.modalLayer.querySelector("#menu-loadout-btn")?.addEventListener("click", () => {
      this.openLoadout({ returnTo: "menu" });
    });
    this.modalLayer.querySelector("#menu-options-btn")?.addEventListener("click", () => {
      this.openOptions({ returnTo: "menu" });
    });
    this.modalLayer.querySelector("#menu-restart-dive-btn")?.addEventListener("click", () => {
      this.close();
      this.onRestartDive?.();
    });
    this.modalLayer.querySelector("#menu-abandon-btn")?.addEventListener("click", () => {
      if (this._confirmAction !== "abandon") {
        this._confirmAction = "abandon";
        refreshMenu();
        return;
      }
      this.close();
      this.onAbandonDive?.();
    });
    this.modalLayer.querySelector("#menu-exit-btn")?.addEventListener("click", () => {
      this._confirmAction = null;
      this.onReturnToTitle?.();
    });
    this.modalLayer.querySelector("#menu-sound-btn")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ muted: !settings.muted });
      this.sound.unlock?.();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-music-btn")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ musicMuted: !settings.musicMuted });
      this.sound.unlock?.();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-help-btn")?.addEventListener("click", () => {
      this._openedFromMenu = true;
      this._returnTo = "menu";
      this.openHelp({ divesCompleted, mode });
    });
  }

  // ==================== Enchanter's Workshop — Socket Relics ====================

  _enchanterPickDefaultItem(items) {
    const inv = this.inventory;
    const cur = items.find((it) => it.id === this._enchanterSocketItem);
    if (cur && inv.isSocketItemUnlocked(cur.id)) return cur;
    return (
      items.find((it) => inv.isSocketItemUnlocked(it.id)) ||
      items.find((it) => it.id === this._enchanterSocketItem) ||
      items[0] ||
      null
    );
  }

  openEnchanter() {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "enchanter";
    this.locked = false;
    const items = this.inventory.getEnchantItems();
    const pick = this._enchanterPickDefaultItem(items);
    this._enchanterSocketItem = pick?.id || null;
    this._renderEnchanter();
  }

  _renderEnchanter() {
    const inv = this.inventory;
    const items = inv.getEnchantItems();
    const picked = this._enchanterPickDefaultItem(items);
    if (picked && picked.id !== this._enchanterSocketItem) {
      this._enchanterSocketItem = picked.id;
    }
    const selId = this._enchanterSocketItem;
    const selDef = items.find((it) => it.id === selId) || null;
    const selUnlocked = selDef ? inv.isSocketItemUnlocked(selDef.id) : false;

    const itemBar = items
      .map((it) => {
        const used = inv.getSocketedRelics(it.id).length;
        const cap = inv.getSlotCount(it.id);
        const unlocked = inv.isSocketItemUnlocked(it.id);
        return `<button class="tab-btn tab-btn--sm ${selId === it.id ? "active" : ""} ${unlocked ? "" : "is-locked"}" data-enchanter-item="${it.id}" ${unlocked ? "" : "disabled"} data-focus-key="enchanter-item-${it.id}" type="button">
          ${unlocked ? `${it.name} (${used}/${cap})` : `🔒 ${it.name}`}
        </button>`;
      })
      .join("");

    const sockets = selDef && selUnlocked ? inv.getSocketedRelics(selDef.id) : [];
    const slotsUsed = sockets.length;
    const slotsCap = selDef ? inv.getSlotCount(selDef.id) : 0;
    const socketStrip = selDef
      ? socketPipsHtml({ used: slotsUsed, cap: slotsCap, locked: !selUnlocked })
      : "";

    const socketCards = !selDef || !selUnlocked
      ? ""
      : sockets.length === 0
        ? `<div class="empty-state"><p class="muted">No enchantments socketed in ${selDef.name} yet.</p></div>`
        : `<div class="ui-relic-grid">${sockets
            .map((r, idx) => {
              const curseTag = r.cursed
                ? `<div class="badge-curse">☠ ${r.curseName} — inert while socketed</div>`
                : "";
              const sub = r.boostLabel || "";
              return relicCardHtml({
                defId: r.defId,
                state: "revealed",
                rarity: r.rarity,
                titleHtml: `<b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)}</span>`,
                subHtml: sub,
                extraHtml: curseTag,
                actionHtml: medallionBtnHtml({
                  kind: "bronze",
                  labelHtml: `<b class="ui-medallion-long">Remove</b>`,
                  title: `Unsocket ${r.name}`,
                  focusKey: `enchanter-unsocket-${selDef.id}-${idx}`,
                  extraClass: "ui-medallion-sm",
                  ariaLabel: `Unsocket ${r.name}`,
                }).replace("<button ", `<button data-unsocket="${idx}" `),
              });
            })
            .join("")}</div>`;

    const vault = inv.revealedVault;
    const fitting = selDef ? vault.filter((r) => inv.relicFitsItem(r, selDef)) : [];
    const fittingFull = selDef ? slotsUsed >= slotsCap : true;
    const vaultHtml =
      fitting.length === 0
        ? `<div class="empty-state"><p class="muted">${
            selDef
              ? `No identified relics fit ${selDef.name}. Relics bind to a specific item — universal relics fit everything.`
              : "Unlock an item to start socketing."
          }</p></div>`
        : `<div class="ui-relic-grid">${fitting
            .map((r) => {
              return relicCardHtml({
                defId: r.defId,
                state: "revealed",
                rarity: r.rarity,
                titleHtml: `<b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span>`,
                subHtml: r.boostLabel || r.setTag || "",
                actionHtml: medallionBtnHtml({
                  kind: "gold",
                  labelHtml: fittingFull ? `<b>Full</b>` : `<b>Socket</b>`,
                  disabled: fittingFull,
                  title: fittingFull ? "All slots full" : `Socket ${r.name}`,
                  focusKey: `enchanter-socket-${r.uid}`,
                  ariaLabel: fittingFull ? "All slots full" : `Socket ${r.name}`,
                }).replace("<button ", `<button data-socket="${r.uid}" `),
              });
            })
            .join("")}</div>`;

    const lockedPanel = selDef && !selUnlocked
      ? `<div class="ui-locked-panel">
          <div class="muted">Buy <b>${selDef.name}</b> (Lv 1) at the Expedition Outfitter to unlock its enchantment sockets.</div>
        </div>`
      : "";

    const body = `
      <div class="sub-filter-bar">
        <div class="modal-footer-row ui-tab-row">${itemBar}</div>
        ${goldBadgeHtml(this.economy.gold)}
      </div>
      <h4 class="section-sub ui-socket-heading" style="margin:8px 0 4px;">
        <span>Socketed in ${selDef ? selDef.name : "—"}</span>
        ${socketStrip}
        <span class="badge">${slotsUsed}/${slotsCap} slots used</span>
      </h4>
      ${lockedPanel}${socketCards}
      <h4 class="section-sub" style="margin:12px 0 6px;">Identified Relics That Fit</h4>
      ${selDef && !selUnlocked ? `<div class="empty-state"><p class="muted">Unlock ${selDef.name} at the Outfitter to start socketing.</p></div>` : vaultHtml}
      <div class="muted" style="font-size:11px;margin-top:8px;">Need more slots or stronger stats? Buy gear levels and expand enchantment slots at the Expedition Outfitter (extra slots unlock at Lv 4).</div>
    `;

    this._showFrame(
      "Enchanter's Workshop",
      "Bind identified relics into your gear's enchantment slots. Gear levels, extra slots and upgrades are sold at the Expedition Outfitter.",
      body,
      plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc]", extraClass: "ui-plate-sm" }),
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-enchanter-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._enchanterSocketItem = btn.getAttribute("data-enchanter-item");
        this._focusedEl = null;
        this._focusIndex = 0;
        this._renderEnchanter();
      });
    });
    this.modalLayer.querySelectorAll("[data-socket]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-socket");
        const res = this.inventory.socketEnchantment(this._enchanterSocketItem, uid);
        if (res.ok) {
          this.sound.revealGilded();
          this.hud.toast(`${res.relic.name} socketed as an enchantment!`, "good");
          this._renderEnchanter();
          this.onStateChange?.();
        } else {
          this.sound.error();
          if (res.reason === "full") {
            this.hud.toast("All slots full — buy another slot at the Outfitter first (unlocks at Lv 4).", "warn");
          }
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-unsocket]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unsocket"));
        const res = this.inventory.unsocketEnchantment(this._enchanterSocketItem, idx);
        if (res.ok) {
          this.sound.pickup();
          this._renderEnchanter();
          this.onStateChange?.();
        }
      });
    });
  }

  // ==================== Loadout (Pause-Menu Player Inventory & Stats) ====================

  openLoadout({ returnTo = "menu" } = {}) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "loadout";
    this.locked = false;
    this._returnTo = returnTo;
    this._openedFromMenu = returnTo === "menu";
    this._renderLoadout();
  }

  // X (gamepad X / keyboard X) on the highlighted card toggles its expanded
  // details — gear level + enchantment slots + socketed relics.
  toggleLoadoutExpanded(key) {
    if (!key) return;
    if (this._loadoutExpanded.has(key)) this._loadoutExpanded.delete(key);
    else this._loadoutExpanded.add(key);
    // Keep the gold focus cursor on the card that was toggled.
    this._focusedKey = `loadout-${key}`;
    this._focusedEl = null;
    this._renderLoadout();
  }

  toggleFocusedLoadoutDetails() {
    if (this.activeType !== "loadout") return false;
    const els = this._getFocusableElements();
    const cur = this._getCurrentFocusedElement(els);
    const key = cur?.getAttribute?.("data-loadout-key");
    if (!key) return false;
    this.sound?.uiConfirm?.();
    this.toggleLoadoutExpanded(key);
    return true;
  }

  _loadoutDetailsHtml(trackId, { locked = false } = {}) {
    const inv = this.inventory;
    const def = trackId ? inv.getEnchantItemDef(trackId) : null;
    if (!def) return "";
    const hasSockets = Array.isArray(def.fits) && def.fits.length > 0;
    const socketed = hasSockets ? inv.getSocketedRelics(def.id) : [];
    const cap = hasSockets ? inv.getSlotCount(def.id) : 0;
    const tierNum = inv.ownedUpgrades[def.id] || 0;
    const maxLv = def.tiers.length;
    const tierDef = def.tiers.find((t) => t.tier === tierNum) || null;
    const socketLines =
      socketed.length > 0
        ? socketed
            .map(
              (r) =>
                `<div class="loadout-socket-line">✦ ${r.name} <span class="muted">— ${r.boostLabel || r.setTag || ""}</span></div>`,
            )
            .join("")
        : `<div class="muted">No relics socketed yet.</div>`;
    const unlockNote = locked
      ? `<div class="loadout-unlock-note">Buy Lv 1 (${def.tiers[0]?.cost ?? "?"}g) at the Expedition Outfitter to unlock this item${hasSockets ? " and its sockets" : ""}.</div>`
      : "";
    const slotNote =
      !locked && hasSockets && tierNum >= maxLv
        ? `<div class="loadout-unlock-note">Lv ${maxLv} reached — next extra slot: ${inv.getSlotCost(def.id)}g at the Outfitter.</div>`
        : "";
    const socketsBlock = hasSockets
      ? `<div class="loadout-detail-row"><b>Enchantment slots:</b> ${socketed.length}/${cap} used</div>
         ${socketPipsHtml({ used: socketed.length, cap, locked })}
         ${locked ? "" : socketLines}`
      : `<div class="loadout-detail-row"><b>Sockets:</b> none — levels only</div>`;
    return `
      <div class="inv-gear-details">
        ${levelPipsHtml(tierNum, maxLv)}
        <div class="loadout-detail-row"><b>Level:</b> Lv ${tierNum}/${maxLv}${tierDef ? ` — ${tierDef.name}` : ""}</div>
        ${socketsBlock}
        ${unlockNote}${slotNote}
      </div>`;
  }

  _loadoutCardHtml({ key, trackId = null, slotLabel, badge, name, desc, foot = "", isEquipped = false, isLocked = false }) {
    const expanded = Boolean(trackId) && this._loadoutExpanded.has(key);
    const locked = trackId ? !this.inventory.isSocketItemUnlocked(trackId) : false;
    const expandable = Boolean(trackId);
    const hint = expandable
      ? `<div class="loadout-expand-hint">${expanded ? "▾ X — Hide details" : "▸ X — Details"}</div>`
      : "";
    const details = expanded ? this._loadoutDetailsHtml(trackId, { locked }) : "";
    const keyAttrs = expandable
      ? `data-focusable="true" data-loadout-key="${escapeAttr(key)}" data-focus-key="loadout-${escapeAttr(key)}" role="button" tabindex="-1" aria-expanded="${expanded ? "true" : "false"}"`
      : `aria-disabled="true"`;
    return `
      <div class="inv-gear-btn loadout-card ${isEquipped ? "is-equipped" : ""} ${isLocked ? "is-locked" : ""} ${expanded ? "is-expanded" : ""}" ${keyAttrs}>
        <div class="inv-gear-top">
          <span class="inv-gear-slot">${slotLabel}</span>
          <span class="inv-gear-badge">${badge}</span>
        </div>
        ${name ? `<div class="inv-gear-name">${name}</div>` : ""}
        ${desc ? `<div class="inv-gear-desc">${desc}</div>` : ""}
        ${foot ? `<div class="inv-gear-foot">${foot}</div>` : ""}
        ${hint}
        ${details}
      </div>`;
  }

  _renderLoadout() {
    const inv = this.inventory;
    const loadoutStats = this.playerStats.compute({
      ownedUpgrades: inv.ownedUpgrades,
      enchantments: inv.getSocketedRelics(),
      inTomb: false,
    });
    const movePct = Math.round(loadoutStats.moveSpeedPct * 100);
    const weaponBaseNames = { shotgun: "Shotgun", pistol: "Pistol", scepter: "Scepter" };
    const weaponCards = ["shotgun", "pistol", "scepter"]
      .map((weaponId) => {
        const owned = inv.hasWeapon(weaponId);
        const trackId = LOADOUT_TRACK_BY_GEAR[weaponId] || weaponId;
        const def = inv.getEnchantItemDef(trackId);
        const tNum = inv.ownedUpgrades[trackId] || 0;
        const tier = def ? def.tiers.find((t) => t.tier === tNum) : null;
        const displayName = owned && tier ? tier.name : weaponBaseNames[weaponId] || weaponId;
        const selected = inv.selectedWeapon === weaponId;
        const foot = selected
          ? "MAIN WEAPON"
          : owned
            ? `Owned • Lv ${tNum}/${def ? def.tiers.length : 4}`
            : "Unlock at the Outfitter";
        const desc = tier
          ? tier.description
          : owned
            ? "Your trusty default sidearm."
            : "Buy at the Expedition Outfitter to unlock.";
        return this._loadoutCardHtml({
          key: `weapon-${weaponId}`,
          trackId: LOADOUT_TRACK_BY_GEAR[weaponId] || weaponId,
          slotLabel: "🔫 Weapon",
          badge: selected ? "MAIN" : owned ? "Lv " + tNum : "LOCKED",
          name: displayName,
          desc,
          foot,
          isEquipped: selected,
          isLocked: !owned,
        });
      })
      .join("");
    const coreCards = inv.gearData.upgrades
      .filter((u) => !u.weapon)
      .map((u) => {
        const tNum = inv.ownedUpgrades[u.id] || 0;
        const tier = u.tiers.find((t) => t.tier === tNum) || null;
        return this._loadoutCardHtml({
          key: `core-${u.id}`,
          trackId: LOADOUT_TRACK_BY_GEAR[u.id] || null,
          slotLabel: `⚙ ${u.name}`,
          badge: tier ? "Lv " + tNum : "LOCKED",
          name: tier ? tier.name : "—",
          desc: tier ? tier.description : "Buy Lv 1 at the Expedition Outfitter.",
          isEquipped: Boolean(tier),
          isLocked: !tier,
        });
      })
      .join("");
    const supplyCards = Object.values(inv.gearData.consumables)
      .map((c) => {
        const owned = inv.consumables[c.id] || 0;
        const icon = c.id === "flare" ? "🔥" : "⚓";
        return this._loadoutCardHtml({
          key: `supply-${c.id}`,
          trackId: null,
          slotLabel: `${icon} ${c.name}`,
          badge: `${owned}/${c.max}`,
          name: "",
          desc: c.description,
          isEquipped: owned > 0,
        });
      })
      .join("");

    const body = `
      <div class="inv-stat-strip">
        <span>❤ <b>${loadoutStats.maxHp}</b> HP</span>
        <span>⛏ <b>${loadoutStats.pickaxeDamage}</b> DMG</span>
        <span>🔫 <b>${Math.round(loadoutStats.shotgunDamageMult * 100)}%</b></span>
        <span>💥 <b>${loadoutStats.maxShells}</b> CLIP</span>
        <span>⚡ <b>${movePct >= 0 ? "+" : ""}${movePct}%</b> SPD</span>
        <span>🔥 <b>${inv.consumables.flare}/${inv.gearData.consumables.flare.max}</b></span>
        <span>⚓ <b>${inv.consumables.grapple}/${inv.gearData.consumables.grapple.max}</b></span>
      </div>
      <h4 class="section-sub" style="margin:10px 0 5px;">Weapons</h4>
      <div class="inv-gear-grid-simple">${weaponCards}</div>
      <h4 class="section-sub" style="margin:10px 0 5px;">Core Items</h4>
      <div class="inv-gear-grid-simple">${coreCards}</div>
      <h4 class="section-sub" style="margin:10px 0 5px;">Supplies</h4>
      <div class="inv-gear-grid-simple">${supplyCards}</div>
      <div class="muted" style="font-size:11px;margin-top:8px;">Highlight any card and press <b>X</b> (keyboard <b>X</b>) to expand its gear level, enchantment slots and socketed relics. Swap weapons with a quick D-Pad ← / → tap in town. Buy gear levels, extra slots and supplies at the Outfitter.</div>
    `;

    const backFromTitle = this._returnTo === "title";
    this._showFrame(
      "LOADOUT",
      "Your gear, stats &amp; supplies — press X on a highlighted card to expand its enchantment details.",
      body,
      `${iconBtnHtml({
        id: "loadout-back-btn",
        img: "ui_medallion_close.webp",
        glyph: "←",
        extraClass: "icon-btn-back",
        title: "Back",
        focusKey: "loadout-back",
      })}${plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc / B]", extraClass: "ui-plate-sm" })}`,
      { keepTitleBackdrop: backFromTitle },
    );

    this.modalLayer.querySelector("#loadout-back-btn")?.addEventListener("click", () => {
      if (backFromTitle) {
        this.openTitleScreen({ hasActiveSession: this._titleHasSession });
      } else {
        this.onOpenMainMenu?.();
      }
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-loadout-key]").forEach((card) => {
      card.addEventListener("click", () => {
        const key = card.getAttribute("data-loadout-key");
        this.sound?.uiConfirm?.();
        this.toggleLoadoutExpanded(key);
      });
    });
  }

  // ==================== Cairo Market (Scrollbar-Free Scrolling) ====================

  openMarket(initialTab = "sell", vendor = null) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "market";
    this.locked = false;
    this._marketVendor = vendor || (initialTab === "sell" ? "buyer" : "outfitter");
    const allowedTabs = this._marketTabsForVendor();
    this._marketTab = allowedTabs.includes(initialTab) ? initialTab : allowedTabs[0];
    if (this.inventory.revealedVault.length === 0 && this.inventory.unknownChest.length > 0) {
      this._sellSubTab = "unidentified";
    } else {
      this._sellSubTab = "identified";
    }
    this.onStateChange?.();
    this._renderMarket();
  }

  _renderMarket() {
    this._unbindWaresResize();
    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      enchantments: this.inventory.getSocketedRelics(),
      inTomb: false,
    });

    // Batch-2: Broker's Slide haggle (2% per 10 Gold spent, capped 10%,
    // consumed on purchase) plus Merchant's Boots' +5% price improvement
    // stack into one discount ratio on the Antiquities markup. Hoisted to
    // method scope so the buy handler (below) sees it too.
    const marketAct = stats.activeRelics || {};
    const bargain = bargainDiscount(this.economy.bargainGoldSpent || 0, marketAct["brokers_slide"]);
    const shopDiscount = bargain + (marketAct["merchants_boots"]?.shopPricePct ?? 0);

    const isBuyer = this._marketVendor === "buyer";
    const allowedTabs = this._marketTabsForVendor();
    if (!allowedTabs.includes(this._marketTab)) this._marketTab = allowedTabs[0];
    const tabDefs = [
      { id: "sell", label: `Sell Relics (${this.inventory.revealedVault.length + this.inventory.unknownChest.length})` },
      { id: "relics", label: `Buy Relics (${this.inventory.shopStock.length})` },
      { id: "supplies", label: `Wares &amp; Upgrades` },
    ].filter((t) => allowedTabs.includes(t.id));
    const tabsHtml =
      tabDefs.length > 1
        ? `
      <div class="market-tabs">
        <span class="pad-hint">LB</span>
        ${tabDefs
          .map(
            (t) =>
              `<button class="tab-btn tab-btn--main ${this._marketTab === t.id ? "active" : ""}" data-tab="${t.id}" data-focus-key="market-tab-${t.id}" type="button">${t.label}</button>`,
          )
          .join("")}
        <span class="pad-hint">RB</span>
        ${goldBadgeHtml(this.economy.gold)}
      </div>
    `
        : `<div class="market-topline">${goldBadgeHtml(this.economy.gold)}</div>`;

    let tabBody = "";
    const calcSellPrice = (r) => {
      const act = stats.activeRelics || {};
      const stampFx = act["curators_stamp"];
      const soulFx = act["soul_tax_scepter"];
      const fenceFx = act["quick_fence_holster"];
      let mult = 1 + (stats.sellAllBonus || 0);
      if (r.rarity === "common" || r.rarity === "gilded") {
        mult += stats.sellCommonRareBonus || 0;
      }
      if (r.rarity === "gilded" || r.rarity === "royal" || r.rarity === "mythic" || r.rarity === "cursed") {
        mult += stats.sellRarePlusBonus || 0;
      }
      if (r.rarity === "royal" || r.rarity === "mythic" || r.rarity === "cursed") {
        mult += stats.sellRoyalMythicBonus || 0;
      }
      // Batch-1 sell modifiers
      if (stampFx) mult += stampFx.showroomYieldPct ?? 0.1;
      if (r.cursed) {
        if (soulFx) mult -= soulFx.cursedSellPenaltyPct ?? 0.1;
        if (fenceFx) mult += fenceFx.cursedSellBonusPct ?? 0.3;
      }
      if (r.goldBonusPct) mult += r.goldBonusPct;
      if (r.appraisedPct) mult += r.appraisedPct;
      // Batch-2 sell modifiers:
      // Appraiser's Chisel — Pristine/Masterwork condition sells for +12%.
      const chiselFx = act["appraisers_chisel"];
      if (
        chiselFx &&
        (r.conditionId === "pristine" || r.conditionId === "masterwork")
      ) {
        mult += chiselFx.fineConditionSellPct ?? 0.12;
      }
      // Alchemist's Finial — relics that went through the cleaning station
      // appraise for +15% (shop-bought relics skipped the station).
      const finialFx = act["alchemists_finial"];
      if (finialFx && !r.shopBought) {
        mult += finialFx.cleanedAppraisePct ?? 0.15;
      }
      // Merchant's Boots — "buy/sell prices improve 5%": the buy half is the
      // relic-shop discount below; this is the sell half. (Its
      // shopVisitTimePct half is inert — no shop-visit timer exists; the card
      // text was trimmed to match.)
      const bootsFx = act["merchants_boots"];
      if (bootsFx) mult += bootsFx.shopPricePct ?? 0.05;
      return Math.max(5, Math.round(r.value * mult));
    };

    if (this._marketTab === "sell") {
      const items = this.inventory.revealedVault;
      const unidItems = this.inventory.unknownChest;
      // Treasure = relics with no wired combat effect (pure gold value at any
      // rarity) -> one bulk-sell button. Effect relics are sold one at a time.
      const treasure = items.filter((r) => this.inventory.isGoldOnlyRelic(r));
      const effectRelics = items.filter((r) => !this.inventory.isGoldOnlyRelic(r));
      const treasureTotal = treasure.reduce((sum, r) => sum + calcSellPrice(r), 0);
      const unidTotal = unidItems.reduce(
        (sum, r) => sum + this.inventory.getUnidentifiedSellValue(r),
        0,
      );

      if (this._sellSubTab === "unidentified" && unidItems.length === 0 && items.length > 0) {
        this._sellSubTab = "identified";
      } else if (this._sellSubTab === "identified" && items.length === 0 && unidItems.length > 0) {
        this._sellSubTab = "unidentified";
      }

      const bulkBtn =
        this._sellSubTab === "unidentified"
          ? unidItems.length > 0
            ? plateBtnHtml({
                id: "sell-all-unid",
                variant: "neutral",
                label: `Sell All (+${unidTotal}g)`,
                extraClass: "ui-plate-sm",
              })
            : ""
          : treasure.length > 0
            ? plateBtnHtml({
                id: "sell-all-treasure",
                variant: "neutral",
                label: `Sell All Treasure (${treasure.length} • +${treasureTotal}g)`,
                extraClass: "ui-plate-sm",
              })
            : "";

      const subBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row ui-subtab-row">
            <button class="tab-btn tab-btn--sm ${this._sellSubTab === "identified" ? "active" : ""}" data-sell-subtab="identified" type="button">
              Identified (${items.length})
            </button>
            <button class="tab-btn tab-btn--sm ${this._sellSubTab === "unidentified" ? "active" : ""}" data-sell-subtab="unidentified" type="button">
              Unidentified (${unidItems.length})
            </button>
            ${bulkBtn}
          </div>
        </div>
      `;

      let gridHtml = "";
      if (this._sellSubTab === "unidentified") {
        if (unidItems.length === 0) {
          gridHtml = `<div class="empty-state"><p>No cleaned unidentified relics waiting.</p><p class="muted">Clean your plunder at the Cleaning Shop first — quick-sell unidentified finds (40%) or identify for full value.</p></div>`;
        } else {
          gridHtml = `<div class="ui-relic-grid">${unidItems
            .map((r) => {
              const val = this.inventory.getUnidentifiedSellValue(r);
              return relicCardHtml({
                defId: r.defId,
                state: "unknown",
                rarity: "common",
                titleHtml: `<b>Unidentified Relic</b> <span class="badge">Cleaned • 40%</span>`,
                subHtml: "Quick-sale price — identify later for full value",
                actionHtml: medallionBtnHtml({
                  kind: "bronze",
                  labelHtml: `<b>+${val}g</b>`,
                  title: `Quick-sell unidentified relic for ${val}g`,
                  ariaLabel: `Quick-sell unidentified relic for ${val}g`,
                }).replace("<button ", `<button data-sell-unid="${r.uid}" `),
              });
            })
            .join("")}</div>`;
        }
      } else if (items.length === 0) {
        gridHtml = `<div class="empty-state"><p>No identified relics ready to sell.</p><p class="muted">Clean your plunder at the Cleaning Shop first — quick-sell unidentified finds (40%) or identify for full value.</p></div>`;
      } else {
        const treasureHtml =
          treasure.length === 0
            ? ""
            : `
          <h4 class="section-sub" style="margin:6px 0 4px;">Treasure — gold value only, no combat effect (bulk-sell)</h4>
          <div class="ui-relic-grid">${treasure
            .map((r) =>
              relicCardHtml({
                defId: r.defId,
                state: "revealed",
                rarity: r.rarity,
                titleHtml: `<b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span>`,
                subHtml: "No combat effect — sells for gold only",
                actionHtml: `<span class="ui-price-tag">${calcSellPrice(r)}g</span>`,
              }),
            )
            .join("")}</div>`;

        const effectHtml =
          effectRelics.length === 0
            ? ""
            : `
          <h4 class="section-sub" style="margin:10px 0 4px;">Effect Relics — sell one at a time</h4>
          <div class="ui-relic-grid">${effectRelics
            .map((r) => {
              const curseTag = r.cursed ? `<div class="badge-curse">☠ ${r.curseName}</div>` : "";
              const sellVal = calcSellPrice(r);
              return relicCardHtml({
                defId: r.defId,
                state: "revealed",
                rarity: r.rarity,
                titleHtml: `<b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span>`,
                subHtml: `<span class="${r.boostLabel ? "warn-keep" : "muted"}">${r.boostLabel || r.setTag || ""}</span>`,
                extraHtml: curseTag,
                actionHtml: medallionBtnHtml({
                  kind: "bronze",
                  labelHtml: `<b>+${sellVal}g</b>`,
                  title: `Sell ${r.name} for ${sellVal}g`,
                  ariaLabel: `Sell ${r.name} for ${sellVal}g`,
                }).replace("<button ", `<button data-sell-uid="${r.uid}" `),
              });
            })
            .join("")}</div>`;

        gridHtml = `${treasureHtml}${effectHtml}`;
      }

      tabBody = `${subBar}${gridHtml}`;
    } else if (this._marketTab === "relics") {
      // One relic per gear piece: the dealer always shelves a Shotgun relic,
      // a Pistol relic, a Boots relic, etc. Each slot rolls its rarity (Common
      // always, Gilded/Royal/Mythic by luck) and is restocked after every dive.
      const stockDefs = this.inventory.shopStock;
      const gearOrder = SHOP_GEAR_TYPES;
      const sortedStock = [...stockDefs].sort(
        (a, b) =>
          gearOrder.indexOf(a.boundItem || "universal") - gearOrder.indexOf(b.boundItem || "universal"),
      );
      if (!sortedStock.length) {
        tabBody = `
          <div class="shop-card compact-card">
            <div class="muted">The dealer's shelves are bare — new arrivals after your next dive.</div>
          </div>`;
      } else {
        const relicRows = sortedStock
          .map((def) => {
            const cost = this.inventory.getShopRelicCost(def, shopDiscount);
            const canBuy = this.economy.canAfford(cost);
            const curseTag = def.builtInCurse
              ? `<div class="badge-curse">☠ ${def.curseName}</div>`
              : "";
            const blurb = def.boostLabel || def.curseDescription || def.setTag || "";
            const gearLabel = GEAR_LABELS[def.boundItem || "universal"] || def.boundItem || "Universal";
            return relicCardHtml({
              defId: def.id,
              state: "revealed",
              rarity: def.rarity,
              titleHtml: `<b>${def.name}</b> <span class="badge">${rarityLabel(def.rarity)} • ${gearLabel}</span>`,
              subHtml: `<span class="${def.builtInCurse ? "warn-keep" : "muted"}">${blurb}</span>`,
              extraHtml: curseTag,
              // Gold seal = cost indicator only (not a button); the whole row
              // is the clickable buy action.
              actionHtml: goldPriceTagHtml(`${cost}g`),
              rowAttrs: `data-buy-relic="${def.id}" data-focus-key="shop-relic-${def.id}" ${
                canBuy ? 'data-focusable="true" role="button"' : 'aria-disabled="true"'
              }`,
            });
          })
          .join("");
        tabBody = `
          <div class="sub-filter-bar">
            <div class="modal-footer-row">
              <div class="muted" style="font-size:12px;">Today's haul — one relic per gear piece (${sortedStock.length} on the shelf). Sold pieces don't come back until next dive.</div>
            </div>
          </div>
          <div class="ui-relic-grid">${relicRows}</div>`;
      }
    } else {
      // Outfitter — every ware on one screen, no sub-tabs. The wares grid is
      // sized by _fitWaresScale() right after render so the whole stock fits
      // without scrolling at any modal size. Grapples & flares are refilled
      // from small buttons pinned to the top-right of the shelf, and the gold
      // seal is a cost indicator only — each upgrade card itself is the button.
      const inv = this.inventory;
      const slotCfg = inv.gearData.slots || {};
      const refillHtml = Object.values(inv.gearData.consumables)
        .map((c) => {
          const owned = inv.consumables[c.id] || 0;
          const full = owned >= c.max;
          const canBuy = !full && this.economy.canAfford(c.cost);
          const icon = GEAR_ICONS[c.id] || (c.id === "flare" ? "🔥" : "⚓");
          return `
            <button class="wares-refill-btn" data-buy-cons="${c.id}" data-focus-key="outfitter-cons-${c.id}" type="button"
              ${canBuy ? "" : "disabled"}
              aria-label="${full ? `${c.name} full` : `Refill 1 ${c.name} for ${c.cost} gold`}"
              title="${full ? `${c.name} is full (${owned}/${c.max})` : `Refill 1 ${c.name} for ${c.cost}g`}">
              <span class="wares-refill-icon" aria-hidden="true">${icon}</span>
              <span class="wares-refill-name">${c.name}</span>
              <span class="wares-refill-cost">${full ? "Full" : `${c.cost}g`}</span>
              <span class="wares-refill-count">${owned}/${c.max}</span>
            </button>`;
        })
        .join("");

      const upgHtml = inv.gearData.upgrades
        .map((u) => {
          const level = inv.ownedUpgrades[u.id] || 0;
          const maxLv = u.tiers.length;
          const curTier = u.tiers.find((t) => t.tier === level) || null;
          const nextTier = inv.getNextUpgradeTier(u.id);
          const canBuy = Boolean(nextTier) && this.economy.canAfford(nextTier.cost);
          const hasSockets = Array.isArray(u.fits) && u.fits.length > 0;
          const slots = inv.getSlotCount(u.id);
          const slotCost = inv.getSlotCost(u.id);
          const canBuySlot = this.economy.canAfford(slotCost);
          const maxed = !nextTier;

          // The card is the button; the gold tag only shows the cost.
          let actionHtml = "";
          let cardAttrs = "";
          if (nextTier) {
            actionHtml = goldPriceTagHtml(
              `${level === 0 ? "Buy" : "Upgrade"} · ${nextTier.cost}g`,
              `${level === 0 ? "Buy" : "Upgrade"} ${u.name} for ${nextTier.cost}g`,
            );
            cardAttrs = `data-buy-upg="${u.id}" data-focus-key="outfitter-upg-${u.id}" ${
              canBuy ? 'data-focusable="true" role="button"' : 'aria-disabled="true"'
            }`;
          } else if (hasSockets) {
            actionHtml = goldPriceTagHtml(
              `Add Slot · ${slotCost}g`,
              `Expand ${u.name} from ${slots} to ${slots + 1} enchantment slots for ${slotCost}g`,
            );
            cardAttrs = `data-enchant-slot="${u.id}" data-focus-key="outfitter-slot-${u.id}" ${
              canBuySlot ? 'data-focusable="true" role="button"' : 'aria-disabled="true"'
            }`;
          } else {
            actionHtml = `<div class="badge-gold wares-btn">MAX LEVEL</div>`;
          }

          const slotLine = hasSockets
            ? `<div class="wares-slot-line">Sockets: <b>${slots}</b>${
                maxed ? ` • next ${slotCost}g` : ` • extra slots at Lv ${maxLv}`
              }</div>`
            : "";

          return `
            <div class="wares-card shop-card ${maxed ? "shop-maxed" : ""}" ${cardAttrs}>
              <div class="wares-card-head">
                <span class="shop-title"><span class="wares-gear-icon" aria-hidden="true">${GEAR_ICONS[u.id] || ""}</span> ${u.name}</span>
                <span class="badge">Lv ${level}/${maxLv}</span>
              </div>
              ${levelPipsHtml(level, maxLv)}
              <div class="wares-current">${curTier ? `<b>${curTier.name}</b> — ${curTier.description}` : `<span class="muted">Lv 1: ${u.tiers[0]?.description || ""}</span>`}</div>
              ${nextTier && level > 0 ? `<div class="next-tier wares-next">Next Lv ${nextTier.tier}: ${nextTier.description}</div>` : ""}
              ${slotLine}
              <div class="wares-actions">${actionHtml}</div>
            </div>`;
        })
        .join("");

      tabBody = `
        <div class="wares-root">
          <div class="wares-topbar">
            <h4 class="wares-section-title">Supplies &amp; Gear <span class="wares-section-note">— each item bought once, upgraded to Lv 4, then endless extra slots (${slotCfg.baseCost ?? 2500}g × ${slotCfg.costMult ?? 2.5}^slots)</span></h4>
            <div class="wares-refill-row" aria-label="Refill supplies">${refillHtml}</div>
          </div>
          <div class="wares-grid">${upgHtml}</div>
        </div>`;
    }

    const frameTitle = isBuyer ? "Antiquities Buyer" : "Expedition Outfitter";
    const frameSubtitle = isBuyer
      ? stats.saleTipChance > 0
        ? `Cairo Town Market — Customer tip bonus active: +${Math.round(stats.saleTipChance * 100)}% chance for +20% Gold tips.`
        : "Cairo Town Market — Sell treasure relics in bulk, sell effect relics one at a time, quick-sell unidentified finds at 40% value, or browse one relic per gear piece from the dealer's shelf."
      : "Click a card to buy or upgrade — gold seals show cost only. Refill flares &amp; grapples at the top right.";
    this._showFrame(
      frameTitle,
      frameSubtitle,
      `${tabsHtml}${tabBody}`,
      plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc]", extraClass: "ui-plate-sm" }),
      { cardClass: isBuyer ? "" : "outfitter-card" },
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setMarketTab(btn.getAttribute("data-tab"));
      });
    });
    this.modalLayer.querySelectorAll("[data-sell-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._sellSubTab = btn.getAttribute("data-sell-subtab");
        this._focusedEl = null;
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-buy-relic]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-relic");
        const res = this.inventory.buyShopRelic(id, this.economy, shopDiscount);
        if (res.ok) {
          // Broker's Slide — the accumulated haggle is spent with the purchase.
          if (bargain > 0) this.economy.bargainGoldSpent = 0;
          this.sound.coin();
          this.hud.toast(
            `Purchased ${res.def.name} for ${res.cost}g — in your relic vault, ready to mount or sell`,
            "good",
          );
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-sell-unid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-sell-unid");
        const res = this.inventory.sellUnidentifiedRelic(uid, this.economy);
        if (res.ok) {
          this.sound.coin();
          this.hud.toast(`Quick-sold unidentified relic for ${res.gold}g (40% value)`, "good");
          this._renderMarket();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelector("#sell-all-unid")?.addEventListener("click", () => {
      const res = this.inventory.sellAllUnidentified(this.economy);
      if (res.count > 0) {
        this.sound.coin();
        this.hud.toast(
          `Quick-sold ${res.count} unidentified relic${res.count > 1 ? "s" : ""} for ${res.gold}g`,
          "good",
        );
        this._renderMarket();
        this.onStateChange?.();
      }
    });
    this.modalLayer.querySelectorAll("[data-sell-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-sell-uid");
        const relic = this.inventory.removeRevealed(uid);
        if (relic) {
          const boosted = { ...relic, value: calcSellPrice(relic) };
          const res = this.economy.sellRelic(boosted, stats.saleTipChance);
          this.sound.coin();
          this.hud.toast(
            res.tip > 0
              ? `Sold ${relic.name} for ${res.total}g (+${res.tip}g tip!)`
              : `Sold ${relic.name} for ${res.total}g`,
            "good",
          );
          this._renderMarket();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelector("#sell-all-treasure")?.addEventListener("click", () => {
      const treasure = this.inventory.revealedVault.filter((r) =>
        this.inventory.isGoldOnlyRelic(r),
      );
      let totalEarned = 0;
      let totalTips = 0;
      for (const r of treasure) {
        this.inventory.removeRevealed(r.uid);
        const boosted = { ...r, value: calcSellPrice(r) };
        const res = this.economy.sellRelic(boosted, stats.saleTipChance);
        totalEarned += res.total;
        totalTips += res.tip;
      }
      if (totalEarned > 0) {
        this.sound.coin();
        this.hud.toast(
          totalTips > 0
            ? `Sold ${treasure.length} treasure relic${treasure.length > 1 ? "s" : ""} for ${totalEarned}g (incl. ${totalTips}g tips!)`
            : `Sold ${treasure.length} treasure relic${treasure.length > 1 ? "s" : ""} for ${totalEarned}g`,
          "good",
        );
      }
      this._renderMarket();
      this.onStateChange?.();
    });
    this.modalLayer.querySelectorAll("[data-buy-cons]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-cons");
        const res = this.inventory.buyConsumable(id, this.economy);
        if (res.ok) {
          this.sound.coin();
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-buy-upg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-upg");
        const res = this.inventory.buyUpgrade(id, this.economy);
        if (res.ok) {
          this.sound.revealGilded();
          this.hud.toast(`Equipped ${res.tier.name}!`, "good");
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-enchant-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-enchant-slot");
        const res = this.inventory.buyEnchantSlot(id, this.economy);
        if (res.ok) {
          this.sound.coin();
          const def = this.inventory.getEnchantItemDef(id);
          this.hud.toast(
            `${def.name} expanded to ${res.count} enchantment slots (${res.cost}g)!`,
            "good",
          );
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });

    // Outfitter only: auto-scale the wares grid so every item fits on screen
    // without scrolling, and re-fit when the window is resized.
    if (!isBuyer) {
      this._fitWaresScale();
      this._waresResizeHandler = () => this._fitWaresScale();
      window.addEventListener("resize", this._waresResizeHandler);
    }
  }

  _unbindWaresResize() {
    if (this._waresResizeHandler) {
      window.removeEventListener("resize", this._waresResizeHandler);
      this._waresResizeHandler = null;
    }
  }

  // Shrinks --wares-scale until the whole Outfitter stock fits inside the
  // modal body without scrolling (floor 0.55; scrolling is the last resort),
  // then grows back toward 1 while it still fits.
  _fitWaresScale() {
    if (this.activeType !== "market" || this._marketVendor !== "outfitter") return;
    const root = this.modalLayer.querySelector(".wares-root");
    const body = this.modalLayer.querySelector(".modal-body");
    if (!root || !body) return;
    const apply = (v) => root.style.setProperty("--wares-scale", v.toFixed(2));
    let scale = 1;
    apply(scale);
    let guard = 0;
    while (body.scrollHeight > body.clientHeight + 1 && scale > 0.46 && guard < 40) {
      scale = Math.max(0.46, scale - 0.03);
      apply(scale);
      guard += 1;
    }
    while (scale < 1 && guard < 80) {
      const next = Math.min(1, scale + 0.03);
      apply(next);
      if (body.scrollHeight > body.clientHeight + 1) {
        apply(scale);
        break;
      }
      scale = next;
      guard += 1;
    }
  }

  // ==================== Summary / Lost / Guide / Help ====================

  openExtractionSummary(bankedList, divesCompleted, speedBonus = null) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "summary";
    this.locked = true;
    this._summaryData = { bankedList, divesCompleted, speedBonus };
    this._renderExtractionSummary();
  }

  _renderExtractionSummary() {
    const { bankedList, divesCompleted, speedBonus } = this._summaryData;
    let speedBanner = "";
    if (speedBonus && speedBonus.bracket) {
      const isSwift = speedBonus.bracket === "swift";
      const rarityWord = speedBonus.relic
        ? speedBonus.relic.rarity === "mythic"
          ? "Mythic"
          : speedBonus.relic.rarity === "royal"
            ? "Royal"
            : speedBonus.relic.rarity === "gilded"
              ? "Gilded"
              : "Common"
        : null;
      speedBanner = `<div class="summary-kill-bonus">⏱ Extracted in <b>${Math.round(speedBonus.elapsedSec)}s</b> &rarr; <b>${isSwift ? "⚡ SWIFT" : "FAST"}</b> bracket!${
        rarityWord
          ? ` Bonus <b>${rarityWord}</b> relic banked.${isSwift ? " Swift runs can touch Mythic at any stage!" : ""}`
          : ""
      }</div>`;
    }
    let body = "";
    if (bankedList.length === 0) {
      body = `${speedBanner}<p class="muted">You escaped empty-handed, but alive to dive again.</p>`;
    } else {
      const chips = bankedList
        .map((r) => {
          const chipCls =
            r.rarity === "mythic"
              ? "chip-mythic"
              : r.rarity === "royal"
                ? "chip-royal"
                : r.rarity === "gilded"
                  ? "chip-gilded"
                  : "";
          const label =
            r.rarity === "mythic"
              ? "Mythic Find"
              : r.rarity === "royal"
                ? "Royal Find"
                : r.rarity === "gilded"
                  ? "Gilded Find"
                  : "Dirty Relic";
          const upTag = r.upgradedFrom
            ? `<span class="chip-up-tag">↑ ${r.upgradedFrom}</span>`
            : "";
          return `
            <div class="summary-chip ${chipCls} ${r.upgradedFrom ? "chip-upgraded" : ""}">
              ${getRelicIconSvg(r.defId, { state: "dirty", size: 32 })}
              <span>${label}${upTag}</span>
            </div>
          `;
        })
        .join("");
      body = `${speedBanner}<div class="console-grid-4">${chips}</div>`;
    }

    this._showFrame(
      "Extraction Successful!",
      `Expedition #${divesCompleted} cleared. ${bankedList.length} relic${bankedList.length === 1 ? "" : "s"} banked to your Cleaning Station.`,
      body,
      plateBtnHtml({ id: "summary-ok-btn", variant: "neutral", label: "Return to Surface Hub", extraClass: "ui-plate-lg" }),
    );

    this.modalLayer.querySelector("#summary-ok-btn")?.addEventListener("click", () => this.close());
  }

  openExpeditionLost(lostList) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "lost";
    this.locked = true;
    this._lostData = { lostList };
    this._renderExpeditionLost();
  }

  _renderExpeditionLost() {
    const { lostList } = this._lostData;
    let body = "";
    if (lostList.length === 0) {
      body = `<p class="muted">Your satchel was empty, and your compound gear remains intact.</p>`;
    } else {
      const chips = lostList
        .map(
          (r) => `
            <div class="summary-chip chip-lost">
              ${getRelicIconSvg(r.defId, { state: "dirty", size: 32 })}
              <span>Unbanked Relic</span>
            </div>
          `,
        )
        .join("");
      body = `<p class="warn-keep" style="margin-bottom:8px;">Lost ${lostList.length} unbanked relic${lostList.length === 1 ? "" : "s"} in the collapse:</p><div class="console-grid-4">${chips}</div>`;
    }

    this._showFrame(
      "Expedition Lost!",
      "You collapsed inside the tomb. 100% of unbanked satchel loot was lost — Gold, gear upgrades, and Compound vaults are safe.",
      body,
      `<div class="modal-footer-row">${scrollBtnHtml({
        id: "lost-ok-btn",
        img: "ui_btn_stamp_neutral.webp",
        hoverImg: "ui_btn_stamp_gold.webp",
        label: "Wake at Surface Hub",
        focusKey: "lost-ok",
      })}</div>`,
    );

    this.modalLayer.querySelector("#lost-ok-btn")?.addEventListener("click", () => this.close());
  }

  openPyramidGuide() {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "guide";
    this.locked = false;

    const offer = this.inventory.getNextDelveOffer(this.economy.gold);
    const levels = this.inventory.getAllLevels();
    const selected = this.inventory.getSelectedLevelDef();

    const diveBtnHtml = plateBtnHtml({
      id: "guide-dive-btn",
      variant: "neutral",
      label: "Dive Now",
      extraClass: "ui-plate-sm",
    });

    let dialogueHtml = "";
    if (!offer.next) {
      dialogueHtml = `
        <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Every passage beneath the Great Pyramid is charted, Antiquarian.”</b></div>
            <div class="muted">All delve brackets through ${levels[levels.length - 1]?.name || "the Royal Necropolis"} are unlocked.</div>
          </div>
          <div class="vault-actions">${diveBtnHtml}</div>
        </div>
      `;
    } else if (offer.requirementMet) {
      const cost = offer.next.unlockGold || 0;
      const stationLine = offer.next.requiredStationName
        ? `Your ${offer.next.requiredStationName} is ready — chart ${offer.next.name} for ${cost}g.`
        : `No compound clearance needed — chart ${offer.next.name} for ${cost}g.`;
      dialogueHtml = `
        <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“${stationLine}”</b></div>
            <div class="muted">Covers ropes, survey torches, and clearance for the lower shaft.</div>
          </div>
          <div class="vault-actions" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${diveBtnHtml}
            ${plateBtnHtml({
              id: "guide-unlock-btn",
              variant: "neutral",
              label: `Chart Passage (${cost}g)`,
              disabled: !offer.canAfford,
              extraClass: "ui-plate-sm",
            })}
          </div>
        </div>
      `;
    } else {
      // Mystery mode: no stage name, no cost, no station requirement —
      // the guide only speaks of the lower shafts in whispers.
      dialogueHtml = `
        <div class="vault-row compact-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“The lower shafts exist. My maps end where your achievements do, Antiquarian.”</b></div>
            <div class="muted">Return with more gold — and a compound worth respecting — and we will speak of what lies below.</div>
          </div>
          <div class="vault-actions">${diveBtnHtml}</div>
        </div>
      `;
    }

    // Bracket list: unlocked stages render fully; the NEXT locked stage is a
    // single "?" card (name/cost/requirements hidden); everything beyond is
    // not shown at all.
    const listCards = levels
      .filter((s) => s.index <= this.inventory.unlockedLevel || (offer.next && s.index === offer.next.index))
      .map((s) => {
        const isUnlocked = s.index <= this.inventory.unlockedLevel;
        const isSelected = s.index === selected.index;
        const isNextReady = offer.next && offer.next.index === s.index && offer.requirementMet;
        let statusBadge = `<span class="badge">LOCKED</span>`;
        if (isUnlocked && s.playable) {
          statusBadge = isSelected
            ? `<span class="badge-gold">ACTIVE</span>`
            : plateBtnHtml({
                variant: "neutral",
                label: "Select",
                extraClass: "ui-plate-sm",
              }).replace("<button ", `<button data-select-level="${s.index}" `);
        } else if (isNextReady) {
          statusBadge = `<span class="badge" style="background:rgba(77,182,172,0.25);color:#4db6ac;">READY (${s.unlockGold}g)</span>`;
        }

        const reqText = s.requiredStationName
          ? `Requires: <b>${s.requiredStationName}</b>`
          : s.index === 1
            ? "Starting Bracket"
            : `Gold only: <b>${s.unlockGold}g</b>`;
        const tileSummary = s.tileConfig?.summary
          ? `<div class="muted" style="font-size:11px;">Tiles: ${s.tileConfig.summary}</div>`
          : "";

        return `
          <div class="shop-card compact-card ${isSelected ? "gilded-row" : ""}">
            <div class="shop-title"><span>${s.name}</span> ${statusBadge}</div>
            <div class="muted" style="font-size:11px;">${reqText}</div>
            <div class="muted" style="font-size:11px;">${s.description}</div>
            ${tileSummary}
          </div>
        `;
      });

    if (offer.next && !offer.requirementMet) {
      listCards.push(`
        <div class="shop-card compact-card">
          <div class="shop-title"><span>???</span> <span class="badge">UNCHARTED</span></div>
          <div class="muted" style="font-size:11px;">An uncharted passage waits below…</div>
        </div>
      `);
    }

    const listHtml = listCards.join("");

    this._showFrame(
      "Pyramid Expedition Guide",
      `Surface Scout &amp; Shaft Navigator &bull; Your Gold: ${this.economy.gold}g`,
      `${dialogueHtml}<h4 class="section-sub">Delve Depth Brackets</h4><div class="console-grid-3">${listHtml}</div>`,
      plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc]", extraClass: "ui-plate-sm" }),
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#guide-dive-btn")?.addEventListener("click", () => {
      this.close();
      this.onDiveNow?.();
    });
    for (const btn of this.modalLayer.querySelectorAll("[data-select-level]")) {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.selectLevel);
        if (this.inventory.setSelectedLevel(idx)) {
          const def = this.inventory.getSelectedLevelDef();
          this.sound.pickup?.();
          this.hud.toast(`Active dive set to ${def.name}`, "info", 2200);
          this.onStateChange?.();
          this.openPyramidGuide();
        }
      });
    }
    this.modalLayer.querySelector("#guide-unlock-btn")?.addEventListener("click", () => {
      const res = this.inventory.unlockNextDelve(this.economy);
      if (res.ok) {
        this.sound.coin();
        this.sound.doorOpen();
        this.hud.toast(
          `${res.level.name} charted! Ready to dive!`,
          "good",
          3600,
        );
        this.onStateChange?.();
        this.openPyramidGuide();
      } else {
        this.sound.error();
      }
    });
  }

  openHelp({ divesCompleted, mode }) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "help";
    this.locked = false;
    const levelName =
      this.inventory.getSelectedLevelDef?.()?.name || "Level 1: Outer Sand";
    // Progressive core loop: only describe town systems the player has
    // actually reached — discovery over documentation.
    const loopSteps = [`
      <p class="muted" style="font-size:12px;">1. Dive the Pyramid &amp; reach the Extraction Rope before guardians awaken.</p>
    `];
    let stepNum = 2;
    if (this.inventory.isStationUnlocked("identifier")) {
      loopSteps.push(`<p class="muted" style="font-size:12px;">${stepNum++}. Left to Compound: run the Cleaning &amp; Identifier stations, then socket identified relics as enchantments at the Enchanter${this.inventory.isStationUnlocked("enchanter") ? "" : " once it opens"}.</p>`);
    } else if (this.inventory.isStationUnlocked("cleaning_station")) {
      loopSteps.push(`<p class="muted" style="font-size:12px;">${stepNum++}. Left to Compound: tap Interact at the Cleaning Shop to run background batches (or hire staff with [H]/[X]).</p>`);
    }
    loopSteps.push(`<p class="muted" style="font-size:12px;">${stepNum}. Right to Market: sell relics to the Buyer (one relic per gear piece on the shelf) and restock supplies, gear levels (Lv 1–4) &amp; extra slots at the Outfitter.</p>`);
    loopSteps.push(`<p class="muted" style="font-size:12px;">${stepNum + 1}. Pause → Loadout: highlight any gear card and press <b>X</b> to expand its gear level, enchantment slots &amp; socketed relics.</p>`);

    const body = `
      <div class="console-grid-3">
        <div class="shop-card compact-card">
          <h4>Keyboard &amp; Mouse</h4>
          <ul class="help-list">
            <li><b>A / D</b> or <b>← / →</b> — Run</li>
            <li><b>W / ↑ / Space</b> — Jump / Air Boost</li>
            <li><b>S / ↓ + Space</b> — Drop through scaffold</li>
            <li><b>Shift / K</b> — Dodge-roll (i-frames)</li>
            <li><b>RMB / F / C</b> — Fire equipped weapon (auto-aim)</li>
            <li><b>V</b> — Cycle weapon • <b>1 / 2 / 3</b> — Shotgun / Pistol / Scepter (town only)</li>
            <li><b>R</b> — Reload (Shotgun shells / Pistol mag)</li>
            <li><b>LMB / J</b> — Pickaxe swing</li>
            <li><b>Q</b> — Toss Flare • <b>G / MMB</b> — Grapple</li>
            <li><b>E</b> — Interact / Start station batch</li>
            <li><b>H</b> — Hire / Switch stage (Entrance)</li>
            <li><b>X</b> — Expand item details in Loadout</li>
            <li><b>Esc</b> — Pause / Menu</li>
          </ul>
        </div>
        <div class="shop-card compact-card">
          <h4>Controller (Xbox / PS)</h4>
          <ul class="help-list">
            <li><b>LS / D-Pad</b> — Move &amp; menus</li>
            <li><b>RS</b> — Aim Flare / Grapple</li>
            <li><b>A / ✕</b> — Jump / Confirm</li>
            <li><b>Down + A / ✕</b> — Drop platform</li>
            <li><b>B / ○</b> — Dodge-roll / Close menu</li>
            <li><b>RB / R1</b> — Fire equipped weapon • <b>L3</b> — Reload</li>
            <li><b>X / □</b> — Pickaxe / Hire / Sell Treasure (at the Buyer) / Expand details (Loadout)</li>
            <li><b>Y / △</b> — Interact</li>
            <li><b>D-Pad ← / → tap</b> — Cycle weapon (in town, while standing still)</li>
            <li><b>LB / RB</b> — Switch menu tabs</li>
            <li><b>LT / RT</b> — Flare / Grapple</li>
            <li><b>Menu</b> — Pause • <b>R3</b> — Mute</li>
          </ul>
        </div>
        <div class="shop-card compact-card">
          <h4>Expedition Stats &amp; Loop</h4>
          <p class="muted">Location: <b>${mode === "TOMB" ? levelName : "Cairo Surface Hub"}</b></p>
          <p class="muted">Extractions: <b>${divesCompleted}</b> &bull; Gold: <b>${this.economy.gold}g</b> (Earned: <b>${this.economy.totalGoldEarned}g</b>)</p>
          <h4 style="margin-top:6px;">Core Loop</h4>
          ${loopSteps.join("")}
        </div>
      </div>
    `;

    const backFromTitle = this._returnTo === "title";
    const backBtn =
      backFromTitle || this._openedFromMenu
        ? iconBtnHtml({
            id: "help-back-btn",
            img: "ui_medallion_close.webp",
            glyph: "←",
            extraClass: "icon-btn-back",
            title: "Back",
            focusKey: "help-back",
          })
        : "";
    const footer = backFromTitle
      ? backBtn
      : `${backBtn}${plateBtnHtml({ id: "modal-close-btn", variant: "neutral", label: "Close [Esc / B]" })}`;

    this._showFrame(
      "Antiquarian Field Manual",
      "Plunder the Tomb — Controls & Expedition Loop",
      body,
      footer,
      { keepTitleBackdrop: backFromTitle },
    );

    this.modalLayer.querySelector("#help-back-btn")?.addEventListener("click", () => {
      if (backFromTitle) {
        this.openTitleScreen({ hasActiveSession: this._titleHasSession });
      } else {
        this.onOpenMainMenu?.();
      }
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
  }

  _showFrame(title, subtitle, bodyHtml, footerHtml, { cardClass = "", keepTitleBackdrop = false } = {}) {
    this._stopTitleSmoke();
    this._unbindWaresResize();
    const wasOpen = this.modalLayer.classList.contains("open");
    this.modalLayer.classList.remove("title-screen-mode");
    const bgHtml = keepTitleBackdrop
      ? `<div class="title-bg title-bg-dim" style="background-image:url('${texUrl("title_bg.webp")}')"></div>`
      : "";
    this.modalLayer.innerHTML = `
      ${bgHtml}
      <div class="modal-card ${cardClass} ${wasOpen ? "" : "modal-enter"}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h2>${title}</h2>
            <p class="modal-sub">${subtitle}</p>
          </div>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        <div class="modal-foot">${footerHtml}</div>
      </div>
    `;
    this.modalLayer.classList.add("open");
    if (this._lastFocusedModalType !== this.activeType) {
      this._lastFocusedModalType = this.activeType;
      this._selectDefaultFocus();
    }
    this._applyFocusClass({ scroll: false });
  }
}

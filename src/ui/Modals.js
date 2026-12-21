import { getRelicIconSvg } from "../render/RelicIcons.js";
import { ENEMY_DEFS } from "../entities/Scarab.js";
import relicsBatch1 from "../data/relics_batch1.json";
import { relicSheetLibrary } from "../render/RelicSheetLibrary.js";
import {
  SHOP_RARITY_WEIGHTS,
  isPassiveRarity,
} from "../systems/Inventory.js";

const RAW_BASE = import.meta.env?.BASE_URL || "./";
const ASSET_BASE = RAW_BASE.endsWith("/") ? RAW_BASE : `${RAW_BASE}/`;
const uiUrl = (file) => `${ASSET_BASE}assets/ui/${file}`;
const texUrl = (file) => `${ASSET_BASE}assets/textures/${file}`;

const SLOT_LABELS = {
  boots: "Boots",
  grapple: "Grapple",
  pickaxe: "Pickaxe",
  flares: "Flares",
  satchel: "Satchel",
};

const SLOT_ICONS = {
  boots: "🥾",
  grapple: "⚓",
  pickaxe: "⛏",
  flares: "🔥",
  satchel: "🎒",
};

function rarityLabel(rarity) {
  if (rarity === "cursed") return "☠ FORBIDDEN";
  if (rarity === "mythic") return "✦ MYTHIC";
  if (rarity === "royal") return "★★ ROYAL";
  if (rarity === "gilded") return "★ RARE";
  return "COMMON";
}

// ==================== Compendium Data ====================

const COMPENDIUM_TABS = [
  { id: "bestiary", label: "Beasts" },
  { id: "hazards", label: "Hazards" },
  { id: "relics", label: "Relics" },
  { id: "gear", label: "Gear & Upgrades" },
  { id: "tombs", label: "Curses & Tombs" },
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

function scrollBtnHtml({ id, img, label = null, focusKey = null, extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const labelHtml = label ? `<span class="scroll-btn-label">${label}</span>` : "";
  const aria = escapeAttr(label || id || "button");
  return `
    <button class="scroll-btn ${extraClass}" ${id ? `id="${id}"` : ""} ${fk} type="button" aria-label="${aria}">
      <img src="${uiUrl(img)}" alt="" draggable="false" />
      ${labelHtml}
    </button>
  `;
}

function iconBtnHtml({ id, img, title, focusKey = null, muted = false, extraClass = "" }) {
  const fk = focusKey ? `data-focus-key="${escapeAttr(focusKey)}"` : "";
  const mutedTag = muted ? `<span class="icon-btn-strike" aria-hidden="true"></span>` : "";
  return `
    <button class="icon-btn ${muted ? "is-muted" : ""} ${extraClass}" ${id ? `id="${id}"` : ""} ${fk} type="button" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}">
      <img src="${uiUrl(img)}" alt="" draggable="false" />
      ${mutedTag}
    </button>
  `;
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
    this._relicShopFilter = "all";
    this._suppliesSubTab = "upgrades";
    this._compTab = "bestiary";
    this._compReturnTo = "title";
    this._invTab = "bag";
    this._invMode = "SURFACE";
    this._pedStoreFilter = "vault";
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
      else if (this.activeType === "inventory") this._renderInventory();
      else if (this.activeType === "pedestals") this._renderPedestals();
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

    this.modalLayer.addEventListener("mouseover", (e) => {
      if (!this.isOpen()) return;
      const btn = e.target.closest?.("button:not(:disabled), [data-focusable='true']");
      if (!btn || !this.modalLayer.contains(btn)) return;
      if (btn.offsetParent === null) return;
      if (btn !== this._focusedEl) {
        this._setFocusedElement(btn, { scroll: false, sound: false });
      }
    });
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
    const firstSlot = els.find((b) => b.classList.contains("inv-slot-btn"));
    if (firstSlot && this.activeType === "inventory" && this._invTab === "bag") {
      this._focusIndex = els.indexOf(firstSlot);
      this._focusedEl = firstSlot;
      this._focusedKey = this._getFocusKey(firstSlot);
      return;
    }
    const bagTab = els.find((b) => b.getAttribute("data-inv-tab") === "bag");
    if (bagTab && this.activeType === "inventory") {
      this._focusIndex = els.indexOf(bagTab);
      this._focusedEl = bagTab;
      this._focusedKey = this._getFocusKey(bagTab);
      return;
    }
    const goldIdx = els.findIndex((b) => b.classList.contains("btn-gold"));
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
    const direct = el.closest?.(".modal-body, .pedestal-pane-scroll, .inv-scroll-body, .relic-lab-list");
    if (direct && direct.scrollHeight > direct.clientHeight + 2) return direct;
    const candidates = Array.from(
      this.modalLayer.querySelectorAll(".modal-body, .pedestal-pane-scroll, .inv-scroll-body, .relic-lab-list"),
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
    return this._marketVendor === "buyer" ? ["sell", "relics"] : ["buy", "supplies"];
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

  setInventoryTab(tab) {
    if (this.activeType !== "inventory" || this._invTab === tab) return;
    this._invTab = tab;
    this._focusIndex = 0;
    this._focusedEl = null;
    this._focusedKey = `inv-tab-${tab}`;
    this._renderInventory();
  }

  cycleInventoryTab(delta) {
    if (this.activeType !== "inventory") return;
    const tabs = ["bag", "gear"];
    const idx = tabs.indexOf(this._invTab);
    const next = tabs[(idx + delta + tabs.length) % tabs.length];
    this.setInventoryTab(next);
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
    const relics = relicsBatch1.relics.map((r) => ({ ...r, kind: "relic" }));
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
        <button type="button" class="relic-lab-tab ${this._relicLabFilter === f.id ? "is-active" : ""}"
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
              .map(
                (m) => `
              <button type="button" class="relic-lab-mark ${mark === m ? "is-active" : ""}"
                data-focus-key="lab-mark-${m}" data-relic-lab-mark="${m}" aria-pressed="${mark === m}">
                ${markGlyph[m]} ${Modals.RELIC_LAB_MARK_LABELS[m]}${mark === m ? " ✓" : ""}
              </button>`,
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
        img: "btn_scroll_blank.webp",
        label: "EXPORT JSON",
        focusKey: "lab-export-json",
      })}
      ${scrollBtnHtml({
        id: "relic-lab-export-md-btn",
        img: "btn_scroll_blank.webp",
        label: "EXPORT MARKDOWN",
        focusKey: "lab-export-md",
      })}
      ${scrollBtnHtml({
        id: "relic-lab-back-btn",
        img: "btn_exit.webp",
        focusKey: "lab-back",
      })}
    `;

    const key = this._focusedKey;
    const idx = this._focusIndex;
    this._showFrame(
      "RELIC LAB",
      "Batch 1 clean relics &bull; preview art, mark your picks",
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
          img: "btn_continue.webp",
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
              img: "btn_start.webp",
              focusKey: "title-start",
            })}
            ${scrollBtnHtml({
              id: "title-compendium-btn",
              img: "btn_scroll_blank.webp",
              label: "COMPENDIUM",
              focusKey: "title-compendium",
            })}
            ${scrollBtnHtml({
              id: "title-relic-lab-btn",
              img: "btn_scroll_blank.webp",
              label: "RELIC LAB",
              focusKey: "title-relic-lab",
            })}
            ${scrollBtnHtml({
              id: "title-options-btn",
              img: "btn_options.webp",
              focusKey: "title-options",
            })}
            ${scrollBtnHtml({
              id: "title-credits-btn",
              img: "btn_credits.webp",
              focusKey: "title-credits",
            })}
          </div>

          <div class="title-icon-row">
            ${iconBtnHtml({
              id: "title-sound-btn",
              img: "icon_sound.webp",
              title: settings.muted ? "Unmute SFX" : "Mute SFX",
              focusKey: "title-sound",
              muted: Boolean(settings.muted),
            })}
            ${iconBtnHtml({
              id: "title-music-btn",
              img: "icon_music.webp",
              title: settings.musicMuted ? "Unmute Music" : "Mute Music",
              focusKey: "title-music",
              muted: Boolean(settings.musicMuted),
            })}
            ${iconBtnHtml({
              id: "title-help-btn",
              img: "icon_help.webp",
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
    this.modalLayer.querySelector("#title-relic-lab-btn")?.addEventListener("click", () => {
      this.openRelicLab({ returnTo: "title" });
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
            <button class="btn btn-sm ${this._confirmAction === "reset" ? "btn-danger-outline" : ""}" id="opt-reset-btn" data-focus-key="opt-reset" type="button">
              ${this._confirmAction === "reset" ? "Confirm Reset?" : "Reset"}
            </button>
          </div>
        `
        : "";

    const body = `
      <div class="options-list">
        <div class="options-row">
          <span class="options-label">Sound Effects</span>
          <button class="btn btn-sm ${settings.muted ? "" : "btn-gold"}" id="opt-toggle-mute" data-focus-key="opt-mute" type="button">${settings.muted ? "OFF" : "ON"}</button>
        </div>
        <div class="options-row">
          <span class="options-label">SFX Volume</span>
          <div class="menu-vol-controls">
            <button class="btn btn-sm" id="opt-vol-down" data-focus-key="opt-vol-down" type="button">−</button>
            <span class="menu-vol-label">${volPct}%</span>
            <button class="btn btn-sm" id="opt-vol-up" data-focus-key="opt-vol-up" type="button">+</button>
          </div>
        </div>
        <div class="options-row">
          <span class="options-label">Music</span>
          <button class="btn btn-sm ${settings.musicMuted ? "" : "btn-gold"}" id="opt-toggle-music" data-focus-key="opt-music" type="button">${settings.musicMuted ? "OFF" : "ON"}</button>
        </div>
        <div class="options-row">
          <span class="options-label">Music Volume</span>
          <div class="menu-vol-controls">
            <button class="btn btn-sm" id="opt-mvol-down" data-focus-key="opt-mvol-down" type="button">−</button>
            <span class="menu-vol-label">${musicVolPct}%</span>
            <button class="btn btn-sm" id="opt-mvol-up" data-focus-key="opt-mvol-up" type="button">+</button>
          </div>
        </div>
        <div class="options-row">
          <span class="options-label">Fullscreen</span>
          <button class="btn btn-sm ${isFs ? "btn-gold" : ""}" id="opt-toggle-fs" data-focus-key="opt-fs" type="button">${isFs ? "ON" : "OFF"}</button>
        </div>
        <div class="options-row">
          <span class="options-label">Show Relic Buffs on HUD</span>
          <button class="btn btn-sm ${settings.showBuffs ? "btn-gold" : ""}" id="opt-toggle-buffs" data-focus-key="opt-buffs" type="button">${settings.showBuffs ? "ON" : "OFF"}</button>
        </div>
        <div class="options-row">
          <span class="options-label">Screen Shake</span>
          <button class="btn btn-sm ${settings.screenShake ? "btn-gold" : ""}" id="opt-toggle-shake" data-focus-key="opt-shake" type="button">${settings.screenShake ? "ON" : "OFF"}</button>
        </div>
        ${resetRow}
      </div>
    `;

    this._showFrame(
      "OPTIONS",
      returnTo === "title" ? "Audio & Display Settings" : "Paused • Audio & Display",
      body,
      `${iconBtnHtml({
        id: "opt-back-btn",
        img: "icon_back.webp",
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
        img: "icon_back.webp",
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

    const tabsHtml = `
      <div class="sub-filter-bar">
        <div class="modal-footer-row">
          ${COMPENDIUM_TABS.map(
            (t) => `
              <button class="tab-btn btn-sm ${this._compTab === t.id ? "active" : ""}" data-comp-tab="${t.id}" data-focus-key="comp-tab-${t.id}" type="button">
                ${t.label}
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
      "Field Notes — Beasts, Hazards, Relics & Gear",
      `${tabsHtml}${tabBody}`,
      `${iconBtnHtml({
        id: "comp-back-btn",
        img: "icon_back.webp",
        title: "Back",
        focusKey: "comp-back",
      })}<button class="btn" id="modal-close-btn" type="button">Close [Esc / B]</button>`,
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
            <div class="compendium-portrait compendium-portrait-icon">👁</div>
            <div style="flex:1;min-width:0;">
              <div class="shop-title"><span>${COMPENDIUM_STALKER.name}</span> <span class="badge">${COMPENDIUM_STALKER.stage}</span></div>
              <div class="muted" style="font-size:11.5px;line-height:1.35;">${COMPENDIUM_STALKER.blurb}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _compendiumHazardsHtml() {
    return `
      <div class="console-grid-2">
        ${COMPENDIUM_HAZARDS.map(
          (h) => `
            <div class="shop-card compact-card">
              <div class="shop-title"><span>${h.icon} ${h.name}</span> <span class="badge">${h.stage}</span></div>
              <div class="muted" style="font-size:11.5px;line-height:1.35;">${h.text}</div>
            </div>`,
        ).join("")}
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
        const rowCls =
          r.rarity === "mythic"
            ? "mythic-row"
            : r.rarity === "royal"
              ? "royal-row"
              : r.rarity === "gilded"
                ? "gilded-row"
                : "";
        const curseTag = r.curseEligible ? ` <span class="badge badge-curse">☠ Curse-Eligible</span>` : "";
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

    return `
      <div class="shop-meta-bar">
        <div>Relic condition multiplies sale value: ${conditions}. Cursed relics sell for a premium — if you survive the Exorcist.</div>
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
      .map(
        (u) => `
          <div class="shop-card compact-card">
            <div class="shop-title"><span>${u.name}</span> <span class="badge">${u.tiers.length} tiers</span></div>
            ${u.tiers
              .map(
                (t) =>
                  `<div class="muted" style="font-size:11px;line-height:1.4;">Tier ${t.tier}: <b>${t.name}</b> (${t.cost}g) — ${t.description}</div>`,
              )
              .join("")}
          </div>`,
      )
      .join("");

    const slotOrder = ["boots", "grapple", "pickaxe", "flares", "satchel"];
    const kineticBySlot = slotOrder
      .map((slot) => {
        const items = (gear.kineticGear || []).filter((g) => g.slot === slot);
        if (!items.length) return "";
        const rows = items
          .map((g) => {
            const tierCls = `badge-tier-${g.tier.toLowerCase()}`;
            return `
              <div class="vault-row compact-row">
                <div class="vault-info">
                  <div><b>${g.name}</b> <span class="badge ${tierCls}">${g.tier}</span> <span class="badge">${g.cost}g</span></div>
                  <div class="muted" style="font-size:11px;">${g.description}</div>
                </div>
              </div>`;
          })
          .join("");
        return `
          <h4 class="compendium-section-title">${SLOT_ICONS[slot] || "⚙"} ${SLOT_LABELS[slot] || slot} (${items.length})</h4>
          <div class="compendium-list">${rows}</div>`;
      })
      .join("");

    return `
      <h4 class="compendium-section-title">Supplies — Expedition Outfitter</h4>
      <div class="console-grid-2">${consumables}</div>
      <h4 class="compendium-section-title">Core Upgrades — Expedition Outfitter</h4>
      <div class="console-grid-3">${upgrades}</div>
      <h4 class="compendium-section-title">Kinetic Gear — Rotating Market Stock</h4>
      <div class="muted" style="font-size:11.5px;margin-bottom:6px;">Fine / Masterwork / Legendary pieces rotate through the Town Market (restock every 2–5 runs). Equip owned gear anytime in Inventory.</div>
      ${kineticBySlot}
    `;
  }

  _compendiumTombsHtml() {
    const data = this.inventory.relicsData || {};
    const curses = (data.curses || [])
      .map(
        (c) => `
          <div class="shop-card compact-card curse-row">
            <div class="shop-title"><span>☠ ${c.name}</span> <span class="badge badge-curse">${c.severity}</span></div>
            <div class="muted" style="font-size:11.5px;line-height:1.35;">${c.description}</div>
          </div>`,
      )
      .join("");

    const levels = (this.inventory.levelsData?.levels || [])
      .map((s) => {
        const cursePct = Math.round((s.curseChance || 0) * 100);
        const req = s.requiredStationName
          ? `Unlock: <b>${s.unlockGold}g</b> + ${s.requiredStationName}`
          : s.index === 1
            ? `Starting Bracket`
            : `Unlock: <b>${s.unlockGold}g</b> (gold only)`;
        return `
          <div class="shop-card compact-card">
            <div class="shop-title"><span>${s.name}</span> <span class="badge">☠ ${cursePct}% curse risk</span></div>
            <div class="muted" style="font-size:11px;">${req}</div>
            <div class="muted" style="font-size:11.5px;line-height:1.35;">${s.description}</div>
            ${s.tileConfig?.summary ? `<div class="muted" style="font-size:11px;">Tiles: ${s.tileConfig.summary}</div>` : ""}
          </div>`;
      })
      .join("");

    return `
      <h4 class="compendium-section-title">Relic Curses</h4>
      <div class="console-grid-3">${curses}</div>
      <h4 class="compendium-section-title">The Delve Levels</h4>
      <div class="console-grid-3">${levels}</div>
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
            img: "btn_scroll_blank.webp",
            label: "RESTART DIVE",
            focusKey: "menu-restart",
          })}
          ${scrollBtnHtml({
            id: "menu-abandon-btn",
            img: this._confirmAction === "abandon" ? "btn_scroll_dark.webp" : "btn_scroll_blank.webp",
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
          img: "btn_continue.webp",
          focusKey: "menu-resume",
        })}
        ${scrollBtnHtml({
          id: "menu-inv-btn",
          img: "btn_scroll_blank.webp",
          label: "INVENTORY",
          focusKey: "menu-inv",
        })}
        ${scrollBtnHtml({
          id: "menu-compendium-btn",
          img: "btn_scroll_blank.webp",
          label: "COMPENDIUM",
          focusKey: "menu-compendium",
        })}
        ${scrollBtnHtml({
          id: "menu-relic-lab-btn",
          img: "btn_scroll_blank.webp",
          label: "RELIC LAB",
          focusKey: "menu-relic-lab",
        })}
        ${scrollBtnHtml({
          id: "menu-options-btn",
          img: "btn_options.webp",
          focusKey: "menu-options",
        })}
        ${tombScrollBtns}
        ${scrollBtnHtml({
          id: "menu-exit-btn",
          img: "btn_exit.webp",
          focusKey: "menu-exit",
        })}
      </div>
      <div class="pause-icon-row">
        ${iconBtnHtml({
          id: "menu-sound-btn",
          img: "icon_sound.webp",
          title: settings.muted ? "Unmute SFX" : "Mute SFX",
          focusKey: "menu-sound",
          muted: Boolean(settings.muted),
        })}
        ${iconBtnHtml({
          id: "menu-music-btn",
          img: "icon_music.webp",
          title: settings.musicMuted ? "Unmute Music" : "Mute Music",
          focusKey: "menu-music",
          muted: Boolean(settings.musicMuted),
        })}
        ${iconBtnHtml({
          id: "menu-help-btn",
          img: "icon_help.webp",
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
    this.modalLayer.querySelector("#menu-inv-btn")?.addEventListener("click", () => {
      this._openedFromMenu = true;
      this._returnTo = "menu";
      this.openInventory({ mode });
      this._openedFromMenu = true;
      this._returnTo = "menu";
    });
    this.modalLayer.querySelector("#menu-compendium-btn")?.addEventListener("click", () => {
      this.openCompendium({ returnTo: "menu" });
    });
    this.modalLayer.querySelector("#menu-relic-lab-btn")?.addEventListener("click", () => {
      this.openRelicLab({ returnTo: "menu" });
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

  // ==================== Simplified Parchment Inventory ====================

  openInventory({ mode = "SURFACE" } = {}) {
    this._stopTitleSmoke();
    this.activeType = "inventory";
    this.locked = false;
    this._invMode = mode;
    this._invTab = "bag";
    this._renderInventory();
  }

  _buildRelicSlotBtn(r, { section, key, iconState }) {
    const rarityCls = `inv-rarity-${r.rarity || "common"}`;
    const isUnid = iconState === "unknown";
    const isDirty = iconState === "dirty";
    const name = isUnid
      ? "Unidentified Relic"
      : isDirty
        ? `${rarityLabel(r.rarity)} Relic`
        : r.name;
    const rarityTxt = isUnid ? "CLEANED • SEALED" : rarityLabel(r.rarity);
    const valTxt = isUnid
      ? `${this.inventory.getUnidentifiedSellValue(r)}g quick-sell`
      : isDirty
        ? "Unappraised Dive Loot"
        : `${r.value}g • ${r.conditionLabel}`;
    const metaTxt = isUnid
      ? "Identify at Compound for full value"
      : isDirty
        ? r.cursed
          ? "☠ Cursed find — extract safely!"
          : "Reach Extraction Rope to bank"
        : r.boostLabel || r.setTag || "";
    const curseTxt = !isDirty && r.cursed ? `☠ ${r.curseName}` : "";

    return `
      <button
        class="inv-slot-btn ${rarityCls}"
        type="button"
        data-focus-key="${escapeAttr(key)}"
        data-inv-name="${escapeAttr(name)}"
        data-inv-rarity="${escapeAttr(rarityTxt)}"
        data-inv-val="${escapeAttr(valTxt)}"
        data-inv-meta="${escapeAttr(metaTxt)}"
        data-inv-curse="${escapeAttr(curseTxt)}"
        data-inv-section="${escapeAttr(section)}"
        aria-label="${escapeAttr(name)}"
      >
        <img class="inv-slot-frame" src="${uiUrl("inv_slot_normal.webp")}" alt="" draggable="false" />
        <span class="inv-slot-icon">${getRelicIconSvg(r.defId, { state: iconState, size: 42 })}</span>
        ${section === "Cabinet" ? `<span class="inv-slot-tag" title="Protected">🔒</span>` : ""}
        ${r.cursed ? `<span class="inv-slot-tag inv-slot-tag-curse" title="Cursed">☠</span>` : ""}
      </button>
    `;
  }

  _updateInventoryInspector(el) {
    const box = this.modalLayer.querySelector("#inv-inspector");
    if (!box) return;
    if (!el || !el.classList.contains("inv-slot-btn")) return;
    const name = el.getAttribute("data-inv-name") || "";
    const rarity = el.getAttribute("data-inv-rarity") || "";
    const val = el.getAttribute("data-inv-val") || "";
    const meta = el.getAttribute("data-inv-meta") || "";
    const curse = el.getAttribute("data-inv-curse") || "";
    const section = el.getAttribute("data-inv-section") || "";

    box.innerHTML = `
      <div class="inv-insp-top">
        <span class="inv-insp-name">${name}</span>
        <span class="inv-insp-pill">${section}</span>
        <span class="inv-insp-pill">${rarity}</span>
      </div>
      <div class="inv-insp-sub">
        <span>${val}</span>
        ${meta ? `<span>&bull; ${meta}</span>` : ""}
        ${curse ? `<span class="inv-insp-curse">&bull; ${curse}</span>` : ""}
      </div>
    `;
  }

  _renderInventory() {
    const inv = this.inventory;
    const stats = this.playerStats.compute({
      ownedUpgrades: inv.ownedUpgrades,
      pedestals: inv.pedestals,
      equippedGear: inv.equippedGear,
      inTomb: this._invMode === "TOMB",
      satchelSlotsUsed: inv.getSatchelUsedSlots(),
    });
    const cabCap = inv.getCabinetCapacity();

    const tabsHtml = `
      <div class="inv-tabs-bar">
        <span class="pad-hint inv-pad-hint">LB</span>
        <button class="inv-tab-btn ${this._invTab === "bag" ? "active" : ""}" data-inv-tab="bag" data-focus-key="inv-tab-bag" type="button">
          <img src="${uiUrl("inv_tab_rect.webp")}" alt="" draggable="false" />
          <span>BAG</span>
        </button>
        <button class="inv-tab-btn ${this._invTab === "gear" ? "active" : ""}" data-inv-tab="gear" data-focus-key="inv-tab-gear" type="button">
          <img src="${uiUrl("inv_tab_rect.webp")}" alt="" draggable="false" />
          <span>GEAR</span>
        </button>
        <span class="pad-hint inv-pad-hint">RB</span>
      </div>
    `;

    let tabBody = "";
    if (this._invTab === "bag") {
      const sections =
        this._invMode === "TOMB"
          ? [
              { title: `Satchel (${inv.satchel.length})`, label: "Satchel", list: inv.satchel, state: "dirty" },
              { title: `Vault (${inv.revealedVault.length})`, label: "Vault", list: inv.revealedVault, state: "revealed" },
              { title: `Unidentified (${inv.unknownChest.length})`, label: "Unidentified", list: inv.unknownChest, state: "unknown" },
              { title: `Cabinets (${inv.cabinet.length}/${cabCap})`, label: "Cabinet", list: inv.cabinet, state: "revealed" },
            ]
          : [
              { title: `Vault (${inv.revealedVault.length})`, label: "Vault", list: inv.revealedVault, state: "revealed" },
              { title: `Unidentified (${inv.unknownChest.length})`, label: "Unidentified", list: inv.unknownChest, state: "unknown" },
              { title: `Cabinets (${inv.cabinet.length}/${cabCap})`, label: "Cabinet", list: inv.cabinet, state: "revealed" },
              { title: `Satchel (${inv.satchel.length})`, label: "Satchel", list: inv.satchel, state: "dirty" },
            ];

      const nonEmpty = sections.filter((s) => s.list.length > 0);
      let sectionsHtml = "";

      if (nonEmpty.length === 0) {
        const emptySlots = Array.from({ length: 12 })
          .map(
            () => `
              <div class="inv-slot-empty" aria-hidden="true">
                <img src="${uiUrl("inv_slot_empty.webp")}" alt="" draggable="false" />
              </div>
            `,
          )
          .join("");
        sectionsHtml = `
          <div class="inv-empty-note">Your bag is empty — dive the Pyramid to find relics.</div>
          <div class="inv-slot-grid">${emptySlots}</div>
        `;
      } else {
        sectionsHtml = nonEmpty
          .map(
            (s) => `
              <div class="inv-section">
                <h4 class="inv-section-title">${s.title}</h4>
                <div class="inv-slot-grid">
                  ${s.list
                    .map((r, i) =>
                      this._buildRelicSlotBtn(r, {
                        section: s.label,
                        key: `inv-slot-${s.label}-${r.uid || i}`,
                        iconState: s.state,
                      }),
                    )
                    .join("")}
                </div>
              </div>
            `,
          )
          .join("");
      }

      tabBody = `
        <div class="inv-inspector" id="inv-inspector">
          <div class="inv-insp-sub">Move cursor over any relic slot to inspect it.</div>
        </div>
        <div class="inv-scroll-body">${sectionsHtml}</div>
      `;
    } else {
      const canSwap = this._invMode === "SURFACE";
      const slots = ["boots", "grapple", "pickaxe", "flares", "satchel"];
      const coreSlotMap = {
        boots: ["speed_shoes", "jump_boots"],
        pickaxe: ["pickaxe"],
      };

      const slotCards = slots
        .map((slotKey) => {
          const equippedId = inv.equippedGear[slotKey];
          const equippedDef = equippedId ? inv.getKineticGearDef(equippedId) : null;
          const ownedInSlot = inv
            .getKineticGearList()
            .filter((g) => g.slot === slotKey && inv.ownedGear.has(g.id));
          const coreNames = (coreSlotMap[slotKey] || [])
            .map((uid) => {
              const def = inv.gearData.upgrades.find((u) => u.id === uid);
              const tNum = inv.ownedUpgrades[uid] || 0;
              const tier = def?.tiers.find((t) => t.tier === tNum);
              return tier ? `${tier.name} (T${tNum})` : null;
            })
            .filter(Boolean);

          const hasSwap = canSwap && ownedInSlot.length > 0;
          const mainName = equippedDef
            ? equippedDef.name
            : coreNames.length > 0
              ? coreNames[0]
              : "Empty";
          const desc = equippedDef
            ? equippedDef.description
            : coreNames.length > 0
              ? "Core upgrade active"
              : "Buy at Cairo Market";
          const swapLabel = hasSwap
            ? `Swap (${ownedInSlot.length} owned)`
            : !canSwap && ownedInSlot.length > 0
              ? "Swap on Surface"
              : "No gear owned";

          return `
            <button
              class="inv-gear-btn ${equippedDef || coreNames.length > 0 ? "is-equipped" : ""}"
              type="button"
              data-inv-cycle-slot="${slotKey}"
              data-focus-key="inv-gear-${slotKey}"
              ${hasSwap ? "" : "aria-disabled='true'"}
            >
              <div class="inv-gear-top">
                <span class="inv-gear-slot">${SLOT_ICONS[slotKey] || "⚙"} ${SLOT_LABELS[slotKey]}</span>
                <span class="inv-gear-badge">${equippedDef ? equippedDef.tier : coreNames.length > 0 ? "CORE" : "EMPTY"}</span>
              </div>
              <div class="inv-gear-name">${mainName}</div>
              <div class="inv-gear-desc">${desc}</div>
              <div class="inv-gear-foot">${swapLabel}</div>
            </button>
          `;
        })
        .join("");

      const corePills = inv.gearData.upgrades
        .map((u) => {
          const tNum = inv.ownedUpgrades[u.id] || 0;
          if (tNum <= 0) return "";
          const tier = u.tiers.find((t) => t.tier === tNum);
          return `<span class="inv-core-chip">${u.name}: <b>${tier?.name || `T${tNum}`} (${tNum}/${u.tiers.length})</b></span>`;
        })
        .filter(Boolean)
        .join("");

      const mountedRelics = inv.pedestals.filter(Boolean);
      const mountedHtml =
        mountedRelics.length > 0
          ? `
            <div class="inv-section">
              <h4 class="inv-section-title">Mounted Pedestal Relics (${mountedRelics.length}/${inv.maxPedestals})</h4>
              <div class="inv-mounted-grid">
                ${mountedRelics
                  .map(
                    (r) => `
                      <div class="inv-mounted-chip">
                        ${getRelicIconSvg(r.defId, { state: "revealed", size: 28 })}
                        <div>
                          <b>${r.name}</b>
                          <div class="inv-mounted-boost">${r.boostLabel}</div>
                        </div>
                      </div>
                    `,
                  )
                  .join("")}
              </div>
            </div>
          `
          : "";

      const movePct = Math.round(
        (stats.moveSpeedPct + (this._invMode === "TOMB" ? stats.tombMoveSpeedPct : 0)) * 100,
      );

      const chestSlotOrder = ["boots", "grapple", "pickaxe", "flares", "satchel"];
      const ownedGearDefs = inv
        .getKineticGearList()
        .filter((g) => inv.ownedGear.has(g.id))
        .sort(
          (a, b) =>
            chestSlotOrder.indexOf(a.slot) - chestSlotOrder.indexOf(b.slot) ||
            b.cost - a.cost,
        );
      const chestHtml =
        ownedGearDefs.length === 0
          ? `<div class="empty-state"><p class="muted">No gear owned yet — Kinetic Gear is sold at the Expedition Outfitter. Anything you buy or swap out is kept here automatically and can be resold to the Antiquities Buyer.</p></div>`
          : `<div class="vault-list">${ownedGearDefs
              .map((g) => {
                const equipped = inv.equippedGear[g.slot] === g.id;
                const tierCls = `badge-tier-${g.tier.toLowerCase()}`;
                const inWares = inv.wares.has(g.id);
                return `
                  <div class="vault-row compact-row">
                    <div class="vault-info">
                      <div><b>${g.name}</b> <span class="badge ${tierCls}">${g.tier}</span> <span class="badge">${SLOT_ICONS[g.slot] || "⚙"} ${SLOT_LABELS[g.slot] || g.slot}</span>${equipped ? ` <span class="badge-gold">EQUIPPED</span>` : ""}</div>
                      <div class="muted" style="font-size:11px;">${g.description}</div>
                    </div>
                    <div class="vault-actions">
                      ${
                        !equipped
                          ? `<button class="btn btn-sm" data-chest-equip="${g.slot}:${g.id}" data-focus-key="inv-chest-equip-${g.id}" ${canSwap ? "" : "disabled"} type="button">${canSwap ? "Equip" : "Surface only"}</button>`
                          : ""
                      }
                      <button class="btn btn-sm ${inWares ? "btn-gold" : ""}" data-chest-ware="${g.id}" data-focus-key="inv-chest-ware-${g.id}" type="button">${inWares ? "In Wares ✓" : "Add to Wares"}</button>
                    </div>
                  </div>`;
              })
              .join("")}</div>`;

      const chestSection = `
        <div class="inv-section">
          <h4 class="inv-section-title">Gear Chest (${ownedGearDefs.length} owned) — everything you own, kept for resale</h4>
          ${chestHtml}
        </div>
      `;

      tabBody = `
        <div class="inv-stat-strip">
          <span>❤ <b>${stats.maxHp}</b> HP</span>
          <span>⛏ <b>${stats.pickaxeDamage}</b> DMG</span>
          <span>🔫 <b>${Math.round(stats.shotgunDamageMult * 100)}%</b></span>
          <span>💥 <b>${stats.maxShells}</b> CLIP</span>
          <span>⚡ <b>+${movePct}%</b> SPD</span>
          <span>🔥 <b>${inv.consumables.flare}/${inv.gearData.consumables.flare.max}</b></span>
          <span>⚓ <b>${inv.consumables.grapple}/${inv.gearData.consumables.grapple.max}</b></span>
        </div>
        <div class="inv-scroll-body">
          <div class="inv-gear-grid-simple">${slotCards}</div>
          ${
            corePills
              ? `<div class="inv-section"><h4 class="inv-section-title">Core Upgrades</h4><div class="inv-core-row">${corePills}</div></div>`
              : ""
          }
          ${chestSection}
          ${mountedHtml}
        </div>
      `;
    }

    const backBtn = this._openedFromMenu
      ? iconBtnHtml({
          id: "inv-back-btn",
          img: "icon_back.webp",
          title: "Back to Menu",
          focusKey: "inv-back",
        })
      : "";

    this.modalLayer.classList.remove("title-screen-mode");
    this.modalLayer.classList.add("open");
    const wasSame = this._lastFocusedModalType === "inventory";
    this.modalLayer.innerHTML = `
      <div class="modal-card inv-parchment-modal ${wasSame ? "" : "modal-enter"}" role="dialog" aria-modal="true" aria-label="Inventory">
        <div class="inv-header">
          <div class="inv-header-left">
            ${backBtn}
            <div class="inv-gold-tag">Gold: <b>${this.economy.gold}g</b></div>
          </div>
          <div class="inv-ribbon">
            <img src="${uiUrl("inv_banner_ribbon.webp")}" alt="" draggable="false" />
            <h2>INVENTORY</h2>
          </div>
          <div class="inv-header-right">
            ${iconBtnHtml({
              id: "modal-close-btn",
              img: "icon_close.webp",
              title: "Close [Esc / I]",
              focusKey: "inv-close",
            })}
          </div>
        </div>
        <div class="inv-body">
          ${tabsHtml}
          ${tabBody}
        </div>
      </div>
    `;

    this._onFocusChanged = (el) => this._updateInventoryInspector(el);

    if (this._lastFocusedModalType !== "inventory") {
      this._lastFocusedModalType = "inventory";
      this._selectDefaultFocus();
    }
    this._applyFocusClass({ scroll: false });

    const curFocused = this._getCurrentFocusedElement();
    if (curFocused && curFocused.classList.contains("inv-slot-btn")) {
      this._updateInventoryInspector(curFocused);
    }

    this.modalLayer.querySelector("#inv-back-btn")?.addEventListener("click", () => {
      this.onOpenMainMenu?.();
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => {
      this.close();
    });
    this.modalLayer.querySelectorAll("[data-inv-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.getAttribute("data-inv-tab");
        if (nextTab === this._invTab) return;
        this._invTab = nextTab;
        this._focusedEl = null;
        this._focusedKey = `inv-tab-${nextTab}`;
        this._focusIndex = 0;
        this._renderInventory();
      });
    });
    this.modalLayer.querySelectorAll("[data-inv-cycle-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this._invMode !== "SURFACE") return;
        const slot = btn.getAttribute("data-inv-cycle-slot");
        const ownedInSlot = inv
          .getKineticGearList()
          .filter((g) => g.slot === slot && inv.ownedGear.has(g.id));
        if (ownedInSlot.length === 0) return;
        const curId = inv.equippedGear[slot] || null;
        const options = [...ownedInSlot.map((g) => g.id), null];
        const curIdx = options.indexOf(curId);
        const nextId = options[(curIdx + 1) % options.length];
        if (inv.equipKineticGear(slot, nextId)) {
          this.sound.pickup?.();
          this._focusedKey = `inv-gear-${slot}`;
          this._renderInventory();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-chest-equip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this._invMode !== "SURFACE") return;
        const [slot, id] = btn.getAttribute("data-chest-equip").split(":");
        if (inv.equipKineticGear(slot, id)) {
          this.sound.pickup?.();
          this._renderInventory();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-chest-ware]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-chest-ware");
        const nowInWares = inv.toggleWare(id);
        if (nowInWares) this.sound.pickup?.();
        else this.sound.click?.();
        this._renderInventory();
        this.onStateChange?.();
      });
    });
  }

  // ==================== Pedestals & Cabinets (Scrollbar-Free Scrolling) ====================

  openPedestals() {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "pedestals";
    this.locked = false;
    this._renderPedestals();
  }

  _renderPedestals() {
    const max = this.inventory.maxPedestals;
    const mountedCount = this.inventory.getMountedPedestalCount();
    const hasOpenSlot = mountedCount < max;
    const nextCost = this.inventory.getNextPedestalCost();
    const canAffordNext = this.economy.canAfford(nextCost);
    const cabCap = this.inventory.getCabinetCapacity();
    const cabinetFull = this.inventory.cabinet.length >= cabCap;

    const allSlots = [];
    for (let idx = 0; idx < max; idx++) {
      const relic = this.inventory.pedestals[idx];
      if (relic) {
        allSlots.push(`
          <div class="plinth-card compact-card occupied">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
            <div class="plinth-body">
              ${getRelicIconSvg(relic.defId, { state: "revealed", size: 42 })}
              <div>
                <div class="reveal-name">${relic.name}</div>
                <div class="reveal-boost">${relic.boostLabel}</div>
                <div class="muted" style="font-size:11px;">${relic.conditionLabel} • ${relic.value}g</div>
              </div>
            </div>
            <div class="vault-actions">
              <button class="btn btn-sm" data-unmount="${idx}" data-focus-key="unmount-${idx}" type="button">To Vault</button>
              <button class="btn btn-sm" data-unmount-cabinet="${idx}" data-focus-key="unmount-cab-${idx}" ${cabinetFull ? "disabled" : ""} type="button">To Cabinet</button>
            </div>
          </div>
        `);
      } else {
        allSlots.push(`
          <div class="plinth-card compact-card">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
            <div class="plinth-empty">Empty Slot</div>
            <div class="muted" style="font-size:11px;">Mount any passive relic from the right panel.</div>
          </div>
        `);
      }
    }

    const sortedVault = [...this.inventory.revealedVault].sort(
      (a, b) => (isPassiveRarity(b.rarity) ? 1 : 0) - (isPassiveRarity(a.rarity) ? 1 : 0),
    );
    const storeList =
      this._pedStoreFilter === "cabinet" ? this.inventory.cabinet : sortedVault;

    const storeRowsHtml =
      storeList.length === 0
        ? `<div class="empty-state"><p class="muted">${
            this._pedStoreFilter === "cabinet"
              ? "No relics stored in under-case cabinets."
              : "No identified relics in your vault."
          }</p></div>`
        : `<div class="vault-list">${storeList
            .map((r) => {
              const rowCls =
                r.rarity === "mythic"
                  ? "mythic-row"
                  : r.rarity === "royal"
                    ? "royal-row"
                    : r.rarity === "gilded"
                      ? "gilded-row"
                      : "";
              const passive = isPassiveRarity(r.rarity);
              if (this._pedStoreFilter === "cabinet") {
                return `
                  <div class="vault-row compact-row ${rowCls}">
                    ${getRelicIconSvg(r.defId, { state: "revealed", size: 36 })}
                    <div class="vault-info">
                      <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                      <div class="${r.boostLabel ? "reveal-boost" : "muted"}">
                        ${r.boostLabel ? r.boostLabel : `${r.setTag} • ${r.value}g`}
                      </div>
                    </div>
                    <div class="vault-actions">
                      ${
                        passive
                          ? `<button class="btn btn-gold btn-sm" data-cabinet-mount="${r.uid}" ${hasOpenSlot ? "" : "disabled"} type="button">
                               ${hasOpenSlot ? "Mount" : "Full"}
                             </button>`
                          : ""
                      }
                      <button class="btn btn-sm" data-cabinet-take="${r.uid}" type="button">Take Out</button>
                    </div>
                  </div>
                `;
              }
              return `
                <div class="vault-row compact-row ${rowCls}">
                  ${getRelicIconSvg(r.defId, { state: "revealed", size: 36 })}
                  <div class="vault-info">
                    <div><b>${r.name}</b> <span class="${passive ? "badge-gold" : "badge"}">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                    <div class="${r.boostLabel ? "reveal-boost" : "muted"}">
                      ${r.boostLabel ? r.boostLabel : `${r.setTag} • ${r.value}g`}
                    </div>
                  </div>
                  <div class="vault-actions">
                    ${
                      passive
                        ? `<button class="btn btn-gold btn-sm" data-mount-uid="${r.uid}" ${hasOpenSlot ? "" : "disabled"} type="button">
                             ${hasOpenSlot ? "Mount" : "Full"}
                           </button>`
                        : ""
                    }
                    <button class="btn btn-sm" data-cabinet-store="${r.uid}" ${cabinetFull ? "disabled" : ""} type="button">
                      ${cabinetFull ? "Full" : "Store"}
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}</div>`;

    const splitBody = `
      <div class="pedestal-split">
        <div class="pedestal-pane">
          <div class="pane-head">
            <h4 class="section-sub" style="margin:0;">Pedestals (${mountedCount}/${max})</h4>
            <button class="btn btn-gold btn-sm" id="buy-pedestal-btn" ${canAffordNext ? "" : "disabled"} type="button">
              + Slot &amp; 2 Cabinet (${nextCost}g)
            </button>
          </div>
          <div class="pedestal-pane-scroll"><div class="vault-list">${allSlots.join("")}</div></div>
        </div>
        <div class="pedestal-pane">
          <div class="pane-head">
            <div class="modal-footer-row">
              <button class="tab-btn btn-sm ${this._pedStoreFilter === "vault" ? "active" : ""}" data-ped-filter="vault" type="button">
                Vault (${sortedVault.length})
              </button>
              <button class="tab-btn btn-sm ${this._pedStoreFilter === "cabinet" ? "active" : ""}" data-ped-filter="cabinet" type="button">
                Cabinets (${this.inventory.cabinet.length}/${cabCap})
              </button>
            </div>
          </div>
          <div class="pedestal-pane-scroll">${storeRowsHtml}</div>
        </div>
      </div>
    `;

    this._showFrame(
      `Relic Display Cases & Cabinets (${mountedCount}/${max} Active)`,
      "Mount passive relics on pedestals, or tuck any relic safely into the under-case cabinets (protected from Market sale).",
      splitBody,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#buy-pedestal-btn")?.addEventListener("click", () => {
      const res = this.inventory.buyPedestalSlot(this.economy);
      if (res.ok) {
        this.sound.coin();
        this.hud.toast(`Purchased Pedestal #${res.maxPedestals} for ${res.cost}g!`, "good");
        this._renderPedestals();
        this.onStateChange?.();
      } else {
        this.sound.error();
      }
    });
    this.modalLayer.querySelectorAll("[data-ped-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._pedStoreFilter = btn.getAttribute("data-ped-filter");
        this._focusedEl = null;
        this._focusIndex = 0;
        this._renderPedestals();
      });
    });
    this.modalLayer.querySelectorAll("[data-unmount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unmount"));
        this.inventory.unmountPedestal(idx);
        this.sound.pickup();
        this._renderPedestals();
        this.onStateChange?.();
      });
    });
    this.modalLayer.querySelectorAll("[data-unmount-cabinet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unmount-cabinet"));
        if (this.inventory.unmountToCabinet(idx)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-mount-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-mount-uid");
        if (this.inventory.mountPedestal(uid)) {
          this.sound.revealGilded();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-cabinet-store]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-store");
        if (this.inventory.storeInCabinet(uid)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-cabinet-take]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-take");
        if (this.inventory.retrieveFromCabinet(uid)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-cabinet-mount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-mount");
        if (this.inventory.mountFromCabinet(uid)) {
          this.sound.revealGilded();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
  }

  // ==================== Cairo Market (Scrollbar-Free Scrolling) ====================

  openMarket(initialTab = "sell", vendor = null) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "market";
    this.locked = false;
    this.inventory.shopJustRefreshed = false;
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
    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: false,
    });

    const stockDefs = this.inventory.getShopStockDefs();
    const isBuyer = this._marketVendor === "buyer";
    const allowedTabs = this._marketTabsForVendor();
    if (!allowedTabs.includes(this._marketTab)) this._marketTab = allowedTabs[0];
    const tabDefs = [
      { id: "sell", label: `Sell Relics (${this.inventory.revealedVault.length + this.inventory.unknownChest.length})` },
      { id: "relics", label: `Buy Relics (${this.inventory.getShopRelicDefs().length})` },
      { id: "buy", label: `Rotating Gear (${stockDefs.length})` },
      { id: "supplies", label: `Supplies &amp; Upgrades` },
    ].filter((t) => allowedTabs.includes(t.id));
    const tabsHtml = `
      <div class="market-tabs">
        ${tabDefs.length > 1 ? `<span class="pad-hint">LB</span>` : ""}
        ${tabDefs
          .map(
            (t) =>
              `<button class="tab-btn ${this._marketTab === t.id ? "active" : ""}" data-tab="${t.id}" data-focus-key="market-tab-${t.id}" type="button">${t.label}</button>`,
          )
          .join("")}
        ${tabDefs.length > 1 ? `<span class="pad-hint">RB</span>` : ""}
        <div class="market-gold-badge">Gold: <b>${this.economy.gold}g</b></div>
      </div>
    `;

    let tabBody = "";
    const calcSellPrice = (r) => {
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
      return Math.max(5, Math.round(r.value * mult));
    };

    if (this._marketTab === "sell") {
      const items = this.inventory.revealedVault;
      const unidItems = this.inventory.unknownChest;
      const commonCount = items.filter((r) => r.rarity === "common").length;
      const unidTotal = unidItems.reduce(
        (sum, r) => sum + this.inventory.getUnidentifiedSellValue(r),
        0,
      );

      if (this._sellSubTab === "unidentified" && unidItems.length === 0 && items.length > 0) {
        this._sellSubTab = "identified";
      } else if (this._sellSubTab === "identified" && items.length === 0 && unidItems.length > 0) {
        this._sellSubTab = "unidentified";
      }

      const activeList = this._sellSubTab === "unidentified" ? unidItems : items;
      const wareDefs = this.inventory.getWaresGearDefs();
      const waresTotal = this.inventory.getWaresTotal();
      const bulkBtn =
        this._sellSubTab === "wares"
          ? wareDefs.length > 0
            ? `<button class="btn btn-gold btn-sm" id="sell-all-wares" type="button">Sell All Wares (+${waresTotal}g)</button>`
            : ""
          : this._sellSubTab === "unidentified"
            ? unidItems.length > 0
              ? `<button class="btn btn-gold btn-sm" id="sell-all-unid" type="button">Sell All (+${unidTotal}g)</button>`
              : ""
            : commonCount > 1
              ? `<button class="btn btn-gold btn-sm" id="sell-all-common" type="button">Sell Common (${commonCount})</button>`
              : "";

      const subBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row" style="align-items:center;">
            <button class="tab-btn btn-sm ${this._sellSubTab === "identified" ? "active" : ""}" data-sell-subtab="identified" type="button">
              Identified (${items.length})
            </button>
            <button class="tab-btn btn-sm ${this._sellSubTab === "unidentified" ? "active" : ""}" data-sell-subtab="unidentified" type="button">
              Unidentified (${unidItems.length})
            </button>
            <button class="tab-btn btn-sm ${this._sellSubTab === "wares" ? "active" : ""}" data-sell-subtab="wares" type="button">
              Wares (${wareDefs.length})
            </button>
            ${bulkBtn}
          </div>
        </div>
      `;

      let gridHtml = "";
      if (this._sellSubTab === "wares") {
        const ownedAll = this.inventory
          .getKineticGearList()
          .filter((g) => this.inventory.ownedGear.has(g.id))
          .sort((a, b) => Number(wareDefs.includes(b)) - Number(wareDefs.includes(a)) || b.cost - a.cost);
        const wareRows = wareDefs
          .map((g) => {
            const val = this.inventory.getKineticGearSellValue(g);
            return `
            <div class="vault-row compact-row">
              <div class="vault-info">
                <div><b>${g.name}</b> <span class="badge badge-tier-${g.tier.toLowerCase()}">${g.tier}</span> <span class="badge">${SLOT_ICONS[g.slot] || "⚙"} ${SLOT_LABELS[g.slot] || g.slot}</span></div>
                <div class="muted" style="font-size:11px;">${g.description}</div>
              </div>
              <div class="vault-actions">
                <button class="btn btn-sm" data-ware-remove="${g.id}" type="button">Remove</button>
                <button class="btn btn-gold btn-sm" data-ware-sell="${g.id}" type="button">+${val}g</button>
              </div>
            </div>`;
          })
          .join("");
        const addable = ownedAll.filter((g) => !this.inventory.wares.has(g.id));
        const addRows =
          addable.length === 0
            ? ""
            : `<div class="inv-section"><h4 class="inv-section-title">Add owned gear to wares</h4><div class="console-grid-2">${addable
                .map(
                  (g) => `
                  <div class="vault-row compact-row">
                    <div class="vault-info">
                      <div><b>${g.name}</b> <span class="badge badge-tier-${g.tier.toLowerCase()}">${g.tier}</span>${
                        this.inventory.equippedGear[g.slot] === g.id
                          ? ' <span class="badge-gold">EQUIPPED</span>'
                          : ""
                      }</div>
                      <div class="muted" style="font-size:11px;">${g.description}</div>
                    </div>
                    <button class="btn btn-sm" data-ware-add="${g.id}" type="button">Add to Wares</button>
                  </div>`,
                )
                .join("")}</div></div>`;
        gridHtml =
          wareDefs.length === 0 && ownedAll.length === 0
            ? `<div class="empty-state"><p>No gear owned yet.</p><p class="muted">Buy Kinetic Gear at the Expedition Outfitter, then queue it here for bulk sale.</p></div>`
            : `<div class="console-grid-2">${
                wareRows ||
                `<div class="empty-state"><p>No wares queued.</p><p class="muted">Add gear from your Gear Chest (Inventory → GEAR) or from the list below.</p></div>`
              }</div>${addRows}`;
      } else if (activeList.length === 0) {
        gridHtml = `<div class="empty-state"><p>${
          this._sellSubTab === "unidentified"
            ? "No cleaned unidentified relics waiting."
            : "No identified relics ready to sell."
        }</p><p class="muted">Clean your plunder at the Cleaning Shop first — quick-sell unidentified finds (40%) or identify for full value.</p></div>`;
      } else if (this._sellSubTab === "unidentified") {
        gridHtml = `<div class="console-grid-2">${activeList
          .map((r) => {
            const val = this.inventory.getUnidentifiedSellValue(r);
            return `
            <div class="vault-row compact-row">
              ${getRelicIconSvg(r.defId, { state: "unknown", size: 32 })}
              <div class="vault-info">
                <div><b>Unidentified Relic</b> <span class="badge">Cleaned • 40%</span></div>
                <div class="muted" style="font-size:11px;">Quick-sale price — identify later for full value</div>
              </div>
              <button class="btn btn-gold btn-sm" data-sell-unid="${r.uid}" type="button">+${val}g</button>
            </div>
          `;
          })
          .join("")}</div>`;
      } else {
        gridHtml = `<div class="console-grid-2">${activeList
          .map((r) => {
            const rowCls =
              r.rarity === "cursed"
                ? "curse-row"
                : r.rarity === "mythic"
                  ? "mythic-row"
                  : r.rarity === "royal"
                    ? "royal-row"
                    : r.rarity === "gilded"
                      ? "gilded-row"
                      : "";
            const curseTag = r.cursed
              ? `<div class="badge-curse">☠ ${r.curseName}</div>`
              : "";
            const sellVal = calcSellPrice(r);
            return `
            <div class="vault-row compact-row ${rowCls}">
              ${getRelicIconSvg(r.defId, { state: "revealed", size: 32 })}
              <div class="vault-info">
                <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                <div class="${r.boostLabel ? "warn-keep" : "muted"}" style="font-size:11px;">${r.boostLabel || r.setTag}</div>
                ${curseTag}
              </div>
              <button class="btn btn-gold btn-sm" data-sell-uid="${r.uid}" type="button">+${sellVal}g</button>
            </div>
          `;
          })
          .join("")}</div>`;
      }

      tabBody = `${subBar}${gridHtml}`;
    } else if (this._marketTab === "buy") {
      const runs = this.inventory.shopRunsUntilRefresh;
      const refreshText =
        runs <= 1
          ? `Restocks after next run <span class="muted">(2–5 runs)</span>`
          : `Restocks in <b>${runs}</b> runs <span class="muted">(2–5 runs)</span>`;

      const metaBar = `
        <div class="shop-meta-bar">
          <div>${refreshText}</div>
          <div class="modal-footer-row" style="align-items:center;">
            <span class="badge badge-tier-fine">Fine ${SHOP_RARITY_WEIGHTS.Fine}%</span>
            <span class="badge badge-tier-masterwork">Masterwork ${SHOP_RARITY_WEIGHTS.Masterwork}%</span>
            <span class="badge badge-tier-legendary">Legendary ${SHOP_RARITY_WEIGHTS.Legendary}%</span>
          </div>
        </div>
      `;

      let showcase = "";
      if (stockDefs.length === 0) {
        showcase = `<div class="empty-state"><p>All 75 Kinetic Gear pieces owned!</p><p class="muted">Swap your equipped gear anytime in Inventory [I].</p></div>`;
      } else {
        const cards = stockDefs
          .map((g) => {
            const owned = this.inventory.ownedGear.has(g.id);
            const equipped = this.inventory.equippedGear[g.slot] === g.id;
            const price = this.inventory.getKineticGearCost(g);
            const canBuy = !owned && this.economy.canAfford(price);
            const tierLow = g.tier.toLowerCase();
            const tierCls = `badge-tier-${tierLow}`;
            let actionBtn = "";
            if (equipped) {
              actionBtn = `<button class="btn btn-sm" data-equip-kgear="${g.slot}:" type="button">Equipped ✓</button>`;
            } else if (owned) {
              actionBtn = `<button class="btn btn-gold btn-sm" data-equip-kgear="${g.slot}:${g.id}" type="button">Equip</button>`;
            } else {
              actionBtn = `<button class="btn btn-gold btn-sm" data-buy-kgear="${g.id}" ${canBuy ? "" : "disabled"} type="button">Buy (${price}g)</button>`;
            }
            return `
              <div class="shop-card compact-card tier-card-${tierLow} ${equipped ? "gilded-row" : ""}">
                <div class="shop-slot-tag">${g.slot.toUpperCase()}</div>
                <div class="shop-title">
                  <span>${g.name}</span>
                  <span class="badge ${tierCls}">${g.tier}</span>
                </div>
                <div class="muted" style="flex:1;font-size:11px;line-height:1.3;">${g.description}</div>
                ${actionBtn}
              </div>
            `;
          })
          .join("");
        showcase = `<div class="shop-showcase-grid">${cards}</div>`;
      }

      tabBody = `${metaBar}${showcase}`;
    } else if (this._marketTab === "relics") {
      const allDefs = this.inventory.getShopRelicDefs();
      const relicFilters = [
        { id: "all", label: "All" },
        { id: "common", label: "Common" },
        { id: "gilded", label: "Gilded" },
        { id: "royal", label: "Royal" },
        { id: "mythic", label: "Mythic" },
        { id: "cursed", label: "Cursed" },
      ];
      const countFor = (fid) =>
        fid === "all" ? allDefs.length : allDefs.filter((d) => d.rarity === fid).length;
      const relicSubBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row" style="align-items:center;">
            ${relicFilters
              .map(
                (f) =>
                  `<button class="tab-btn btn-sm ${this._relicShopFilter === f.id ? "active" : ""}" data-relic-subtab="${f.id}" type="button">${f.label} (${countFor(f.id)})</button>`,
              )
              .join("")}
          </div>
        </div>
      `;
      const shopDefs =
        this._relicShopFilter === "all"
          ? allDefs
          : allDefs.filter((d) => d.rarity === this._relicShopFilter);
      const relicRows = shopDefs
        .map((def) => {
          const cost = this.inventory.getShopRelicCost(def);
          const canBuy = this.economy.canAfford(cost);
          const rowCls =
            def.rarity === "cursed"
              ? "curse-row"
              : def.rarity === "mythic"
                ? "mythic-row"
                : def.rarity === "royal"
                  ? "royal-row"
                  : def.rarity === "gilded"
                    ? "gilded-row"
                    : "";
          const curseTag = def.builtInCurse
            ? `<div class="badge-curse">☠ ${def.curseName}</div>`
            : "";
          const blurb = def.boostLabel || def.curseDescription || def.setTag || "";
          return `
            <div class="vault-row compact-row ${rowCls}">
              ${getRelicIconSvg(def.id, { state: "revealed", size: 32 })}
              <div class="vault-info">
                <div><b>${def.name}</b> <span class="badge">${rarityLabel(def.rarity)} • Lv ${def.level}</span></div>
                <div class="${def.builtInCurse ? "warn-keep" : "muted"}" style="font-size:11px;">${blurb}</div>
                ${curseTag}
              </div>
              <button class="btn btn-gold btn-sm" data-buy-relic="${def.id}" ${canBuy ? "" : "disabled"} type="button">Buy (${cost}g)</button>
            </div>`;
        })
        .join("");
      tabBody = `${relicSubBar}<div class="console-grid-2">${relicRows}</div>`;
    } else {
      const subBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row">
            <button class="tab-btn btn-sm ${this._suppliesSubTab === "upgrades" ? "active" : ""}" data-supplies-subtab="upgrades" type="button">
              Core Upgrades (${this.inventory.gearData.upgrades.length})
            </button>
            <button class="tab-btn btn-sm ${this._suppliesSubTab === "supplies" ? "active" : ""}" data-supplies-subtab="supplies" type="button">
              Supplies (Flares &amp; Grapples)
            </button>
          </div>
        </div>
      `;

      if (this._suppliesSubTab === "supplies") {
        const consumables = this.inventory.gearData.consumables;
        const consHtml = Object.values(consumables)
          .map((c) => {
            const owned = this.inventory.consumables[c.id] || 0;
            const full = owned >= c.max;
            const canBuy = !full && this.economy.canAfford(c.cost);
            return `
              <div class="shop-card compact-card">
                <div class="shop-title">${c.name} <span class="badge">${owned}/${c.max}</span></div>
                <div class="muted" style="font-size:11.5px;flex:1;">${c.description}</div>
                <button class="btn btn-gold btn-sm" data-buy-cons="${c.id}" ${canBuy ? "" : "disabled"} type="button">
                  ${full ? "FULL" : `Buy 1 (${c.cost}g)`}
                </button>
              </div>
            `;
          })
          .join("");
        tabBody = `${subBar}<div class="console-grid-2">${consHtml}</div>`;
      } else {
        const upgHtml = this.inventory.gearData.upgrades
          .map((u) => {
            const curTierNum = this.inventory.ownedUpgrades[u.id] || 0;
            const curTier = u.tiers.find((t) => t.tier === curTierNum);
            const nextTier = this.inventory.getNextUpgradeTier(u.id);
            const canBuy = nextTier && this.economy.canAfford(nextTier.cost);
            return `
              <div class="shop-card compact-card ${nextTier ? "" : "shop-maxed"}">
                <div class="shop-title">${u.name} <span class="badge">Tier ${curTierNum}/${u.tiers.length}</span></div>
                <div class="muted" style="font-size:11px;">${curTier ? `Equipped: ${curTier.name}` : "Not yet equipped"}</div>
                ${
                  nextTier
                    ? `<div class="next-tier" style="font-size:11px;">Next: <b>${nextTier.name}</b> — ${nextTier.description}</div>
                       <button class="btn btn-gold btn-sm" data-buy-upg="${u.id}" ${canBuy ? "" : "disabled"} type="button">
                         Buy (${nextTier.cost}g)
                       </button>`
                    : `<div class="badge-gold">MAX TIER</div>`
                }
              </div>
            `;
          })
          .join("");
        tabBody = `${subBar}<div class="console-grid-3">${upgHtml}</div>`;
      }
    }

    const frameTitle = isBuyer ? "Antiquities Buyer" : "Expedition Outfitter";
    const frameSubtitle = isBuyer
      ? stats.saleTipChance > 0
        ? `Cairo Town Market — Customer tip bonus active: +${Math.round(stats.saleTipChance * 100)}% chance for +20% Gold tips.`
        : "Cairo Town Market — Sell appraised relics for Gold, quick-sell unidentified finds at 40% value, or buy relics from the dealer's stock."
      : "Cairo Town Market — Restock Flares & Grapple charges and outfit yourself from rotating Kinetic Gear.";
    this._showFrame(
      frameTitle,
      frameSubtitle,
      `${tabsHtml}${tabBody}`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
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
    this.modalLayer.querySelectorAll("[data-supplies-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._suppliesSubTab = btn.getAttribute("data-supplies-subtab");
        this._focusedEl = null;
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-relic-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._relicShopFilter = btn.getAttribute("data-relic-subtab");
        this._focusedEl = null;
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-buy-relic]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-relic");
        const res = this.inventory.buyShopRelic(id, this.economy);
        if (res.ok) {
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
    this.modalLayer.querySelector("#sell-all-common")?.addEventListener("click", () => {
      const commons = this.inventory.revealedVault.filter((r) => r.rarity === "common");
      let totalEarned = 0;
      let totalTips = 0;
      for (const r of commons) {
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
            ? `Sold ${commons.length} Common relics for ${totalEarned}g (incl. ${totalTips}g tips!)`
            : `Sold ${commons.length} Common relics for ${totalEarned}g`,
          "good",
        );
      }
      this._renderMarket();
      this.onStateChange?.();
    });
    this.modalLayer.querySelectorAll("[data-ware-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-ware-add");
        if (this.inventory.toggleWare(id)) this.sound.pickup?.();
        this._renderMarket();
        this.onStateChange?.();
      });
    });
    this.modalLayer.querySelectorAll("[data-ware-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-ware-remove");
        if (this.inventory.toggleWare(id)) this.sound.pickup?.();
        this._renderMarket();
        this.onStateChange?.();
      });
    });
    this.modalLayer.querySelectorAll("[data-ware-sell]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-ware-sell");
        const res = this.inventory.sellKineticGear(id, this.economy);
        if (res.ok) {
          this.sound.coin();
          this.hud.toast(`Sold ${res.def?.name || "gear"} for ${res.gold}g`, "good");
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });
    this.modalLayer.querySelector("#sell-all-wares")?.addEventListener("click", () => {
      const res = this.inventory.sellAllWares(this.economy);
      if (res.count > 0) {
        this.sound.coin();
        this.hud.toast(
          `Sold ${res.count} wares item${res.count > 1 ? "s" : ""} for ${res.gold}g`,
          "good",
        );
        this._renderMarket();
        this.onStateChange?.();
      } else {
        this.sound.error();
      }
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
    this.modalLayer.querySelectorAll("[data-buy-kgear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-kgear");
        const res = this.inventory.buyKineticGear(id, this.economy);
        if (res.ok) {
          this.sound.revealGilded();
          const replaced = res.replacedId
            ? this.inventory.getKineticGearDef(res.replacedId)
            : null;
          this.hud.toast(
            replaced
              ? `Purchased & equipped ${res.def.name} — kept your ${replaced.name} in the Gear Chest (resellable)!`
              : `Purchased & equipped ${res.def.name} — stored in your Gear Chest!`,
            "good",
          );
          this._renderMarket();
          this.onStateChange?.();
        } else {
          this.sound.error();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-equip-kgear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.getAttribute("data-equip-kgear") || "";
        const [slot, id] = raw.split(":");
        if (this.inventory.equipKineticGear(slot, id || null)) {
          this.sound.pickup();
          this._renderMarket();
          this.onStateChange?.();
        }
      });
    });
  }

  // ==================== Summary / Lost / Guide / Help ====================

  openExtractionSummary(
    bankedList,
    divesCompleted,
    shopRefreshed = false,
    killBonus = null,
  ) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "summary";
    this.locked = true;
    this._summaryData = { bankedList, divesCompleted, shopRefreshed, killBonus };
    this._renderExtractionSummary();
  }

  _renderExtractionSummary() {
    const { bankedList, divesCompleted, shopRefreshed, killBonus } = this._summaryData;
    const killBanner =
      killBonus && killBonus.kills > 0
        ? `<div class="summary-kill-bonus">⚔ <b>${killBonus.kills}</b> ${killBonus.kills === 1 ? "enemy" : "enemies"} slain &rarr; <b>+${Math.round(killBonus.upgradeChance * 100)}%</b> rarity upgrade chance${killBonus.upgradedCount > 0 ? ` &bull; <span class="badge-gold">✦ ${killBonus.upgradedCount} upgraded!</span>` : ""}</div>`
        : "";
    let body = "";
    if (bankedList.length === 0) {
      body = `${killBanner}<p class="muted">You escaped empty-handed, but alive to dive again.</p>`;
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
      body = `${killBanner}<div class="console-grid-4">${chips}</div>`;
    }

    const restockNote = shopRefreshed
      ? `<span class="badge-gold" style="margin-right:auto;">✦ Cairo Outfitter restocked new Kinetic Gear!</span>`
      : "";

    this._showFrame(
      "Extraction Successful!",
      `Expedition #${divesCompleted} cleared. ${bankedList.length} relic${bankedList.length === 1 ? "" : "s"} banked to your Cleaning Station.`,
      body,
      `${restockNote}<button class="btn btn-gold btn-large" id="summary-ok-btn" type="button">Return to Surface Hub</button>`,
    );

    this.modalLayer.querySelector("#summary-ok-btn")?.addEventListener("click", () => this.close());
  }

  openExpeditionLost(lostList, shopRefreshed = false) {
    this._stopTitleSmoke();
    this._onFocusChanged = null;
    this.activeType = "lost";
    this.locked = true;
    this._lostData = { lostList, shopRefreshed };
    this._renderExpeditionLost();
  }

  _renderExpeditionLost() {
    const { lostList, shopRefreshed } = this._lostData;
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

    const restockNote = shopRefreshed
      ? `<span class="badge-gold" style="margin-right:auto;">✦ Cairo Outfitter restocked new Kinetic Gear!</span>`
      : "";

    this._showFrame(
      "Expedition Lost!",
      "You collapsed inside the tomb. 100% of unbanked satchel loot was lost — Gold, gear upgrades, and Compound vaults are safe.",
      body,
      `${restockNote}<button class="btn btn-gold btn-large" id="lost-ok-btn" type="button">Wake at Surface Hub</button>`,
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
    const playable = this.inventory.getPlayableUnlockedLevels();
    const selected = this.inventory.getSelectedLevelDef();

    const quickSwitchBtns = playable
      .map((s) => {
        const isSel = s.index === selected.index;
        return `<button class="btn btn-sm ${isSel ? "btn-gold" : ""}" data-select-level="${s.index}" type="button">Stage ${s.index}${isSel ? " (ACTIVE)" : ""}</button>`;
      })
      .join("");

    const quickSwitchHtml = `
      <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
        <div class="vault-info">
          <div><b>Quick Switch (Playtest):</b> Currently diving <b>${selected.name}</b></div>
          <div class="muted">Switch freely between open stages or jump straight in.</div>
        </div>
        <div class="vault-actions" style="display:flex;gap:6px;flex-wrap:wrap;">
          ${quickSwitchBtns}
          <button class="btn btn-gold btn-sm" id="guide-dive-btn" type="button">Dive Now</button>
        </div>
      </div>
    `;

    let dialogueHtml = "";
    if (!offer.next) {
      dialogueHtml = `
        <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Every passage beneath the Great Pyramid is charted, Antiquarian.”</b></div>
            <div class="muted">All delve brackets through ${levels[levels.length - 1]?.name || "the Royal Necropolis"} are unlocked.</div>
          </div>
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
          <div class="vault-actions">
            <button class="btn btn-gold btn-sm" id="guide-unlock-btn" type="button" ${offer.canAfford ? "" : "disabled"}>
              Chart Passage (${cost}g)
            </button>
          </div>
        </div>
      `;
    } else {
      dialogueHtml = `
        <div class="vault-row compact-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Unlock ${offer.next.requiredStationName} in your Compound first.”</b></div>
            <div class="muted">Once staffed, I will offer passage into <b>${offer.next.name}</b>.</div>
          </div>
        </div>
      `;
    }

    const listHtml = levels
      .map((s) => {
        const isUnlocked = s.index <= this.inventory.unlockedLevel;
        const isSelected = s.index === selected.index;
        const isNextReady = offer.next && offer.next.index === s.index && offer.requirementMet;
        let statusBadge = `<span class="badge">LOCKED</span>`;
        if (isUnlocked && s.playable) {
          statusBadge = isSelected
            ? `<span class="badge-gold">ACTIVE</span>`
            : `<button class="btn btn-sm" data-select-level="${s.index}" type="button">Select</button>`;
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
      })
      .join("");

    this._showFrame(
      "Pyramid Expedition Guide",
      `Surface Scout &amp; Shaft Navigator &bull; Your Gold: ${this.economy.gold}g`,
      `${quickSwitchHtml}${dialogueHtml}<h4 class="section-sub">Delve Depth Brackets (Levels 1–4)</h4><div class="console-grid-3">${listHtml}</div>`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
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
            <li><b>V</b> — Cycle weapon • <b>1 / 2 / 3</b> — Shotgun / Pistol / Scepter</li>
            <li><b>R</b> — Reload (Shotgun shells / Pistol mag)</li>
            <li><b>LMB / J</b> — Pickaxe swing</li>
            <li><b>Q</b> — Toss Flare • <b>G / MMB</b> — Grapple</li>
            <li><b>E</b> — Interact / Start station batch</li>
            <li><b>H</b> — Hire / Switch stage (Entrance)</li>
            <li><b>I / Tab</b> — Inventory &amp; <b>Esc</b> — Pause</li>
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
            <li><b>X / □</b> — Pickaxe / Hire / Sell Common</li>
            <li><b>Y / △</b> — Interact / Switch weapon (when nothing nearby)</li>
            <li><b>LB / RB</b> — Switch menu tabs</li>
            <li><b>LT / RT</b> — Flare / Grapple</li>
            <li><b>View</b> — Inventory • <b>Menu</b> — Pause • <b>R3</b> — Mute</li>
          </ul>
        </div>
        <div class="shop-card compact-card">
          <h4>Expedition Stats &amp; Loop</h4>
          <p class="muted">Location: <b>${mode === "TOMB" ? levelName : "Cairo Surface Hub"}</b></p>
          <p class="muted">Extractions: <b>${divesCompleted}</b> &bull; Gold: <b>${this.economy.gold}g</b> (Earned: <b>${this.economy.totalGoldEarned}g</b>)</p>
          <h4 style="margin-top:6px;">Core Loop</h4>
          <p class="muted" style="font-size:12px;">1. Dive the Pyramid &amp; reach the Extraction Rope before guardians awaken.</p>
          <p class="muted" style="font-size:12px;">2. Left to Compound: Tap Interact at Cleaning, Identifier &amp; Exorcist to run background timers (or hire staff with [H]/[X]), and store favorites in Display Cabinets.</p>
          <p class="muted" style="font-size:12px;">3. Right to Market: Sell relics &amp; check rotating Kinetic Gear (restocks every 2–5 runs).</p>
        </div>
      </div>
    `;

    const backFromTitle = this._returnTo === "title";
    const backBtn =
      backFromTitle || this._openedFromMenu
        ? iconBtnHtml({
            id: "help-back-btn",
            img: "icon_back.webp",
            title: "Back",
            focusKey: "help-back",
          })
        : "";
    const footer = backFromTitle
      ? backBtn
      : `${backBtn}<button class="btn btn-gold" id="modal-close-btn" type="button">Close [Esc / B]</button>`;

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

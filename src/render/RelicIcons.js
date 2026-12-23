import { relicSheetLibrary } from "./RelicSheetLibrary.js";

// defId -> relic def registry, populated once at game start so icon lookups
// (sheet icon cells) work from both HTML and canvas render paths. Treasure
// (jewelry) defs are registered here too — they have no sheet art and use
// the generic per-tier treasure silhouettes below.
const relicDefRegistry = new Map();

export function registerRelicDefs(defs) {
  for (const def of defs || []) {
    if (def?.id) relicDefRegistry.set(def.id, def);
  }
}

const ICON_BODIES = {
  sun_disc_mirror: `
    <circle cx="32" cy="24" r="15" fill="#e5a23c" stroke="#1e1610" stroke-width="2.5"/>
    <circle cx="32" cy="24" r="10" fill="#f8dc81" stroke="#1e1610" stroke-width="1.5"/>
    <path d="M32 4 V9 M32 39 V41 M12 24 H17 M47 24 H52 M18 10 L21 13 M46 10 L43 13" stroke="#f2c94c" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="29" y="39" width="6" height="17" rx="2" fill="#8c5a2b" stroke="#1e1610" stroke-width="2.2"/>
    <circle cx="32" cy="56" r="3.5" fill="#f2c94c" stroke="#1e1610" stroke-width="1.8"/>
  `,
  brass_plumb_bob: `
    <line x1="32" y1="6" x2="32" y2="18" stroke="#1e1610" stroke-width="2.2" stroke-dasharray="3 2"/>
    <rect x="25" y="16" width="14" height="6" rx="2" fill="#d9a441" stroke="#1e1610" stroke-width="2.2"/>
    <polygon points="21,22 43,22 39,40 32,57 25,40" fill="#e5b34c" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <line x1="25" y1="30" x2="39" y2="30" stroke="#9e6d20" stroke-width="2"/>
  `,
  woven_reed_sandals: `
    <path d="M12 36 C12 29, 26 27, 46 28 C53 29, 54 36, 48 39 L16 40 C12 40, 12 38, 12 36 Z" fill="#d4b483" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M18 33 L28 24 L42 32" fill="none" stroke="#8c5a2b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M18 45 C18 40, 32 39, 50 40 C55 41, 56 47, 50 50 L21 50 C17 50, 17 47, 18 45 Z" fill="#c79e63" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M24 44 L34 36 L46 43" fill="none" stroke="#754721" stroke-width="2.6" stroke-linecap="round"/>
  `,
  glazed_faience_bowl: `
    <ellipse cx="32" cy="24" rx="22" ry="7" fill="#7be0d6" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M10 24 C12 45, 22 50, 32 50 C42 50, 52 45, 54 24" fill="#4db6ac" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M18 34 Q32 41 46 34" fill="none" stroke="#1e1610" stroke-width="1.8"/>
    <rect x="24" y="49" width="16" height="5" rx="2" fill="#35857d" stroke="#1e1610" stroke-width="2"/>
  `,
  copper_fish_spear_tip: `
    <polygon points="32,7 45,30 37,27 37,43 27,43 27,27 19,30" fill="#c97a4b" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <line x1="32" y1="12" x2="32" y2="41" stroke="#f0a875" stroke-width="2"/>
    <rect x="28" y="43" width="8" height="14" rx="2" fill="#8b5231" stroke="#1e1610" stroke-width="2.2"/>
  `,
  painted_linen_mask: `
    <path d="M18 14 C18 9, 46 9, 46 14 L52 48 L43 52 L41 43 C37 49, 27 49, 23 43 L21 52 L12 48 Z" fill="#2d4c70" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M22 18 C22 13, 42 13, 42 18 L42 36 C42 43, 37 47, 32 47 C27 47, 22 43, 22 36 Z" fill="#f2c94c" stroke="#1e1610" stroke-width="2.2"/>
    <line x1="18" y1="21" x2="46" y2="21" stroke="#e5a23c" stroke-width="2.5"/>
    <ellipse cx="27" cy="27" rx="3.2" ry="2" fill="#1e1610"/>
    <ellipse cx="37" cy="27" rx="3.2" ry="2" fill="#1e1610"/>
    <rect x="29.5" y="46" width="5" height="9" rx="1" fill="#2d4c70" stroke="#1e1610" stroke-width="1.8"/>
  `,
  bronze_sundial: `
    <circle cx="32" cy="34" r="19" fill="#d9a13b" stroke="#1e1610" stroke-width="2.6"/>
    <circle cx="32" cy="34" r="13" fill="#f2c94c" stroke="#1e1610" stroke-width="1.8"/>
    <polygon points="32,18 37,34 27,34" fill="#8c5a2b" stroke="#1e1610" stroke-width="1.8" stroke-linejoin="round"/>
    <line x1="17" y1="34" x2="22" y2="34" stroke="#1e1610" stroke-width="2"/>
    <line x1="42" y1="34" x2="47" y2="34" stroke="#1e1610" stroke-width="2"/>
    <line x1="32" y1="43" x2="32" y2="48" stroke="#1e1610" stroke-width="2"/>
  `,
  lapis_seer_lens: `
    <circle cx="30" cy="26" r="15" fill="#d9a13b" stroke="#1e1610" stroke-width="2.5"/>
    <circle cx="30" cy="26" r="10.5" fill="#2e5cb8" stroke="#1e1610" stroke-width="1.8"/>
    <circle cx="30" cy="26" r="6.5" fill="#5dade2" opacity="0.72"/>
    <polygon points="28,19 32,23 28,27 24,23" fill="#d6eaf8"/>
    <rect x="40" y="34" width="6" height="17" rx="2.5" transform="rotate(-38 40 34)" fill="#8c5a2b" stroke="#1e1610" stroke-width="2.2"/>
    <circle cx="51" cy="49" r="3" fill="#f2c94c" stroke="#1e1610" stroke-width="1.8"/>
  `,
  embalmers_bandage_spool: `
    <rect x="16" y="13" width="32" height="7" rx="2" fill="#8c5a2b" stroke="#1e1610" stroke-width="2.2"/>
    <rect x="16" y="44" width="32" height="7" rx="2" fill="#8c5a2b" stroke="#1e1610" stroke-width="2.2"/>
    <rect x="20" y="20" width="24" height="24" fill="#efe0c0" stroke="#1e1610" stroke-width="2.2"/>
    <path d="M20 26 H44 M20 32 H44 M20 38 H44" stroke="#b59d78" stroke-width="2"/>
    <path d="M44 35 Q54 36 53 48" fill="none" stroke="#efe0c0" stroke-width="4" stroke-linecap="round"/>
  `,
  gilded_scarab_brooch: `
    <ellipse cx="32" cy="34" rx="14" ry="18" fill="#f2c94c" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M18 32 H46 M32 28 V52" stroke="#1e1610" stroke-width="2"/>
    <path d="M18 24 L11 20 M16 34 L9 34 M18 44 L12 49 M46 24 L53 20 M48 34 L55 34 M46 44 L52 49" stroke="#8c5a2b" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="32" cy="21" r="5" fill="#4db6ac" stroke="#1e1610" stroke-width="1.8"/>
  `,
  hourglass_of_dunes: `
    <rect x="17" y="10" width="30" height="5" rx="2" fill="#d9a13b" stroke="#1e1610" stroke-width="2.2"/>
    <rect x="17" y="49" width="30" height="5" rx="2" fill="#d9a13b" stroke="#1e1610" stroke-width="2.2"/>
    <path d="M20 15 L44 15 L34 31 L44 49 L20 49 L30 31 Z" fill="#d6eaf8" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="24,49 40,49 32,37" fill="#e5a23c"/>
    <polygon points="25,18 39,18 32,27" fill="#f3c169"/>
  `,
  sky_barge_amulet: `
    <path d="M12 36 Q32 52 52 36 L46 46 Q32 56 18 46 Z" fill="#f2c94c" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="32" cy="27" r="10" fill="#e5a23c" stroke="#1e1610" stroke-width="2.2"/>
    <path d="M16 36 L26 29 M48 36 L38 29" stroke="#4db6ac" stroke-width="2.6" stroke-linecap="round"/>
  `,
  amber_canopic_jar: `
    <path d="M22 24 H42 L39 52 H25 Z" fill="#d97706" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M24 18 C24 10, 40 10, 40 18 L43 24 H21 Z" fill="#f2c94c" stroke="#1e1610" stroke-width="2.2"/>
    <path d="M24 34 H40 M25 42 H39" stroke="#f8dc81" stroke-width="2"/>
  `,
  sandstone_ka_statuette: `
    <rect x="20" y="48" width="24" height="7" rx="2" fill="#9e825a" stroke="#1e1610" stroke-width="2.2"/>
    <rect x="25" y="25" width="14" height="23" rx="3" fill="#d4b483" stroke="#1e1610" stroke-width="2.2"/>
    <circle cx="32" cy="18" r="6" fill="#d4b483" stroke="#1e1610" stroke-width="2.2"/>
    <path d="M18 12 V20 H25 M46 12 V20 H39" fill="none" stroke="#f2c94c" stroke-width="2.6" stroke-linecap="round"/>
  `,
  oil_soaked_lamp: `
    <path d="M14 38 C14 30, 44 30, 50 38 C46 48, 20 48, 14 38 Z" fill="#b87e52" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M14 36 C8 30, 10 24, 16 26" fill="none" stroke="#8c5a2b" stroke-width="3" stroke-linecap="round"/>
    <path d="M49 34 Q55 23 50 16 Q45 23 48 34 Z" fill="#ff7f50" stroke="#e5a23c" stroke-width="1.6"/>
    <circle cx="50" cy="27" r="3" fill="#fff3b0"/>
  `,
  charioteers_rein_clasp: `
    <circle cx="24" cy="30" r="11" fill="none" stroke="#f2c94c" stroke-width="5"/>
    <circle cx="24" cy="30" r="11" fill="none" stroke="#1e1610" stroke-width="1.8"/>
    <circle cx="40" cy="34" r="11" fill="none" stroke="#c0392b" stroke-width="5"/>
    <circle cx="40" cy="34" r="11" fill="none" stroke="#1e1610" stroke-width="1.8"/>
    <rect x="28" y="27" width="8" height="10" rx="2" fill="#e5a23c" stroke="#1e1610" stroke-width="2"/>
  `,
  ivory_rib_dagger: `
    <path d="M48 12 L26 36 L20 30 L48 12 Z" fill="#f7f1e3" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/>
    <line x1="16" y1="26" x2="30" y2="40" stroke="#8c5a2b" stroke-width="4" stroke-linecap="round"/>
    <line x1="12" y1="48" x2="22" y2="38" stroke="#4a2518" stroke-width="5" stroke-linecap="round"/>
    <circle cx="11" cy="49" r="3" fill="#f2c94c" stroke="#1e1610" stroke-width="1.6"/>
  `,
  crimson_ankh_tether: `
    <circle cx="32" cy="19" r="8" fill="none" stroke="#c0392b" stroke-width="5"/>
    <circle cx="32" cy="19" r="8" fill="none" stroke="#1e1610" stroke-width="1.8"/>
    <line x1="20" y1="31" x2="44" y2="31" stroke="#c0392b" stroke-width="5" stroke-linecap="round"/>
    <line x1="32" y1="27" x2="32" y2="52" stroke="#c0392b" stroke-width="5" stroke-linecap="round"/>
    <circle cx="32" cy="31" r="3" fill="#f2c94c" stroke="#1e1610" stroke-width="1.5"/>
  `,
  pharaohs_prism_lens: `
    <polygon points="32,10 52,48 12,48" fill="#5dade2" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="32,16 44,44 20,44" fill="#a29bfe" opacity="0.65"/>
    <line x1="32" y1="10" x2="32" y2="48" stroke="#f2c94c" stroke-width="2"/>
    <circle cx="32" cy="34" r="4" fill="#ffffff"/>
  `,
  feather_of_maat: `
    <path d="M18 50 Q22 22 46 12 Q44 36 22 46 Z" fill="#4db6ac" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M16 52 Q28 32 45 14" fill="none" stroke="#f2c94c" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M27 25 L35 28 M23 33 L32 36" stroke="#e6cfa8" stroke-width="1.6"/>
  `,
  golden_ushabti: `
    <path d="M24 22 C24 14, 40 14, 40 22 L38 52 H26 Z" fill="#f2c94c" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="32" cy="21" r="6" fill="#f8dc81" stroke="#1e1610" stroke-width="1.8"/>
    <path d="M26 30 L32 35 L38 30 M26 40 H38" stroke="#8c5a2b" stroke-width="2" fill="none"/>
  `,
  lodestone_jackal_idol: `
    <path d="M22 48 L24 26 L21 12 L28 20 L36 20 L43 12 L40 26 L42 48 Z" fill="#4a235a" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="28" cy="26" r="2.2" fill="#e74c3c"/>
    <circle cx="36" cy="26" r="2.2" fill="#e74c3c"/>
    <path d="M16 32 Q12 36 16 40 M48 32 Q52 36 48 40" fill="none" stroke="#5dade2" stroke-width="2.2" stroke-linecap="round"/>
  `,
  terracotta_shard: `
    <polygon points="18,16 44,12 49,33 37,51 16,44 21,28" fill="#c7714a" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M22 25 L39 22 M20 35 L42 31" stroke="#7d3b22" stroke-width="2" stroke-linecap="round"/>
  `,
  rusted_copper_nail: `
    <rect x="22" y="12" width="20" height="7" rx="2" fill="#9c5838" stroke="#1e1610" stroke-width="2.2"/>
    <polygon points="28,19 36,19 34,48 32,56 30,48" fill="#7d472e" stroke="#1e1610" stroke-width="2.2"/>
  `,
  papyrus_scrap: `
    <path d="M16 14 L46 16 L43 27 L49 35 L45 49 L17 47 L20 33 L14 25 Z" fill="#e6cfa8" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 24 H40 M23 31 H37 M23 38 H39" stroke="#7a5b3a" stroke-width="2" stroke-linecap="round"/>
  `,
  clay_oil_lamp: `
    <ellipse cx="30" cy="36" rx="17" ry="11" fill="#b87e52" stroke="#1e1610" stroke-width="2.4"/>
    <path d="M44 33 L54 29 L52 38 L43 40" fill="#b87e52" stroke="#1e1610" stroke-width="2.2"/>
    <circle cx="29" cy="34" r="5" fill="#4a2518" stroke="#1e1610" stroke-width="1.8"/>
    <path d="M53 27 Q56 19 52 15 Q49 20 52 27 Z" fill="#f3c169" stroke="#e5a23c" stroke-width="1.2"/>
  `,
  brass_buckle: `
    <rect x="14" y="18" width="36" height="28" rx="6" fill="none" stroke="#c99a3e" stroke-width="6"/>
    <rect x="14" y="18" width="36" height="28" rx="6" fill="none" stroke="#1e1610" stroke-width="2"/>
    <line x1="32" y1="18" x2="32" y2="46" stroke="#1e1610" stroke-width="3"/>
    <line x1="32" y1="32" x2="46" y2="32" stroke="#c99a3e" stroke-width="3.5" stroke-linecap="round"/>
  `,
  limestone_spacer: `
    <rect x="14" y="23" width="36" height="18" rx="5" fill="#d4c6a8" stroke="#1e1610" stroke-width="2.4"/>
    <circle cx="23" cy="32" r="3" fill="#4db6ac" stroke="#1e1610" stroke-width="1.5"/>
    <circle cx="32" cy="32" r="3" fill="#e5a23c" stroke="#1e1610" stroke-width="1.5"/>
    <circle cx="41" cy="32" r="3" fill="#4db6ac" stroke="#1e1610" stroke-width="1.5"/>
  `,
};

const DIRTY_SVG = `
  <path d="M16 24 L32 13 L48 24 L45 48 L19 48 Z" fill="#8f7858" stroke="#1e1610" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M18 32 L46 28 M20 40 L44 37" stroke="#5a4832" stroke-width="2.5"/>
  <circle cx="26" cy="24" r="3" fill="#5a4832"/>
  <circle cx="39" cy="35" r="2.5" fill="#5a4832"/>
`;

// ==================== Treasure (Jewelry) Silhouettes ====================
// Jewelry defs carry no icon sheet — they render one of three generic
// silhouettes (ring / pendant / bead collar), tinted by the rarity ladder
// so tier reads at a glance. Shape choice is a stable hash of the def id.
const TREASURE_TINTS = {
  common: "#a9c5c0",
  gilded: "#f2c94c",
  royal: "#c39bd3",
  mythic: "#7ef9ff",
};

function treasureTint(rarity) {
  return TREASURE_TINTS[rarity] || TREASURE_TINTS.common;
}

function treasureBody(defId, rarity) {
  let h = 0;
  for (let i = 0; i < defId.length; i++) h = (h * 31 + defId.charCodeAt(i)) >>> 0;
  const g = treasureTint(rarity);
  const shape = h % 3;
  if (shape === 0) {
    // Ring with a set gem.
    return `
      <circle cx="32" cy="38" r="15" fill="none" stroke="${g}" stroke-width="7"/>
      <circle cx="32" cy="38" r="15" fill="none" stroke="#1e1610" stroke-width="2"/>
      <circle cx="32" cy="38" r="18.5" fill="none" stroke="#1e1610" stroke-width="1.6"/>
      <polygon points="32,12 40,22 32,30 24,22" fill="${g}" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="32,15 36,21 32,26 28,21" fill="#ffffff" opacity="0.35"/>
    `;
  }
  if (shape === 1) {
    // Pendant on a chain.
    return `
      <path d="M16 10 Q32 30 48 10" fill="none" stroke="#d9a441" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="27" r="4" fill="none" stroke="#d9a441" stroke-width="2.4"/>
      <line x1="32" y1="31" x2="32" y2="35" stroke="#d9a441" stroke-width="2.4"/>
      <path d="M32 35 L45 46 L32 58 L19 46 Z" fill="${g}" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M32 39 L41 46 L32 54 L23 46 Z" fill="#ffffff" opacity="0.28"/>
    `;
  }
  // Bead collar / strand.
  return `
    <path d="M12 20 Q32 52 52 20" fill="none" stroke="#1e1610" stroke-width="8" stroke-linecap="round"/>
    <path d="M12 20 Q32 52 52 20" fill="none" stroke="${g}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="18" cy="26" r="4.5" fill="${g}" stroke="#1e1610" stroke-width="1.8"/>
    <circle cx="26" cy="36" r="4.5" fill="${g}" stroke="#1e1610" stroke-width="1.8"/>
    <circle cx="38" cy="36" r="4.5" fill="${g}" stroke="#1e1610" stroke-width="1.8"/>
    <circle cx="46" cy="26" r="4.5" fill="${g}" stroke="#1e1610" stroke-width="1.8"/>
    <polygon points="32,44 38,51 32,58 26,51" fill="${g}" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/>
  `;
}

const UNKNOWN_SVG = `
  <rect x="15" y="13" width="34" height="38" rx="5" fill="#e6cfa8" stroke="#1e1610" stroke-width="2.5"/>
  <path d="M15 24 L32 34 L49 24" fill="none" stroke="#8c1d2c" stroke-width="2.4"/>
  <circle cx="32" cy="34" r="7" fill="#8c1d2c" stroke="#1e1610" stroke-width="2"/>
  <text x="32" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="11" font-weight="bold" fill="#f2c94c">?</text>
`;

export function getRelicIconSvg(defId, { state = "revealed", size = 48 } = {}) {
  // Sheet-art relics (the full roster) render their chroma-keyed icon cell
  // as an <img> once the sheet is loaded; SVG bodies are the fallback while
  // sheets load or when art is missing.
  if (state === "revealed") {
    const def = relicDefRegistry.get(defId);
    if (def?.icon) {
      const url = relicSheetLibrary.iconUrl(def.icon.sheet, def.icon.cell);
      if (url) {
        return `<img class="relic-icon-img" src="${url}" width="${size}" height="${size}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;image-rendering:auto;vertical-align:middle;" />`;
      }
    }
  }
  let body;
  if (def?.treasure) {
    body = treasureBody(defId, def.rarity);
  } else {
    body = ICON_BODIES[defId] || ICON_BODIES.terracotta_shard;
  }
  if (state === "dirty") body = DIRTY_SVG;
  else if (state === "unknown") body = UNKNOWN_SVG;

  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

export function drawRelicMiniOnCanvas(ctx, defId, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Sheet-art relics draw their chroma-keyed icon cell (legacy SVG shapes
  // span roughly a 26x26 box centered on the origin).
  const def = relicDefRegistry.get(defId);
  if (def?.icon && relicSheetLibrary.drawIcon(ctx, def.icon.sheet, def.icon.cell, -13, -13, 26, 26)) {
    ctx.restore();
    return;
  }

  ctx.lineWidth = 2;
  ctx.strokeStyle = "#1e1610";

  if (defId === "sun_disc_mirror" || defId === "bronze_sundial") {
    ctx.fillStyle = "#e5a23c";
    ctx.beginPath();
    ctx.arc(0, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8c5a2b";
    ctx.fillRect(-2, 4, 4, 10);
    ctx.strokeRect(-2, 4, 4, 10);
  } else if (defId === "brass_plumb_bob") {
    ctx.fillStyle = "#e5b34c";
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(7, -8);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (defId === "woven_reed_sandals") {
    ctx.fillStyle = "#d4b483";
    ctx.beginPath();
    ctx.roundRect(-11, -3, 22, 8, 4);
    ctx.fill();
    ctx.stroke();
  } else if (defId === "glazed_faience_bowl") {
    ctx.fillStyle = "#4db6ac";
    ctx.beginPath();
    ctx.arc(0, -2, 11, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (defId === "copper_fish_spear_tip") {
    ctx.fillStyle = "#c97a4b";
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(8, 3);
    ctx.lineTo(3, 1);
    ctx.lineTo(3, 12);
    ctx.lineTo(-3, 12);
    ctx.lineTo(-3, 1);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (defId === "lapis_seer_lens") {
    ctx.fillStyle = "#d9a13b";
    ctx.beginPath();
    ctx.arc(0, -4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2e5cb8";
    ctx.beginPath();
    ctx.arc(0, -4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d6eaf8";
    ctx.beginPath();
    ctx.arc(-2, -6, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (def?.treasure) {
    // Jewelry: small rarity-tinted gem.
    const gem =
      def.rarity === "mythic"
        ? "#7ef9ff"
        : def.rarity === "royal"
          ? "#c39bd3"
          : def.rarity === "gilded"
            ? "#f2c94c"
            : "#a9c5c0";
    ctx.fillStyle = gem;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Painted Linen Mask Fragment or fallback
    ctx.fillStyle = "#2d4c70";
    ctx.fillRect(-9, -11, 18, 22);
    ctx.strokeRect(-9, -11, 18, 22);
    ctx.fillStyle = "#f2c94c";
    ctx.fillRect(-6, -8, 12, 15);
    ctx.strokeRect(-6, -8, 12, 15);
  }

  ctx.restore();
}

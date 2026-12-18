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

const UNKNOWN_SVG = `
  <rect x="15" y="13" width="34" height="38" rx="5" fill="#e6cfa8" stroke="#1e1610" stroke-width="2.5"/>
  <path d="M15 24 L32 34 L49 24" fill="none" stroke="#8c1d2c" stroke-width="2.4"/>
  <circle cx="32" cy="34" r="7" fill="#8c1d2c" stroke="#1e1610" stroke-width="2"/>
  <text x="32" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="11" font-weight="bold" fill="#f2c94c">?</text>
`;

export function getRelicIconSvg(defId, { state = "revealed", size = 48 } = {}) {
  let body = ICON_BODIES[defId] || ICON_BODIES.terracotta_shard;
  if (state === "dirty") body = DIRTY_SVG;
  else if (state === "unknown") body = UNKNOWN_SVG;

  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

export function drawRelicMiniOnCanvas(ctx, defId, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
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

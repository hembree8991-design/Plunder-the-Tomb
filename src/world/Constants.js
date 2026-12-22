export const TILE = 32;

export const TILES = {
  EMPTY: 0,
  SOLID: 1,
  BEDROCK: 2,
  PLATFORM: 4,
  SPIKE: 5,
  DOOR_LOCKED: 6,
  WATER_PIT: 7,
};

export const ROOM_TYPES = {
  ENTRY: "ENTRY",
  CORRIDOR: "CORRIDOR",
  SHAFT: "SHAFT",
  CHAMBER: "CHAMBER",
  FIGHT: "FIGHT",
  PUZZLE: "PUZZLE",
  LOCKED_TOMB: "LOCKED_TOMB",
  RISING_TIDE: "RISING_TIDE",
  PLINTH_GAUNTLET: "PLINTH_GAUNTLET",
  EXTRACTION: "EXTRACTION",
};

// Speed-boost platforms (all stages): stepping on a recessed pad instantly
// fills momentum to at least this fraction — half of the +95% max-speed
// modifier (+85% cap plus the +10% max-speed latch). Still bound by the
// normal momentum cap and resets on damage like any momentum.
export const SPEED_PLATFORM_MOMENTUM = 0.475;

export const PALETTE = {
  ink: "#1e1610",

  // Tomb (fully lit desaturated ochre, sandstone, slate, warm amber, gold/verdigris, curse violet/emerald)
  tombBg: "#2b3138",
  tombBgBrick: "#373f47",
  tombSlate: "#4e5861",
  tombSlateDark: "#373f47",
  tombOchre: "#b39463",
  tombSandstone: "#c7ac82",
  tombSandstoneDark: "#9e825a",
  tombAmber: "#e5a23c",
  tombAmberBright: "#f3c169",
  gold: "#f2c94c",
  verdigris: "#4db6ac",
  curseViolet: "#8e44ad",
  curseEmerald: "#2ecc71",

  // Stage 5: The Uncharted Hull (buried alien starship — charcoal slate, steel navy,
  // hard-cyan machinery light, crimson locks; kept dark & low-contrast so bright
  // cyan vents / crimson lasers pop in front of it)
  hullBg: "#10141b",
  hullBgBrick: "#181f29",
  hullSlate: "#2b3542",
  hullSlateDark: "#1a212b",
  hullSteel: "#59697a",
  hullNavy: "#232e3c",
  hullPlatform: "#39465a",
  hullPlatformDark: "#242e3b",
  hullTrim: "#8fa3b8",
  hullCyan: "#35e0e8",
  hullCyanBright: "#aef6fa",
  hullCrimson: "#e8394a",
  hullAmber: "#d9a441",

  // Surface / Compound / Town (warm sun-bleached sandstone, mahogany, crimson velvet, moody teal skies)
  skyTealDeep: "#2c6b74",
  skyTealMid: "#6fa3a0",
  skyWarmHorizon: "#e8cfa4",
  surfaceSand: "#e6cfa8",
  surfaceSandMid: "#d4b483",
  surfaceSandDark: "#b8905a",
  mahogany: "#4a2518",
  mahoganyLight: "#6b3824",
  crimsonVelvet: "#8c1d2c",
  crimsonVelvetBright: "#b2293b",
};

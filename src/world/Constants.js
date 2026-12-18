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

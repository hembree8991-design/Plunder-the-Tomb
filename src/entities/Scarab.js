import { TILE } from "../world/Constants.js";

export const ENEMY_DEFS = {
  scarab: {
    sheet: "scarab",
    w: 30,
    h: 20,
    drawH: 34,
    hp: 2,
    patrolSpeed: 76,
    chaseSpeed: 132,
    detectX: 230,
    detectY: 72,
    damage: 1,
    knockX: 240,
    knockY: -240,
    knockResist: 1.0,
    attackRange: 0,
    attackDuration: 0.36,
    attackHitAt: 0,
    attackCooldown: 0.8,
    ranged: false,
    deathDuration: 0,
  },
  mummy: {
    sheet: "mummy",
    w: 28,
    h: 48,
    drawH: 64,
    hp: 4,
    patrolSpeed: 48,
    chaseSpeed: 88,
    detectX: 260,
    detectY: 96,
    damage: 1,
    knockX: 280,
    knockY: -260,
    knockResist: 0.7,
    attackRange: 48,
    attackDuration: 1.1,
    attackHitAt: 0.34,
    attackCooldown: 1.25,
    ranged: false,
    deathDuration: 1.4,
  },
  anubis: {
    sheet: "anubis",
    w: 30,
    h: 52,
    drawH: 72,
    hp: 5,
    patrolSpeed: 72,
    chaseSpeed: 148,
    detectX: 300,
    detectY: 112,
    damage: 2,
    knockX: 330,
    knockY: -290,
    knockResist: 0.75,
    attackRange: 56,
    attackDuration: 0.95,
    attackHitAt: 0.25,
    attackCooldown: 1.0,
    ranged: false,
    deathDuration: 1.3,
  },
  elite_anubis: {
    sheet: "anubis",
    elite: true,
    w: 36,
    h: 62,
    drawH: 88,
    hp: 20, // 4 full point-blank base shotgun blasts (5 pellets × 1 dmg)
    patrolSpeed: 84,
    chaseSpeed: 172,
    detectX: 380,
    detectY: 140,
    damage: 2,
    knockX: 370,
    knockY: -310,
    knockResist: 0.45,
    attackRange: 66,
    attackDuration: 0.88,
    attackHitAt: 0.24,
    attackCooldown: 0.85,
    ranged: false,
    deathDuration: 1.4,
  },
  scorpion: {
    sheet: "scorpion",
    w: 34,
    h: 24,
    drawH: 40,
    hp: 3,
    patrolSpeed: 64,
    chaseSpeed: 96,
    detectX: 320,
    detectY: 100,
    preferredMinX: 130,
    damage: 1,
    knockX: 220,
    knockY: -220,
    knockResist: 0.95,
    attackRange: 300,
    attackDuration: 0.55,
    fireAt: 0.26,
    attackCooldown: 2.1,
    ranged: true,
    projectileSpeed: 290,
    deathDuration: 0.65,
  },
  croc: {
    sheet: "croc",
    w: 56,
    h: 30,
    drawH: 46,
    hp: 4,
    patrolSpeed: 92,
    chaseSpeed: 172,
    detectX: 270,
    detectY: 88,
    damage: 1,
    knockX: 260,
    knockY: -250,
    knockResist: 0.85,
    attackRange: 56,
    attackDuration: 0.4,
    attackHitAt: 0.14,
    attackCooldown: 0.8,
    ranged: false,
    deathDuration: 0.55,
  },
  damp_mummy: {
    sheet: "damp_mummy",
    w: 28,
    h: 48,
    drawH: 64,
    hp: 7,
    patrolSpeed: 54,
    chaseSpeed: 98,
    detectX: 285,
    detectY: 102,
    damage: 2,
    knockX: 290,
    knockY: -265,
    knockResist: 0.68,
    attackRange: 50,
    attackDuration: 0.5,
    attackHitAt: 0.22,
    attackCooldown: 1.05,
    ranged: false,
    deathDuration: 0.6,
    inflictsDamp: true,
  },
  spearcroc: {
    sheet: "spearcroc",
    w: 32,
    h: 52,
    drawH: 74,
    hp: 9,
    patrolSpeed: 84,
    chaseSpeed: 174,
    detectX: 330,
    detectY: 120,
    damage: 2,
    knockX: 350,
    knockY: -295,
    knockResist: 0.7,
    attackRange: 64,
    attackDuration: 0.45,
    attackHitAt: 0.18,
    attackCooldown: 0.85,
    ranged: false,
    deathDuration: 0.6,
  },
  elite_spearcroc: {
    sheet: "spearcroc",
    elite: true,
    w: 38,
    h: 64,
    drawH: 92,
    hp: 30,
    patrolSpeed: 94,
    chaseSpeed: 194,
    detectX: 400,
    detectY: 150,
    damage: 3,
    knockX: 390,
    knockY: -315,
    knockResist: 0.42,
    attackRange: 74,
    attackDuration: 0.48,
    attackHitAt: 0.19,
    attackCooldown: 0.75,
    ranged: false,
    deathDuration: 0.7,
  },
  snake: {
    sheet: "snake",
    w: 32,
    h: 28,
    drawH: 40,
    hp: 4,
    patrolSpeed: 76,
    chaseSpeed: 116,
    detectX: 350,
    detectY: 108,
    preferredMinX: 130,
    damage: 2,
    knockX: 230,
    knockY: -225,
    knockResist: 0.92,
    attackRange: 320,
    attackDuration: 0.45,
    fireAt: 0.2,
    attackCooldown: 1.75,
    ranged: true,
    projectileSpeed: 335,
    projectileKind: "snake_venom",
    deathDuration: 0.55,
  },
  toad: {
    sheet: "toad",
    w: 30,
    h: 26,
    drawH: 38,
    hp: 5,
    patrolSpeed: 82,
    chaseSpeed: 134,
    detectX: 300,
    detectY: 102,
    damage: 2,
    knockX: 260,
    knockY: -255,
    knockResist: 0.82,
    attackRange: 108,
    attackDuration: 0.38,
    attackHitAt: 0.17,
    attackCooldown: 1.32,
    ranged: false,
    hops: true,
    hopCooldown: 0.8,
    hopVy: -370,
    deathDuration: 0.55,
    inflictsDamp: true,
  },
  brazier_beetle: {
    sheet: "brazier_beetle",
    w: 32,
    h: 22,
    drawH: 36,
    hp: 5,
    patrolSpeed: 112,
    chaseSpeed: 196,
    detectX: 310,
    detectY: 108,
    damage: 2,
    knockX: 270,
    knockY: -250,
    knockResist: 0.85,
    attackRange: 44,
    attackDuration: 0.36,
    attackHitAt: 0.28,
    attackCooldown: 0.95,
    ranged: false,
    explodeOnAttack: true,
    explodeOnDeath: true,
    explodeRadius: 72,
    deathDuration: 0.45,
  },
  painted_ushabti: {
    sheet: "painted_ushabti",
    w: 28,
    h: 52,
    drawH: 68,
    hp: 8,
    patrolSpeed: 102,
    chaseSpeed: 272,
    detectX: 300,
    detectY: 124,
    damage: 2,
    knockX: 330,
    knockY: -270,
    knockResist: 0.68,
    attackRange: 64,
    attackDuration: 0.44,
    attackHitAt: 0.18,
    attackCooldown: 0.9,
    ranged: false,
    startsDormant: true,
    wakeDuration: 0.38,
    deathDuration: 0.55,
  },
  censer_mummy: {
    sheet: "censer_mummy",
    w: 30,
    h: 52,
    drawH: 70,
    hp: 10,
    patrolSpeed: 60,
    chaseSpeed: 118,
    detectX: 315,
    detectY: 120,
    damage: 3,
    knockX: 345,
    knockY: -290,
    knockResist: 0.6,
    attackRange: 72,
    attackDuration: 0.52,
    attackHitAt: 0.23,
    attackCooldown: 0.95,
    ranged: false,
    fieryMelee: true,
    inflictsBurn: true,
    deathDuration: 0.6,
  },
  bastet_dancer: {
    sheet: "bastet_dancer",
    w: 28,
    h: 50,
    drawH: 68,
    hp: 8,
    patrolSpeed: 120,
    chaseSpeed: 230,
    detectX: 350,
    detectY: 148,
    damage: 2,
    knockX: 305,
    knockY: -270,
    knockResist: 0.8,
    attackRange: 58,
    attackDuration: 0.38,
    attackHitAt: 0.14,
    attackCooldown: 0.82,
    ranged: false,
    pouncer: true,
    pounceRange: 340,
    pounceTelegraph: 0.36,
    pounceVx: 480,
    pounceVy: -440,
    startsPerched: true,
    deathDuration: 0.55,
  },
  enhanced_bastet_dancer: {
    sheet: "bastet_dancer",
    enhanced: true,
    w: 32,
    h: 54,
    drawH: 76,
    hp: 15,
    patrolSpeed: 140,
    chaseSpeed: 275,
    detectX: 9999,
    detectY: 9999,
    damage: 3,
    knockX: 365,
    knockY: -310,
    knockResist: 0.55,
    attackRange: 64,
    attackDuration: 0.32,
    attackHitAt: 0.11,
    attackCooldown: 0.6,
    ranged: false,
    pouncer: true,
    pounceRange: 400,
    pounceTelegraph: 0.15, // Faster than standard bastet_dancer
    pounceVx: 540,
    pounceVy: -490,
    startsPerched: true,
    infiniteChase: true,
    deathDuration: 0.55,
  },
  // Stat-scaled recurrence of the Enhanced Bastet for the Stage 5 Treasure
  // Gauntlet carryover event — hull-tech "phase-shifted" variant, faster and
  // tougher than the Stage 3/4 lurker. Only spawns in that one event.
  phase_bastet_dancer: {
    sheet: "bastet_dancer",
    enhanced: true,
    w: 32,
    h: 54,
    drawH: 76,
    hp: 22,
    patrolSpeed: 150,
    chaseSpeed: 300,
    detectX: 9999,
    detectY: 9999,
    damage: 3,
    knockX: 385,
    knockY: -330,
    knockResist: 0.5,
    attackRange: 66,
    attackDuration: 0.3,
    attackHitAt: 0.1,
    attackCooldown: 0.55,
    ranged: false,
    pouncer: true,
    pounceRange: 440,
    pounceTelegraph: 0.12,
    pounceVx: 580,
    pounceVy: -520,
    startsPerched: true,
    infiniteChase: true,
    deathDuration: 0.55,
  },
  gilded_sphinx: {
    sheet: "gilded_sphinx",
    w: 44,
    h: 56,
    drawH: 82,
    hp: 13,
    patrolSpeed: 76,
    chaseSpeed: 154,
    detectX: 390,
    detectY: 156,
    damage: 3,
    knockX: 380,
    knockY: -300,
    knockResist: 0.52,
    attackRange: 135,
    rangedMinX: 136,
    rangedMaxX: 360,
    attackDuration: 0.48,
    attackHitAt: 0.21,
    fireAt: 0.19,
    attackCooldown: 1.32,
    ranged: false,
    hybridFireBreath: true,
    projectileSpeed: 365,
    projectileKind: "solar_fire",
    deathDuration: 0.65,
  },
  elite_gilded_sphinx: {
    sheet: "gilded_sphinx",
    elite: true,
    w: 52,
    h: 66,
    drawH: 98,
    hp: 40,
    patrolSpeed: 88,
    chaseSpeed: 180,
    detectX: 440,
    detectY: 185,
    damage: 3,
    knockX: 420,
    knockY: -330,
    knockResist: 0.38,
    attackRange: 155,
    rangedMinX: 156,
    rangedMaxX: 400,
    attackDuration: 0.44,
    attackHitAt: 0.18,
    fireAt: 0.16,
    attackCooldown: 1.05,
    ranged: false,
    hybridFireBreath: true,
    projectileSpeed: 395,
    projectileKind: "solar_fire",
    deathDuration: 0.72,
  },
  // ── Level 4: The Hollowed Court ──────────────────────────────────────────
  husked_pharaoh: {
    sheet: "husked_pharaoh",
    w: 36,
    h: 58,
    drawH: 84,
    hp: 11,
    patrolSpeed: 80,
    chaseSpeed: 162,
    detectX: 340,
    detectY: 130,
    damage: 2,
    knockX: 350,
    knockY: -300,
    knockResist: 0.6,
    attackRange: 62,
    attackDuration: 0.9,
    attackHitAt: 0.26,
    attackCooldown: 0.95,
    ranged: false,
    deathDuration: 1.2,
  },
  crowned_wraith: {
    sheet: "crowned_wraith",
    w: 30,
    h: 46,
    drawH: 66,
    hp: 6,
    patrolSpeed: 90,
    chaseSpeed: 210,
    detectX: 380,
    detectY: 160,
    damage: 2,
    knockX: 300,
    knockY: -260,
    knockResist: 0.85,
    attackRange: 54,
    attackDuration: 0.34,
    attackHitAt: 0.13,
    attackCooldown: 0.8,
    ranged: false,
    pouncer: true,
    pounceRange: 360,
    pounceTelegraph: 0.3,
    pounceVx: 460,
    pounceVy: -420,
    startsPerched: true,
    deathDuration: 0.8,
  },
  crown_amalgam: {
    sheet: "crown_amalgam",
    w: 40,
    h: 40,
    drawH: 58,
    hp: 9,
    patrolSpeed: 96,
    chaseSpeed: 240,
    detectX: 330,
    detectY: 120,
    damage: 2,
    knockX: 330,
    knockY: -275,
    knockResist: 0.7,
    attackRange: 60,
    attackDuration: 0.4,
    attackHitAt: 0.16,
    attackCooldown: 0.85,
    ranged: false,
    pouncer: true,
    pounceRange: 380,
    pounceTelegraph: 0.34,
    pounceVx: 500,
    pounceVy: -460,
    startsPerched: true,
    deathDuration: 0.6,
  },
  split_mask_cantor: {
    sheet: "split_mask_cantor",
    w: 30,
    h: 52,
    drawH: 70,
    hp: 7,
    patrolSpeed: 70,
    chaseSpeed: 112,
    detectX: 360,
    detectY: 130,
    preferredMinX: 150,
    damage: 2,
    knockX: 240,
    knockY: -230,
    knockResist: 0.9,
    attackRange: 330,
    attackDuration: 0.5,
    fireAt: 0.22,
    attackCooldown: 1.6,
    ranged: true,
    projectileSpeed: 330,
    projectileKind: "arcane",
    deathDuration: 0.6,
  },
  ossuary_wheel: {
    sheet: "ossuary_wheel",
    w: 34,
    h: 34,
    drawH: 48,
    hp: 8,
    patrolSpeed: 100,
    chaseSpeed: 210,
    detectX: 320,
    detectY: 110,
    damage: 2,
    knockX: 290,
    knockY: -255,
    knockResist: 0.75,
    attackRange: 48,
    attackDuration: 0.4,
    attackHitAt: 0.18,
    attackCooldown: 0.9,
    ranged: false,
    deathDuration: 0.5,
  },
  weeping_stele: {
    sheet: "weeping_stele",
    w: 30,
    h: 56,
    drawH: 80,
    hp: 9,
    patrolSpeed: 0,
    chaseSpeed: 0,
    detectX: 380,
    detectY: 150,
    damage: 2,
    knockX: 210,
    knockY: -210,
    knockResist: 0.35,
    attackRange: 380,
    attackDuration: 0.7,
    fireAt: 0.35,
    attackCooldown: 2.2,
    ranged: true,
    projectileSpeed: 260,
    projectileKind: "arcane",
    startsDormant: true,
    wakeDuration: 0.6,
    deathDuration: 0.9,
  },
  elite_husked_pharaoh: {
    sheet: "husked_pharaoh",
    elite: true,
    w: 44,
    h: 66,
    drawH: 100,
    hp: 42,
    patrolSpeed: 90,
    chaseSpeed: 175,
    detectX: 430,
    detectY: 170,
    damage: 3,
    knockX: 410,
    knockY: -320,
    knockResist: 0.36,
    attackRange: 70,
    attackDuration: 0.85,
    attackHitAt: 0.24,
    attackCooldown: 0.9,
    ranged: false,
    deathDuration: 1.3,
  },

  // --------------------------------------------------------------
  // Level 5 — The Uncharted Hull (alien starship). Sheets packed by
  // `npm run pack-stage5`; animation names verified against the packed
  // JSON manifests (walk/idle/attack/telegraph/pounce/death/wake plus
  // per-sheet specials like hover/glide/dormant/charge).
  // --------------------------------------------------------------
  weld_skitter: {
    sheet: "weld_skitter",
    w: 34,
    h: 24,
    drawH: 36,
    hp: 6,
    patrolSpeed: 120,
    chaseSpeed: 262,
    detectX: 300,
    detectY: 92,
    damage: 1,
    knockX: 260,
    knockY: -220,
    knockResist: 0.5,
    attackRange: 44,
    attackDuration: 0.5,
    attackHitAt: 0.18,
    attackCooldown: 1.0,
    ranged: false,
    pouncer: true,
    pounceRange: 250,
    pounceTelegraph: 0.26,
    pounceVx: 430,
    pounceVy: -330,
    deathDuration: 0.7,
    animOverrides: { chase: "run", walk: "run", telegraph: "charge" },
  },
  optic_orb: {
    sheet: "optic_orb",
    flyer: true,
    flyHover: 150,
    w: 30,
    h: 30,
    drawH: 44,
    hp: 5,
    patrolSpeed: 72,
    chaseSpeed: 128,
    detectX: 430,
    detectY: 280,
    damage: 1,
    knockX: 200,
    knockY: -160,
    knockResist: 0.8,
    attackRange: 380,
    attackDuration: 0.7,
    fireAt: 0.3,
    attackCooldown: 1.9,
    ranged: true,
    preferredMinX: 150,
    projectileSpeed: 300,
    projectileKind: "ion_bolt",
    deathDuration: 0.5,
    animOverrides: { chase: "hover", walk: "hover" },
  },
  aegis_automaton: {
    sheet: "aegis_automaton",
    w: 40,
    h: 54,
    drawH: 76,
    hp: 16,
    patrolSpeed: 55,
    chaseSpeed: 106,
    detectX: 300,
    detectY: 120,
    damage: 2,
    knockX: 340,
    knockY: -280,
    knockResist: 0.85,
    attackRange: 66,
    attackDuration: 0.9,
    attackHitAt: 0.3,
    attackCooldown: 1.2,
    ranged: false,
    deathDuration: 1.0,
    animOverrides: { chase: "march", walk: "march" },
  },
  grav_mine: {
    sheet: "grav_mine",
    w: 26,
    h: 26,
    drawH: 38,
    hp: 4,
    patrolSpeed: 0,
    chaseSpeed: 0,
    detectX: 112,
    detectY: 92,
    damage: 2,
    knockX: 120,
    knockY: -140,
    knockResist: 0.9,
    attackRange: 54,
    attackDuration: 0.4,
    attackHitAt: 0.15,
    attackCooldown: 99,
    ranged: false,
    explodeOnAttack: true,
    explodeOnDeath: true,
    explodeRadius: 86,
    startsDormant: true,
    wakeDuration: 0.5,
    deathDuration: 0.35,
    animOverrides: { chase: "walk", idle: "dormant" },
  },
  rail_cutter: {
    sheet: "rail_cutter",
    flyer: true,
    flyDive: true,
    w: 36,
    h: 26,
    drawH: 40,
    hp: 7,
    patrolSpeed: 92,
    chaseSpeed: 235,
    detectX: 350,
    detectY: 240,
    damage: 2,
    knockX: 300,
    knockY: -250,
    knockResist: 0.6,
    attackRange: 56,
    attackDuration: 0.55,
    attackHitAt: 0.2,
    attackCooldown: 1.4,
    ranged: false,
    deathDuration: 0.6,
    animOverrides: { chase: "glide", walk: "glide" },
  },
  blink_sentinel: {
    sheet: "blink_sentinel",
    w: 32,
    h: 50,
    drawH: 72,
    hp: 8,
    patrolSpeed: 82,
    chaseSpeed: 205,
    detectX: 410,
    detectY: 150,
    damage: 2,
    knockX: 290,
    knockY: -245,
    knockResist: 0.75,
    attackRange: 56,
    attackDuration: 0.45,
    attackHitAt: 0.16,
    attackCooldown: 0.9,
    ranged: false,
    // Phase-blink duelist: teleports toward the player across a wide margin
    // whenever the cooldown is up and it's fighting at range — it should
    // close distance by blinking, not walking. Cooldown is short enough that
    // a chase from the detect edge always blinks at least once before melee.
    blinkCooldown: 1.15,
    blinkMinX: 150,
    blinkMaxX: 620,
    blinkOffset: 100,
    deathDuration: 0.7,
    animOverrides: { chase: "phase", walk: "phase" },
  },
  pulse_pylon: {
    sheet: "pulse_pylon",
    w: 34,
    h: 50,
    drawH: 72,
    hp: 10,
    patrolSpeed: 0,
    chaseSpeed: 0,
    detectX: 430,
    detectY: 210,
    damage: 1,
    knockX: 90,
    knockY: -80,
    knockResist: 0.95,
    attackRange: 400,
    attackDuration: 0.9,
    fireAt: 0.45,
    attackCooldown: 2.1,
    ranged: true,
    preferredMinX: 140,
    projectileSpeed: 340,
    projectileKind: "ion_bolt",
    startsDormant: true,
    wakeDuration: 0.6,
    deathDuration: 0.8,
    animOverrides: {
      chase: "charge",
      walk: "charge",
      attack: "slam",
      fire_breath: "slam",
    },
  },
  // Buffed Aegis Automaton — the Locked Tomb guardian of the Uncharted Hull
  // (replaces the planned Helm Warden boss-candidate slot).
  elite_aegis_automaton: {
    sheet: "aegis_automaton",
    elite: true,
    w: 46,
    h: 62,
    drawH: 92,
    hp: 46,
    patrolSpeed: 70,
    chaseSpeed: 142,
    detectX: 430,
    detectY: 160,
    damage: 3,
    knockX: 420,
    knockY: -330,
    knockResist: 0.5,
    attackRange: 76,
    attackDuration: 1.0,
    attackHitAt: 0.32,
    attackCooldown: 1.1,
    ranged: false,
    deathDuration: 1.3,
    animOverrides: { chase: "march", walk: "march" },
  },
  // Gate-Arbiter — Stage 5 boss (packed, not yet wired into a boss fight).
  gate_arbiter: {
    sheet: "gate_arbiter",
    w: 54,
    h: 72,
    drawH: 108,
    hp: 60,
    patrolSpeed: 80,
    chaseSpeed: 172,
    detectX: 520,
    detectY: 200,
    damage: 3,
    knockX: 460,
    knockY: -360,
    knockResist: 0.7,
    attackRange: 92,
    attackDuration: 1.0,
    attackHitAt: 0.35,
    attackCooldown: 1.2,
    ranged: false,
    deathDuration: 1.6,
    animOverrides: { chase: "punish", walk: "walk" },
  },
};

let _nextScarabId = 1;

export class Scarab {
  constructor(x, y, roomId = null, kind = "scarab") {
    this.id = _nextScarabId++;
    this.kind = kind;
    const def = ENEMY_DEFS[kind] || ENEMY_DEFS.scarab;
    this.def = def;
    this.isElite = Boolean(def.elite);
    this.isEnhanced = Boolean(def.enhanced);
    this.sheet = def.sheet;
    this.x = x;
    this.y = y; // center-bottom
    this.w = def.w;
    this.h = def.h;
    this.drawH = def.drawH;
    this.facing = Math.random() < 0.5 ? 1 : -1;
    this.vx = def.startsDormant || def.startsPerched ? 0 : this.facing * def.patrolSpeed;
    this.vy = 0;

    this.hp = def.hp;
    this.maxHp = def.hp;
    this.damage = def.damage;
    this.knockResist = def.knockResist;
    this.roomId = roomId;
    this.plinthRoomId = null;

    this.onGround = false;
    this.stunTimer = 0;
    this.hurtFlash = 0;
    this.fallStartY = y;
    this.animTimer = Math.random() * 10;
    this.animState = def.startsPerched ? "perch" : def.startsDormant ? "idle" : "walk";
    this.animTime = Math.random() * 2;
    this.chasing = false;
    this.attackAnimTimer = 0;
    this.attackCooldownTimer = 0;
    this.attackTriggered = false;
    this.dying = false;
    this.deathTimer = 0;
    this.dead = false;
    this.bowlingTimer = 0;
    this.burnCooldown = 0;
    this._shrapnelCooldown = 0;
    this.hopTimer = 0.4 + Math.random() * 0.6;
    this.dormant = Boolean(def.startsDormant);
    this.wakingTimer = 0;
    this.perched = Boolean(def.startsPerched);
    this._wallSnapped = false;
    this.pounceTelegraphTimer = 0;
    this.pounceActive = false;
    this.fireBreathMode = false;
    this._deathExploded = false;
    // Relic status state (see systems/StatusEffects.js and systems/RelicHooks.js)
    this.statuses = null;
    this.slowTimer = 0;
    this.slowPct = 0;
    // Batch-2: Gravity-Silt Flare — silt-locked enemies cannot leap.
    this.siltLockTimer = 0;
    this.yankAmpTimer = 0;
    // Batch-2: tethered flag — refreshed by the Game-scene tether loop (see
    // Game.js), read by Tether-Vault Stock / Silt-Plug Barrel CC synergy.
    this.tetheredTimer = 0;
    this.steamIcd = 0;
    this.lastHitSource = null;

    // Stage 5 flyer state: patrol altitude & Rail-Cutter dive flag
    this.homeY = y;
    this._diving = false;
    this._blinkTimer = def.blinkCooldown || 0;
  }

  /** Apply a movement slow (strongest active slow wins). */
  applySlow(pct, duration) {
    if (!this.alive) return;
    this.slowPct = Math.max(this.slowTimer > 0 ? this.slowPct : 0, pct);
    this.slowTimer = Math.max(this.slowTimer || 0, duration);
  }

  /** Batch-2: Gravity-Silt Flare — heavy silt keeps this enemy grounded. */
  lockLeap(duration) {
    if (!this.alive) return;
    this.siltLockTimer = Math.max(this.siltLockTimer || 0, duration);
  }

  /**
   * Damage-over-time tick: bypasses knockback and hit reactions, still kills.
   * Returns true when this tick killed the enemy.
   */
  takeDotDamage(amount) {
    if (!this.alive || !(amount > 0)) return false;
    if (this.dormant) {
      this.dormant = false;
      this.wakingTimer = this.def.wakeDuration || 0.4;
      this.animState = "wake";
      this.animTime = 0;
    }
    this.hp -= amount;
    this.hurtFlash = Math.max(this.hurtFlash || 0, 0.1);
    if (this.hp <= 0) {
      this.hp = 0;
      this._beginDeath();
      return true;
    }
    return false;
  }

  wakeFromPerch(telegraphDuration = 0.08) {
    if (!this.perched) return;
    this.perched = false;
    this.chasing = true;
    this.onGround = false;
    this.vy = -120;
    this.pounceTelegraphTimer = telegraphDuration;
    this.animState = "telegraph";
    this.animTime = 0;
  }

  // Regular Bastet dancers stick to the nearest wall face at body height
  // instead of walking the floor. Snapped once, then held until triggered.
  _snapPerchedToWall(tileMap) {
    if (this._wallSnapped) return;
    this._wallSnapped = true;
    const tyMid = Math.floor((this.y - this.h * 0.5) / TILE);
    const cxTile = Math.floor(this.x / TILE);
    for (let dist = 1; dist <= 24; dist++) {
      if (tileMap.isSolid(cxTile - dist, tyMid)) {
        this.x = (cxTile - dist + 1) * TILE + this.w * 0.5 + 1;
        this.facing = 1;
        return;
      }
      if (tileMap.isSolid(cxTile + dist, tyMid)) {
        this.x = (cxTile + dist) * TILE - this.w * 0.5 - 1;
        this.facing = -1;
        return;
      }
    }
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  get alive() {
    return !this.dead && !this.dying;
  }

  stun(duration) {
    if (!this.alive) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.vx *= 0.2;
  }

  _beginDeath() {
    if (this.def.deathDuration > 0) {
      this.dying = true;
      this.deathTimer = this.def.deathDuration;
      this.animState = "death";
      this.animTime = 0;
      this.vx *= 0.25;
      this.stunTimer = 0;
      this.attackAnimTimer = 0;
    } else {
      this.dead = true;
    }
  }

  takeDamage(amount, knockX, knockY) {
    if (!this.alive) return false;
    if (this.perched && !this.def.enhanced) {
      // Shooting a wall-perched Bastet dancer triggers its leap, then the hit lands.
      this.wakeFromPerch(this.def.pounceTelegraph ?? 0.36);
    } else if (this.perched) {
      return false;
    }
    if (this.dormant) {
      this.dormant = false;
      this.wakingTimer = this.def.wakeDuration || 0.4;
      this.animState = "wake";
      this.animTime = 0;
    }
    this.hp -= amount;
    this.hurtFlash = 0.16;
    this.vx = knockX * this.knockResist;
    this.vy = knockY * this.knockResist;
    this.onGround = false;
    if (this.hp <= 0) {
      this._beginDeath();
      return true;
    }
    return false;
  }

  _hasSurfaceAhead(tileMap, dir) {
    const aheadX = this.x + dir * (this.w * 0.5 + 6);
    const footTy = Math.floor((this.y + 4) / TILE);
    const aheadTx = Math.floor(aheadX / TILE);
    return (
      tileMap.isSolid(aheadTx, footTy) || tileMap.isPlatform(aheadTx, footTy)
    );
  }

  update(dt, tileMap, player, onFallDamage, onEnemyEvent, decoy = null) {
    if (this.dead) return;
    this.animTimer += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.bowlingTimer > 0) this.bowlingTimer = Math.max(0, this.bowlingTimer - dt);
    if (this.burnCooldown > 0) this.burnCooldown = Math.max(0, this.burnCooldown - dt);
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer <= 0) this.slowPct = 0;
    }
    if (this.yankAmpTimer > 0) this.yankAmpTimer = Math.max(0, this.yankAmpTimer - dt);
    if (this.tetheredTimer > 0) this.tetheredTimer = Math.max(0, this.tetheredTimer - dt);
    if (this.siltLockTimer > 0) this.siltLockTimer = Math.max(0, this.siltLockTimer - dt);
    if (this.steamIcd > 0) this.steamIcd = Math.max(0, this.steamIcd - dt);
    if (this._shrapnelCooldown > 0) {
      this._shrapnelCooldown = Math.max(0, this._shrapnelCooldown - dt);
    }

    if (this.dying) {
      if (this.def.explodeOnDeath && !this._deathExploded) {
        this._deathExploded = true;
        onEnemyEvent?.({
          type: "explode",
          x: this.cx,
          y: this.cy,
          radius: this.def.explodeRadius || 68,
          damage: this.def.damage || 1,
          enemy: this,
        });
      }
      this.deathTimer -= dt;
      this.animTime += dt;
      this.vx *= Math.max(0, 1 - dt * 8);
      this.vy = Math.min(760, this.vy + 1300 * dt);
      this.x += this.vx * dt;
      const prevY = this.y;
      this.y += this.vy * dt;
      const halfW = this.w * 0.5;
      const txLeft = Math.floor((this.x - halfW + 2) / TILE);
      const txRight = Math.floor((this.x + halfW - 2) / TILE);
      if (this.vy >= 0) {
        const ty = Math.floor(this.y / TILE);
        for (let tx = txLeft; tx <= txRight; tx++) {
          if (
            tileMap.isSolid(tx, ty) ||
            (tileMap.isPlatform(tx, ty) && prevY <= ty * TILE + 7)
          ) {
            this.y = ty * TILE;
            this.vy = 0;
            this.onGround = true;
            break;
          }
        }
      }
      if (this.deathTimer <= 0) {
        this.dead = true;
      }
      return;
    }

    const def = this.def;
    if (this.perched) {
      this.vx = 0;
      this.vy = 0;
      // Regular dancers cling to a wall face; the enhanced one stays on its
      // rafters until its Cursed-relic trigger (wakeFromPerch).
      if (!def.enhanced) {
        this._snapPerchedToWall(tileMap);
        if (
          player &&
          Math.abs(player.x - this.x) < def.detectX &&
          Math.abs(player.y - this.y) < def.detectY
        ) {
          this.wakeFromPerch(def.pounceTelegraph ?? 0.36);
          return;
        }
      }
      if (player) {
        this.facing = player.x >= this.x ? 1 : -1;
      }
      this.animState = "perch";
      this.animTime += dt;
      return;
    }

    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt);
    }
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    }

    if (this.dormant) {
      this.vx = 0;
      const dx = player.x - this.x;
      const dy = Math.abs(player.y - this.y);
      if (Math.abs(dx) < def.detectX && dy < def.detectY) {
        this.dormant = false;
        this.facing = dx >= 0 ? 1 : -1;
        this.wakingTimer = def.wakeDuration || 0.45;
        this.animState = "wake";
        this.animTime = 0;
      } else {
        this.animState = "idle";
        this.animTime += dt;
        // Still apply gravity to stay grounded
        this.vy = Math.min(760, this.vy + 1300 * dt);
        const ty = Math.floor((this.y + this.vy * dt) / TILE);
        const tx = Math.floor(this.x / TILE);
        if (tileMap.isSolid(tx, ty) || tileMap.isPlatform(tx, ty)) {
          this.y = ty * TILE;
          this.vy = 0;
          this.onGround = true;
        } else {
          this.y += this.vy * dt;
        }
        return;
      }
    }

    if (this.wakingTimer > 0) {
      this.wakingTimer = Math.max(0, this.wakingTimer - dt);
      this.vx = 0;
      this.animState = "wake";
      this.animTime += dt;
      return;
    }

    if (this.pounceTelegraphTimer > 0) {
      this.pounceTelegraphTimer = Math.max(0, this.pounceTelegraphTimer - dt);
      this.vx *= Math.max(0, 1 - dt * 10);
      this.facing = player.x >= this.x ? 1 : -1;
      if (this.pounceTelegraphTimer <= 0) {
        // Batch-2: Gravity-Silt Flare — silt-locked enemies fizzle their leap.
        if ((this.siltLockTimer || 0) > 0) {
          this.animState = "idle";
          this.animTime = 0;
          this.attackCooldownTimer = Math.max(this.attackCooldownTimer || 0, 0.5);
        } else {
        this.pounceActive = true;
        // Aim the leap at the player: reach higher floors when the player is
        // above instead of using a fixed flat arc that stalls under platforms.
        const dxTo = player.x - this.x;
        const dyUp = this.y - player.y;
        if (dxTo > 8) this.facing = 1;
        else if (dxTo < -8) this.facing = -1;
        this.vx =
          Math.abs(dxTo) <= 8
            ? this.facing * 140
            : Math.sign(dxTo) *
              Math.min(
                560,
                Math.max((def.pounceVx || 320) * 0.55, Math.abs(dxTo) * 2.4),
              );
        this.vy =
          dyUp > 24
            ? -Math.min(
                700,
                Math.max(Math.abs(def.pounceVy || -310), Math.sqrt(2 * 1300 * dyUp) + 90),
              )
            : def.pounceVy || -310;
        this.onGround = false;
        this.attackCooldownTimer = def.attackCooldown;
        this.animState = "pounce";
        this.animTime = 0;
        }
      } else {
        this.animState = "telegraph";
        this.animTime += dt;
      }
    } else if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.attackAnimTimer = 0;
      this.attackTriggered = false;
      this.pounceActive = false;
      this.chasing = false;
      this.vx *= Math.max(0, 1 - dt * 8);
    } else if (this.attackAnimTimer > 0) {
      const elapsed = def.attackDuration - this.attackAnimTimer;
      const target =
        decoy &&
        decoy.life > 0 &&
        Math.abs(decoy.x - this.x) < def.detectX * 1.15 &&
        Math.abs(decoy.y - this.y) < def.detectY
          ? decoy
          : player;

      if (!this.attackTriggered) {
        if ((def.ranged || this.fireBreathMode) && elapsed >= def.fireAt) {
          this.attackTriggered = true;
          const sx = this.x + this.facing * (this.kind.includes("sphinx") ? 28 : 14);
          const sy = this.y - (this.kind.includes("sphinx") ? 40 : 22);
          const dx = target.cx - sx;
          const dy = target.cy - sy;
          const rawAngle = Math.atan2(dy, dx);
          const baseAngle = this.facing >= 0 ? 0 : Math.PI;
          let rel = rawAngle - baseAngle;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          // Flyers (Optic Orb) hover above their target, so they need a much
          // wider aim cone than ground shooters.
          const aimClamp = def.flyer ? 1.25 : 0.42;
          rel = Math.max(-aimClamp, Math.min(aimClamp, rel));
          const aim = baseAngle + rel;
          onEnemyEvent?.({
            type: "spit",
            x: sx,
            y: sy,
            vx: Math.cos(aim) * def.projectileSpeed,
            vy: Math.sin(aim) * def.projectileSpeed,
            projectileKind: def.projectileKind || "venom",
            enemy: this,
          });
        } else if (!def.ranged && !this.fireBreathMode && def.attackRange > 0 && elapsed >= def.attackHitAt) {
          this.attackTriggered = true;
          if (def.explodeOnAttack) {
            this._deathExploded = true;
            this.hp = 0;
            this._beginDeath();
            onEnemyEvent?.({
              type: "explode",
              x: this.cx,
              y: this.cy,
              radius: def.explodeRadius || 68,
              damage: def.damage || 1,
              enemy: this,
            });
          } else {
            if (
              this.kind === "anubis" ||
              this.kind === "croc" ||
              this.kind === "spearcroc" ||
              this.kind === "elite_spearcroc" ||
              this.kind === "painted_ushabti" ||
              this.kind === "gilded_sphinx" ||
              this.kind === "elite_gilded_sphinx"
            ) {
              this.vx = this.facing * def.chaseSpeed * 0.72;
            }
            onEnemyEvent?.({ type: "melee_strike", enemy: this });
          }
        }
      }
      this.vx *= Math.max(0, 1 - dt * 7);
    } else if (this.pounceActive) {
      // Mid-air pounce lunge checks for slash strike near player
      const absDx = Math.abs(player.x - this.x);
      const absDy = Math.abs(player.y - this.y);
      if (absDx <= (def.attackRange || 60) && absDy < 54) {
        this.pounceActive = false;
        this.attackAnimTimer = def.attackDuration;
        this.attackTriggered = false;
        this.fireBreathMode = false;
        this.animState = "attack";
        this.animTime = 0;
      } else if (this.onGround && Math.abs(this.vy) < 1) {
        this.pounceActive = false;
      }
    } else if (def.flyer) {
      // Stage 5 aerial units (Optic Orb sniper, Rail-Cutter ceiling
      // sweeper). No gravity — hover vy is driven here instead.
      const target =
        decoy &&
        decoy.life > 0 &&
        Math.abs(decoy.x - this.x) < def.detectX * 1.15 &&
        Math.abs(decoy.y - this.y) < def.detectY
          ? decoy
          : player;
      const dx = target.x - this.x;
      const absDx = Math.abs(dx);
      const dy = Math.abs(target.y - this.y);
      const chasing =
        Boolean(def.infiniteChase) || (absDx < def.detectX && dy < def.detectY);
      this.chasing = chasing;
      this.onGround = false;

      if (chasing && def.ranged) {
        // Optic Orb: hold an altitude band above the player, keep firing
        // distance, back off when crowded.
        if (absDx > 8) this.facing = dx >= 0 ? 1 : -1;
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.animState = "attack";
          this.animTime = 0;
        } else {
          if (absDx < (def.preferredMinX || 0)) {
            this.vx = -this.facing * def.patrolSpeed * 0.85;
          } else if (absDx > def.attackRange * 0.85) {
            this.vx = this.facing * def.chaseSpeed;
          } else {
            this.vx = 0;
          }
        }
        const hoverY = target.y - (def.flyHover || 130) - this.h * 0.5;
        this.vy = Math.max(-180, Math.min(180, (hoverY - this.y) * 2.4));
      } else if (chasing && def.flyDive) {
        // Rail-Cutter: ride its patrol altitude, then dive-slash the player
        // and climb back home.
        const homeFeetY = this.homeY;
        if (this._diving) {
          if (absDx > 8) this.facing = dx >= 0 ? 1 : -1;
          this.vx = this.facing * def.chaseSpeed;
          const wantY = target.y - 4;
          this.vy = Math.max(-300, Math.min(330, (wantY - this.y) * 3.4));
          if (
            this.attackCooldownTimer <= 0 &&
            absDx <= def.attackRange &&
            Math.abs(target.y - this.y) < 74
          ) {
            this._diving = false;
            this.attackAnimTimer = def.attackDuration;
            this.attackCooldownTimer = def.attackCooldown;
            this.attackTriggered = false;
            this.animState = "attack";
            this.animTime = 0;
            this.vy = -160;
          }
        } else {
          this.vy = Math.max(
            -180,
            Math.min(180, (homeFeetY - this.y) * 2.4 + Math.sin(this.animTimer * 2.4) * 18),
          );
          if (chasing && absDx < def.detectX * 0.85 && absDx > 8) {
            this.facing = dx >= 0 ? 1 : -1;
          }
          this.vx = this.facing * (chasing ? def.chaseSpeed * 0.55 : def.patrolSpeed);
          if (
            chasing &&
            this.attackCooldownTimer <= 0 &&
            absDx <= def.attackRange * 2.6 &&
            Math.abs(this.y - homeFeetY) < 30
          ) {
            this._diving = true;
          }
        }
      } else {
        // Generic patrol hover: drift along the spawn altitude with a bob.
        // (Wall hits are handled by the shared horizontal-collision bounce.)
        this.vx = this.facing * def.patrolSpeed;
        this.vy = Math.sin(this.animTimer * 2.2) * 26;
      }
    } else if (this.onGround) {
      const target =
        decoy &&
        decoy.life > 0 &&
        Math.abs(decoy.x - this.x) < def.detectX * 1.15 &&
        Math.abs(decoy.y - this.y) < def.detectY
          ? decoy
          : player;
      const dx = target.x - this.x;
      const dy = Math.abs(target.y - this.y);
      const absDx = Math.abs(dx);
      const chasing = Boolean(def.infiniteChase) || (absDx < def.detectX && dy < def.detectY);
      this.chasing = chasing;

      // Blink-Sentinel phase-blink: periodically teleport to the far side
      // of the player (skipped when either landing spot is inside rock).
      if (def.blinkCooldown && chasing && this.attackAnimTimer <= 0) {
        this._blinkTimer -= dt;
        if (
          this._blinkTimer <= 0 &&
          absDx >= (def.blinkMinX || 96) &&
          absDx <= (def.blinkMaxX || 470) &&
          dy < 150
        ) {
          this._blinkTimer = def.blinkCooldown;
          const off = def.blinkOffset || 88;
          const firstSide = dx >= 0 ? -1 : 1;
          for (const side of [firstSide, -firstSide]) {
            const bx = target.x + side * off;
            const btx = Math.floor(bx / TILE);
            const btyFeet = Math.floor(target.y / TILE);
            const btyHead = Math.floor((target.y - this.h + 4) / TILE);
            let blocked = false;
            for (let ty = btyHead; ty <= btyFeet; ty++) {
              if (tileMap.isSolid(btx, ty)) {
                blocked = true;
                break;
              }
            }
            if (!blocked) {
              onEnemyEvent?.({ type: "blink", x: this.x, y: this.y, enemy: this });
              this.x = bx;
              this.y = target.y;
              this.vx = 0;
              this.vy = 0;
              this.onGround = false;
              this.facing = target.x >= this.x ? 1 : -1;
              break;
            }
          }
        }
      }

      if (chasing && def.hybridFireBreath) {
        if (absDx > 8) this.facing = dx >= 0 ? 1 : -1;
        if (
          this.attackCooldownTimer <= 0 &&
          absDx >= (def.rangedMinX || 136) &&
          absDx <= (def.rangedMaxX || 340) &&
          dy < 150
        ) {
          this.fireBreathMode = true;
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "fire_breath";
          this.animTime = 0;
        } else if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.fireBreathMode = false;
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = this.facing * def.chaseSpeed * 0.45;
          this.vy = -210;
          this.onGround = false;
          this.animState = "attack";
          this.animTime = 0;
        } else {
          this.vx = this.facing * def.chaseSpeed;
        }
      } else if (chasing && def.pouncer) {
        if (absDx > 8) this.facing = dx >= 0 ? 1 : -1;
        const playerAbove = target.y < this.y - 48;
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange && !playerAbove) {
          this.fireBreathMode = false;
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "attack";
          this.animTime = 0;
        } else if (
          this.attackCooldownTimer <= 0 &&
          absDx <= (def.pounceRange || 190) &&
          (playerAbove || dy < 120 || def.infiniteChase)
        ) {
          this.pounceTelegraphTimer = def.pounceTelegraph ?? 0.42;
          this.vx = 0;
          this.animState = "telegraph";
          this.animTime = 0;
        } else if (playerAbove) {
          // Follow the player up a floor: hop toward them so a one-floor
          // jump-up no longer breaks the chase.
          this.vx = this.facing * def.chaseSpeed * 0.9;
          this.vy = -460;
          this.onGround = false;
        } else {
          this.vx = this.facing * def.chaseSpeed;
        }
      } else if (chasing && def.ranged) {
        if (absDx > 8) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.fireBreathMode = false;
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "attack";
          this.animTime = 0;
        } else if (absDx < (def.preferredMinX || 0)) {
          const backDir = -this.facing;
          this.vx = this._hasSurfaceAhead(tileMap, backDir)
            ? backDir * def.patrolSpeed * 0.75
            : 0;
        } else if (absDx > def.attackRange * 0.8) {
          this.vx = this.facing * def.chaseSpeed;
        } else {
          this.vx = 0;
        }
      } else if (chasing && def.attackRange > 0) {
        if (absDx > 8) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        if (this.attackCooldownTimer <= 0 && absDx <= def.attackRange) {
          this.fireBreathMode = false;
          this.attackAnimTimer = def.attackDuration;
          this.attackCooldownTimer = def.attackCooldown;
          this.attackTriggered = false;
          this.vx = 0;
          this.animState = "attack";
          this.animTime = 0;
        } else {
          this.vx = this.facing * def.chaseSpeed;
        }
      } else {
        const speed = chasing ? def.chaseSpeed : def.patrolSpeed;
        if (chasing && absDx > 10) {
          this.facing = dx >= 0 ? 1 : -1;
        }
        this.vx = this.facing * speed;

        // Turn around before walking off ledges when patrolling (unless knocked off)
        if (!chasing && !this._hasSurfaceAhead(tileMap, this.facing)) {
          this.facing *= -1;
          this.vx = this.facing * speed;
        }
      }

      if (def.hops && this.onGround && Math.abs(this.vx) > 20 && this.attackAnimTimer <= 0) {
        this.hopTimer -= dt;
        if (this.hopTimer <= 0 && (chasing || this._hasSurfaceAhead(tileMap, this.facing))) {
          this.hopTimer = def.hopCooldown || 0.9;
          this.vy = def.hopVy || -360;
          this.onGround = false;
        }
      }
    }

    // Gravity (flyers hover — their vy is driven by the flyer branch)
    if (!def.flyer) {
      this.vy = Math.min(760, this.vy + 1300 * dt);
    }

    // Horizontal collision (slowed enemies cover less ground per frame)
    const halfW = this.w * 0.5;
    const slowMoveMult = this.slowTimer > 0 ? Math.max(0.2, 1 - this.slowPct) : 1;
    this.x += this.vx * dt * slowMoveMult;
    const tyTop = Math.floor((this.y - this.h + 2) / TILE);
    const tyBot = Math.floor((this.y - 2) / TILE);

    if (this.vx > 0) {
      const tx = Math.floor((this.x + halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          if (Math.abs(this.vx) > 180) {
            onEnemyEvent?.({ type: "wall_slam", enemy: this });
          }
          this.x = tx * TILE - halfW - 0.01;
          this.facing = -1;
          this.vx = this.stunTimer > 0 ? 0 : -Math.abs(this.vx);
          break;
        }
      }
    } else if (this.vx < 0) {
      const tx = Math.floor((this.x - halfW) / TILE);
      for (let ty = tyTop; ty <= tyBot; ty++) {
        if (tileMap.isSolid(tx, ty)) {
          if (Math.abs(this.vx) > 180) {
            onEnemyEvent?.({ type: "wall_slam", enemy: this });
          }
          this.x = (tx + 1) * TILE + halfW + 0.01;
          this.facing = 1;
          this.vx = this.stunTimer > 0 ? 0 : Math.abs(this.vx);
          break;
        }
      }
    }

    // Vertical collision & fall damage tracking
    const wasOnGround = this.onGround;
    const prevY = this.y;
    this.y += this.vy * dt;
    this.onGround = false;

    const txLeft = Math.floor((this.x - halfW + 2) / TILE);
    const txRight = Math.floor((this.x + halfW - 2) / TILE);

    if (this.vy >= 0 && !def.flyer) {
      const ty = Math.floor(this.y / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        const hitSolid = tileMap.isSolid(tx, ty);
        const hitPlatform =
          tileMap.isPlatform(tx, ty) && prevY <= ty * TILE + 7;
        if (hitSolid || hitPlatform) {
          this.y = ty * TILE;
          this.vy = 0;
          this.onGround = true;

          if (!wasOnGround) {
            const fallDist = this.y - this.fallStartY;
            if (fallDist > TILE * 4.5) {
              const dmg = fallDist > TILE * 8 ? 2 : 1;
              this.hp -= dmg;
              this.hurtFlash = 0.2;
              if (this.hp <= 0) {
                this._beginDeath();
              }
              onFallDamage?.(this, dmg);
            }
          }
          break;
        }
      }
    } else {
      const ty = Math.floor((this.y - this.h + 0.5) / TILE);
      for (let tx = txLeft; tx <= txRight; tx++) {
        if (tileMap.isSolid(tx, ty)) {
          this.y = (ty + 1) * TILE + this.h;
          this.vy = 0;
          break;
        }
      }
    }

    if (this.onGround) {
      this.fallStartY = this.y;
    } else if (wasOnGround) {
      this.fallStartY = prevY;
    }

    // Safety bounds check
    if (this.y > tileMap.height * TILE + 120) {
      this.dead = true;
    }

    const rawAnimState =
      this.stunTimer > 0
        ? "stun"
        : this.pounceTelegraphTimer > 0
          ? "telegraph"
          : this.pounceActive
            ? "pounce"
            : this.attackAnimTimer > 0
              ? this.fireBreathMode
                ? "fire_breath"
                : "attack"
              : Math.abs(this.vx) < 8 && (this.kind === "anubis" || this.kind === "mummy" || this.kind === "gilded_sphinx" || this.kind === "elite_gilded_sphinx")
                ? "idle"
                : this.chasing
                  ? "chase"
                  : "walk";
    // Stage 5 sheets use bespoke clip names (run/hover/glide/march/phase…)
    const nextAnimState = rawAnimState
      ? def.animOverrides?.[rawAnimState] || rawAnimState
      : rawAnimState;
    if (nextAnimState !== this.animState) {
      this.animState = nextAnimState;
      this.animTime = 0;
    } else {
      this.animTime += dt;
    }
  }
}

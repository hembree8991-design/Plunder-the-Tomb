# Plunder the Tomb — Session Handoff

## 1. Current Status & Live Links
- **GitHub Repository:** `https://github.com/hembree8991-design/Plunder-the-Tomb` (`main` branch, **public**)
- **Live Public Webpage (GitHub Pages):** `https://hembree8991-design.github.io/Plunder-the-Tomb/` (verified HTTP `200`, auto-deploys on push to `main`)
- **Local Dev URL:** `http://localhost:5173/` (`npm run dev` via Vite)
- **Tech Stack:** Pure **HTML5 Canvas 2D + CSS + modular ES JavaScript**, bundled with **Vite `^8.4.4`** and **`sharp`** (`devDependency` for offline sprite/prop packing). *(Note: An initial Phaser 3 / TypeScript starter was replaced by pure Canvas 2D + JS to match the MVP spec.)*

## 2. User Preferences & Rules to Respect
- **Plain-English Explanations:** The user is new to vibe coding — keep technical explanations clear, friendly, and jargon-light.
- **Keep Raw Folders Local & Ignored:** `input/`, `sliced vireo output/` (439 master files, ~259 MB), and `remove_green.py` are **local-only** and intentionally ignored in `.gitignore` and Vite's file watcher. Never copy raw `1280×720` PNGs or raw `.jpeg`s directly into `public/assets/`.
- **Smooth Animations Matter:** Preserve consecutive frames inside each animation clip when packing/updating sprite sheets so animations stay fluid.
- **Always Code Dual Controls (Keyboard/Mouse + Controller):** Every new or updated gameplay mechanic must work identically on both keyboard/mouse and controller, firing and swinging in the player's facing direction with automatic target-lock onto the nearest visible enemy in front.
- **Always Update Handoff & Push to Main:** After finishing any requested change, always update `HANDOFF.md` with the latest state and commit + push to `origin/main` so the live GitHub Pages site stays current.

## 3. Commands & Scripts
- `npm run dev` — Start Vite local dev server (`http://localhost:5173/`)
- `npm run build` — Build production bundle into `dist/` (~2.5 MB total)
- `npm run preview` — Preview `dist/` locally
- `npm run pack-assets` — Run `scripts/pack-assets.mjs` to re-crop, pack, and compress sprites/textures/props from `sliced vireo output/` into `public/assets/`

## 4. Architecture Map
- `src/data/` — Structured JSON tables: `relics.json`, `gear.json`, `strata.json`
- `src/world/` — `Constants.js` (tiles, room types, Section 2 palette), `TileMap.js` (tile grid, solidity + raycast), `SurfaceWorld.js` (3760px hub layout with 8-bay Compound, Pyramid entrance, Cairo Market & `npcAnchors`), `RoomLines.js` (modular ASCII speedrun-line library: 18 Stratum 1 non-rectangular lines + 3 sculpted fight arenas + vaulted entry/extraction, mirrorable, tagged by movement mechanic & stratum), `TombGenerator.js` (7-tier downward speedrun-line assembler + decorative tomb props)
- `src/systems/` — Decoupled `Input.js` (keyboard/mouse + standard Gamepad API support), `Economy.js`, `Inventory.js`, `PlayerStats.js`, `DiveTimer.js`
- `src/entities/` — `Player.js`, `Scarab.js`, `CurseStalker.js`, `Flare.js`, `GrappleHook.js`, `LootPickup.js`, `Particles.js`
- `src/render/` — `Camera.js`, `SpriteAtlas.js`, `RelicIcons.js`, `WorldRenderer.js`, `EntityRenderer.js`
- `src/ui/` — `HUD.js` (vitals, Gold, shotgun shell pips & tool counts, Surface compass, toasts — bottom satchel bag hidden), `Modals.js` (Unknown Chest, 3D-flip Identifier Booster Pack, Purchasable Relic Display Pedestals, Town Market, Extraction Summary, Expedition Lost, Field Manual)
- `src/scenes/Game.js` — Main loop, state transitions, Fight/Puzzle/Timer orchestration
- `src/audio/SoundFX.js` — Procedural Web Audio SFX synthesizer
- `scripts/pack-assets.mjs` — `sharp`-based sprite sheet & prop cutter
- `.github/workflows/deploy.yml` — GitHub Pages `build` → `deploy` workflow

## 5. Implemented MVP Scope
- **Single Currency:** Gold only (starts at `60g`).
- **Surface Hub (Daytime, Continuous 2D Side-Scroll):**
  - **Layered Desert Floor:** Top walkable strip uses the wavy `sand.webp` texture, backed beneath by dark, high-contrast, dense non-wavy mineral sand strata. Rolling midground sand dunes are raised behind the hub structures so background sand fills cleanly behind the bottom of `pyramid.webp`.
  - **Clean Sign-Free Skyline:** Static surface signposts and structure/stall name badges were removed in favor of `[E]`/`[Y]` proximity hover prompts, while live status/count indicators (cleaning progress bar, dirty/pack counts, `+N MORE`, milestone-locked shutter) remain.
  - **Center (`x = 2250`):** Pyramid Tomb Entrance (`pyramid.webp`, `[E]`/`[Y]` to dive into Stratum 1), flanked by the **Pyramid Expedition Guide NPC** (`x = 2395`, stays outside on the surface). When a new Compound wing milestone is unlocked, the Guide offers to chart the next delve bracket (`Strata 2–5`) for Gold and displays planned biomes, enemies, and universal tile mechanics for each depth.
  - **Left (~4s walk):** Expedition Compound (`compound.webp`, 8 bays wired to future `npcAnchors`) — all 8 wings are currently visible & walkable for preview (`unlockedBays = 8`), with milestone-gating (`getMinWalkX()`) ready to start at Cleaning + Display on the far left and expand leftward as milestones are completed. Includes **Cleaning Station** (`x = 1411`, 1-press batch drop-off with an in-world progress bar), **Relic Display Pedestals** (`x = 1236`, starts with 2 slots + purchasable Gold slots + temporary **Zephyr Anklet (Test)** mounted), **Identifier Desk** (`x = 1105`, 3D-flipping booster-pack card reveal), **Unknown Chest** (`x = 1015`), and upcoming NPC staff wings (**Tea House**, **Scholar**, **Courier**, **Accountant**, **Exorcist**).
  - **Right (~4s walk):** Cairo Town Market (`market.webp` at `x = 3260`) — houses both the **Antiquities Buyer** (`x = 3058`, sell appraised relics) and **Expedition Outfitter** (`x = 3462`, restock Flares/Grapple charges & buy tiered gear upgrades), with `npcAnchors` ready for stall operators.
- **Tomb Extraction (Stratum 1: Outer Sand):**
  - **Fully lit, high-readability** visuals (no darkness masks; tomb interiors render the tiled hieroglyphic `pyramid_background.webp` with subtle `0.42×` parallax & slate readability veil; player holds hip lantern as a visual prop only, with diegetic satchel bulge/curse aura/injury cue). Each room entrance features **color-coded parallel wall & corner trims** (plus geometric corner emblems & subtle special-room atmospheric tints) to telegraph the next room's type before you drop in: **Crimson** (`FIGHT`), **Verdigris Teal** (`PUZZLE`), **Royal Violet** (`LOCKED_TOMB`), **Gold** (`EXTRACTION`), **Amber** (`sprint`), **Sky Blue** (`drop`), **Flame Orange** (`gauntlet`), and **Ochre** (`chamber`).
  - **Sideways-Sweeping Procedural Delve (`TombGenerator.js`):** Built from `RoomLines.js` with a consistent horizontal run direction (`runDir`), wide `sprint` / `gauntlet` chambers, and connecting horizontal `CORRIDOR` passages between tiers, plus **1 sculpted Fight Arena** (enemies stay contained until triggered; portcullis unlocks whenever zero alive enemies remain inside the room bounds), **1 unlocked 3-tile Simon Says Puzzle Room** (auto-starts when inside the camera frame; plays a single mysterious non-pitched resonant tile pulse rather than musical notes), **1 optional Locked Tomb quick-reaction room** (interact with the cursed sarcophagus lid to trigger a timed sequence across 4 universal tiles; succeeding opens the lid for 2 relics including a guaranteed Gilded relic, while running out of time seals the crypt and awakens an **Elite Anubis Guardian** worth `+40g` + bonus loot), **red-telegraphed Arrow Trap tiles** (flash red with the same mysterious tile sound when entering the camera frame, then fire wall arrows when stepped on), and the **Extraction Rope** sanctuary at the bottom.
  - **4 Stratum 1 Enemies + Elite Guardian (`Scarab.js`):** **Scarab** (`2 HP`, fast patroller/chaser), **Mummy** (`4 HP`, tough melee slasher with crumble death), **Anubis Warrior** (`5 HP`, fast-lunging `2 dmg` jackal-headed melee fighter with crumble death), **Venom Scorpion** (`3 HP`, ranged kiter firing dodgeable green venom bolts), and **Elite Anubis Guardian** (`10 HP`, crowned violet/gold aura, faster & heavier, spawned by failing a Locked Tomb trial). Fight Rooms guarantee a mixed encounter (`anubis`, `scorpion`, `mummy`, `scarab`), while speedrun corridors spawn a weighted mix.
  - **Modular Player Controller:** Run, jump, mid-air boost jump, drop-through platforms, dodge-roll (i-frames), quick-switch **Double-Barrel Shotgun** (uses packed `player_shotgun.webp` whip-out + blast + rapid follow-up sprite animation while keeping the 5-pellet tracer projectiles, 2-shell capacity, shell casing ejection, recoil impulse for speedrun boosts/shotgun-jumps, auto-reload or `R`/`L3` reload), pickaxe swing (damages & knocks enemies for fall damage; breakable cracked walls were removed to keep runs fast-paced), arcing Flare (stuns enemies & Curse Stalkers), and Grapple Hook (zips to solid rock or yanks loot). Both Shotgun & Pickaxe aim identically on keyboard/mouse and controller in the player's facing direction with automatic target-lock (`_findAutoAimTarget`) onto the nearest line-of-sight enemy in front.
  - **Full Controller Support (W3C Gamepad API):** Standard Xbox / PlayStation / Switch Pro / 8BitDo support across gameplay and all menus (`Left Stick` / `D-Pad` move & menu nav, `Right Stick` optional Flare/Grapple aim, `A`/`✕` jump / confirm / flip card, `B`/`○` roll, `RB`/`R1` fire shotgun, `L3` reload, `X`/`□` pickaxe & quick Reveal All / Sell All Common, `Y`/`△` interact, `LB`/`LT` flare, `RT` grapple, `Menu`/`Options` Field Manual, `R3` mute), with automatic keyboard/controller prompt switching.
  - **Unlimited Hidden Satchel:** Carry as many relics as you want per dive (bag UI hidden from HUD to keep the screen clean); dying loses 100% of unbanked dive loot, while extracting banks everything to the Cleaning Station.
  - **Hidden Progression-Scaled Timer (`DiveTimer.js`):** Scales down from `135s` toward a `75s` floor based on dives completed, owned gear tiers, and mounted pedestals (never shown numerically on the HUD), plus any bonus seconds from `extraDiveSeconds` relics. Escalates via atmospheric tremors/edge motes before spawning unkillable **Curse Stalkers** (stunned by Flares, slowed/blocked by walls).
  - **Loot Pool, Kinetic Gear & Test Curses:**
    - **15 Kinetic Expedition Gear Items (`gear.json`):** Swappable per-slot (`Boots`, `Grapple`, `Pickaxe`, `Flares`, `Satchel`) in the Cairo Market (`Fine`, `Masterwork`, `Legendary`, `180g–800g`), including Ra’s Plunge Greaves, Sand-Skimmer Boots, Khepri Spring-Straps, Jackal-Stride Boots, Serpent-Fang Grapple, Linen-Whip Grapple, Avarice Hook, Pogo-Pick, Khamsin Crowbar, Bowling-Bash Pickaxe, Brimstone-Hop Flares, Sun-Track Flares, Eclipse-Breaker Flares, Heavy-Haul Rig, and Drop-Shaft Bandolier.
    - **22 Passive Relics (`gilded`, `royal`, `mythic`):** Original 8 Gilded relics + **14 Grouped Kinetic Relics** across Group A (On Relic Pickup: Embalmer’s Bandage Spool, Gilded Scarab Brooch, Hourglass of the Dunes, Sky-Barge Amulet), Group B (On Movement & Speed: Amber Canopic Jar, Sandstone Ka-Statuette, Oil-Soaked Funerary Lamp, Charioteer’s Rein-Clasp), Group C (On Kill & Combat: Ivory Rib-Dagger, Crimson Ankh Tether, Pharaoh’s Prism Lens), and Group D (Twisted Risk-Reward: Feather of Ma’at, Golden Ushabti Substitute, Lodestone Jackal Idol), plus 6 Common relics. Passive drops roll at **1 in 7 (~14.3%)** weighted `65%` Gilded / `27%` Royal / `8%` Mythic, and all three tiers can be mounted on Compound Pedestals. Simon Says Puzzle Room clears and the Locked Tomb's primary drop guarantee at least a **Royal** (Rare-tier) or **Mythic** relic.
    - **3 Test Curses (`relics.json`):** **Haunted Satchel**, **Whispering Gold**, and **Shatter-Bound** — active in Stratum 1 via `testCurseChance: 0.18` on `curseEligible` relics for playtesting.

## 6. Assets (Raw vs. Packed)
- **Packed Runtime Assets (`public/assets/`, ~2.36 MB across 20 media files + 5 JSON manifests):**
  - `sprites/main_character.webp` + `.json` — **89 frames** (`1920×1296`, `478.1 KB`): `idle` (`0000–0006` ping-pong), `run` (`0160–0207` 30 fps loop), `attack` (`0100–0115`), `roll` (`0133–0144`), `throw` (`0127–0132`), plus `jump`/`fall` poses. *(Skipped: broken gap fragments `0007–0073`, duplicate first swing `0074–0099`, front-facing map/cheer frames `0214–0239`.)*
  - `sprites/player_shotgun.webp` + `.json` — **29 frames** (`1152×720`, `174.8 KB`): `shoot` (`20–38` quick-switch whip-out & blast), `shoot_fast` (`33–42` rapid 2nd-barrel follow-up), `hold_run` (`39–48` run follow-through), `hold_idle` (`25` ready stance).
  - `sprites/scarab.webp` + `.json` — **110 frames** (`1584×1080`, `443.1 KB`): `walk` (`0000–0039`), `chase` (`0060–0091`), `attack` (`0114–0127`), `stun` (`0150–0173`). *(Skipped: 44 identical frozen frames `0196–0239`.)*
  - `sprites/anubis.webp` + `.json` — **132 frames** (`1920×1320`, `452.8 KB`): `idle` (`0000–0011`), `walk`/`chase` (`0036–0075`), `attack` (`0100–0135`), `death` (`0164–0207`), `stun`.
  - `sprites/mummy.webp` + `.json` — **148 frames** (`1920×1560`, `474.7 KB`): `idle` (`0000–0011`), `walk`/`chase` (`0036–0083`), `attack` (`0100–0139`), `death` (`0172–0219`), `stun`.
  - `sprites/scorpion.webp` + `.json` — **12 frames** (`640×360`, `91.2 KB`), green-screen keyed from `4×3` grid: `walk`/`chase` (`0–3`), `attack` venom spit (`4–7`), `death` (`8–11`), `stun`.
  - `textures/sand.webp` — `1024×576` (`119.2 KB`), tiled on Surface Hub ground.
  - `textures/pyramid_background.webp` — `1024×576` (`189.0 KB`), tiled hieroglyphic tomb backdrop (compressed from `sliced vireo output/Textures/pyrimid_background.jpeg`).
  - **3 Packed Surface Hub Building Cutouts:** `compound.webp` (`1600×299`, `84.1 KB`), `pyramid.webp` (`1100×627`, `89.1 KB`), `market.webp` (`1100×389`, `55.8 KB`) — green-screen keyed from master sheets in `sliced vireo output/Sprites/props/town/`.
  - **13 Transparent Prop Cutouts (`3–23 KB` each):** `cleaning_station`, `identifier_desk`, `unknown_chest`, `tea_house`, `buyer_desk`, `outfitter_table`, `pedestal_set`, `tomb_sarcophagus`, `tomb_mummy_niche`, `tomb_canopic`, `tomb_torch`, `tomb_crates`, `tomb_pots`.
- **Ignored Local-Only Master Files:**
  - `input/gemini_generated_video_51d54bc4.mp4`
  - `sliced vireo output/` (439 files, ~259 MB)
  - `remove_green.py`

## 7. Known Gotchas & Decisions
- **GitHub Pages 2-Job Workflow:** `.github/workflows/deploy.yml` must keep `build` and `deploy` (`needs: build`) as **separate jobs**. Putting `upload-pages-artifact` and `deploy-pages` in one job caused artifact metadata timing errors on initial runs and duplicate-artifact failures on reruns.
- **Relative Base Path:** `vite.config.js` uses `base: "./"` and `SpriteAtlas.js` uses `import.meta.env?.BASE_URL || "./"` so assets resolve both locally and under `/Plunder-the-Tomb/` on GitHub Pages.
- **Local Git Config:** Local `.git/config` already has the repo author configured and tracks `origin/main`.
- **OneDrive Workspace:** Workspace lives in OneDrive (`C:\Users\hembr\OneDrive\Documents\Plunder the Tomb`). `node_modules/` and `dist/` remain gitignored.
- **Tomb Ground-Check Fix:** `Player._moveTomb` and `Scarab.update` use `Math.floor(this.y / TILE)` (not `this.y - 0.5`) so `onGround` doesn't flicker false at 60/120/144 FPS and freeze animations or spam `onLand`.
- **Running Dust Cloud:** Intentionally kept in the `main_character` run sprite frames (user chose to keep it).
- **MSYS2 Git in Sandbox:** `git` on this machine lives at `c:\devkitPro\msys2\usr\bin\git.exe` and requires bypassing the sandbox (`NtCreateDirectoryObject ... 0xC0000022`).
- **Fixed Camera:** Camera stays locked on the character (no down-peek pan or horizontal look-ahead shift), clamped to world bounds with screen shake preserved.
- **Temporary Testing Relic on Pedestal I:** `Inventory` currently initializes `pedestals[0]` with `Zephyr Anklet (Test)` (`+20%` jump height, `+1` air jump, `+1` chained roll) for playtesting speedrun lines; remove it once testing is finished.
- **Temporary Stratum 1 Test Curse Rate:** `strata.json` sets `testCurseChance: 0.18` on Stratum 1 (`curseChance: 0`) so `curseEligible` relics can roll the 3 test curses (`Haunted Satchel`, `Whispering Gold`, `Shatter-Bound`) during MVP playtesting.

## 8. Suggested Next Steps
1. **Live Playtest & Feel Polish:** Test the deployed game / `localhost:5173` in a real browser and tune sprite scale, foot alignment, prop cutout edges, platforming feel, and Fight/Puzzle room pacing.
2. **Optional Sprite Upgrades:** Wire the skipped explorer map-reading (`0216–0233`) and cheer (`0234–0239`) animations, or bump `cellW`/`cellH` in `scripts/pack-assets.mjs` (e.g., `384×288`) if higher sprite resolution is desired.
3. **Save Persistence:** Add `localStorage` save/load for Gold, upgrades, vaults, pedestals, and dive count.
4. **Art Upgrades:** Replace remaining placeholder Canvas shapes (Curse Stalker, tomb tiles/platforms, pedestals, relics) with dedicated art/props.
5. **Full Game Expansion (Post-MVP):** Expand `RoomLines.js` from 18 Stratum 1 lines toward the 50+ combo-line target across Strata 1–5, plus Strata 2–5, remaining 24 Gilded relics + Common/Royal/Mythic/Cursed tiers, curse/exorcist mechanics, fast-travel brackets, and the 10 staff automation professions.

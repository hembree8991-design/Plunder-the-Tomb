# Plunder the Tomb — MVP Vertical-Slice Demo

Playable **HTML5 Canvas / CSS / JavaScript** 2D side-scrolling platformer extraction & shop sim MVP.

## Scripts

- `npm run dev` — Start the Vite development server (`http://localhost:5173`)
- `npm run build` — Build production bundle into `dist/`
- `npm run preview` — Preview the production build locally

## Core Loop

1. **Surface Hub (Daytime — Continuous 2D Side-Scroll)**
   - **Center (`x = 1800`)**: Tomb Entrance (`[E]` to descend into Level 1: Outer Sand).
   - **Left (~4s walk)**: Expedition Compound — **Cleaning Station** (hold/click percentage bar), **Unknown Chest**, **Identifier Desk** (3D booster-pack card reveal), and **2 Display Pedestals** for Gilded passive buffs.
   - **Right (~4s walk)**: Cairo Town Market — **Antiquities Buyer** (sell appraised relics for Gold) and **Expedition Outfitter** (restock Flares/Grapple charges, buy **Speed Shoes**, **Boosted Jump Boots**, and **Excavation Pickaxe**). Each vendor only offers its own services, and the market crowd ambience stays audible outside the stalls.
2. **Tomb Extraction (Level 1: Outer Sand, Level 2: Flooded Vaults, Level 3: Noble Tombs)**
   - Fully lit, high-readability procedural downward descent across corridors, shafts, chambers, a **locked Fight Room** (unseals when Scarabs die), and an **unlocked Simon Says Puzzle Room**. Levels 2–4 expand into 6-, 7-, and 8-floor Left/Right webs with only a couple of center drop rooms (plus the Stage 3 Three-Plinth Gauntlet; Level 2's flooding **Rising-Tide Treasury** also carries over into Level 3), so descending the middle isn't a free straight drop.
   - **Hidden Escalation Timer**: Scales downward with dives completed, gear tiers, and mounted pedestals. Atmospheric tremors warn before unkillable **Curse Stalkers** emerge to hunt you down (stun them with Flares or block with terrain).
   - Reach the **Extraction Rope** at the very bottom to bank all 6 satchel slots; dying loses 100% of unbanked dive loot.

## Controls

- `A / D` or `← / →` — Move
- `W / ↑ / Space` — Jump (tap again mid-air with Boosted Jump Boots)
- `S / ↓ + Space` — Drop through one-way scaffold platforms
- `Shift` or `K` — Dodge-roll (i-frames)
- `Left Click` or `J` — Pickaxe swing (breaks cracked limestone, knocks back Scarabs)
- `Q / F` or `Right Click` — Toss Flare (arcs and stuns Scarabs & Curse Stalkers)
- `G / L` or `Middle Click` — Grapple Hook (zips to solid rock or yanks distant relics)
- `E` — Interact with stations, Tomb Entrance, Extraction Rope, or Puzzle Obelisk
- `X` — Drop last satchel slot while in the Tomb
- `M` / `Esc` — Toggle sound / Field Manual

## Architecture

- `src/data/` — Structured JSON tables (`relics_batch1.json`, `gear.json`, `enchanting.json`, `levels.json`)
- `src/world/` — `Constants.js`, `TileMap.js`, `SurfaceWorld.js`, `TombGenerator.js`
- `src/systems/` — Decoupled `Input.js`, `Economy.js`, `Inventory.js`, `PlayerStats.js`, `DiveTimer.js`
- `src/entities/` — `Player.js`, `Scarab.js`, `CurseStalker.js`, `Flare.js`, `GrappleHook.js`, `LootPickup.js`, `Particles.js`
- `src/render/` — `Camera.js`, `RelicIcons.js`, `WorldRenderer.js`, `EntityRenderer.js`
- `src/ui/` — `HUD.js`, `Modals.js`
- `src/scenes/Game.js` — Main game loop & state coordinator

## Raw Asset Pipeline

`input/`, `sliced vireo output/`, and `remove_green.py` remain untouched as raw art staging and are ignored by `.gitignore` and Vite's file watcher.

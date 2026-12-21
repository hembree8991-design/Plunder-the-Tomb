# Plunder the Tomb — Relics, Equipment & Enchanting Reconceptualization

## 1. Core System Role Split

* **Relics (Overworld + Combat Mechanics):** All unique, rule-bending, and combo-driven effects live in Relics—covering both combat triggers and overworld/compound/dive rules. Relics are bound to specific items (`Shotgun`, `9mm Pistol`, `Duat Scepter`, `Boots`, `Vest`, `Pickaxe`, `Grapple Hook`, `Flare`) and use shared combo tags to create both obvious synergies and accidental discoveries.
* **Core Equipment Upgrades (Predictable Stat Ladders + Stage 4 Milestones):** Equipment provides consistent, always-on stat upgrades (move speed, jump height, ammo capacity, fire rate, damage, Max HP) with steep late-game Gold scaling, plus signature Stage 4 milestones.
* **Removed Systems:** **Rotating Gear** and one-off unique equipment items are removed from the game. The Expedition Outfitter in the Cairo Market sells only **Core Upgrades** and **Supplies**.
* **Momentum Rule Check:** Momentum builds from kills and Event Rooms up to `+85%` (latching **Max-Speed Overdrive** at `+95%`). Only **taking damage** resets momentum to `0%` (falling and running into walls do not). Dodge-rolls, i-frames, and Aegis Shield preserve momentum.

---

## 2. Weapon Profiles & Stage 4 (The Hollowed Court) Milestones

* **Double-Barrel Shotgun:** Close-range crowd and boss shredder. **Shell Loops** and **Shotgun Bore** upgrades live inside the Shotgun upgrade track.
  * **Stage 4 Milestone (Boomerang Volley):** Fires a returning crescent/shell burst that hits enemies on both the outbound and return passes (making elites and bosses easier).
* **9mm Pistol:** Snappy multi-enemy combat weapon.
  * **Stage 4 Milestone (Ricochet Upgrade):** Rounds bounce between nearby targets in forced multi-enemy rooms.
* **Duat Scepter:** Slow wind-up, line-piercing damage.
  * **Stage 4 Milestone (Purge Wave):** Piercing wave clears all enemy projectiles as well as environmental hazards and traps in its lane.
* **Boots:** Standard speed and jump ladders.
  * **Stage 4 Milestone (Sand-Wake Boots):** While **Max-Speed Overdrive** is active, leaves a trail of sand behind you that slows enemies caught in the wake.
* **Reinforced Vest:** Standard Max HP ladder.
  * **Stage 4 Milestone (On-Hit I-Frame Extension):** Extends your post-hit invulnerability timer window (on-hit only; taking damage still resets momentum).

---

## 3. Core Equipment Upgrades & Steep Gold Scaling

| Upgrade Track | T1 (Early / Unlock) | T2 (Mid) | T3 (High) | T4 (Stage 4 Milestone) | T5 (Endgame Sink) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Double-Barrel Shotgun** | Base 2-shell + Brass Loops (`200g`, 2→3) & Bore I (`320g`, +40% dmg) | Scarab Bandolier (`460g`, 3→4) & Bore II (`850g`, +100% dmg) | Heavy Breech (`1,350g`) & Bore III (`2,100g`, +150% dmg) | **Boomerang Volley** (`1,600g`) + Twin-Feed (`3,200g`) & Bore IV (`4,800g`, +210% dmg) | Masterwork Bore (`4,200g`), Reliquary Drum (`7,500g`) & Bore V (`10,500g`, +280% dmg) |
| **9mm Pistol** | Unlock (`280g`) | Reflector Slide (`400g`) | Hair-Trigger Rack (`600g`) | **Ricochet Special** (`1,800g`) | Drum Cycle (`4,600g`) |
| **Duat Scepter** | Unlock (`340g`) | Piercing Wave (`460g`) | Chain of Ra (`680g`) | **Purge Wave** (`2,100g`) | Conduit Overdrive (`5,400g`) |
| **Speed Shoes** | Rank 1 (`220g`) | Rank 2 (`550g`) | Rank 3 (`1,450g`) | **Sand-Wake Boots** (`1,750g`) | Zephyr Stride (`6,800g`) |
| **Boosted Jump Boots** | Rank 1 (`240g`) | Rank 2 (`620g`) | Rank 3 (`1,600g`) | High-Vault Sole (`3,600g`) | Sky-Step (`8,200g`) |
| **Combat Pickaxe** | T1 (`180g`) | T2 (`480g`) | T3 (`1,250g`) | Heavy Edge (`2,900g`) | Tomb-Breaker (`6,500g`) |
| **Reinforced Vest** | T1 (`260g`, +2 HP) | T2 (`700g`, +4 HP) | T3 (`1,750g`, +6 HP) | **On-Hit I-Frame Ext.** (`1,950g`) | Aegis Plate (`7,800g`) |

*Note: Verify early/mid-tier pacing against the designed `60g` starting Gold before finalizing prices.*

---

## 4. Post-Clear Service: Alien Compound Enchanter (Stage 5)

* **Unlock Gate:** Available exclusively inside the **Stage 5 Alien Compound** once the player has completed the game at least once.
* **Consumptive Enchanting:** Bringing a relic to the Enchanter applies its effect to the matching item and **permanently destroys/replaces** the previous enchantment in that slot. Display a clear before/after preview (including combo tags) prior to confirmation.
* **Endless Enchantment Slots:** The final purchasable weapon upgrade unlocks endless enchantment slots on an escalating Gold curve:
  * **Slot 1:** `2,500g`
  * **Slot 2:** `4,200g`
  * **Slot 3:** `7,000g`
  * **Slot 4:** `11,500g`
  * **Slot 5+:** `base * (1.65 ^ (slot - 1))` (rounded cleanly)
* **Guardrail:** Cap simultaneous heavy AoE/floor-stun procs per single shot if needed so high slot counts stay performant and expressive.

---

## 5. Item-Bound Relic Roster

### Category 1: Weapon Combat Mutators (Relics Only)

* **Canopic Detonator** *(Scepter Relic · Mythic)*
  * **Effect:** Scepter projectiles explode on hit (`75px` shockwave, `50%` splash damage) and **stun every enemy on the current floor for `1.3s`**.
  * **Cooldown / Cap:** `16s` per floor (`1` stun wave per `2` bolts).
  * **Combo Tags:** `weapon_scepter`, `aoe_blast`, `floor_stun`
* **Split-Lens Prism** *(Universal Weapon Relic · Common)*
  * **Effect:** Firing spawns a secondary hairline shard (`45%` damage, `0%` crit) that carries status primers from your other relics.
  * **Cooldown / Cap:** `1` shard per shot/burst.
  * **Combo Tags:** `multi_proj`, `primer_carrier`
* **Shatter-Bore Cylinder** *(Shotgun Relic · Cursed)*
  * **Effect:** Point-blank shotgun kills (`< 110px`) trigger a `90px` shrapnel burst for `100%` base pellet damage.
  * **Curse / Cost:** `-15%` reload speed and pellets cannot crit outside point-blank range.
  * **Combo Tags:** `weapon_shotgun`, `aoe_blast`, `cursed_close`
* **Twin-Echo Chamber** *(Pistol / Scepter Relic · Mythic)*
  * **Effect:** Every 3rd consecutive shot repeats at `80%` power after a `0.18s` delay.
  * **Cooldown / Cap:** Counter resets on taking damage.
  * **Combo Tags:** `rhythm_proc`, `echo_shot`

### Category 2: Status Primers

* **Silt-Soaked Bolt** *(Scepter / Pistol Relic · Rare)*
  * **Effect:** Projectiles apply `1` stack of **Damp** on hit (slowing enemies and increasing shockwave damage taken by `+10%`).
  * **Curse / Trade-off:** Applies a matching **Damp** drag to you while firing—making Damp-heavy enemies much more threatening.
  * **Combo Tags:** `primer_damp`, `cursed_self_slow`
* **Wasp-Venom Nib** *(Shotgun / Pistol Relic · Common)*
  * **Effect:** Point-blank shots and crits apply stacking **Venom** damage over `3s`; detonating a primed target deals bonus shatter damage.
  * **Cooldown / Cap:** Max `3` stacks per enemy.
  * **Combo Tags:** `primer_venom`, `dot_stack`
* **Sun-Glass Lens** *(Scepter Relic · Rare)*
  * **Effect:** Hitting a stunned, slowed, or airborne enemy marks them with **Exposed** (`+20%` damage from the next hit of any source).
  * **Cooldown / Cap:** `1` mark per enemy every `4s`.
  * **Combo Tags:** `primer_exposed`, `cc_synergy`
* **Ash-Jars** *(Flare Relic · Common)*
  * **Effect:** Kills and flare bursts release a dust cloud that trims enemy accuracy and slows projectile wind-ups.
  * **Cooldown / Cap:** `1` cloud per `1.5s` per room.
  * **Combo Tags:** `primer_blind`, `on_kill`
* **Censer Casing** *(Shotgun Relic · Rare)*
  * **Effect:** Leaves a `1.4s` smoke pocket at your firing position that primes enemies passing through with **Damp** or **Burn** (matches whichever primer tag is active; defaults to **Damp**).
  * **Cooldown / Cap:** `1` pocket per `1.2s`.
  * **Combo Tags:** `zone_field`, `primer_damp`, `primer_burn`
* **Brine-Mist Vial** *(Boots Relic · Royal)*
  * **Effect:** Dodge-rolling near enemies sprays a **Damp** arc that also extinguishes active floor fire/ember patches.
  * **Cooldown / Cap:** `3s` cooldown.
  * **Combo Tags:** `primer_damp`, `on_roll`, `anti_hazard`
* **Cinder-Glyph Scarab** *(Pistol Relic · Mythic)*
  * **Effect:** Crits ignite enemies with **Scorch**; hitting a **Scorched** target with a **Damp** effect triggers a steam-burst pop.
  * **Cooldown / Cap:** `2.5s` steam-burst ICD per target.
  * **Combo Tags:** `primer_burn`, `steam_combo`
* **Hex-Silt Idol** *(Scepter Relic · Cursed)*
  * **Effect:** Hits apply `2` stacks of **Damp** and **Exposed** at once.
  * **Curse / Cost:** **Curse Stalkers** detect your movement slightly earlier.
  * **Combo Tags:** `primer_damp`, `primer_exposed`, `cursed_stalker`

### Category 3: Combo Payoffs

* **Pick-to-Shot Cartouche** *(Pickaxe Relic)*
  * **Effect:** Hitting an enemy with the pickaxe primes your next projectile for `2×` damage.
  * **Cooldown / Cap:** `1` primed shot per melee swing; expires after `4s` or on hit.
  * **Combo Tags:** `melee_to_ranged`, `crit_primer`
* **Brine-Detonator Scarab** *(Scepter Relic)*
  * **Effect:** Scepter impacts on **Damp** targets detonate all stacks for an AoE burst (`60%` of bolt damage).
  * **Cooldown / Cap:** `2.0s` detonation ICD per enemy.
  * **Combo Tags:** `consume_damp`, `aoe_blast`
* **Chain-Siphon Cylinder** *(Pistol Relic)*
  * **Effect:** Ricochet bounces that hit `2+` enemies refund `1` chambered round and add `+10%` momentum.
  * **Cooldown / Cap:** `1` refund per magazine.
  * **Combo Tags:** `chain_bounce`, `ammo_refund`
* **Stun-Breaker Greaves** *(Boots Relic)*
  * **Effect:** Landing near or stomping across a stunned enemy converts leftover stun time into heavy stagger and extra knockback.
  * **Cooldown / Cap:** `3.0s` per enemy.
  * **Combo Tags:** `cc_synergy`, `stagger`
* **Echo-Loop Seal** *(Shotgun Relic)*
  * **Effect:** Firing two shotgun blasts within `1.2s` makes the third blast fire a tighter `1.35×` stagger slug.
  * **Cooldown / Cap:** Resets if you take damage before the third shot.
  * **Combo Tags:** `rhythm_proc`, `stagger`
* **Backdraft Mantle** *(Vest Relic)*
  * **Effect:** Taking damage while **Scorched** or inside a fire/ember zone releases a `100px` concussive ring that knocks chasers back.
  * **Cooldown / Cap:** `1` ring per hit; respects standard post-hit i-frames.
  * **Combo Tags:** `on_hit`, `knockback_nova`
* **Silt-Vault Anklet** *(Boots Relic)*
  * **Effect:** Sprinting or rolling through **Damp** water/mist converts the wet coat into a `+12%` dash surge once per room.
  * **Cooldown / Cap:** `1` surge per room.
  * **Combo Tags:** `consume_damp`, `burst_move`
* **Hex-Shatter Ankh** *(Scepter Relic)*
  * **Effect (Option A — Standalone Payoff):** Purge waves that clear at least `1` enemy projectile or trap shot empower your next scepter cast with `+25%` pierce damage.
  * **Effect (Option B — Purge-as-Primer):** Purge waves that clear an enemy projectile or trap shot mark all enemies in the lane as **Exposed** (`+20%` damage taken from the next hit of any source).
  * **Combo Tags:** `anti_hazard`, `primer_exposed`

### Category 4: Hazard & Room Hijackers

* **Plate-Flip Seal** *(Flare Relic)*
  * **Effect:** Throwing a Flare onto a **Curse Trigger Plate** or **Detonating Vessel Plinth** flips it for `3.5s` into a decoy that lures nearby enemies into its trigger/blast radius.
  * **Cooldown / Cap:** `1` flipped hazard per room.
  * **Combo Tags:** `anti_hazard`, `decoy`, `aoe_blast`
* **Sluice-Breaker Spurs** *(Boots Relic)*
  * **Effect:** Jumping cleanly over a **Wave Trap** or gushing **Water Pit** kicks a splashback gust behind you that shoves nearby enemies backward and applies `1` stack of **Damp**.
  * **Cooldown / Cap:** `2.5s` ICD per hazard.
  * **Combo Tags:** `anti_hazard`, `primer_damp`, `knockback`
* **Effigy Jammer** *(Pistol Relic)*
  * **Effect:** Shooting a wall-mounted **Weeping Mask Effigy** jams it for `5s` and causes its next queued `spirit_crescent` to misfire into the nearest enemy instead.
  * **Cooldown / Cap:** `1` jam per effigy every `10s`.
  * **Combo Tags:** `anti_hazard`, `hijack_proj`
* **Rafter-Shaker Clasp** *(Grapple Hook Relic — built for fixed facing-angle grapple)*
  * **Effect:** Latching your Grapple Hook onto any solid wall or ceiling sends a `180px` shock-jolt through the stone that knocks nearby perched enemies (**Bastet-Dancer**, **Crowned Wraith**, **Crown Amalgam**) off their rafters and briefly stuns them (`1.0s`).
  * **Cooldown / Cap:** `1` jolt per `3.5s`.
  * **Combo Tags:** `anti_perch`, `cc_synergy`
* **Tether-Cleaver Coil** *(Grapple Hook Relic — built for fixed facing-angle grapple)*
  * **Effect:** Zipping along your grapple line slices through active enemy projectiles (`spirit_crescent`, `snake_venom`, arrow shots) in your path and shoves enemies you pass through.
  * **Cooldown / Cap:** Active during zip; `1` shove per enemy per grapple.
  * **Combo Tags:** `anti_hazard`, `traversal_hijack`
* **Cinder-Scoop Blade** *(Pickaxe Relic)*
  * **Effect:** Swinging through an active **Flame-Grate** or **Brazier Beetle** detonation coats the pickaxe in fire for `5s`, making your next melee hit deal `+40%` damage and apply **Scorch**.
  * **Cooldown / Cap:** `1` coated swing per ignition.
  * **Combo Tags:** `anti_hazard`, `primer_burn`, `melee_amp`
* **Pressure-Pad Buster** *(Shotgun Relic)*
  * **Effect:** Firing a point-blank blast at an **Arrow Trap** or **Wave Trap** floor sensor permanently jams that emitter for the dive and scatters `2` extra shrapnel pellets down the lane.
  * **Cooldown / Cap:** `1` jammed sensor per room.
  * **Combo Tags:** `anti_hazard`, `aoe_blast`
* **Sarcophagus Ward** *(Vest Relic)*
  * **Effect:** Triggering a **Curse Trigger Plate** or failing a **Locked Tomb** glyph step emits a `120px` ward pulse that stuns the spawned **Curse Stalker** or Tomb Guardian for `1.5s`.
  * **Cooldown / Cap:** `1` pulse per dive.
  * **Combo Tags:** `anti_hazard`, `emergency_stun`
* **Plinth-Snatch Coil** *(Grapple Hook Relic)*
  * **Effect:** Lets the Grapple Hook yank **Three-Plinth Gauntlet** and **Rising-Tide Treasury** relics from afar, delaying the room's trap escalation or flood surge by `1.2s`.
  * **Cooldown / Cap:** `1` delayed trigger per event room.
  * **Combo Tags:** `event_hijack`, `loot_pull`

### Category 5: Movement & Dive-Tempo Relics

* **Momentum Siphon Greaves** *(Boots Relic)*
  * **Effect:** Killing `2+` enemies within `1.5s` grants an extra `+6%` momentum burst on top of normal kill gains.
  * **Cooldown / Cap:** `1` bonus burst per `3s`.
  * **Combo Tags:** `momentum_gain`, `multikill`
* **Recoil-Vault Stock** *(Shotgun Relic)*
  * **Effect:** Firing the shotgun while airborne doubles your recoil impulse, turning shotgun-jumps into long gap-clearers across wide chambers.
  * **Cooldown / Cap:** `1` boosted recoil per jump until you land.
  * **Combo Tags:** `air_mobility`, `recoil_boost`
* **Hourglass Flare** *(Flare Relic)*
  * **Effect:** Stunning a **Curse Stalker** or elite with a Flare pauses the hidden dive timer's escalation for `4s`.
  * **Cooldown / Cap:** `1` pause per Flare; max `12s` paused per dive.
  * **Combo Tags:** `dive_timer`, `cc_synergy`
* **Slingshot Reel** *(Grapple Hook Relic)*
  * **Effect:** Reaching the end of a grapple zip carries your launch speed into a `+20%` air-drift boost for `0.8s`.
  * **Cooldown / Cap:** `1` boost per grapple.
  * **Combo Tags:** `traversal_boost`, `air_mobility`
* **Momentum Cleave Head** *(Pickaxe Relic)*
  * **Effect:** Killing an enemy with the pickaxe immediately restores `1` Grapple Hook charge and adds `+5%` momentum.
  * **Cooldown / Cap:** `1` refund per `4s`.
  * **Combo Tags:** `melee_kill`, `charge_refund`, `momentum_gain`
* **Aegis-Stride Lining** *(Vest Relic)*
  * **Effect:** The first time you take damage in a dive, you keep `50%` of your current momentum instead of resetting to `0%`.
  * **Cooldown / Cap:** `1` save per dive; does not preserve Max-Speed Overdrive.
  * **Combo Tags:** `on_hit`, `momentum_save`
* **Quick-Step Chamber** *(Pistol Relic)*
  * **Effect:** Reloading while at `+50%` momentum or higher triggers a `+15%` sprint surge for `1.0s`.
  * **Cooldown / Cap:** `4s` ICD.
  * **Combo Tags:** `momentum_synergy`, `burst_move`
* **Conduit-Drift Gem** *(Scepter Relic)*
  * **Effect:** Casting the scepter while airborne slows your fall speed by `60%` during the wind-up so you can line up piercing shots mid-jump.
  * **Cooldown / Cap:** Active during cast wind-up only.
  * **Combo Tags:** `air_mobility`, `cast_control`

### Category 6: Cursed / High-Risk Relics

* **Lead-Lined Barrel** *(Shotgun Relic)*
  * **Effect:** Shotgun pellets deal `+35%` damage and shred heavy armor/knockback resistance.
  * **Curse / Cost:** `-15%` base move speed while carrying the shotgun.
  * **Combo Tags:** `cursed_heavy`, `raw_damage`
* **Stalker's Bell** *(Flare Relic)*
  * **Effect:** Flares have a `40%` wider stun radius and double stun duration against elites and bosses.
  * **Curse / Cost:** Hidden dive-timer escalation runs `25%` faster for the entire dive.
  * **Combo Tags:** `cursed_timer`, `cc_synergy`
* **Blood-Gilded Scepter-Cap** *(Scepter Relic)*
  * **Effect:** Scepter piercing waves deal `+40%` damage and trigger a `15%` stronger shockwave on hit.
  * **Curse / Cost:** Taking any hit during the dive skims `15%` of your unbanked Gold value on extraction.
  * **Combo Tags:** `cursed_greed`, `raw_damage`
* **Glass-Pharaoh Plating** *(Vest Relic)*
  * **Effect:** All weapons gain `+25%` damage while you are at full HP.
  * **Curse / Cost:** Taking damage deals `+1` extra HP of damage from all sources.
  * **Combo Tags:** `cursed_fragile`, `full_hp_amp`
* **Whispering Chamber** *(Pistol Relic)*
  * **Effect:** Every pistol kill has a `30%` chance to drop a bonus Gold nugget and bump your kill-scaled extraction rarity odds by `+2%`.
  * **Curse / Cost:** Reloading alerts nearby enemies in adjacent corridors and wakes dormant **Painted Ushabti** / **Weeping Steles** early.
  * **Combo Tags:** `cursed_aggro`, `loot_scale`
* **Shatter-Bound Spurs** *(Boots Relic)*
  * **Effect:** Momentum builds `50%` faster from kills and Event Rooms.
  * **Curse / Cost:** Taking damage not only resets momentum to `0%`, it also applies `2` stacks of **Damp** slow for `3s`.
  * **Combo Tags:** `cursed_momentum`, `momentum_gain`
* **Hex-Hook Anchor** *(Grapple Hook Relic)*
  * **Effect:** Grapple Hook has `+1` extra charge and yanks enemies closer for point-blank follow-ups.
  * **Curse / Cost:** Using the Grapple Hook inside a **Curse Stalker** chase briefly speeds up the Stalker for `1.5s`.
  * **Combo Tags:** `cursed_stalker`, `charge_bonus`
* **Cursed-Edge Pick** *(Pickaxe Relic)*
  * **Effect:** Pickaxe hits deal `2×` damage and immediately apply **Exposed** (`+20%` next-hit damage).
  * **Curse / Cost:** Missing a melee swing drains `10%` of your current momentum bar.
  * **Combo Tags:** `cursed_melee`, `primer_exposed`

### Category 7: Economy & Compound Synergies

* **Appraiser's Monocle** *(Scepter Relic)*
  * **Effect:** Extracting with the Scepter equipped gives cleaned relics a `25%` chance to auto-identify immediately, bypassing the **Identifier Desk**.
  * **Cooldown / Cap:** Rolled per relic on extraction.
  * **Combo Tags:** `compound_speed`, `auto_id`
* **Smuggler's Lining** *(Vest Relic)*
  * **Effect:** If you die during a dive, your `1` highest-rarity unbanked relic is salvaged and sent straight to the **Cleaning Station** instead of being lost.
  * **Cooldown / Cap:** `1` salvaged relic per failed dive.
  * **Combo Tags:** `death_insurance`, `loot_save`
* **Gilded-Bore Ledger** *(Shotgun Relic)*
  * **Effect:** Point-blank shotgun kills (`< 110px`) count as `2` kills toward your dive's extraction rarity-upgrade meter (`+3%` per kill, up to `+60%`).
  * **Cooldown / Cap:** Still respects the `+60%` extraction cap.
  * **Combo Tags:** `loot_scale`, `close_range`
* **Bounty-Hunter's Slide** *(Pistol Relic)*
  * **Effect:** Killing an Elite or **Locked Tomb** Guardian with the Pistol drops a bonus Gold pouch (`15–25%` of the current stage's unlock cost) that banks immediately on pickup.
  * **Cooldown / Cap:** `1` pouch per Elite/Guardian.
  * **Combo Tags:** `gold_drop`, `elite_bounty`
* **Prospector's Head** *(Pickaxe Relic)*
  * **Effect:** Killing an enemy with the Pickaxe has a `20%` chance to pop a loose Common or Gilded relic directly onto the floor.
  * **Cooldown / Cap:** Max `2` spawned relics per dive.
  * **Combo Tags:** `melee_kill`, `bonus_loot`
* **Courier's Spurs** *(Boots Relic)*
  * **Effect:** Extracting while **Max-Speed Overdrive** is active doubles the **Cleaning Station** processing speed for that entire haul.
  * **Cooldown / Cap:** Applies only to relics banked on that extraction.
  * **Combo Tags:** `momentum_payoff`, `compound_speed`
* **Vault-Snatch Hook** *(Grapple Hook Relic)*
  * **Effect:** Any relic yanked with the Grapple Hook is tagged as *Mint Condition*, selling for `+15%` more Gold at the **Antiquities Buyer**.
  * **Cooldown / Cap:** Applies once per relic on first pickup.
  * **Combo Tags:** `loot_pull`, `gold_amp`
* **Exorcist's Signal** *(Flare Relic)*
  * **Effect:** Lighting a Flare inside a **Locked Tomb** or **Plinth Gauntlet** before grabbing the loot cuts the **Exorcist Shrine** cleansing fee by `50%` for any cursed relic taken from that room—or adds `+25%` sell value if sold cursed.
  * **Cooldown / Cap:** `1` room tagged per dive.
  * **Combo Tags:** `curse_economy`, `event_synergy`

---

## 6. Repo Wiring Checklist

1. **`src/data/gear.json` & `src/systems/PlayerStats.js`:** Remove the 75-item Rotating Gear catalog; roll Shell Loops and Shotgun Bore into the Shotgun track; add steep T1–T5 costs and Stage 4 milestone flags (`boomerang`, `ricochet`, `purgeWave`, `sandWake`, `onHitIFrameExt`).
2. **`src/data/relics.json`:** Replace the old relic table with the item-bound relic schema (`itemSlot`, `category`, `rarity`, `tags`, `combatHook`, `overworldHook`, `curse`, `cooldown`).
3. **`src/entities/Player.js` & `src/scenes/Game.js`:** Implement the 5 Stage 4 milestones, status primer/payoff tag hooks, and dual keyboard/mouse + controller parity for all new combat triggers.
4. **`src/ui/Modals.js` & `src/ui/HUD.js`:** Remove the Rotating Gear shop tab from the Outfitter, update Inventory/Compendium views to show item-bound relic slots and combo tags, and add Stage 5 Alien Compound Enchanter UI (post-clear gated).
5. **`HANDOFF.md`:** Update documentation and push to `origin/main`.
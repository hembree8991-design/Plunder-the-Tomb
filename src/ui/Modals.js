import { getRelicIconSvg } from "../render/RelicIcons.js";

export class Modals {
  constructor(modalLayer, { economy, inventory, playerStats, sound, hud, onStateChange }) {
    this.modalLayer = modalLayer;
    this.economy = economy;
    this.inventory = inventory;
    this.playerStats = playerStats;
    this.sound = sound;
    this.hud = hud;
    this.onStateChange = onStateChange;

    this.activeType = null;
    this.locked = false; // summary/death modals require explicit button click
    this._scrubHeld = false;
    this._scrubKeyHeld = false;
    this._selectedDirtyUid = null;
    this._packSessionCards = []; // cards revealed in current Identifier session
    this._marketTab = "sell";
    this._scrubRaf = null;
    this._lastScrubTs = 0;
    this._gamepadFocusActive = false;
    this._focusIndex = 0;
    this._lastFocusedModalType = null;

    this.modalLayer.addEventListener("click", (e) => {
      if (e.target === this.modalLayer && !this.locked) {
        this.close();
      }
    });
    this.modalLayer.addEventListener("mousemove", () => {
      if (this._gamepadFocusActive) {
        this._gamepadFocusActive = false;
        this._applyFocusClass();
      }
    });
  }

  _getFocusableButtons() {
    return Array.from(this.modalLayer.querySelectorAll("button:not(:disabled)")).filter(
      (el) => el.offsetParent !== null,
    );
  }

  _applyFocusClass() {
    this.modalLayer.querySelectorAll(".gp-focus").forEach((el) => {
      el.classList.remove("gp-focus");
    });
    if (!this._gamepadFocusActive) return;
    const btns = this._getFocusableButtons();
    if (btns.length === 0) return;
    if (this._focusIndex < 0) this._focusIndex = 0;
    if (this._focusIndex >= btns.length) this._focusIndex = btns.length - 1;
    const target = btns[this._focusIndex];
    target.classList.add("gp-focus");
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  setGamepadFocus(enabled) {
    this._gamepadFocusActive = Boolean(enabled);
    if (this._gamepadFocusActive && this.isOpen() && this._lastFocusedModalType !== this.activeType) {
      this._lastFocusedModalType = this.activeType;
      this._selectDefaultFocus();
    }
    this._applyFocusClass();
  }

  _selectDefaultFocus() {
    const btns = this._getFocusableButtons();
    if (btns.length === 0) {
      this._focusIndex = 0;
      return;
    }
    const preferredIds = [
      "scrub-btn",
      "flip-next-card",
      "summary-ok-btn",
      "lost-ok-btn",
      "bring-to-identifier",
      "jump-identifier",
    ];
    for (const id of preferredIds) {
      const idx = btns.findIndex((b) => b.id === id);
      if (idx !== -1) {
        this._focusIndex = idx;
        return;
      }
    }
    const goldIdx = btns.findIndex((b) => b.classList.contains("btn-gold"));
    this._focusIndex = goldIdx !== -1 ? goldIdx : 0;
  }

  navigate(dir) {
    this._gamepadFocusActive = true;
    const btns = this._getFocusableButtons();
    if (btns.length === 0) return;
    const delta = dir === "left" || dir === "up" ? -1 : 1;
    this._focusIndex = (this._focusIndex + delta + btns.length) % btns.length;
    this._applyFocusClass();
  }

  activateFocused() {
    const btns = this._getFocusableButtons();
    if (btns.length === 0) return;
    if (this._focusIndex < 0) this._focusIndex = 0;
    if (this._focusIndex >= btns.length) this._focusIndex = btns.length - 1;
    btns[this._focusIndex].click();
  }

  isScrubButtonFocused() {
    if (this.activeType !== "cleaning") return false;
    if (!this._gamepadFocusActive) {
      return Boolean(this.modalLayer.querySelector("#scrub-btn"));
    }
    const btns = this._getFocusableButtons();
    return btns[this._focusIndex]?.id === "scrub-btn";
  }

  clickBySelector(selector) {
    const el = this.modalLayer.querySelector(selector);
    if (el && !el.disabled) {
      el.click();
    }
  }

  setMarketTab(tab) {
    if (this.activeType !== "market" || this._marketTab === tab) return;
    this._marketTab = tab;
    this._focusIndex = 0;
    this._renderMarket();
  }

  isOpen() {
    return this.activeType !== null;
  }

  close() {
    if (this._scrubRaf) {
      cancelAnimationFrame(this._scrubRaf);
      this._scrubRaf = null;
    }
    this._scrubHeld = false;
    this._scrubKeyHeld = false;
    this.activeType = null;
    this.locked = false;
    this._packSessionCards = [];
    this.modalLayer.classList.remove("open");
    this.modalLayer.innerHTML = "";
    this._focusIndex = 0;
    this._lastFocusedModalType = null;
    this.onStateChange?.();
  }

  setScrubKeyHeld(held) {
    this._scrubKeyHeld = held;
    if (held && this.activeType === "cleaning") {
      this._ensureScrubLoop();
    }
  }

  openCleaning() {
    this.activeType = "cleaning";
    this.locked = false;
    this._scrubHeld = false;
    if (
      !this._selectedDirtyUid ||
      !this.inventory.dirtyVault.some((r) => r.uid === this._selectedDirtyUid)
    ) {
      this._selectedDirtyUid = this.inventory.dirtyVault[0]?.uid || null;
    }
    this._renderCleaning();
  }

  _ensureScrubLoop() {
    if (this._scrubRaf) return;
    this._lastScrubTs = performance.now();
    const tick = (now) => {
      if (this.activeType !== "cleaning" || (!this._scrubHeld && !this._scrubKeyHeld)) {
        this._scrubRaf = null;
        return;
      }
      const dt = Math.min(0.05, (now - this._lastScrubTs) / 1000);
      this._lastScrubTs = now;
      this._applyScrub(dt);
      this._scrubRaf = requestAnimationFrame(tick);
    };
    this._scrubRaf = requestAnimationFrame(tick);
  }

  _applyScrub(dt) {
    if (!this._selectedDirtyUid && this.inventory.dirtyVault.length > 0) {
      this._selectedDirtyUid = this.inventory.dirtyVault[0].uid;
    }
    if (!this._selectedDirtyUid) return;

    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: false,
    });
    const res = this.inventory.advanceCleaning(
      this._selectedDirtyUid,
      dt,
      stats.cleanSpeedMult,
    );
    if (res.found) {
      this.sound.scrub();
    }
    if (res.completed) {
      this.sound.cleanDone();
      this.hud.toast(
        `Cleaned relic stored in Unknown Chest! (${this.inventory.unknownChest.length} ready for Identifier)`,
        "good",
      );
      this._selectedDirtyUid = this.inventory.dirtyVault[0]?.uid || null;
      this._scrubHeld = false;
      this._renderCleaning();
      this.onStateChange?.();
    } else if (res.found) {
      const bar = this.modalLayer.querySelector("#scrub-fill");
      const pct = this.modalLayer.querySelector("#scrub-pct");
      const p = Math.round(res.relic.cleanProgress * 100);
      if (bar) bar.style.width = `${p}%`;
      if (pct) pct.textContent = `${p}%`;
    }
  }

  _renderCleaning() {
    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: false,
    });
    const dirty = this.inventory.dirtyVault;
    const current = dirty.find((r) => r.uid === this._selectedDirtyUid) || dirty[0] || null;
    if (current) this._selectedDirtyUid = current.uid;

    let bodyHtml = "";
    if (!current) {
      bodyHtml = `
        <div class="empty-state">
          <p>No dirty relics waiting on the workbench.</p>
          ${
            this.inventory.unknownChest.length > 0
              ? `<button class="btn btn-gold" id="jump-identifier" type="button">Open Identifier Pack (${this.inventory.unknownChest.length} ready)</button>`
              : `<p class="muted">Descend into the Tomb to plunder relics.</p>`
          }
        </div>
      `;
    } else {
      const pct = Math.round(current.cleanProgress * 100);
      const queueHtml = dirty
        .map(
          (r) => `
          <button class="queue-chip ${r.uid === current.uid ? "active" : ""}" data-uid="${r.uid}" type="button">
            ${getRelicIconSvg(r.defId, { state: "dirty", size: 28 })}
            <span>${Math.round(r.cleanProgress * 100)}%</span>
          </button>
        `,
        )
        .join("");

      bodyHtml = `
        <div class="clean-stage">
          <div class="clean-queue">${queueHtml}</div>
          <div class="clean-bench">
            <div class="clean-icon-wrap">${getRelicIconSvg(current.defId, { state: "dirty", size: 84 })}</div>
            <div class="clean-meta">
              <div class="clean-title">Encrusted ${current.rarity === "gilded" ? "Gilded-Trimmed " : ""}Relic</div>
              <div class="muted">Est. Scrub Time: ${(current.cleanSeconds / stats.cleanSpeedMult).toFixed(1)}s • Unknown Chest: ${this.inventory.unknownChest.length}</div>
              <div class="progress-track">
                <div class="progress-fill" id="scrub-fill" style="width:${pct}%"></div>
                <span class="progress-text" id="scrub-pct">${pct}%</span>
              </div>
              <button class="btn btn-gold btn-large" id="scrub-btn" type="button">
                HOLD OR CLICK TO SCRUB (or hold Space / A)
              </button>
            </div>
          </div>
        </div>
      `;
    }

    this._showFrame(
      "Cleaning Workbench",
      `Scrub encrusted sediment off plundered finds (${Math.round((stats.cleanSpeedMult - 1) * 100)}% speed bonus).`,
      bodyHtml,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#jump-identifier")?.addEventListener("click", () => {
      this.openIdentifier();
    });
    this.modalLayer.querySelectorAll("[data-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._selectedDirtyUid = btn.getAttribute("data-uid");
        this._renderCleaning();
      });
    });

    const scrubBtn = this.modalLayer.querySelector("#scrub-btn");
    if (scrubBtn) {
      const startHold = () => {
        this._scrubHeld = true;
        this._applyScrub(0.28); // instant click feedback
        this._ensureScrubLoop();
      };
      const stopHold = () => {
        this._scrubHeld = false;
      };
      scrubBtn.addEventListener("mousedown", startHold);
      scrubBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        startHold();
      });
      window.addEventListener("mouseup", stopHold, { once: true });
      scrubBtn.addEventListener("mouseleave", stopHold);
      scrubBtn.addEventListener("touchend", stopHold);
    }
  }

  openUnknownChest() {
    this.activeType = "unknown_chest";
    this.locked = false;
    const count = this.inventory.unknownChest.length;
    const icons = this.inventory.unknownChest
      .map(
        (r) => `<div class="chest-item">${getRelicIconSvg(r.defId, { state: "unknown", size: 54 })}<span>Sealed Parcel</span></div>`,
      )
      .join("");

    const body =
      count === 0
        ? `<div class="empty-state"><p>The Unknown Chest is empty.</p><p class="muted">Scrub dirty relics at the Cleaning Station first.</p></div>`
        : `<div class="chest-grid">${icons}</div>
           <div class="chest-actions">
             <button class="btn btn-gold btn-large" id="bring-to-identifier" type="button">
               Bring ${count} Parcel${count > 1 ? "s" : ""} to Identifier Desk (Booster Pack Reveal)
             </button>
           </div>`;

    this._showFrame(
      "Backroom Unknown Chest",
      "Cleaned relics awaiting appraisal by the Identifier.",
      body,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#bring-to-identifier")?.addEventListener("click", () => {
      this.openIdentifier();
    });
  }

  openIdentifier() {
    this.activeType = "identifier";
    this.locked = false;
    this._packSessionCards = [];
    this._renderIdentifier();
  }

  revealOneInPack() {
    if (this.activeType !== "identifier") return;
    if (this.inventory.unknownChest.length === 0) return;
    const relic = this.inventory.revealNextUnknown();
    if (!relic) return;

    this._packSessionCards.push({ relic, justFlipped: true });
    if (relic.rarity === "gilded") {
      this.sound.revealGilded();
    } else {
      this.sound.revealCommon();
    }
    this._renderIdentifier();
    this.onStateChange?.();
  }

  _revealAllInPack() {
    if (this.inventory.unknownChest.length === 0) return;
    this.sound.packOpen();
    let anyGilded = false;
    while (this.inventory.unknownChest.length > 0) {
      const r = this.inventory.revealNextUnknown();
      if (r) {
        if (r.rarity === "gilded") anyGilded = true;
        this._packSessionCards.push({ relic: r, justFlipped: true });
      }
    }
    if (anyGilded) this.sound.revealGilded();
    else this.sound.revealCommon();
    this._renderIdentifier();
    this.onStateChange?.();
  }

  _renderIdentifier() {
    const sealedCount = this.inventory.unknownChest.length;
    const flipped = this._packSessionCards;

    let packHtml = "";
    if (sealedCount === 0 && flipped.length === 0) {
      packHtml = `<div class="empty-state"><p>No cleaned parcels in the Unknown Chest.</p><p class="muted">Clean your dirty relics on the right workbench first.</p></div>`;
    } else {
      const sealedStack =
        sealedCount > 0
          ? `<button class="pack-card-sealed" id="flip-next-card" type="button">
               <div class="pack-seal-count">${sealedCount} LEFT</div>
               ${getRelicIconSvg("unknown", { state: "unknown", size: 78 })}
               <div class="pack-seal-label">CLICK TO RIP & REVEAL</div>
               <div class="muted">(or press Space)</div>
             </button>`
          : "";

      const revealedCards = flipped
        .map(({ relic, justFlipped }) => {
          const isGilded = relic.rarity === "gilded";
          return `
            <div class="reveal-card ${isGilded ? "rarity-gilded" : "rarity-common"} ${justFlipped ? "card-flip-in" : ""}">
              <div class="reveal-rarity">${isGilded ? "★ GILDED" : "COMMON"} • ${relic.conditionLabel}</div>
              <div class="reveal-icon">${getRelicIconSvg(relic.defId, { state: "revealed", size: 64 })}</div>
              <div class="reveal-name">${relic.name}</div>
              <div class="reveal-value">${relic.value}g</div>
              <div class="reveal-tags">${relic.setTag} • Curse: Safe (0%)</div>
              ${
                relic.boostLabel
                  ? `<div class="reveal-boost">Plinth Buff: ${relic.boostLabel}</div>`
                  : `<div class="reveal-boost muted">Sell in Town Market</div>`
              }
            </div>
          `;
        })
        .join("");

      packHtml = `
        <div class="booster-stage">
          ${sealedStack}
          <div class="revealed-tray">${revealedCards}</div>
        </div>
      `;
    }

    const footer = `
      <div class="modal-footer-row">
        ${
          sealedCount > 1
            ? `<button class="btn btn-gold" id="reveal-all-btn" type="button">Reveal All (${sealedCount})</button>`
            : ""
        }
        <button class="btn" id="modal-close-btn" type="button">Done [Esc]</button>
      </div>
    `;

    this._showFrame(
      "Identifier Appraisal — Booster Pack",
      "Flip open sealed parcels to appraise Gold value, condition, and Gilded plinth buffs.",
      packHtml,
      footer,
    );

    // Clear justFlipped flag so next card doesn't re-animate old cards
    for (const item of this._packSessionCards) {
      item.justFlipped = false;
    }

    this.modalLayer.querySelector("#flip-next-card")?.addEventListener("click", () => {
      this.revealOneInPack();
    });
    this.modalLayer.querySelector("#reveal-all-btn")?.addEventListener("click", () => {
      this._revealAllInPack();
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => {
      this.close();
    });
  }

  openPedestals(focusSlot = 0) {
    this.activeType = "pedestals";
    this.locked = false;
    this._renderPedestals(focusSlot);
  }

  _renderPedestals(focusSlot = 0) {
    const plinthCards = this.inventory.pedestals
      .map((relic, idx) => {
        if (!relic) {
          return `
            <div class="plinth-card ${idx === focusSlot ? "plinth-focus" : ""}">
              <div class="plinth-header">Crimson Plinth ${idx + 1}</div>
              <div class="plinth-empty">Empty Velvet Plinth</div>
              <div class="muted">Mount any revealed Gilded relic below for passive buffs.</div>
            </div>
          `;
        }
        return `
          <div class="plinth-card occupied ${idx === focusSlot ? "plinth-focus" : ""}">
            <div class="plinth-header">Crimson Plinth ${idx + 1}</div>
            <div class="plinth-body">
              ${getRelicIconSvg(relic.defId, { state: "revealed", size: 54 })}
              <div>
                <div class="reveal-name">${relic.name}</div>
                <div class="reveal-boost">${relic.boostLabel}</div>
                <div class="muted">${relic.conditionLabel} • Worth ${relic.value}g</div>
              </div>
            </div>
            <button class="btn btn-sm" data-unmount="${idx}" type="button">Return to Vault</button>
          </div>
        `;
      })
      .join("");

    const gildedVault = this.inventory.revealedVault.filter((r) => r.rarity === "gilded");
    const listHtml =
      gildedVault.length === 0
        ? `<div class="empty-state"><p>No unmounted Gilded relics in your vault.</p><p class="muted">Reveal Gilded relics at the Identifier Desk to mount them here.</p></div>`
        : gildedVault
            .map(
              (r) => `
              <div class="vault-row gilded-row">
                ${getRelicIconSvg(r.defId, { state: "revealed", size: 42 })}
                <div class="vault-info">
                  <div><b>${r.name}</b> <span class="badge-gold">${r.conditionLabel}</span></div>
                  <div class="reveal-boost">${r.boostLabel}</div>
                </div>
                <div class="vault-actions">
                  <button class="btn btn-gold btn-sm" data-mount-slot="0" data-mount-uid="${r.uid}" type="button">Mount I</button>
                  <button class="btn btn-gold btn-sm" data-mount-slot="1" data-mount-uid="${r.uid}" type="button">Mount II</button>
                </div>
              </div>
            `,
            )
            .join("");

    this._showFrame(
      "Display Pedestals (Gilded Passive Buffs)",
      "Sell vs. Keep: display Gilded relics for permanent dive & shop buffs instead of selling them.",
      `<div class="plinth-grid">${plinthCards}</div><h4 class="section-sub">Revealed Gilded Relics</h4><div class="vault-list">${listHtml}</div>`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-unmount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unmount"));
        this.inventory.unmountPedestal(idx);
        this.sound.pickup();
        this._renderPedestals(idx);
        this.onStateChange?.();
      });
    });
    this.modalLayer.querySelectorAll("[data-mount-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slot = Number(btn.getAttribute("data-mount-slot"));
        const uid = btn.getAttribute("data-mount-uid");
        if (this.inventory.mountPedestal(slot, uid)) {
          this.sound.revealGilded();
          this._renderPedestals(slot);
          this.onStateChange?.();
        }
      });
    });
  }

  openMarket(initialTab = "sell") {
    this.activeType = "market";
    this.locked = false;
    this._marketTab = initialTab;
    this._renderMarket();
  }

  _renderMarket() {
    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: false,
    });

    const tabsHtml = `
      <div class="market-tabs">
        <button class="tab-btn ${this._marketTab === "sell" ? "active" : ""}" data-tab="sell" type="button">
          Antiquities Buyer (Sell: ${this.inventory.revealedVault.length})
        </button>
        <button class="tab-btn ${this._marketTab === "buy" ? "active" : ""}" data-tab="buy" type="button">
          Expedition Outfitter (Gear & Supplies)
        </button>
        <div class="market-gold-badge">Gold: <b>${this.economy.gold}g</b></div>
      </div>
    `;

    let tabBody = "";
    if (this._marketTab === "sell") {
      const items = this.inventory.revealedVault;
      const commonCount = items.filter((r) => r.rarity === "common").length;
      if (items.length === 0) {
        tabBody = `<div class="empty-state"><p>No identified relics ready to sell.</p><p class="muted">Clean and reveal your plunder at the Compound first.</p></div>`;
      } else {
        const rows = items
          .map(
            (r) => `
            <div class="vault-row ${r.rarity === "gilded" ? "gilded-row" : ""}">
              ${getRelicIconSvg(r.defId, { state: "revealed", size: 42 })}
              <div class="vault-info">
                <div><b>${r.name}</b> <span class="badge">${r.conditionLabel}</span></div>
                ${
                  r.boostLabel
                    ? `<div class="warn-keep">Gilded Passive: ${r.boostLabel} (Keep for pedestals or sell!)</div>`
                    : `<div class="muted">${r.setTag} • Common Find</div>`
                }
              </div>
              <button class="btn btn-gold btn-sm" data-sell-uid="${r.uid}" type="button">Sell +${r.value}g</button>
            </div>
          `,
          )
          .join("");

        tabBody = `
          ${
            commonCount > 1
              ? `<div class="sell-toolbar"><button class="btn btn-gold" id="sell-all-common" type="button">Sell All Common Relics (${commonCount})</button></div>`
              : ""
          }
          <div class="vault-list">${rows}</div>
        `;
      }
    } else {
      // Buy Tab: Consumables + Upgrades
      const consumables = this.inventory.gearData.consumables;
      const consHtml = Object.values(consumables)
        .map((c) => {
          const owned = this.inventory.consumables[c.id] || 0;
          const full = owned >= c.max;
          const canBuy = !full && this.economy.canAfford(c.cost);
          return `
            <div class="shop-card">
              <div class="shop-title">${c.name} <span class="badge">${owned}/${c.max}</span></div>
              <div class="muted">${c.description}</div>
              <button class="btn btn-gold btn-sm" data-buy-cons="${c.id}" ${canBuy ? "" : "disabled"} type="button">
                ${full ? "FULL" : `Buy 1 (${c.cost}g)`}
              </button>
            </div>
          `;
        })
        .join("");

      const upgHtml = this.inventory.gearData.upgrades
        .map((u) => {
          const curTierNum = this.inventory.ownedUpgrades[u.id] || 0;
          const curTier = u.tiers.find((t) => t.tier === curTierNum);
          const nextTier = this.inventory.getNextUpgradeTier(u.id);
          const canBuy = nextTier && this.economy.canAfford(nextTier.cost);
          return `
            <div class="shop-card ${nextTier ? "" : "shop-maxed"}">
              <div class="shop-title">${u.name} <span class="badge">Tier ${curTierNum}/${u.tiers.length}</span></div>
              <div class="muted">${curTier ? `Equipped: ${curTier.name} (${curTier.description})` : "Not yet equipped"}</div>
              ${
                nextTier
                  ? `<div class="next-tier">Next: <b>${nextTier.name}</b> — ${nextTier.description}</div>
                     <button class="btn btn-gold btn-sm" data-buy-upg="${u.id}" ${canBuy ? "" : "disabled"} type="button">
                       Buy Upgrade (${nextTier.cost}g)
                     </button>`
                  : `<div class="badge-gold">MAX TIER EQUIPPED</div>`
              }
            </div>
          `;
        })
        .join("");

      tabBody = `
        <h4 class="section-sub">Expedition Consumables</h4>
        <div class="shop-grid">${consHtml}</div>
        <h4 class="section-sub">Mobility & Gear Upgrades</h4>
        <div class="shop-grid">${upgHtml}</div>
      `;
    }

    this._showFrame(
      "Cairo Town Market",
      stats.saleTipChance > 0
        ? `Customer tip bonus active: +${Math.round(stats.saleTipChance * 100)}% chance for +20% Gold tips.`
        : "Trade appraised relics for Gold and outfit yourself for deeper runs.",
      `${tabsHtml}${tabBody}`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._marketTab = btn.getAttribute("data-tab");
        this._renderMarket();
      });
    });

    this.modalLayer.querySelectorAll("[data-sell-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-sell-uid");
        const relic = this.inventory.removeRevealed(uid);
        if (relic) {
          const res = this.economy.sellRelic(relic, stats.saleTipChance);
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
        const res = this.economy.sellRelic(r, stats.saleTipChance);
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
  }

  openExtractionSummary(bankedList, divesCompleted) {
    this.activeType = "summary";
    this.locked = true;
    const rows =
      bankedList.length === 0
        ? `<p class="muted">You escaped empty-handed, but alive to dive again.</p>`
        : `<div class="summary-grid">${bankedList
            .map(
              (r) => `
              <div class="summary-chip ${r.rarity === "gilded" ? "chip-gilded" : ""}">
                ${getRelicIconSvg(r.defId, { state: "dirty", size: 36 })}
                <span>${r.rarity === "gilded" ? "Gilded Find" : "Dirty Relic"}</span>
              </div>
            `,
            )
            .join("")}</div>`;

    this._showFrame(
      "Extraction Successful!",
      `Expedition #${divesCompleted} cleared. ${bankedList.length} relic${bankedList.length === 1 ? "" : "s"} banked to your Cleaning Station.`,
      rows,
      `<button class="btn btn-gold btn-large" id="summary-ok-btn" type="button">Return to Surface Hub</button>`,
    );

    this.modalLayer.querySelector("#summary-ok-btn")?.addEventListener("click", () => this.close());
  }

  openExpeditionLost(lostList) {
    this.activeType = "lost";
    this.locked = true;
    const rows =
      lostList.length === 0
        ? `<p class="muted">Your satchel was empty, and your compound gear remains intact.</p>`
        : `<p class="warn-keep">Lost ${lostList.length} unbanked relic${lostList.length === 1 ? "" : "s"} in the collapse:</p>
           <div class="summary-grid">${lostList
             .map(
               (r) => `
               <div class="summary-chip chip-lost">
                 ${getRelicIconSvg(r.defId, { state: "dirty", size: 34 })}
                 <span>Unbanked Relic</span>
               </div>
             `,
             )
             .join("")}</div>`;

    this._showFrame(
      "Expedition Lost!",
      "You collapsed inside Stratum 1. 100% of unbanked satchel loot was lost — Gold, gear upgrades, and Compound vaults are safe.",
      rows,
      `<button class="btn btn-gold btn-large" id="lost-ok-btn" type="button">Wake at Surface Hub</button>`,
    );

    this.modalLayer.querySelector("#lost-ok-btn")?.addEventListener("click", () => this.close());
  }

  openHelp({ divesCompleted, mode }) {
    this.activeType = "help";
    this.locked = false;
    const body = `
      <div class="help-grid">
        <div>
          <h4>Keyboard &amp; Mouse</h4>
          <ul class="help-list">
            <li><b>A / D</b> or <b>← / →</b> — Run</li>
            <li><b>W / ↑ / Space</b> — Jump (tap again mid-air with Jump Boots)</li>
            <li><b>S / ↓ + Space</b> — Drop through scaffold platforms</li>
            <li><b>Shift</b> or <b>K</b> — Dodge-roll (i-frames)</li>
            <li><b>Left Click</b> or <b>J</b> — Pickaxe swing (damages &amp; knocks back Scarabs)</li>
            <li><b>Q / F</b> or <b>Right Click</b> — Toss Flare (stuns Scarabs &amp; Curse Stalkers)</li>
            <li><b>G / L</b> or <b>Middle Click</b> — Grapple Hook (zip to walls or yank relics)</li>
            <li><b>E</b> — Interact with Stations, Rope, or Puzzle Obelisk</li>
            <li><b>X</b> — Drop last satchel slot (while in Tomb)</li>
          </ul>
          <h4 style="margin-top:12px;">Controller (Xbox / PlayStation)</h4>
          <ul class="help-list">
            <li><b>Left Stick / D-Pad</b> — Move, peek down, navigate menus</li>
            <li><b>Right Stick</b> — 360° aim (Pickaxe, Flare, Grapple)</li>
            <li><b>A / ✕</b> — Jump, boost jump, confirm / hold to scrub</li>
            <li><b>Down + A / ✕</b> — Drop through scaffold platforms</li>
            <li><b>B / ○</b> or <b>RB / R1</b> — Dodge-roll (B also closes menus)</li>
            <li><b>X / □</b> — Pickaxe swing (also Reveal All / Sell All Common)</li>
            <li><b>Y / △</b> — Interact (Tomb, Stations, Rope, Obelisk)</li>
            <li><b>LB / L1</b> or <b>LT / L2</b> — Toss Flare (prev tab in Market)</li>
            <li><b>RT / R2</b> — Fire Grapple Hook (next tab in Market)</li>
            <li><b>View / Share</b> — Drop last satchel slot</li>
            <li><b>Menu / Options</b> — Field Manual / Resume</li>
            <li><b>R3</b> — Mute / Unmute sound</li>
          </ul>
        </div>
        <div>
          <h4>Expedition Stats</h4>
          <p>Current Location: <b>${mode === "TOMB" ? "Stratum 1: Outer Sand" : "Cairo Surface Hub"}</b></p>
          <p>Successful Extractions: <b>${divesCompleted}</b></p>
          <p>Gold: <b>${this.economy.gold}g</b></p>
          <p>Total Earned: <b>${this.economy.totalGoldEarned}g</b></p>
          <h4 style="margin-top:12px;">Core Loop</h4>
          <p class="muted">1. Descend the Tomb in the center and reach the Extraction Rope at the bottom before the tomb's guardians awaken.<br/>2. Walk Left to your Compound: Scrub dirty relics → Unknown Chest → Identifier Booster Pack → Mount Gilded buffs.<br/>3. Walk Right to Town Market: Sell relics & buy Speed Shoes / Jump Boots.</p>
        </div>
      </div>
    `;

    this._showFrame(
      "Antiquarian Field Manual",
      "Plunder the Tomb — MVP Vertical Slice",
      body,
      `<button class="btn btn-gold" id="modal-close-btn" type="button">Resume [Esc / B]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
  }

  _showFrame(title, subtitle, bodyHtml, footerHtml) {
    this.modalLayer.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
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
    this._applyFocusClass();
  }
}

import { getRelicIconSvg } from "../render/RelicIcons.js";
import { isPassiveRarity } from "../systems/Inventory.js";

function rarityLabel(rarity) {
  if (rarity === "mythic") return "✦ MYTHIC";
  if (rarity === "royal") return "★★ ROYAL";
  if (rarity === "gilded") return "★ GILDED";
  return "COMMON";
}

function rarityClass(rarity, prefix = "rarity") {
  if (rarity === "mythic" || rarity === "royal" || rarity === "gilded") {
    return `${prefix}-${rarity}`;
  }
  return `${prefix}-common`;
}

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
    this._packSessionCards = []; // cards revealed in current Identifier session
    this._marketTab = "sell";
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
      "guide-unlock-btn",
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
    this.activeType = null;
    this.locked = false;
    this._packSessionCards = [];
    this.modalLayer.classList.remove("open");
    this.modalLayer.innerHTML = "";
    this._focusIndex = 0;
    this._lastFocusedModalType = null;
    this.onStateChange?.();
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
        ? `<div class="empty-state"><p>The Unknown Chest is empty.</p><p class="muted">Drop dirty relics at the Cleaning Station first.</p></div>`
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
    if (isPassiveRarity(relic.rarity)) {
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
    let anyPassive = false;
    while (this.inventory.unknownChest.length > 0) {
      const r = this.inventory.revealNextUnknown();
      if (r) {
        if (isPassiveRarity(r.rarity)) anyPassive = true;
        this._packSessionCards.push({ relic: r, justFlipped: true });
      }
    }
    if (anyPassive) this.sound.revealGilded();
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
          const curseLine = relic.cursed
            ? `<div class="badge-curse">☠ ${relic.curseName}: ${relic.curseDescription}</div>`
            : `<div class="reveal-tags">${relic.setTag} • Curse: Safe</div>`;
          return `
            <div class="reveal-card ${rarityClass(relic.rarity, "rarity")} ${justFlipped ? "card-flip-in" : ""}">
              <div class="reveal-rarity">${rarityLabel(relic.rarity)} • ${relic.conditionLabel}</div>
              <div class="reveal-icon">${getRelicIconSvg(relic.defId, { state: "revealed", size: 64 })}</div>
              <div class="reveal-name">${relic.name}</div>
              <div class="reveal-value">${relic.value}g</div>
              ${curseLine}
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

  openPedestals() {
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

    const slotCards = [];
    for (let idx = 0; idx < max; idx++) {
      const relic = this.inventory.pedestals[idx];
      if (relic) {
        slotCards.push(`
          <div class="plinth-card occupied">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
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
        `);
      } else {
        slotCards.push(`
          <div class="plinth-card">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
            <div class="plinth-empty">Empty Slot</div>
            <div class="muted">Select a Gilded relic below to mount it here.</div>
          </div>
        `);
      }
    }

    slotCards.push(`
      <div class="plinth-card plinth-buy">
        <div class="plinth-header">Pedestal #${max + 1}</div>
        <div class="plinth-empty">Locked Slot</div>
        <div class="muted">Expand your display to stack another passive buff.</div>
        <button class="btn btn-gold btn-sm" id="buy-pedestal-btn" ${canAffordNext ? "" : "disabled"} type="button">
          Buy Pedestal (${nextCost}g)
        </button>
      </div>
    `);

    const plinthCards = slotCards.join("");

    const passiveVault = this.inventory.revealedVault.filter((r) => isPassiveRarity(r.rarity));
    const listHtml =
      passiveVault.length === 0
        ? `<div class="empty-state"><p>No unmounted Gilded, Royal, or Mythic relics in your vault.</p><p class="muted">Reveal passive relics at the Identifier Desk to mount them here.</p></div>`
        : passiveVault
            .map((r) => {
              const rowCls =
                r.rarity === "mythic"
                  ? "mythic-row"
                  : r.rarity === "royal"
                    ? "royal-row"
                    : "gilded-row";
              const curseTag = r.cursed
                ? `<div class="badge-curse">☠ ${r.curseName}: ${r.curseDescription}</div>`
                : "";
              return `
              <div class="vault-row ${rowCls}">
                ${getRelicIconSvg(r.defId, { state: "revealed", size: 42 })}
                <div class="vault-info">
                  <div><b>${r.name}</b> <span class="badge-gold">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                  <div class="reveal-boost">${r.boostLabel}</div>
                  ${curseTag}
                </div>
                <div class="vault-actions">
                  <button class="btn btn-gold btn-sm" data-mount-uid="${r.uid}" ${hasOpenSlot ? "" : "disabled"} type="button">
                    ${hasOpenSlot ? "Mount" : "Pedestals Full"}
                  </button>
                </div>
              </div>
            `;
            })
            .join("");

    this._showFrame(
      `Relic Display Pedestals (${mountedCount}/${max} Active)`,
      "Mount Gilded, Royal, or Mythic relics for permanent stacked passive buffs. Buy extra pedestals with Gold.",
      `<div class="plinth-grid">${plinthCards}</div><h4 class="section-sub">Revealed Passive Relics</h4><div class="vault-list">${listHtml}</div>`,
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
    this.modalLayer.querySelectorAll("[data-unmount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unmount"));
        this.inventory.unmountPedestal(idx);
        this.sound.pickup();
        this._renderPedestals();
        this.onStateChange?.();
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
          .map((r) => {
            const rowCls =
              r.rarity === "mythic"
                ? "mythic-row"
                : r.rarity === "royal"
                  ? "royal-row"
                  : r.rarity === "gilded"
                    ? "gilded-row"
                    : "";
            const curseTag = r.cursed
              ? `<div class="badge-curse">☠ ${r.curseName}: ${r.curseDescription}</div>`
              : "";
            return `
            <div class="vault-row ${rowCls}">
              ${getRelicIconSvg(r.defId, { state: "revealed", size: 42 })}
              <div class="vault-info">
                <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                ${
                  r.boostLabel
                    ? `<div class="warn-keep">${r.boostLabel} (Keep for pedestals or sell!)</div>`
                    : `<div class="muted">${r.setTag} • Common Find</div>`
                }
                ${curseTag}
              </div>
              <button class="btn btn-gold btn-sm" data-sell-uid="${r.uid}" type="button">Sell +${r.value}g</button>
            </div>
          `;
          })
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

      const kineticSlots = [
        { key: "boots", label: "Boots" },
        { key: "grapple", label: "Grapple" },
        { key: "pickaxe", label: "Pickaxe" },
        { key: "flares", label: "Flares" },
        { key: "satchel", label: "Satchel" },
      ];
      const allKinetic = this.inventory.getKineticGearList();
      const kineticHtml = kineticSlots
        .map((slot) => {
          const items = allKinetic.filter((g) => g.slot === slot.key);
          const equippedId = this.inventory.equippedGear[slot.key];
          const cards = items
            .map((g) => {
              const owned = this.inventory.ownedGear.has(g.id);
              const equipped = equippedId === g.id;
              const canBuy = !owned && this.economy.canAfford(g.cost);
              const tierCls = `badge-tier-${g.tier.toLowerCase()}`;
              let actionBtn = "";
              if (equipped) {
                actionBtn = `<button class="btn btn-sm" data-equip-kgear="${slot.key}:" type="button">Equipped ✓ (Unequip)</button>`;
              } else if (owned) {
                actionBtn = `<button class="btn btn-gold btn-sm" data-equip-kgear="${slot.key}:${g.id}" type="button">Equip</button>`;
              } else {
                actionBtn = `<button class="btn btn-gold btn-sm" data-buy-kgear="${g.id}" ${canBuy ? "" : "disabled"} type="button">Buy (${g.cost}g)</button>`;
              }
              return `
                <div class="shop-card ${equipped ? "gilded-row" : ""}">
                  <div class="shop-title">${g.name} <span class="badge ${tierCls}">${g.tier}</span></div>
                  <div class="muted">${g.description}</div>
                  ${actionBtn}
                </div>
              `;
            })
            .join("");
          return `<div class="gear-slot-heading">${slot.label}</div><div class="shop-grid">${cards}</div>`;
        })
        .join("");

      tabBody = `
        <h4 class="section-sub">Expedition Consumables</h4>
        <div class="shop-grid">${consHtml}</div>
        <h4 class="section-sub">Mobility & Gear Upgrades</h4>
        <div class="shop-grid">${upgHtml}</div>
        <h4 class="section-sub">Kinetic Expedition Gear (Equip 1 per Slot)</h4>
        ${kineticHtml}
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

    this.modalLayer.querySelectorAll("[data-buy-kgear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy-kgear");
        const res = this.inventory.buyKineticGear(id, this.economy);
        if (res.ok) {
          this.sound.revealGilded();
          this.hud.toast(`Purchased & equipped ${res.def.name}!`, "good");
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

  openExtractionSummary(bankedList, divesCompleted) {
    this.activeType = "summary";
    this.locked = true;
    const rows =
      bankedList.length === 0
        ? `<p class="muted">You escaped empty-handed, but alive to dive again.</p>`
        : `<div class="summary-grid">${bankedList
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
              return `
              <div class="summary-chip ${chipCls}">
                ${getRelicIconSvg(r.defId, { state: "dirty", size: 36 })}
                <span>${label}</span>
              </div>
            `;
            })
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

  openPyramidGuide() {
    this.activeType = "guide";
    this.locked = false;

    const offer = this.inventory.getNextDelveOffer(this.economy.gold);
    const strata = this.inventory.getAllStrata();

    let dialogueHtml = "";
    if (!offer.next) {
      dialogueHtml = `
        <div class="vault-row gilded-row" style="margin-bottom:12px;">
          <div class="vault-info">
            <div><b>“Every passage beneath the Great Pyramid is charted, Antiquarian.”</b></div>
            <div class="muted">You have unlocked every delve bracket through ${strata[strata.length - 1]?.name || "the Royal Necropolis"}.</div>
          </div>
        </div>
      `;
    } else if (offer.requirementMet) {
      const cost = offer.next.unlockGold || 0;
      dialogueHtml = `
        <div class="vault-row gilded-row" style="margin-bottom:12px;">
          <div class="vault-info">
            <div><b>“Your ${offer.next.requiredStationName} is ready — I can guide you deeper into ${offer.next.name}.”</b></div>
            <div class="muted">Charting the lower shaft takes <b>${cost}g</b> for ropes, survey torches, and clearance.</div>
          </div>
          <div class="vault-actions">
            <button class="btn btn-gold" id="guide-unlock-btn" type="button" ${offer.canAfford ? "" : "disabled"}>
              Chart Passage (${cost}g)
            </button>
          </div>
        </div>
      `;
    } else {
      dialogueHtml = `
        <div class="vault-row" style="margin-bottom:12px;">
          <div class="vault-info">
            <div><b>“I stay on the surface, friend — I only guide crews prepared for what lies below.”</b></div>
            <div class="muted">Unlock <b>${offer.next.requiredStationName}</b> in your Compound first, and I will offer passage into <b>${offer.next.name}</b>.</div>
          </div>
        </div>
      `;
    }

    const listHtml = strata
      .map((s) => {
        const isUnlocked = s.index <= this.inventory.unlockedStratum;
        const isNextReady = offer.next && offer.next.index === s.index && offer.requirementMet;
        let statusBadge = `<span class="badge">LOCKED</span>`;
        if (isUnlocked && s.playable) {
          statusBadge = `<span class="badge-gold">OPEN</span>`;
        } else if (isUnlocked && !s.playable) {
          statusBadge = `<span class="badge" style="background:rgba(242,201,76,0.2);color:#f2c94c;">COMING SOON</span>`;
        } else if (isNextReady) {
          statusBadge = `<span class="badge" style="background:rgba(77,182,172,0.25);color:#4db6ac;">READY (${s.unlockGold}g)</span>`;
        }

        const reqText = s.requiredStationName
          ? `Requires: <b>${s.requiredStationName}</b>`
          : "Starting Bracket";
        const tileSummary = s.tileConfig?.summary
          ? `<div class="muted">Universal Tiles: ${s.tileConfig.summary}</div>`
          : "";
        const themeLine =
          !s.playable && s.plannedTheme
            ? `<div class="muted">Biome &amp; Foes: ${s.plannedTheme}</div>`
            : "";

        return `
          <div class="vault-row ${isUnlocked ? "gilded-row" : ""}">
            <div class="vault-info">
              <div><b>${s.name}</b> ${statusBadge}</div>
              <div class="muted">${reqText} &bull; ${s.description}</div>
              ${tileSummary}
              ${themeLine}
            </div>
          </div>
        `;
      })
      .join("");

    this._showFrame(
      "Pyramid Expedition Guide",
      `Surface Scout &amp; Shaft Navigator &bull; Your Gold: ${this.economy.gold}g`,
      `${dialogueHtml}<h4 class="section-sub">Delve Depth Brackets (Strata 1–5)</h4><div class="vault-list">${listHtml}</div>`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#guide-unlock-btn")?.addEventListener("click", () => {
      const res = this.inventory.unlockNextDelve(this.economy);
      if (res.ok) {
        this.sound.coin();
        this.sound.doorOpen();
        this.hud.toast(
          `${res.stratum.name} charted! (Full biome & enemies coming in a future update.)`,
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
            <li><b>Right Click</b> or <b>F / C</b> — Fire Double-Barrel Shotgun (faces &amp; auto-aims nearest enemy)</li>
            <li><b>R</b> — Reload Shotgun</li>
            <li><b>Left Click</b> or <b>J</b> — Pickaxe swing (faces &amp; auto-aims nearest enemy)</li>
            <li><b>Q</b> — Toss Flare (stuns enemies &amp; Curse Stalkers)</li>
            <li><b>G / L</b> or <b>Middle Click</b> — Grapple Hook (zip to walls or yank relics)</li>
            <li><b>E</b> — Interact with Stations or Extraction Rope</li>
          </ul>
          <h4 style="margin-top:12px;">Controller (Xbox / PlayStation)</h4>
          <ul class="help-list">
            <li><b>Left Stick / D-Pad</b> — Move, navigate menus</li>
            <li><b>Right Stick</b> — Aim Flare / Grapple (Shotgun &amp; Pickaxe auto-aim nearest enemy in front)</li>
            <li><b>A / ✕</b> — Jump, boost jump, confirm / flip card</li>
            <li><b>Down + A / ✕</b> — Drop through scaffold platforms</li>
            <li><b>B / ○</b> — Dodge-roll (also closes menus)</li>
            <li><b>RB / R1</b> — Fire Shotgun (also next tab in Market)</li>
            <li><b>L3</b> — Reload Shotgun</li>
            <li><b>X / □</b> — Pickaxe swing (also Reveal All / Sell All Common)</li>
            <li><b>Y / △</b> — Interact (Tomb, Stations, Rope)</li>
            <li><b>LB / L1</b> or <b>LT / L2</b> — Toss Flare (prev tab in Market)</li>
            <li><b>RT / R2</b> — Fire Grapple Hook (next tab in Market)</li>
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
          <p class="muted">1. Descend the Tomb in the center and reach the Extraction Rope at the bottom before the tomb's guardians awaken.<br/>2. Walk Left to your Compound: Press Interact at the Cleaning Station to wash your bag → Unknown Chest → Identifier Booster Pack → Mount Gilded buffs.<br/>3. Walk Right to Town Market: Sell relics & buy Speed Shoes / Jump Boots.</p>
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

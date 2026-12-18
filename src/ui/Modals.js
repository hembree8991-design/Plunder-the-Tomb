import { getRelicIconSvg } from "../render/RelicIcons.js";
import {
  SHOP_RARITY_WEIGHTS,
  STAFF_DEFS,
  isPassiveRarity,
} from "../systems/Inventory.js";

function rarityLabel(rarity) {
  if (rarity === "cursed") return "☠ FORBIDDEN";
  if (rarity === "mythic") return "✦ MYTHIC";
  if (rarity === "royal") return "★★ ROYAL";
  if (rarity === "gilded") return "★ RARE";
  return "COMMON";
}

function rarityClass(rarity, prefix = "rarity") {
  if (rarity === "mythic" || rarity === "royal" || rarity === "gilded") {
    return `${prefix}-${rarity}`;
  }
  return `${prefix}-common`;
}

export class Modals {
  constructor(
    modalLayer,
    {
      economy,
      inventory,
      playerStats,
      sound,
      hud,
      onStateChange,
      onDiveNow,
      onRestartDive,
      onAbandonDive,
      onResetExpedition,
      onOpenMainMenu,
      getSettings,
      onUpdateSettings,
    },
  ) {
    this.modalLayer = modalLayer;
    this.economy = economy;
    this.inventory = inventory;
    this.playerStats = playerStats;
    this.sound = sound;
    this.hud = hud;
    this.onStateChange = onStateChange;
    this.onDiveNow = onDiveNow;
    this.onRestartDive = onRestartDive;
    this.onAbandonDive = onAbandonDive;
    this.onResetExpedition = onResetExpedition;
    this.onOpenMainMenu = onOpenMainMenu;
    this.getSettings = getSettings;
    this.onUpdateSettings = onUpdateSettings;

    this.activeType = null;
    this.locked = false; // summary/death modals require explicit button click
    this._openedFromMenu = false;
    this._confirmAction = null;
    this._marketTab = "sell";
    this._sellSubTab = "identified";
    this._suppliesSubTab = "upgrades";
    this._buyPage = 0;
    this._sellPage = 0;
    this._invTab = "items";
    this._statsSubTab = "upgrades";
    this._invItemFilter = "vault";
    this._invPage = 0;
    this._invMode = "SURFACE";
    this._pedPage = 0;
    this._pedStoreFilter = "vault";
    this._pedStorePage = 0;
    this._summaryPage = 0;
    this._summaryData = null;
    this._lostPage = 0;
    this._lostData = null;
    this._gamepadFocusActive = false;
    this._focusIndex = 0;
    this._lastFocusedModalType = null;
    this._menuSettingsTab = "audio";
    this._menuContext = null;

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
      "menu-resume-btn",
      "guide-unlock-btn",
      "summary-ok-btn",
      "lost-ok-btn",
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

  cycleMarketTab(delta) {
    if (this.activeType !== "market") return;
    const tabs = ["sell", "buy", "supplies"];
    const idx = tabs.indexOf(this._marketTab);
    const next = tabs[(idx + delta + tabs.length) % tabs.length];
    this.setMarketTab(next);
  }

  setInventoryTab(tab) {
    if (this.activeType !== "inventory" || this._invTab === tab) return;
    this._invTab = tab;
    this._focusIndex = 0;
    this._renderInventory();
  }

  cycleInventoryTab(delta) {
    if (this.activeType !== "inventory") return;
    const tabs = ["items", "gear", "stats"];
    const idx = tabs.indexOf(this._invTab);
    const next = tabs[(idx + delta + tabs.length) % tabs.length];
    this.setInventoryTab(next);
  }

  _paginate(list, page, perPage) {
    const totalPages = Math.max(1, Math.ceil(list.length / perPage));
    const clamped = Math.max(0, Math.min(page, totalPages - 1));
    const start = clamped * perPage;
    return {
      items: list.slice(start, start + perPage),
      page: clamped,
      totalPages,
    };
  }

  _pagerHtml(page, totalPages, attrName) {
    if (totalPages <= 1) return "";
    return `
      <div class="pager-row">
        <button class="btn btn-sm" data-${attrName}="${page - 1}" ${page <= 0 ? "disabled" : ""} type="button">◀ Prev</button>
        <span>Page ${page + 1} / ${totalPages}</span>
        <button class="btn btn-sm" data-${attrName}="${page + 1}" ${page >= totalPages - 1 ? "disabled" : ""} type="button">Next ▶</button>
      </div>
    `;
  }

  isOpen() {
    return this.activeType !== null;
  }

  close() {
    this.activeType = null;
    this.locked = false;
    this._openedFromMenu = false;
    this._confirmAction = null;
    this.modalLayer.classList.remove("open");
    this.modalLayer.innerHTML = "";
    this._focusIndex = 0;
    this._lastFocusedModalType = null;
    this.onStateChange?.();
  }

  openInventory({ mode = "SURFACE" } = {}) {
    this.activeType = "inventory";
    this.locked = false;
    this._invMode = mode;
    this._invTab = "items";
    this._invItemFilter = mode === "TOMB" ? "satchel" : "vault";
    this._invPage = 0;
    this._renderInventory();
  }

  _renderInventory() {
    const inv = this.inventory;
    const stats = this.playerStats.compute({
      ownedUpgrades: inv.ownedUpgrades,
      pedestals: inv.pedestals,
      equippedGear: inv.equippedGear,
      inTomb: this._invMode === "TOMB",
      satchelSlotsUsed: inv.getSatchelUsedSlots(),
    });
    const cabCap = inv.getCabinetCapacity();

    const tabsHtml = `
      <div class="market-tabs">
        <span class="pad-hint">LB</span>
        <button class="tab-btn ${this._invTab === "items" ? "active" : ""}" data-inv-tab="items" type="button">
          Relics (${inv.revealedVault.length + inv.unknownChest.length + inv.cabinet.length + inv.satchel.length})
        </button>
        <button class="tab-btn ${this._invTab === "gear" ? "active" : ""}" data-inv-tab="gear" type="button">
          Gear (${inv.ownedGear.size})
        </button>
        <button class="tab-btn ${this._invTab === "stats" ? "active" : ""}" data-inv-tab="stats" type="button">
          Upgrades (${inv.getOwnedUpgradeTierCount()})
        </button>
        <span class="pad-hint">RB</span>
        <div class="market-gold-badge">Gold: <b>${this.economy.gold}g</b></div>
      </div>
    `;

    let tabBody = "";
    if (this._invTab === "items") {
      const sourceList =
        this._invItemFilter === "unidentified"
          ? inv.unknownChest
          : this._invItemFilter === "cabinet"
            ? inv.cabinet
            : this._invItemFilter === "satchel"
              ? inv.satchel
              : inv.revealedVault;
      const paged = this._paginate(sourceList, this._invPage, 6);
      this._invPage = paged.page;

      const filterBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row">
            <button class="tab-btn btn-sm ${this._invItemFilter === "vault" ? "active" : ""}" data-inv-filter="vault" type="button">
              Vault (${inv.revealedVault.length})
            </button>
            <button class="tab-btn btn-sm ${this._invItemFilter === "unidentified" ? "active" : ""}" data-inv-filter="unidentified" type="button">
              Unidentified (${inv.unknownChest.length})
            </button>
            <button class="tab-btn btn-sm ${this._invItemFilter === "cabinet" ? "active" : ""}" data-inv-filter="cabinet" type="button">
              Cabinets (${inv.cabinet.length}/${cabCap})
            </button>
            <button class="tab-btn btn-sm ${this._invItemFilter === "satchel" ? "active" : ""}" data-inv-filter="satchel" type="button">
              Satchel (${inv.satchel.length})
            </button>
          </div>
          ${this._pagerHtml(paged.page, paged.totalPages, "inv-page")}
        </div>
      `;

      let cardsHtml = "";
      if (paged.items.length === 0) {
        const emptyMsg =
          this._invItemFilter === "unidentified"
            ? "No cleaned unidentified relics waiting."
            : this._invItemFilter === "cabinet"
              ? `No relics stored in Under-Case Cabinets (${inv.cabinet.length}/${cabCap}).`
              : this._invItemFilter === "satchel"
                ? "Your dive satchel is currently empty."
                : "No identified relics in your vault yet.";
        cardsHtml = `<div class="empty-state"><p class="muted">${emptyMsg}</p></div>`;
      } else if (this._invItemFilter === "unidentified") {
        cardsHtml = `<div class="console-grid-2">${paged.items
          .map(
            (r) => `
              <div class="vault-row compact-row">
                ${getRelicIconSvg(r.defId, { state: "unknown", size: 36 })}
                <div class="vault-info">
                  <div><b>Unidentified Relic</b> <span class="badge">Cleaned</span></div>
                  <div class="muted">Quick-sell at Market for ${inv.getUnidentifiedSellValue(r)}g (40%) or identify for full value</div>
                </div>
              </div>
            `,
          )
          .join("")}</div>`;
      } else if (this._invItemFilter === "satchel") {
        cardsHtml = `<div class="console-grid-2">${paged.items
          .map((r) => {
            const rowCls =
              r.rarity === "mythic"
                ? "mythic-row"
                : r.rarity === "royal"
                  ? "royal-row"
                  : r.rarity === "gilded"
                    ? "gilded-row"
                    : "";
            return `
              <div class="vault-row compact-row ${rowCls}">
                ${getRelicIconSvg(r.defId, { state: "dirty", size: 36 })}
                <div class="vault-info">
                  <div><b>${rarityLabel(r.rarity)}</b></div>
                  <div class="muted">Unappraised Dive Loot${r.cursed ? " • ☠ Cursed" : ""}</div>
                </div>
              </div>
            `;
          })
          .join("")}</div>`;
      } else {
        const isCab = this._invItemFilter === "cabinet";
        cardsHtml = `<div class="console-grid-2">${paged.items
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
              ? `<div class="badge-curse">☠ ${r.curseName}</div>`
              : "";
            return `
              <div class="vault-row compact-row ${rowCls}">
                ${getRelicIconSvg(r.defId, { state: "revealed", size: 36 })}
                <div class="vault-info">
                  <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                  <div class="${r.boostLabel ? "reveal-boost" : "muted"}">
                    ${r.boostLabel ? r.boostLabel : r.setTag} • ${r.value}g
                  </div>
                  ${curseTag}
                </div>
                ${isCab ? `<span class="badge-gold">Protected</span>` : ""}
              </div>
            `;
          })
          .join("")}</div>`;
      }

      const cleaningCount =
        inv.dirtyVault.length + inv.getActiveCleaningCount() + inv.cleanedReady.length;
      const idCount = inv.getTotalIdentifyCount();
      const curseCount = inv.getTotalExorciseCount();
      const staffChips = STAFF_DEFS.map((s) => {
        const hired = inv.hasStaff(s.id);
        return `<span class="inv-pipe-pill ${hired ? "hired" : ""}">${s.label}: ${hired ? "✓" : "Manual"}</span>`;
      }).join("");

      tabBody = `
        ${filterBar}
        <div style="flex:1;min-height:0;">${cardsHtml}</div>
        <div class="inv-pipeline-strip" style="margin-top:8px;margin-bottom:0;">
          <span class="inv-pipe-pill">Dirty/Wash: <b>${cleaningCount}</b></span>
          <span class="inv-pipe-pill">Sealed/ID: <b>${idCount}</b></span>
          <span class="inv-pipe-pill">Cursed/Purify: <b>${curseCount}</b></span>
          ${staffChips}
        </div>
      `;
    } else if (this._invTab === "gear") {
      const kineticSlots = [
        { key: "boots", label: "Boots" },
        { key: "grapple", label: "Grapple" },
        { key: "pickaxe", label: "Pickaxe" },
        { key: "flares", label: "Flares" },
        { key: "satchel", label: "Satchel" },
      ];
      const canSwap = this._invMode === "SURFACE";

      const coreSlotMap = {
        boots: ["speed_shoes", "jump_boots"],
        pickaxe: ["pickaxe"],
      };
      const getCoreForSlot = (slotKey) => {
        const ids = coreSlotMap[slotKey] || [];
        return ids
          .map((uid) => {
            const def = inv.gearData.upgrades.find((u) => u.id === uid);
            const tNum = inv.ownedUpgrades[uid] || 0;
            const tier = def?.tiers.find((t) => t.tier === tNum);
            return tier ? `${tier.name} (T${tNum}/${def.tiers.length})` : null;
          })
          .filter(Boolean);
      };

      const slotCards = kineticSlots
        .map((slot) => {
          const equippedId = inv.equippedGear[slot.key];
          const equippedDef = equippedId ? inv.getKineticGearDef(equippedId) : null;
          const ownedInSlot = inv
            .getKineticGearList()
            .filter((g) => g.slot === slot.key && inv.ownedGear.has(g.id));
          const coreNames = getCoreForSlot(slot.key);
          const coreTagHtml =
            coreNames.length > 0
              ? `<div class="reveal-boost" style="font-size:11px;">Core: <b>${coreNames.join(" • ")}</b></div>`
              : "";

          let swapHtml = "";
          if (ownedInSlot.length > 0 && canSwap) {
            const opts = ownedInSlot
              .map(
                (g) =>
                  `<option value="${g.id}" ${g.id === equippedId ? "selected" : ""}>${g.name} (${g.tier})</option>`,
              )
              .join("");
            swapHtml = `
              <select class="console-select" data-inv-equip-select="${slot.key}" aria-label="Equip ${slot.label}">
                <option value="" ${!equippedId ? "selected" : ""}>-- Unequipped --</option>
                ${opts}
              </select>
            `;
          } else if (ownedInSlot.length > 0 && !canSwap) {
            swapHtml = `<div class="muted" style="font-size:11px;">Swap gear on Surface (${ownedInSlot.length} owned)</div>`;
          }

          return `
            <div class="inv-slot-card compact-card ${equippedDef || coreNames.length > 0 ? "gilded-row" : ""}">
              <div class="shop-title">
                <span>${slot.label}</span>
                ${
                  equippedDef
                    ? `<span class="badge badge-tier-${equippedDef.tier.toLowerCase()}">${equippedDef.tier}</span>`
                    : coreNames.length > 0
                      ? `<span class="badge-gold">CORE</span>`
                      : `<span class="badge">Empty</span>`
                }
              </div>
              <div class="muted" style="font-size:11px;line-height:1.25;">
                ${equippedDef ? `<b>${equippedDef.name}</b> — ${equippedDef.description}` : coreNames.length > 0 ? "Core upgrade active" : "Empty — buy at Market"}
              </div>
              ${coreTagHtml}
              ${swapHtml}
            </div>
          `;
        })
        .join("");

      const ownedCorePills = inv.gearData.upgrades
        .map((u) => {
          const tNum = inv.ownedUpgrades[u.id] || 0;
          if (tNum <= 0) return "";
          const tier = u.tiers.find((t) => t.tier === tNum);
          return `<span class="inv-pipe-pill hired">${u.name}: <b>${tier?.name || `T${tNum}`} (${tNum}/${u.tiers.length})</b></span>`;
        })
        .filter(Boolean)
        .join("");

      tabBody = `
        <h4 class="section-sub">Kinetic Expedition Gear (5 Slots)</h4>
        <div class="console-grid-3">${slotCards}</div>
        <h4 class="section-sub" style="margin-top:6px;">Core Upgrades Owned</h4>
        <div class="inv-stat-bar">
          ${ownedCorePills || `<span class="muted" style="font-size:11px;">No Core Upgrades purchased yet — visit the Outfitter at Cairo Market.</span>`}
        </div>
      `;
    } else {
      const statsSubBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row">
            <button class="tab-btn btn-sm ${this._statsSubTab === "upgrades" ? "active" : ""}" data-stats-subtab="upgrades" type="button">
              Core Upgrades (${inv.getOwnedUpgradeTierCount()})
            </button>
            <button class="tab-btn btn-sm ${this._statsSubTab === "buffs" ? "active" : ""}" data-stats-subtab="buffs" type="button">
              Mounted Relics &amp; Supplies (${inv.getMountedPedestalCount()}/${inv.maxPedestals})
            </button>
          </div>
        </div>
      `;

      if (this._statsSubTab === "buffs") {
        const mountedRelics = inv.pedestals.filter(Boolean);
        const shownMounted = mountedRelics.slice(0, 6);
        const mountedExtra =
          mountedRelics.length > 6
            ? `<span class="muted" style="font-size:11px;">+${mountedRelics.length - 6} more mounted</span>`
            : "";
        const mountedHtml =
          mountedRelics.length === 0
            ? `<div class="empty-state"><p class="muted">No passive relics mounted on Display Cases yet.</p></div>`
            : `<div class="console-grid-2">${shownMounted
                .map(
                  (r) => `
                  <div class="vault-row compact-row gilded-row">
                    ${getRelicIconSvg(r.defId, { state: "revealed", size: 30 })}
                    <div class="vault-info">
                      <div><b>${r.name}</b> <span class="badge-gold">${rarityLabel(r.rarity)}</span></div>
                      <div class="reveal-boost">${r.boostLabel}</div>
                    </div>
                  </div>
                `,
                )
                .join("")}</div>`;

        tabBody = `
          ${statsSubBar}
          <div class="inv-stat-bar">
            <span class="inv-pipe-pill">🔥 Flares: <b>${inv.consumables.flare}/${inv.gearData.consumables.flare.max}</b></span>
            <span class="inv-pipe-pill">⚓ Grapple: <b>${inv.consumables.grapple}/${inv.gearData.consumables.grapple.max}</b></span>
            <span class="inv-pipe-pill">Air Jumps: <b>${stats.extraJumps}</b></span>
            <span class="inv-pipe-pill">Extra Rolls: <b>${stats.extraRolls}</b></span>
            <span class="inv-pipe-pill">Clean Speed: <b>${Math.round(stats.cleanSpeedMult * 100)}%</b></span>
          </div>
          <h4 class="section-sub">Mounted Display Relics (${mountedRelics.length}/${inv.maxPedestals}) ${mountedExtra}</h4>
          ${mountedHtml}
        `;
      } else {
        const upgCards = inv.gearData.upgrades
          .map((u) => {
            const curTierNum = inv.ownedUpgrades[u.id] || 0;
            const curTier = u.tiers.find((t) => t.tier === curTierNum);
            return `
              <div class="shop-card compact-card ${curTierNum >= u.tiers.length ? "shop-maxed" : ""}">
                <div class="shop-title">${u.name} <span class="badge">Tier ${curTierNum}/${u.tiers.length}</span></div>
                <div class="muted" style="font-size:11px;">${curTier ? `${curTier.name} — ${curTier.description}` : "Not yet purchased"}</div>
              </div>
            `;
          })
          .join("");

        tabBody = `
          ${statsSubBar}
          <div class="console-grid-3">${upgCards}</div>
          <div class="inv-stat-bar" style="margin-top:8px;">
            <span class="inv-pipe-pill">❤ Max HP: <b>${stats.maxHp}</b></span>
            <span class="inv-pipe-pill">⛏ Pickaxe: <b>${stats.pickaxeDamage} dmg</b></span>
            <span class="inv-pipe-pill">🔫 Shotgun: <b>${Math.round(stats.shotgunDamageMult * 100)}%</b></span>
            <span class="inv-pipe-pill">Move: <b>+${Math.round((stats.moveSpeedPct + (this._invMode === "TOMB" ? stats.tombMoveSpeedPct : 0)) * 100)}%</b></span>
            <span class="inv-pipe-pill">Jump: <b>+${Math.round(stats.jumpVelocityPct * 100)}%</b></span>
          </div>
        `;
      }
    }

    const locLabel =
      this._invMode === "TOMB"
        ? this.inventory.getSelectedStratumDef?.()?.name || "Stratum 1: Outer Sand"
        : "Cairo Surface Hub";
    const backBtn = this._openedFromMenu
      ? `<button class="btn" id="inv-back-btn" type="button">← Back to Menu</button>`
      : "";
    this._showFrame(
      "Expedition Inventory",
      `${locLabel} &bull; Gold: ${this.economy.gold}g`,
      `${tabsHtml}${tabBody}`,
      `${backBtn}<button class="btn btn-gold" id="modal-close-btn" type="button">Close [Esc / I]</button>`,
    );

    this.modalLayer.querySelector("#inv-back-btn")?.addEventListener("click", () => {
      this.onOpenMainMenu?.();
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-inv-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._invTab = btn.getAttribute("data-inv-tab");
        this._focusIndex = 0;
        this._renderInventory();
      });
    });
    this.modalLayer.querySelectorAll("[data-inv-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._invItemFilter = btn.getAttribute("data-inv-filter");
        this._invPage = 0;
        this._focusIndex = 0;
        this._renderInventory();
      });
    });
    this.modalLayer.querySelectorAll("[data-inv-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._invPage = Number(btn.getAttribute("data-inv-page"));
        this._renderInventory();
      });
    });
    this.modalLayer.querySelectorAll("[data-stats-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._statsSubTab = btn.getAttribute("data-stats-subtab");
        this._focusIndex = 0;
        this._renderInventory();
      });
    });
    this.modalLayer.querySelectorAll("[data-inv-equip-select]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const slot = sel.getAttribute("data-inv-equip-select");
        const id = sel.value || null;
        if (this.inventory.equipKineticGear(slot, id)) {
          this.sound.pickup();
          this._renderInventory();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-inv-equip-kgear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.getAttribute("data-inv-equip-kgear") || "";
        const [slot, id] = raw.split(":");
        if (this.inventory.equipKineticGear(slot, id || null)) {
          this.sound.pickup();
          this._renderInventory();
          this.onStateChange?.();
        }
      });
    });
  }

  openPedestals() {
    this.activeType = "pedestals";
    this.locked = false;
    this._pedPage = 0;
    this._pedStorePage = 0;
    this._renderPedestals();
  }

  _renderPedestals() {
    const max = this.inventory.maxPedestals;
    const mountedCount = this.inventory.getMountedPedestalCount();
    const hasOpenSlot = mountedCount < max;
    const nextCost = this.inventory.getNextPedestalCost();
    const canAffordNext = this.economy.canAfford(nextCost);
    const cabCap = this.inventory.getCabinetCapacity();
    const cabinetFull = this.inventory.cabinet.length >= cabCap;

    const allSlots = [];
    for (let idx = 0; idx < max; idx++) {
      const relic = this.inventory.pedestals[idx];
      if (relic) {
        allSlots.push(`
          <div class="plinth-card compact-card occupied">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
            <div class="plinth-body">
              ${getRelicIconSvg(relic.defId, { state: "revealed", size: 42 })}
              <div>
                <div class="reveal-name">${relic.name}</div>
                <div class="reveal-boost">${relic.boostLabel}</div>
                <div class="muted" style="font-size:11px;">${relic.conditionLabel} • ${relic.value}g</div>
              </div>
            </div>
            <div class="vault-actions">
              <button class="btn btn-sm" data-unmount="${idx}" type="button">To Vault</button>
              <button class="btn btn-sm" data-unmount-cabinet="${idx}" ${cabinetFull ? "disabled" : ""} type="button">To Cabinet</button>
            </div>
          </div>
        `);
      } else {
        allSlots.push(`
          <div class="plinth-card compact-card">
            <div class="plinth-header">Pedestal #${idx + 1}</div>
            <div class="plinth-empty">Empty Slot</div>
            <div class="muted" style="font-size:11px;">Mount any passive relic from the right panel.</div>
          </div>
        `);
      }
    }

    const pedPaged = this._paginate(allSlots, this._pedPage, 3);
    this._pedPage = pedPaged.page;

    const sortedVault = [...this.inventory.revealedVault].sort(
      (a, b) => (isPassiveRarity(b.rarity) ? 1 : 0) - (isPassiveRarity(a.rarity) ? 1 : 0),
    );
    const storeList =
      this._pedStoreFilter === "cabinet" ? this.inventory.cabinet : sortedVault;
    const storePaged = this._paginate(storeList, this._pedStorePage, 4);
    this._pedStorePage = storePaged.page;

    const storeRowsHtml =
      storePaged.items.length === 0
        ? `<div class="empty-state"><p class="muted">${
            this._pedStoreFilter === "cabinet"
              ? "No relics stored in under-case cabinets."
              : "No identified relics in your vault."
          }</p></div>`
        : `<div class="vault-list">${storePaged.items
            .map((r) => {
              const rowCls =
                r.rarity === "mythic"
                  ? "mythic-row"
                  : r.rarity === "royal"
                    ? "royal-row"
                    : r.rarity === "gilded"
                      ? "gilded-row"
                      : "";
              const passive = isPassiveRarity(r.rarity);
              if (this._pedStoreFilter === "cabinet") {
                return `
                  <div class="vault-row compact-row ${rowCls}">
                    ${getRelicIconSvg(r.defId, { state: "revealed", size: 36 })}
                    <div class="vault-info">
                      <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                      <div class="${r.boostLabel ? "reveal-boost" : "muted"}">
                        ${r.boostLabel ? r.boostLabel : `${r.setTag} • ${r.value}g`}
                      </div>
                    </div>
                    <div class="vault-actions">
                      ${
                        passive
                          ? `<button class="btn btn-gold btn-sm" data-cabinet-mount="${r.uid}" ${hasOpenSlot ? "" : "disabled"} type="button">
                               ${hasOpenSlot ? "Mount" : "Full"}
                             </button>`
                          : ""
                      }
                      <button class="btn btn-sm" data-cabinet-take="${r.uid}" type="button">Take Out</button>
                    </div>
                  </div>
                `;
              }
              return `
                <div class="vault-row compact-row ${rowCls}">
                  ${getRelicIconSvg(r.defId, { state: "revealed", size: 36 })}
                  <div class="vault-info">
                    <div><b>${r.name}</b> <span class="${passive ? "badge-gold" : "badge"}">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                    <div class="${r.boostLabel ? "reveal-boost" : "muted"}">
                      ${r.boostLabel ? r.boostLabel : `${r.setTag} • ${r.value}g`}
                    </div>
                  </div>
                  <div class="vault-actions">
                    ${
                      passive
                        ? `<button class="btn btn-gold btn-sm" data-mount-uid="${r.uid}" ${hasOpenSlot ? "" : "disabled"} type="button">
                             ${hasOpenSlot ? "Mount" : "Full"}
                           </button>`
                        : ""
                    }
                    <button class="btn btn-sm" data-cabinet-store="${r.uid}" ${cabinetFull ? "disabled" : ""} type="button">
                      ${cabinetFull ? "Full" : "Store"}
                    </button>
                  </div>
                </div>
              `;
            })
            .join("")}</div>`;

    const splitBody = `
      <div class="pedestal-split">
        <div class="pedestal-pane">
          <div class="pane-head">
            <h4 class="section-sub" style="margin:0;">Pedestals (${mountedCount}/${max})</h4>
            <button class="btn btn-gold btn-sm" id="buy-pedestal-btn" ${canAffordNext ? "" : "disabled"} type="button">
              + Slot &amp; 2 Cabinet (${nextCost}g)
            </button>
          </div>
          <div class="vault-list" style="flex:1;">${pedPaged.items.join("")}</div>
          ${this._pagerHtml(pedPaged.page, pedPaged.totalPages, "ped-page")}
        </div>
        <div class="pedestal-pane">
          <div class="pane-head">
            <div class="modal-footer-row">
              <button class="tab-btn btn-sm ${this._pedStoreFilter === "vault" ? "active" : ""}" data-ped-filter="vault" type="button">
                Vault (${sortedVault.length})
              </button>
              <button class="tab-btn btn-sm ${this._pedStoreFilter === "cabinet" ? "active" : ""}" data-ped-filter="cabinet" type="button">
                Cabinets (${this.inventory.cabinet.length}/${cabCap})
              </button>
            </div>
            ${this._pagerHtml(storePaged.page, storePaged.totalPages, "ped-store-page")}
          </div>
          <div style="flex:1;min-height:0;">${storeRowsHtml}</div>
        </div>
      </div>
    `;

    this._showFrame(
      `Relic Display Cases & Cabinets (${mountedCount}/${max} Active)`,
      "Mount passive relics on pedestals, or tuck any relic safely into the under-case cabinets (protected from Market sale).",
      splitBody,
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
    this.modalLayer.querySelectorAll("[data-ped-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._pedPage = Number(btn.getAttribute("data-ped-page"));
        this._renderPedestals();
      });
    });
    this.modalLayer.querySelectorAll("[data-ped-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._pedStoreFilter = btn.getAttribute("data-ped-filter");
        this._pedStorePage = 0;
        this._focusIndex = 0;
        this._renderPedestals();
      });
    });
    this.modalLayer.querySelectorAll("[data-ped-store-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._pedStorePage = Number(btn.getAttribute("data-ped-store-page"));
        this._renderPedestals();
      });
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
    this.modalLayer.querySelectorAll("[data-unmount-cabinet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-unmount-cabinet"));
        if (this.inventory.unmountToCabinet(idx)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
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
    this.modalLayer.querySelectorAll("[data-cabinet-store]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-store");
        if (this.inventory.storeInCabinet(uid)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-cabinet-take]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-take");
        if (this.inventory.retrieveFromCabinet(uid)) {
          this.sound.pickup();
          this._renderPedestals();
          this.onStateChange?.();
        }
      });
    });
    this.modalLayer.querySelectorAll("[data-cabinet-mount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-cabinet-mount");
        if (this.inventory.mountFromCabinet(uid)) {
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
    this.inventory.shopJustRefreshed = false;
    this._sellPage = 0;
    this._buyPage = 0;
    this._marketTab = initialTab;
    if (this.inventory.revealedVault.length === 0 && this.inventory.unknownChest.length > 0) {
      this._sellSubTab = "unidentified";
    } else {
      this._sellSubTab = "identified";
    }
    this.onStateChange?.();
    this._renderMarket();
  }

  _renderMarket() {
    const stats = this.playerStats.compute({
      ownedUpgrades: this.inventory.ownedUpgrades,
      pedestals: this.inventory.pedestals,
      inTomb: false,
    });

    const stockDefs = this.inventory.getShopStockDefs();
    const tabsHtml = `
      <div class="market-tabs">
        <span class="pad-hint">LB</span>
        <button class="tab-btn ${this._marketTab === "sell" ? "active" : ""}" data-tab="sell" type="button">
          Sell Relics (${this.inventory.revealedVault.length + this.inventory.unknownChest.length})
        </button>
        <button class="tab-btn ${this._marketTab === "buy" ? "active" : ""}" data-tab="buy" type="button">
          Rotating Gear (${stockDefs.length})
        </button>
        <button class="tab-btn ${this._marketTab === "supplies" ? "active" : ""}" data-tab="supplies" type="button">
          Supplies &amp; Upgrades
        </button>
        <span class="pad-hint">RB</span>
        <div class="market-gold-badge">Gold: <b>${this.economy.gold}g</b></div>
      </div>
    `;

    let tabBody = "";
    const calcSellPrice = (r) => {
      let mult = 1 + (stats.sellAllBonus || 0);
      if (r.rarity === "common" || r.rarity === "gilded") {
        mult += stats.sellCommonRareBonus || 0;
      }
      if (r.rarity === "gilded" || r.rarity === "royal" || r.rarity === "mythic" || r.rarity === "cursed") {
        mult += stats.sellRarePlusBonus || 0;
      }
      if (r.rarity === "royal" || r.rarity === "mythic" || r.rarity === "cursed") {
        mult += stats.sellRoyalMythicBonus || 0;
      }
      return Math.max(5, Math.round(r.value * mult));
    };

    if (this._marketTab === "sell") {
      const items = this.inventory.revealedVault;
      const unidItems = this.inventory.unknownChest;
      const commonCount = items.filter((r) => r.rarity === "common").length;
      const unidTotal = unidItems.reduce(
        (sum, r) => sum + this.inventory.getUnidentifiedSellValue(r),
        0,
      );

      if (this._sellSubTab === "unidentified" && unidItems.length === 0 && items.length > 0) {
        this._sellSubTab = "identified";
      } else if (this._sellSubTab === "identified" && items.length === 0 && unidItems.length > 0) {
        this._sellSubTab = "unidentified";
      }

      const activeList = this._sellSubTab === "unidentified" ? unidItems : items;
      const paged = this._paginate(activeList, this._sellPage, 6);
      this._sellPage = paged.page;

      const bulkBtn =
        this._sellSubTab === "unidentified"
          ? unidItems.length > 0
            ? `<button class="btn btn-gold btn-sm" id="sell-all-unid" type="button">Sell All (+${unidTotal}g)</button>`
            : ""
          : commonCount > 1
            ? `<button class="btn btn-gold btn-sm" id="sell-all-common" type="button">Sell Common (${commonCount})</button>`
            : "";

      const subBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row" style="align-items:center;">
            <button class="tab-btn btn-sm ${this._sellSubTab === "identified" ? "active" : ""}" data-sell-subtab="identified" type="button">
              Identified (${items.length})
            </button>
            <button class="tab-btn btn-sm ${this._sellSubTab === "unidentified" ? "active" : ""}" data-sell-subtab="unidentified" type="button">
              Unidentified (${unidItems.length})
            </button>
            ${bulkBtn}
          </div>
          ${this._pagerHtml(paged.page, paged.totalPages, "sell-page")}
        </div>
      `;

      let gridHtml = "";
      if (paged.items.length === 0) {
        gridHtml = `<div class="empty-state"><p>${
          this._sellSubTab === "unidentified"
            ? "No cleaned unidentified relics waiting."
            : "No identified relics ready to sell."
        }</p><p class="muted">Clean your plunder at the Cleaning Shop first — quick-sell unidentified finds (40%) or identify for full value.</p></div>`;
      } else if (this._sellSubTab === "unidentified") {
        gridHtml = `<div class="console-grid-2">${paged.items
          .map((r) => {
            const val = this.inventory.getUnidentifiedSellValue(r);
            return `
            <div class="vault-row compact-row">
              ${getRelicIconSvg(r.defId, { state: "unknown", size: 32 })}
              <div class="vault-info">
                <div><b>Unidentified Relic</b> <span class="badge">Cleaned • 40%</span></div>
                <div class="muted" style="font-size:11px;">Quick-sale price — identify later for full value</div>
              </div>
              <button class="btn btn-gold btn-sm" data-sell-unid="${r.uid}" type="button">+${val}g</button>
            </div>
          `;
          })
          .join("")}</div>`;
      } else {
        gridHtml = `<div class="console-grid-2">${paged.items
          .map((r) => {
            const rowCls =
              r.rarity === "cursed"
                ? "curse-row"
                : r.rarity === "mythic"
                  ? "mythic-row"
                  : r.rarity === "royal"
                    ? "royal-row"
                    : r.rarity === "gilded"
                      ? "gilded-row"
                      : "";
            const curseTag = r.cursed
              ? `<div class="badge-curse">☠ ${r.curseName}</div>`
              : "";
            const sellVal = calcSellPrice(r);
            return `
            <div class="vault-row compact-row ${rowCls}">
              ${getRelicIconSvg(r.defId, { state: "revealed", size: 32 })}
              <div class="vault-info">
                <div><b>${r.name}</b> <span class="badge">${rarityLabel(r.rarity)} • ${r.conditionLabel}</span></div>
                <div class="${r.boostLabel ? "warn-keep" : "muted"}" style="font-size:11px;">${r.boostLabel || r.setTag}</div>
                ${curseTag}
              </div>
              <button class="btn btn-gold btn-sm" data-sell-uid="${r.uid}" type="button">+${sellVal}g</button>
            </div>
          `;
          })
          .join("")}</div>`;
      }

      tabBody = `${subBar}${gridHtml}`;
    } else if (this._marketTab === "buy") {
      const runs = this.inventory.shopRunsUntilRefresh;
      const refreshText =
        runs <= 1
          ? `Restocks after next run <span class="muted">(2–5 runs)</span>`
          : `Restocks in <b>${runs}</b> runs <span class="muted">(2–5 runs)</span>`;

      const pagedBuy = this._paginate(stockDefs, this._buyPage, 4);
      this._buyPage = pagedBuy.page;

      const metaBar = `
        <div class="shop-meta-bar">
          <div>${refreshText}</div>
          <div class="modal-footer-row" style="align-items:center;">
            <span class="badge badge-tier-fine">Fine ${SHOP_RARITY_WEIGHTS.Fine}%</span>
            <span class="badge badge-tier-masterwork">Masterwork ${SHOP_RARITY_WEIGHTS.Masterwork}%</span>
            <span class="badge badge-tier-legendary">Legendary ${SHOP_RARITY_WEIGHTS.Legendary}%</span>
            ${this._pagerHtml(pagedBuy.page, pagedBuy.totalPages, "buy-page")}
          </div>
        </div>
      `;

      let showcase = "";
      if (stockDefs.length === 0) {
        showcase = `<div class="empty-state"><p>All 75 Kinetic Gear pieces owned!</p><p class="muted">Swap your equipped gear anytime in Inventory [I].</p></div>`;
      } else {
        const cards = pagedBuy.items
          .map((g) => {
            const owned = this.inventory.ownedGear.has(g.id);
            const equipped = this.inventory.equippedGear[g.slot] === g.id;
            const price = this.inventory.getKineticGearCost(g);
            const canBuy = !owned && this.economy.canAfford(price);
            const tierLow = g.tier.toLowerCase();
            const tierCls = `badge-tier-${tierLow}`;
            let actionBtn = "";
            if (equipped) {
              actionBtn = `<button class="btn btn-sm" data-equip-kgear="${g.slot}:" type="button">Equipped ✓</button>`;
            } else if (owned) {
              actionBtn = `<button class="btn btn-gold btn-sm" data-equip-kgear="${g.slot}:${g.id}" type="button">Equip</button>`;
            } else {
              actionBtn = `<button class="btn btn-gold btn-sm" data-buy-kgear="${g.id}" ${canBuy ? "" : "disabled"} type="button">Buy (${price}g)</button>`;
            }
            return `
              <div class="shop-card compact-card tier-card-${tierLow} ${equipped ? "gilded-row" : ""}">
                <div class="shop-slot-tag">${g.slot.toUpperCase()}</div>
                <div class="shop-title">
                  <span>${g.name}</span>
                  <span class="badge ${tierCls}">${g.tier}</span>
                </div>
                <div class="muted" style="flex:1;font-size:11px;line-height:1.3;">${g.description}</div>
                ${actionBtn}
              </div>
            `;
          })
          .join("");
        showcase = `<div class="shop-showcase-grid">${cards}</div>`;
      }

      tabBody = `${metaBar}${showcase}`;
    } else {
      const subBar = `
        <div class="sub-filter-bar">
          <div class="modal-footer-row">
            <button class="tab-btn btn-sm ${this._suppliesSubTab === "upgrades" ? "active" : ""}" data-supplies-subtab="upgrades" type="button">
              Core Upgrades (${this.inventory.gearData.upgrades.length})
            </button>
            <button class="tab-btn btn-sm ${this._suppliesSubTab === "supplies" ? "active" : ""}" data-supplies-subtab="supplies" type="button">
              Supplies (Flares &amp; Grapples)
            </button>
          </div>
        </div>
      `;

      if (this._suppliesSubTab === "supplies") {
        const consumables = this.inventory.gearData.consumables;
        const consHtml = Object.values(consumables)
          .map((c) => {
            const owned = this.inventory.consumables[c.id] || 0;
            const full = owned >= c.max;
            const canBuy = !full && this.economy.canAfford(c.cost);
            return `
              <div class="shop-card compact-card">
                <div class="shop-title">${c.name} <span class="badge">${owned}/${c.max}</span></div>
                <div class="muted" style="font-size:11.5px;flex:1;">${c.description}</div>
                <button class="btn btn-gold btn-sm" data-buy-cons="${c.id}" ${canBuy ? "" : "disabled"} type="button">
                  ${full ? "FULL" : `Buy 1 (${c.cost}g)`}
                </button>
              </div>
            `;
          })
          .join("");
        tabBody = `${subBar}<div class="console-grid-2">${consHtml}</div>`;
      } else {
        const upgHtml = this.inventory.gearData.upgrades
          .map((u) => {
            const curTierNum = this.inventory.ownedUpgrades[u.id] || 0;
            const curTier = u.tiers.find((t) => t.tier === curTierNum);
            const nextTier = this.inventory.getNextUpgradeTier(u.id);
            const canBuy = nextTier && this.economy.canAfford(nextTier.cost);
            return `
              <div class="shop-card compact-card ${nextTier ? "" : "shop-maxed"}">
                <div class="shop-title">${u.name} <span class="badge">Tier ${curTierNum}/${u.tiers.length}</span></div>
                <div class="muted" style="font-size:11px;">${curTier ? `Equipped: ${curTier.name}` : "Not yet equipped"}</div>
                ${
                  nextTier
                    ? `<div class="next-tier" style="font-size:11px;">Next: <b>${nextTier.name}</b> — ${nextTier.description}</div>
                       <button class="btn btn-gold btn-sm" data-buy-upg="${u.id}" ${canBuy ? "" : "disabled"} type="button">
                         Buy (${nextTier.cost}g)
                       </button>`
                    : `<div class="badge-gold">MAX TIER</div>`
                }
              </div>
            `;
          })
          .join("");
        tabBody = `${subBar}<div class="console-grid-3">${upgHtml}</div>`;
      }
    }

    this._showFrame(
      "Cairo Town Market",
      stats.saleTipChance > 0
        ? `Customer tip bonus active: +${Math.round(stats.saleTipChance * 100)}% chance for +20% Gold tips.`
        : "Trade appraised relics for Gold and outfit yourself from rotating Outfitter stock.",
      `${tabsHtml}${tabBody}`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._marketTab = btn.getAttribute("data-tab");
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-sell-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._sellSubTab = btn.getAttribute("data-sell-subtab");
        this._sellPage = 0;
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-supplies-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._suppliesSubTab = btn.getAttribute("data-supplies-subtab");
        this._focusIndex = 0;
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-buy-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._buyPage = Number(btn.getAttribute("data-buy-page"));
        this._renderMarket();
      });
    });
    this.modalLayer.querySelectorAll("[data-sell-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._sellPage = Number(btn.getAttribute("data-sell-page"));
        this._renderMarket();
      });
    });

    this.modalLayer.querySelectorAll("[data-sell-unid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-sell-unid");
        const res = this.inventory.sellUnidentifiedRelic(uid, this.economy);
        if (res.ok) {
          this.sound.coin();
          this.hud.toast(`Quick-sold unidentified relic for ${res.gold}g (40% value)`, "good");
          this._renderMarket();
          this.onStateChange?.();
        }
      });
    });

    this.modalLayer.querySelector("#sell-all-unid")?.addEventListener("click", () => {
      const res = this.inventory.sellAllUnidentified(this.economy);
      if (res.count > 0) {
        this.sound.coin();
        this.hud.toast(
          `Quick-sold ${res.count} unidentified relic${res.count > 1 ? "s" : ""} for ${res.gold}g`,
          "good",
        );
        this._renderMarket();
        this.onStateChange?.();
      }
    });

    this.modalLayer.querySelectorAll("[data-sell-uid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.getAttribute("data-sell-uid");
        const relic = this.inventory.removeRevealed(uid);
        if (relic) {
          const boosted = { ...relic, value: calcSellPrice(relic) };
          const res = this.economy.sellRelic(boosted, stats.saleTipChance);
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
        const boosted = { ...r, value: calcSellPrice(r) };
        const res = this.economy.sellRelic(boosted, stats.saleTipChance);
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

  openExtractionSummary(
    bankedList,
    divesCompleted,
    shopRefreshed = false,
    killBonus = null,
  ) {
    this.activeType = "summary";
    this.locked = true;
    this._summaryPage = 0;
    this._summaryData = { bankedList, divesCompleted, shopRefreshed, killBonus };
    this._renderExtractionSummary();
  }

  _renderExtractionSummary() {
    const { bankedList, divesCompleted, shopRefreshed, killBonus } = this._summaryData;
    const killBanner =
      killBonus && killBonus.kills > 0
        ? `<div class="summary-kill-bonus">⚔ <b>${killBonus.kills}</b> ${killBonus.kills === 1 ? "enemy" : "enemies"} slain &rarr; <b>+${Math.round(killBonus.upgradeChance * 100)}%</b> rarity upgrade chance${killBonus.upgradedCount > 0 ? ` &bull; <span class="badge-gold">✦ ${killBonus.upgradedCount} upgraded!</span>` : ""}</div>`
        : "";
    let body = "";
    if (bankedList.length === 0) {
      body = `${killBanner}<p class="muted">You escaped empty-handed, but alive to dive again.</p>`;
    } else {
      const paged = this._paginate(bankedList, this._summaryPage, 12);
      this._summaryPage = paged.page;
      const chips = paged.items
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
          const upTag = r.upgradedFrom
            ? `<span class="chip-up-tag">↑ ${r.upgradedFrom}</span>`
            : "";
          return `
            <div class="summary-chip ${chipCls} ${r.upgradedFrom ? "chip-upgraded" : ""}">
              ${getRelicIconSvg(r.defId, { state: "dirty", size: 32 })}
              <span>${label}${upTag}</span>
            </div>
          `;
        })
        .join("");
      body = `${killBanner}<div class="console-grid-4">${chips}</div>${this._pagerHtml(paged.page, paged.totalPages, "summary-page")}`;
    }

    const restockNote = shopRefreshed
      ? `<span class="badge-gold" style="margin-right:auto;">✦ Cairo Outfitter restocked new Kinetic Gear!</span>`
      : "";

    this._showFrame(
      "Extraction Successful!",
      `Expedition #${divesCompleted} cleared. ${bankedList.length} relic${bankedList.length === 1 ? "" : "s"} banked to your Cleaning Station.`,
      body,
      `${restockNote}<button class="btn btn-gold btn-large" id="summary-ok-btn" type="button">Return to Surface Hub</button>`,
    );

    this.modalLayer.querySelector("#summary-ok-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-summary-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._summaryPage = Number(btn.getAttribute("data-summary-page"));
        this._renderExtractionSummary();
      });
    });
  }

  openExpeditionLost(lostList, shopRefreshed = false) {
    this.activeType = "lost";
    this.locked = true;
    this._lostPage = 0;
    this._lostData = { lostList, shopRefreshed };
    this._renderExpeditionLost();
  }

  _renderExpeditionLost() {
    const { lostList, shopRefreshed } = this._lostData;
    let body = "";
    if (lostList.length === 0) {
      body = `<p class="muted">Your satchel was empty, and your compound gear remains intact.</p>`;
    } else {
      const paged = this._paginate(lostList, this._lostPage, 12);
      this._lostPage = paged.page;
      const chips = paged.items
        .map(
          (r) => `
            <div class="summary-chip chip-lost">
              ${getRelicIconSvg(r.defId, { state: "dirty", size: 32 })}
              <span>Unbanked Relic</span>
            </div>
          `,
        )
        .join("");
      body = `<p class="warn-keep" style="margin-bottom:8px;">Lost ${lostList.length} unbanked relic${lostList.length === 1 ? "" : "s"} in the collapse:</p><div class="console-grid-4">${chips}</div>${this._pagerHtml(paged.page, paged.totalPages, "lost-page")}`;
    }

    const restockNote = shopRefreshed
      ? `<span class="badge-gold" style="margin-right:auto;">✦ Cairo Outfitter restocked new Kinetic Gear!</span>`
      : "";

    this._showFrame(
      "Expedition Lost!",
      "You collapsed inside Stratum 1. 100% of unbanked satchel loot was lost — Gold, gear upgrades, and Compound vaults are safe.",
      body,
      `${restockNote}<button class="btn btn-gold btn-large" id="lost-ok-btn" type="button">Wake at Surface Hub</button>`,
    );

    this.modalLayer.querySelector("#lost-ok-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelectorAll("[data-lost-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._lostPage = Number(btn.getAttribute("data-lost-page"));
        this._renderExpeditionLost();
      });
    });
  }

  openPyramidGuide() {
    this.activeType = "guide";
    this.locked = false;

    const offer = this.inventory.getNextDelveOffer(this.economy.gold);
    const strata = this.inventory.getAllStrata();
    const playable = this.inventory.getPlayableUnlockedStrata();
    const selected = this.inventory.getSelectedStratumDef();

    const quickSwitchBtns = playable
      .map((s) => {
        const isSel = s.index === selected.index;
        return `<button class="btn btn-sm ${isSel ? "btn-gold" : ""}" data-select-stratum="${s.index}" type="button">Stage ${s.index}${isSel ? " (ACTIVE)" : ""}</button>`;
      })
      .join("");

    const quickSwitchHtml = `
      <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
        <div class="vault-info">
          <div><b>Quick Switch (Playtest):</b> Currently diving <b>${selected.name}</b></div>
          <div class="muted">Switch freely between open stages or jump straight in.</div>
        </div>
        <div class="vault-actions" style="display:flex;gap:6px;flex-wrap:wrap;">
          ${quickSwitchBtns}
          <button class="btn btn-gold btn-sm" id="guide-dive-btn" type="button">Dive Now</button>
        </div>
      </div>
    `;

    let dialogueHtml = "";
    if (!offer.next) {
      dialogueHtml = `
        <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Every passage beneath the Great Pyramid is charted, Antiquarian.”</b></div>
            <div class="muted">All delve brackets through ${strata[strata.length - 1]?.name || "the Royal Necropolis"} are unlocked.</div>
          </div>
        </div>
      `;
    } else if (offer.requirementMet) {
      const cost = offer.next.unlockGold || 0;
      dialogueHtml = `
        <div class="vault-row compact-row gilded-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Your ${offer.next.requiredStationName} is ready — chart ${offer.next.name} for ${cost}g.”</b></div>
            <div class="muted">Covers ropes, survey torches, and clearance for the lower shaft.</div>
          </div>
          <div class="vault-actions">
            <button class="btn btn-gold btn-sm" id="guide-unlock-btn" type="button" ${offer.canAfford ? "" : "disabled"}>
              Chart Passage (${cost}g)
            </button>
          </div>
        </div>
      `;
    } else {
      dialogueHtml = `
        <div class="vault-row compact-row" style="margin-bottom:8px;">
          <div class="vault-info">
            <div><b>“Unlock ${offer.next.requiredStationName} in your Compound first.”</b></div>
            <div class="muted">Once staffed, I will offer passage into <b>${offer.next.name}</b>.</div>
          </div>
        </div>
      `;
    }

    const listHtml = strata
      .map((s) => {
        const isUnlocked = s.index <= this.inventory.unlockedStratum;
        const isSelected = s.index === selected.index;
        const isNextReady = offer.next && offer.next.index === s.index && offer.requirementMet;
        let statusBadge = `<span class="badge">LOCKED</span>`;
        if (isUnlocked && s.playable) {
          statusBadge = isSelected
            ? `<span class="badge-gold">ACTIVE</span>`
            : `<button class="btn btn-sm" data-select-stratum="${s.index}" type="button">Select</button>`;
        } else if (isNextReady) {
          statusBadge = `<span class="badge" style="background:rgba(77,182,172,0.25);color:#4db6ac;">READY (${s.unlockGold}g)</span>`;
        }

        const reqText = s.requiredStationName
          ? `Requires: <b>${s.requiredStationName}</b>`
          : "Starting Bracket";
        const tileSummary = s.tileConfig?.summary
          ? `<div class="muted" style="font-size:11px;">Tiles: ${s.tileConfig.summary}</div>`
          : "";

        return `
          <div class="shop-card compact-card ${isSelected ? "gilded-row" : ""}">
            <div class="shop-title"><span>${s.name}</span> ${statusBadge}</div>
            <div class="muted" style="font-size:11px;">${reqText}</div>
            <div class="muted" style="font-size:11px;">${s.description}</div>
            ${tileSummary}
          </div>
        `;
      })
      .join("");

    this._showFrame(
      "Pyramid Expedition Guide",
      `Surface Scout &amp; Shaft Navigator &bull; Your Gold: ${this.economy.gold}g`,
      `${quickSwitchHtml}${dialogueHtml}<h4 class="section-sub">Delve Depth Brackets (Strata 1–3)</h4><div class="console-grid-3">${listHtml}</div>`,
      `<button class="btn" id="modal-close-btn" type="button">Close [Esc]</button>`,
    );

    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
    this.modalLayer.querySelector("#guide-dive-btn")?.addEventListener("click", () => {
      this.close();
      this.onDiveNow?.();
    });
    for (const btn of this.modalLayer.querySelectorAll("[data-select-stratum]")) {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.selectStratum);
        if (this.inventory.setSelectedStratum(idx)) {
          const def = this.inventory.getSelectedStratumDef();
          this.sound.pickup?.();
          this.hud.toast(`Active dive set to ${def.name}`, "info", 2200);
          this.onStateChange?.();
          this.openPyramidGuide();
        }
      });
    }
    this.modalLayer.querySelector("#guide-unlock-btn")?.addEventListener("click", () => {
      const res = this.inventory.unlockNextDelve(this.economy);
      if (res.ok) {
        this.sound.coin();
        this.sound.doorOpen();
        this.hud.toast(
          `${res.stratum.name} charted! Ready to dive!`,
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

  openMainMenu({ mode, player, divesCompleted }) {
    this.activeType = "menu";
    this.locked = false;
    this._openedFromMenu = false;
    this._menuContext = { mode, player, divesCompleted };

    const settings = this.getSettings?.() || {
      muted: this.sound.muted,
      volume: this.sound.volume ?? 1,
      showBuffs: true,
      screenShake: true,
    };
    const selectedStratum = this.inventory.getSelectedStratumDef?.();
    const locationLabel =
      mode === "TOMB"
        ? selectedStratum?.name || "Stratum 1: Outer Sand"
        : "Cairo Surface Hub";

    const statusHtml = `
      <div class="menu-status-strip">
        <span>Location: <b>${locationLabel}</b></span>
        <span>&bull; HP: <b>${player.hp}/${player.maxHp}</b></span>
        <span>&bull; Gold: <b>${this.economy.gold}g</b></span>
        <span>&bull; Flares: <b>${this.inventory.consumables.flare}</b></span>
        <span>&bull; Grapples: <b>${this.inventory.consumables.grapple}</b></span>
        <span>&bull; Dives: <b>${divesCompleted}</b></span>
      </div>
    `;

    const tombButtons =
      mode === "TOMB"
        ? `
          <button class="btn" id="menu-restart-dive-btn" type="button">Restart Dive</button>
          <button class="btn ${this._confirmAction === "abandon" ? "btn-danger-outline" : ""}" id="menu-abandon-btn" type="button">
            ${this._confirmAction === "abandon" ? "Confirm Abandon Run? (Lose Satchel)" : "Abandon Run (Lose Satchel)"}
          </button>
        `
        : "";

    const volPct = Math.round((settings.volume ?? 1) * 100);
    const isFs = Boolean(
      document.fullscreenElement || document.webkitFullscreenElement,
    );
    const fsLabel = isFs ? "ON (EXIT)" : "OFF (ENTER)";
    const activeTab = this._menuSettingsTab === "display" ? "display" : "audio";

    const settingsTabHtml =
      activeTab === "audio"
        ? `
          <div class="menu-setting-row">
            <span>Sound Effects</span>
            <button class="btn btn-sm ${settings.muted ? "" : "btn-gold"}" id="menu-toggle-mute" type="button">${settings.muted ? "OFF" : "ON"}</button>
          </div>
          <div class="menu-setting-row">
            <span>SFX Volume</span>
            <div class="menu-vol-controls">
              <button class="btn btn-sm" id="menu-vol-down" type="button">−</button>
              <span class="menu-vol-label">${volPct}%</span>
              <button class="btn btn-sm" id="menu-vol-up" type="button">+</button>
            </div>
          </div>
        `
        : `
          <div class="menu-setting-row">
            <span>Fullscreen</span>
            <button class="btn btn-sm ${isFs ? "btn-gold" : ""}" id="menu-toggle-fs" type="button">${fsLabel}</button>
          </div>
          <div class="menu-setting-row">
            <span>Show Relic Buffs on HUD</span>
            <button class="btn btn-sm ${settings.showBuffs ? "btn-gold" : ""}" id="menu-toggle-buffs" type="button">${settings.showBuffs ? "ON" : "OFF"}</button>
          </div>
          <div class="menu-setting-row">
            <span>Screen Shake</span>
            <button class="btn btn-sm ${settings.screenShake ? "btn-gold" : ""}" id="menu-toggle-shake" type="button">${settings.screenShake ? "ON" : "OFF"}</button>
          </div>
        `;

    const body = `
      ${statusHtml}
      <div class="menu-grid">
        <div class="menu-actions">
          <h4>Expedition</h4>
          <button class="btn btn-gold" id="menu-resume-btn" type="button">Resume Game</button>
          <button class="btn" id="menu-inv-btn" type="button">Inventory &amp; Gear [I]</button>
          <button class="btn" id="menu-help-btn" type="button">Controls &amp; Field Manual</button>
          ${tombButtons}
          <button class="btn ${this._confirmAction === "reset" ? "btn-danger-outline" : ""}" id="menu-reset-btn" type="button">
            ${this._confirmAction === "reset" ? "Confirm Reset Expedition?" : "Reset Expedition"}
          </button>
        </div>
        <div class="menu-settings">
          <h4>Options</h4>
          <div class="market-tabs">
            <span class="pad-hint">LB</span>
            <button class="tab-btn ${activeTab === "audio" ? "active" : ""}" data-menu-tab="audio" type="button">Audio</button>
            <button class="tab-btn ${activeTab === "display" ? "active" : ""}" data-menu-tab="display" type="button">Display</button>
            <span class="pad-hint">RB</span>
          </div>
          ${settingsTabHtml}
        </div>
      </div>
    `;

    this._showFrame(
      "Plunder the Tomb — Main Menu",
      "Paused &bull; Stats, Gear &amp; Settings",
      body,
      `<span class="muted" style="font-size:12px;">D-Pad / Arrows to navigate &bull; Esc / Start / B to resume</span>`,
    );

    const refreshMenu = () => {
      const savedIdx = this._focusIndex;
      this.openMainMenu({ mode, player, divesCompleted });
      this._focusIndex = savedIdx;
      this._applyFocusClass();
    };

    const clickSfx = () => {
      if (!this.sound.muted) this.sound.pickup?.();
    };

    this.modalLayer.querySelector("#menu-resume-btn")?.addEventListener("click", () => {
      this.close();
    });
    this.modalLayer.querySelector("#menu-inv-btn")?.addEventListener("click", () => {
      this._openedFromMenu = true;
      this.openInventory({ mode });
      this._openedFromMenu = true;
    });
    this.modalLayer.querySelector("#menu-help-btn")?.addEventListener("click", () => {
      this._openedFromMenu = true;
      this.openHelp({ divesCompleted, mode });
    });
    this.modalLayer.querySelector("#menu-restart-dive-btn")?.addEventListener("click", () => {
      this.close();
      this.onRestartDive?.();
    });
    this.modalLayer.querySelector("#menu-abandon-btn")?.addEventListener("click", () => {
      if (this._confirmAction !== "abandon") {
        this._confirmAction = "abandon";
        refreshMenu();
        return;
      }
      this.close();
      this.onAbandonDive?.();
    });
    this.modalLayer.querySelector("#menu-reset-btn")?.addEventListener("click", () => {
      if (this._confirmAction !== "reset") {
        this._confirmAction = "reset";
        refreshMenu();
        return;
      }
      this.close();
      this.onResetExpedition?.();
    });
    this.modalLayer.querySelector("#menu-toggle-mute")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ muted: !settings.muted });
      clickSfx();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-vol-down")?.addEventListener("click", () => {
      const nextVol = Math.max(0, Math.round(((settings.volume ?? 1) - 0.2) * 10) / 10);
      this.onUpdateSettings?.({ volume: nextVol });
      clickSfx();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-vol-up")?.addEventListener("click", () => {
      const nextVol = Math.min(1, Math.round(((settings.volume ?? 1) + 0.2) * 10) / 10);
      this.onUpdateSettings?.({ volume: nextVol });
      clickSfx();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-toggle-buffs")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ showBuffs: !settings.showBuffs });
      clickSfx();
      refreshMenu();
    });
    this.modalLayer.querySelector("#menu-toggle-shake")?.addEventListener("click", () => {
      this.onUpdateSettings?.({ screenShake: !settings.screenShake });
      clickSfx();
      refreshMenu();
    });
    this.modalLayer.querySelectorAll("[data-menu-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.getAttribute("data-menu-tab");
        if (nextTab === "audio" || nextTab === "display") {
          this._menuSettingsTab = nextTab;
          clickSfx();
          refreshMenu();
        }
      });
    });
    this.modalLayer.querySelector("#menu-toggle-fs")?.addEventListener("click", async () => {
      try {
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } else {
          const root = document.documentElement;
          if (root.requestFullscreen) await root.requestFullscreen();
          else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
        }
      } catch {
        this.hud?.toast?.(
          "Fullscreen was blocked by the browser. Try pressing F11.",
          "warn",
          2600,
        );
      }
      refreshMenu();
    });
  }

  cycleMenuTab(dir = 1) {
    if (this.activeType !== "menu" || !this._menuContext) return;
    const tabs = ["audio", "display"];
    const idx = tabs.indexOf(this._menuSettingsTab);
    this._menuSettingsTab = tabs[(idx + dir + tabs.length) % tabs.length];
    this._focusIndex = 0;
    this.openMainMenu(this._menuContext);
    this._applyFocusClass();
  }

  openHelp({ divesCompleted, mode }) {
    this.activeType = "help";
    this.locked = false;
    const stratumName =
      this.inventory.getSelectedStratumDef?.()?.name || "Stratum 1: Outer Sand";
    const body = `
      <div class="console-grid-3">
        <div class="shop-card compact-card">
          <h4>Keyboard &amp; Mouse</h4>
          <ul class="help-list">
            <li><b>A / D</b> or <b>← / →</b> — Run</li>
            <li><b>W / ↑ / Space</b> — Jump / Air Boost</li>
            <li><b>S / ↓ + Space</b> — Drop through scaffold</li>
            <li><b>Shift / K</b> — Dodge-roll (i-frames)</li>
            <li><b>RMB / F / C</b> — Shotgun (auto-aim)</li>
            <li><b>R</b> — Reload Shotgun</li>
            <li><b>LMB / J</b> — Pickaxe swing</li>
            <li><b>Q</b> — Toss Flare • <b>G / MMB</b> — Grapple</li>
            <li><b>E</b> — Interact / Start station batch</li>
            <li><b>H</b> — Hire / Switch stage (Entrance)</li>
            <li><b>I / Tab</b> — Inventory &amp; <b>Esc</b> — Main Menu</li>
          </ul>
        </div>
        <div class="shop-card compact-card">
          <h4>Controller (Xbox / PS)</h4>
          <ul class="help-list">
            <li><b>LS / D-Pad</b> — Move &amp; menus</li>
            <li><b>RS</b> — Aim Flare / Grapple</li>
            <li><b>A / ✕</b> — Jump / Confirm</li>
            <li><b>Down + A / ✕</b> — Drop platform</li>
            <li><b>B / ○</b> — Dodge-roll / Close menu</li>
            <li><b>RB / R1</b> — Shotgun • <b>L3</b> — Reload</li>
            <li><b>X / □</b> — Pickaxe / Hire / Sell Common</li>
            <li><b>Y / △</b> — Interact / Start station batch</li>
            <li><b>LB / RB</b> — Switch menu tabs</li>
            <li><b>LT / RT</b> — Flare / Grapple</li>
            <li><b>View</b> — Inventory • <b>Menu</b> — Main Menu • <b>R3</b> — Mute</li>
          </ul>
        </div>
        <div class="shop-card compact-card">
          <h4>Expedition Stats &amp; Loop</h4>
          <p class="muted">Location: <b>${mode === "TOMB" ? stratumName : "Cairo Surface Hub"}</b></p>
          <p class="muted">Extractions: <b>${divesCompleted}</b> &bull; Gold: <b>${this.economy.gold}g</b> (Earned: <b>${this.economy.totalGoldEarned}g</b>)</p>
          <h4 style="margin-top:6px;">Core Loop</h4>
          <p class="muted" style="font-size:12px;">1. Dive the Pyramid &amp; reach the Extraction Rope before guardians awaken.</p>
          <p class="muted" style="font-size:12px;">2. Left to Compound: Tap Interact at Cleaning, Identifier &amp; Exorcist to run background timers (or hire staff with [H]/[X] to automate at 3.5× speed!), and store favorites in Display Cabinets.</p>
          <p class="muted" style="font-size:12px;">3. Right to Market: Sell relics &amp; check rotating Kinetic Gear (restocks every 2–5 runs).</p>
        </div>
      </div>
    `;

    const backBtn = this._openedFromMenu
      ? `<button class="btn" id="help-back-btn" type="button">← Back to Menu</button>`
      : "";
    this._showFrame(
      "Antiquarian Field Manual",
      "Plunder the Tomb — Controls & Expedition Loop",
      body,
      `${backBtn}<button class="btn btn-gold" id="modal-close-btn" type="button">Resume [Esc / B]</button>`,
    );

    this.modalLayer.querySelector("#help-back-btn")?.addEventListener("click", () => {
      this.onOpenMainMenu?.();
    });
    this.modalLayer.querySelector("#modal-close-btn")?.addEventListener("click", () => this.close());
  }

  _showFrame(title, subtitle, bodyHtml, footerHtml) {
    const wasOpen = this.modalLayer.classList.contains("open");
    this.modalLayer.innerHTML = `
      <div class="modal-card ${wasOpen ? "" : "modal-enter"}" role="dialog" aria-modal="true">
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

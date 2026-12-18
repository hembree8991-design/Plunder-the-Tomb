import { getRelicIconSvg } from "../render/RelicIcons.js";

export class HUD {
  constructor(hudLayer, toastLayer, callbacks) {
    this.hudLayer = hudLayer;
    this.toastLayer = toastLayer;
    this.callbacks = callbacks;
    this._lastSig = "";

    this.hudLayer.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-card hud-vitals">
          <div class="hp-row" id="hud-hp"></div>
          <div class="gold-pill" id="hud-gold">60g</div>
        </div>
        <div class="hud-mode-pill" id="hud-mode">SURFACE HUB</div>
      </div>
      <div class="hud-top-right">
        <div class="hud-card hud-tools">
          <span class="tool-badge" title="Toss Flare (Q / Right-Click / LB)">🔥 <b id="hud-flares">3</b> <small id="hud-flare-key">[Q]</small></span>
          <span class="tool-badge" title="Grapple Hook (G / Middle-Click / RT)">⚓ <b id="hud-grapples">3</b> <small id="hud-grapple-key">[G]</small></span>
        </div>
        <button class="hud-btn" id="hud-mute-btn" type="button" title="Toggle Sound (M)">🔊</button>
        <button class="hud-btn" id="hud-help-btn" type="button" title="Controls & Status (Esc)">?</button>
      </div>
      <div class="hud-bottom-left" id="hud-buffs"></div>
      <div class="hud-bottom-center" id="hud-bottom-center"></div>
      <div class="hud-bottom-right">
        <div class="controls-hint" id="hud-controls"></div>
      </div>
    `;

    this.hpEl = this.hudLayer.querySelector("#hud-hp");
    this.goldEl = this.hudLayer.querySelector("#hud-gold");
    this.modeEl = this.hudLayer.querySelector("#hud-mode");
    this.flaresEl = this.hudLayer.querySelector("#hud-flares");
    this.grapplesEl = this.hudLayer.querySelector("#hud-grapples");
    this.flareKeyEl = this.hudLayer.querySelector("#hud-flare-key");
    this.grappleKeyEl = this.hudLayer.querySelector("#hud-grapple-key");
    this.buffsEl = this.hudLayer.querySelector("#hud-buffs");
    this.bottomCenterEl = this.hudLayer.querySelector("#hud-bottom-center");
    this.controlsEl = this.hudLayer.querySelector("#hud-controls");
    this.muteBtn = this.hudLayer.querySelector("#hud-mute-btn");
    this.helpBtn = this.hudLayer.querySelector("#hud-help-btn");

    this.muteBtn.addEventListener("click", () => {
      this.callbacks.onToggleMute?.();
      this.muteBtn.blur();
    });
    this.helpBtn.addEventListener("click", () => {
      this.callbacks.onOpenHelp?.();
      this.helpBtn.blur();
    });
  }

  toast(message, kind = "info", durationMs = 3400) {
    const el = document.createElement("div");
    el.className = `toast toast-${kind}`;
    el.textContent = message;
    this.toastLayer.appendChild(el);
    requestAnimationFrame(() => el.classList.add("toast-show"));
    setTimeout(() => {
      el.classList.remove("toast-show");
      setTimeout(() => el.remove(), 260);
    }, durationMs);
  }

  update({ mode, player, economy, inventory, muted, inputMode = "keyboard" }) {
    const zone =
      mode === "TOMB"
        ? "TOMB"
        : player.x < 1100
          ? "COMPOUND"
          : player.x > 2450
            ? "MARKET"
            : "ENTRANCE";

    const satchelIds = inventory.satchel.map((s) => s.uid).join(",");
    const pedestalIds = inventory.pedestals.map((p) => (p ? p.uid : "-")).join(",");
    const cleaningCount = inventory.cleaningJob ? inventory.cleaningJob.items.length : 0;
    const sig = `${mode}|${zone}|${player.hp}/${player.maxHp}|${economy.gold}|${inventory.consumables.flare}|${inventory.consumables.grapple}|${satchelIds}|${pedestalIds}|${muted}|${inventory.dirtyVault.length}|${cleaningCount}|${inventory.unknownChest.length}|${inventory.revealedVault.length}|${inputMode}`;

    if (sig === this._lastSig) return;
    this._lastSig = sig;

    // HP pips
    let hpHtml = "";
    for (let i = 0; i < player.maxHp; i++) {
      hpHtml += `<span class="hp-pip ${i < player.hp ? "hp-full" : "hp-empty"}"></span>`;
    }
    this.hpEl.innerHTML = hpHtml;

    this.goldEl.textContent = `${economy.gold}g`;
    this.modeEl.textContent =
      mode === "TOMB" ? "STRATUM 1: OUTER SAND" : "SURFACE HUB — CAIRO";
    this.modeEl.className = `hud-mode-pill ${mode === "TOMB" ? "mode-tomb" : "mode-surface"}`;

    this.flaresEl.textContent = String(inventory.consumables.flare);
    this.grapplesEl.textContent = String(inventory.consumables.grapple);
    this.flareKeyEl.textContent = inputMode === "gamepad" ? "[LB]" : "[Q]";
    this.grappleKeyEl.textContent = inputMode === "gamepad" ? "[RT]" : "[G]";
    this.muteBtn.textContent = muted ? "🔇" : "🔊";

    // Active pedestal buffs
    const activeBuffs = inventory.pedestals.filter(Boolean);
    if (activeBuffs.length > 0) {
      this.buffsEl.innerHTML = `<div class="buffs-pill">${activeBuffs
        .map((r) => `<span>✦ ${r.boostLabel}</span>`)
        .join("")}</div>`;
    } else {
      this.buffsEl.innerHTML = "";
    }

    // Bottom center: Satchel (in Tomb) or Surface Compass (on Surface)
    if (mode === "TOMB") {
      const used = inventory.getSatchelUsedSlots();
      const slotCount = Math.max(6, inventory.satchel.length + 1);
      let slotsHtml = "";
      for (let i = 0; i < slotCount; i++) {
        const item = inventory.satchel[i];
        if (item) {
          const icon = getRelicIconSvg(item.defId, { state: "dirty", size: 28 });
          slotsHtml += `<button class="satchel-slot filled ${item.rarity === "gilded" ? "slot-gilded" : ""}" data-drop-idx="${i}" title="Dirty Relic (${item.rarity}) — Click or press X to drop">${icon}</button>`;
        } else {
          slotsHtml += `<div class="satchel-slot empty"></div>`;
        }
      }
      this.bottomCenterEl.innerHTML = `
        <div class="satchel-bar">
          <div class="satchel-label">SATCHEL ${used}</div>
          <div class="satchel-slots">${slotsHtml}</div>
        </div>
      `;
      this.bottomCenterEl.querySelectorAll("[data-drop-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-drop-idx"));
          this.callbacks.onDropSatchel?.(idx);
          btn.blur();
        });
      });
      this.controlsEl.textContent =
        inputMode === "gamepad"
          ? "LS Move • A Jump • B/RB Roll • X Pickaxe • LB/LT Flare • RT Grapple • RS Aim • Y Interact • View Drop • Menu Help"
          : "A/D Move • Space Jump • Shift Roll • Click/J Pickaxe • Q Flare • G Grapple • E Rope • X Drop";
    } else {
      const compoundExtra =
        inventory.dirtyVault.length > 0
          ? ` (${inventory.dirtyVault.length} dirty)`
          : inventory.cleaningJob
            ? ` (${inventory.cleaningJob.items.length} cleaning)`
            : inventory.unknownChest.length > 0
              ? ` (${inventory.unknownChest.length} pack)`
              : "";
      const marketExtra =
        inventory.revealedVault.length > 0
          ? ` (${inventory.revealedVault.length} sellable)`
          : "";
      this.bottomCenterEl.innerHTML = `
        <div class="surface-compass">
          <span class="compass-seg ${zone === "COMPOUND" ? "active" : ""}">← Compound${compoundExtra}</span>
          <span class="compass-seg ${zone === "ENTRANCE" ? "active" : ""}">Tomb Entrance</span>
          <span class="compass-seg ${zone === "MARKET" ? "active" : ""}">Town Market${marketExtra} →</span>
        </div>
      `;
      this.controlsEl.textContent =
        inputMode === "gamepad"
          ? "LS Walk (~4s to Compound or Market) • A Jump • B/RB Roll • Y Interact • Menu Controls"
          : "A/D Walk (~4s to Compound or Market) • Space Jump • Shift Roll • E Interact • Esc Menu";
    }
  }
}

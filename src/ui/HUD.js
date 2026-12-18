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
          <span class="tool-badge" title="Shotgun (Right-Click / F / RB — R to Reload)">
            <span class="shell-row" id="hud-shells"></span>
            <small id="hud-shotgun-key">[RMB/F]</small>
          </span>
          <span class="tool-badge" title="Toss Flare (Q / LB)">🔥 <b id="hud-flares">3</b> <small id="hud-flare-key">[Q]</small></span>
          <span class="tool-badge" title="Grapple Hook (G / Middle-Click / RT)">⚓ <b id="hud-grapples">3</b> <small id="hud-grapple-key">[G]</small></span>
        </div>
        <button class="hud-btn hud-btn-inv" id="hud-inv-btn" type="button" title="Inventory & Gear (I / Tab)">🎒<span class="hud-btn-badge" id="hud-inv-badge"></span></button>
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
    this.shellsEl = this.hudLayer.querySelector("#hud-shells");
    this.shotgunKeyEl = this.hudLayer.querySelector("#hud-shotgun-key");
    this.flaresEl = this.hudLayer.querySelector("#hud-flares");
    this.grapplesEl = this.hudLayer.querySelector("#hud-grapples");
    this.flareKeyEl = this.hudLayer.querySelector("#hud-flare-key");
    this.grappleKeyEl = this.hudLayer.querySelector("#hud-grapple-key");
    this.buffsEl = this.hudLayer.querySelector("#hud-buffs");
    this.bottomCenterEl = this.hudLayer.querySelector("#hud-bottom-center");
    this.controlsEl = this.hudLayer.querySelector("#hud-controls");
    this.invBtn = this.hudLayer.querySelector("#hud-inv-btn");
    this.invBadge = this.hudLayer.querySelector("#hud-inv-badge");
    this.muteBtn = this.hudLayer.querySelector("#hud-mute-btn");
    this.helpBtn = this.hudLayer.querySelector("#hud-help-btn");

    this.invBtn.addEventListener("click", () => {
      this.callbacks.onOpenInventory?.();
      this.invBtn.blur();
    });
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
        : player.x < 1705
          ? "COMPOUND"
          : player.x > 2775
            ? "MARKET"
            : "ENTRANCE";

    const reloadingFlag = player.reloadTimer > 0 ? 1 : 0;
    const pedestalIds = inventory.pedestals.map((p) => (p ? p.uid : "-")).join(",");
    const cleaningCount = inventory.cleaningJob ? inventory.cleaningJob.items.length : 0;
    const idActiveFlag = inventory.identifyJob ? 1 : 0;
    const exActiveFlag = inventory.exorciseJob ? 1 : 0;
    const eqKey = Object.values(inventory.equippedGear || {}).join(",");
    const refreshedFlag = inventory.shopJustRefreshed ? 1 : 0;
    const sig = `${mode}|${zone}|${player.hp}/${player.maxHp}|${player.shells}/${player.maxShells}/${reloadingFlag}|${economy.gold}|${inventory.consumables.flare}|${inventory.consumables.grapple}|${pedestalIds}|${muted}|${inventory.satchel.length}|${inventory.dirtyVault.length}|${cleaningCount}|${inventory.unknownChest.length}|${idActiveFlag}|${inventory.curseQueue.length}|${exActiveFlag}|${inventory.revealedVault.length}|${inventory.cabinet.length}|${inventory.ownedGear.size}|${eqKey}|${refreshedFlag}|${inputMode}`;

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

    let shellsHtml = "";
    for (let i = 0; i < (player.maxShells || 2); i++) {
      shellsHtml += `<span class="shell-pip ${i < player.shells ? "shell-full" : "shell-empty"} ${reloadingFlag ? "shell-reloading" : ""}"></span>`;
    }
    if (reloadingFlag) {
      shellsHtml += `<span class="shell-reload-tag">RELOAD</span>`;
    }
    this.shellsEl.innerHTML = shellsHtml;
    this.shotgunKeyEl.textContent = inputMode === "gamepad" ? "[RB]" : "[RMB/F]";

    this.flaresEl.textContent = String(inventory.consumables.flare);
    this.grapplesEl.textContent = String(inventory.consumables.grapple);
    this.flareKeyEl.textContent = inputMode === "gamepad" ? "[LB]" : "[Q]";
    this.grappleKeyEl.textContent = inputMode === "gamepad" ? "[RT]" : "[G]";
    this.muteBtn.textContent = muted ? "🔇" : "🔊";

    const invBadgeCount =
      mode === "TOMB" ? inventory.satchel.length : inventory.revealedVault.length;
    if (invBadgeCount > 0) {
      this.invBadge.textContent = String(invBadgeCount);
      this.invBadge.style.display = "inline-flex";
    } else {
      this.invBadge.textContent = "";
      this.invBadge.style.display = "none";
    }

    // Active pedestal buffs (capped at 4 with overflow summary — zero scrollbars)
    const activeBuffs = inventory.pedestals.filter(Boolean);
    if (activeBuffs.length > 0) {
      const shown = activeBuffs.slice(0, 4);
      const moreLine =
        activeBuffs.length > 4
          ? `<span class="buff-more">+${activeBuffs.length - 4} more [I]</span>`
          : "";
      this.buffsEl.innerHTML = `<div class="buffs-pill">${shown
        .map((r) => `<span>✦ ${r.boostLabel}</span>`)
        .join("")}${moreLine}</div>`;
    } else {
      this.buffsEl.innerHTML = "";
    }

    // Bottom center: hidden in Tomb (unlimited bag) or Surface Compass on Surface
    if (mode === "TOMB") {
      this.bottomCenterEl.innerHTML = "";
      this.controlsEl.textContent =
        inputMode === "gamepad"
          ? "LS Move • A Jump • B Roll • RB Shotgun • X Pickaxe • LB/LT Flare • RT Grapple • Y Interact • View Inventory • Menu Help"
          : "A/D Move • Space Jump • Shift Roll • RMB/F Shotgun • R Reload • LMB/J Pickaxe • Q Flare • G Grapple • E Rope • I Inventory";
    } else {
      const idTotal = inventory.unknownChest.length + (inventory.identifyJob ? 1 : 0);
      const exTotal = inventory.curseQueue.length + (inventory.exorciseJob ? 1 : 0);
      const compoundExtra =
        inventory.dirtyVault.length > 0
          ? ` (${inventory.dirtyVault.length} dirty)`
          : inventory.cleaningJob
            ? ` (${inventory.cleaningJob.items.length} cleaning)`
            : idTotal > 0
              ? ` (${idTotal} to identify)`
              : exTotal > 0
                ? ` (${exTotal} cursed)`
                : "";
      const sellCount = inventory.revealedVault.length;
      let marketExtra = "";
      if (sellCount > 0 && inventory.shopJustRefreshed) {
        marketExtra = ` (${sellCount} sellable • NEW!)`;
      } else if (sellCount > 0) {
        marketExtra = ` (${sellCount} sellable)`;
      } else if (inventory.shopJustRefreshed) {
        marketExtra = " (NEW!)";
      }
      this.bottomCenterEl.innerHTML = `
        <div class="surface-compass">
          <span class="compass-seg ${zone === "COMPOUND" ? "active" : ""}">← Compound${compoundExtra}</span>
          <span class="compass-seg ${zone === "ENTRANCE" ? "active" : ""}">Tomb Entrance</span>
          <span class="compass-seg ${zone === "MARKET" ? "active" : ""}">Town Market${marketExtra} →</span>
        </div>
      `;
      this.controlsEl.textContent =
        inputMode === "gamepad"
          ? "LS Walk • A Jump • B/RB Roll • Y Interact • X Hire • View Inventory • Menu Controls"
          : "A/D Walk • Space Jump • Shift Roll • E Interact • H Hire • I Inventory • Esc Menu";
    }
  }
}

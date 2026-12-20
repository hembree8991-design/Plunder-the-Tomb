const SLOT_ICONS = {
  boots: "🥾",
  grapple: "⚓",
  pickaxe: "⛏",
  flares: "🔥",
  satchel: "🎒",
  weapon: "🔫",
};

const ROMAN_TIERS = ["", "I", "II", "III"];

export class HUD {
  constructor(hudLayer, toastLayer, callbacks = {}) {
    this.hudLayer = hudLayer;
    this.toastLayer = toastLayer;
    this.callbacks = callbacks;
    this._lastStatusSig = "";
    this._lastShellsSig = "";
    this._lastGrapplesSig = "";
    this._lastBuffsSig = "";
    this._lastEquipSig = "";

    this.hudLayer.innerHTML = `
      <div class="hud-top-right">
        <div class="hud-status-stack" id="hud-status"></div>
        <div class="hud-card hud-tools hud-tools-minimal">
          <span class="tool-badge" title="Main Weapon Ammo (switch on the surface: V / Y)">
            <span class="shell-row" id="hud-shells"></span>
          </span>
          <span class="tool-divider"></span>
          <span class="tool-badge" title="Grapple Charges">⚓ <b id="hud-grapples">3</b></span>
        </div>
      </div>
      <div class="hud-bottom-left hud-bottom-stack">
        <div id="hud-buffs"></div>
        <div id="hud-equipment"></div>
      </div>
    `;

    this.statusEl = this.hudLayer.querySelector("#hud-status");
    this.shellsEl = this.hudLayer.querySelector("#hud-shells");
    this.grapplesEl = this.hudLayer.querySelector("#hud-grapples");
    this.buffsEl = this.hudLayer.querySelector("#hud-buffs");
    this.equipEl = this.hudLayer.querySelector("#hud-equipment");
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

  update({
    player,
    inventory,
    showBuffs = true,
    mode = "SURFACE",
    diveKills = 0,
    killRarityChance = 0,
  }) {
    const reloadingFlag = player.reloadTimer > 0 ? 1 : 0;
    const weapon = player.weapon || "shotgun";
    const pistolReloading = (player.pistolReloadTimer || 0) > 0 ? 1 : 0;
    const scepterReady = (player.scepterCooldownTimer || 0) <= 0 ? 1 : 0;
    const dampStacks = player.dampStacks || 0;
    const dampStep = dampStacks > 0 ? Math.ceil((player.dampTimer || 0) * 4) : 0;
    const burnStep = (player.burnTimer || 0) > 0 ? Math.ceil((player.burnTimer || 0) * 4) : 0;
    const submergedFlag = player.submerged ? 1 : 0;
    const killBonusPct = mode === "TOMB" && diveKills > 0 ? Math.round(killRarityChance * 100) : 0;
    const momentumPct = mode === "TOMB" ? Math.round((player.momentumPct || 0) * 100) : 0;

    const maxSpeedFlag = mode === "TOMB" && player.maxSpeedActive ? 1 : 0;
    const statusSig = `${dampStacks}:${dampStep}:${burnStep}:${submergedFlag}|${mode}:${diveKills}:${killBonusPct}:${momentumPct}:${maxSpeedFlag}`;
    if (statusSig !== this._lastStatusSig) {
      this._lastStatusSig = statusSig;
      const statusPills = [];
      if (mode === "TOMB" && momentumPct > 0) {
        statusPills.push(
          `<div class="hud-status-pill hud-status-speed" title="Built-up Run Speed (resets on damage)">⚡ +${momentumPct}% SPD</div>`,
        );
      }
      if (maxSpeedFlag) {
        statusPills.push(
          `<div class="hud-status-pill hud-status-maxspeed" title="Momentum capped — extra +10% speed until you take damage!">🌈 MAX +95% SPD</div>`,
        );
      }
      if (mode === "TOMB" && diveKills > 0) {
        statusPills.push(
          `<div class="hud-status-pill hud-status-kills" title="Extraction Rarity Upgrade Chance">⚔ ${diveKills} (+${killBonusPct}%)</div>`,
        );
      }
      if (dampStacks > 0) {
        const slowPct = Math.round((player.getDampSlowPct?.() || dampStacks * 0.12) * 100);
        const pctLeft = Math.max(
          0,
          Math.min(100, Math.round(((player.dampTimer || 0) / (player.dampDuration || 5.5)) * 100)),
        );
        statusPills.push(
          `<div class="hud-status-pill hud-status-damp"><span>💧 DAMP ×${dampStacks} (-${slowPct}%)</span><div class="hud-status-bar"><div class="hud-status-fill" style="width:${pctLeft}%"></div></div></div>`,
        );
      }
      if (burnStep > 0) {
        const pctLeft = Math.max(
          0,
          Math.min(100, Math.round(((player.burnTimer || 0) / (player.burnDuration || 3.0)) * 100)),
        );
        statusPills.push(
          `<div class="hud-status-pill hud-status-burn"><span>🔥 BURNING (-1 HP/s)</span><div class="hud-status-bar"><div class="hud-status-fill" style="width:${pctLeft}%"></div></div></div>`,
        );
      }
      if (submergedFlag) {
        statusPills.push(`<div class="hud-status-pill hud-status-flood">🌊 FLOODED</div>`);
      }
      this.statusEl.innerHTML = statusPills.join("");
    }

    const ammoSig = `${mode}:${weapon}:${player.shells}/${player.maxShells}:${reloadingFlag}:${player.pistolAmmo}/${player.maxPistolAmmo}:${pistolReloading}:${scepterReady}`;
    if (ammoSig !== this._lastShellsSig) {
      this._lastShellsSig = ammoSig;
      let shellsHtml = "";
      if (mode === "TOMB" && weapon === "pistol") {
        for (let i = 0; i < (player.maxPistolAmmo || 6); i++) {
          shellsHtml += `<span class="shell-pip ${i < player.pistolAmmo ? "pip-bullet shell-full" : "shell-empty"} ${pistolReloading ? "shell-reloading" : ""}"></span>`;
        }
        if (pistolReloading) {
          shellsHtml += `<span class="shell-reload-tag">RELOAD</span>`;
        }
      } else if (mode === "TOMB" && weapon === "scepter") {
        shellsHtml = scepterReady
          ? `<span class="shell-reload-tag">🪄 READY</span>`
          : `<span class="shell-reload-tag shell-dim">🪄 …</span>`;
      } else {
        for (let i = 0; i < (player.maxShells || 2); i++) {
          shellsHtml += `<span class="shell-pip ${i < player.shells ? "shell-full" : "shell-empty"} ${reloadingFlag ? "shell-reloading" : ""}"></span>`;
        }
        if (reloadingFlag) {
          shellsHtml += `<span class="shell-reload-tag">RELOAD</span>`;
        }
      }
      this.shellsEl.innerHTML = shellsHtml;
    }

    const grapplesSig = String(inventory.consumables.grapple);
    if (grapplesSig !== this._lastGrapplesSig) {
      this._lastGrapplesSig = grapplesSig;
      this.grapplesEl.textContent = grapplesSig;
    }

    // Active pedestal buffs (toggleable in Pause Menu, capped at 4)
    const pedestalIds = inventory.pedestals.map((p) => (p ? p.uid : "-")).join(",");
    const showBuffsFlag = showBuffs ? 1 : 0;
    const buffsSig = `${pedestalIds}|${showBuffsFlag}`;
    if (buffsSig !== this._lastBuffsSig) {
      this._lastBuffsSig = buffsSig;
      const activeBuffs = inventory.pedestals.filter(Boolean);
      if (showBuffs && activeBuffs.length > 0) {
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
    }

    // Equipped gear & core upgrades
    const eqKey = Object.values(inventory.equippedGear || {}).join(",");
    const upgKey = Object.entries(inventory.ownedUpgrades || {})
      .filter(([, tier]) => tier > 0)
      .map(([id, tier]) => `${id}:${tier}`)
      .join(",");
    const equipSig = `${eqKey}|${upgKey}`;
    if (equipSig !== this._lastEquipSig) {
      this._lastEquipSig = equipSig;
      const equipChips = [];
      for (const [slot, gearId] of Object.entries(inventory.equippedGear || {})) {
        if (!gearId) continue;
        const def = inventory.getKineticGearDef?.(gearId);
        if (!def) continue;
        const icon = SLOT_ICONS[slot] || "⚙";
        equipChips.push(`<span class="equip-chip">${icon} ${def.name}</span>`);
      }
      for (const upgradeDef of inventory.gearData?.upgrades || []) {
        const tierNum = inventory.ownedUpgrades?.[upgradeDef.id] || 0;
        if (tierNum <= 0) continue;
        const icon = SLOT_ICONS[upgradeDef.slot] || (upgradeDef.slot === "tool" ? "⛏" : "🥾");
        const roman = ROMAN_TIERS[tierNum] || tierNum;
        equipChips.push(`<span class="equip-chip">${icon} ${upgradeDef.name} ${roman}</span>`);
      }
      this.equipEl.innerHTML =
        equipChips.length > 0 ? `<div class="equip-strip">${equipChips.join("")}</div>` : "";
    }
  }
}

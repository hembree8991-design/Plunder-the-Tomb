import "./style.css";
import { Game } from "./scenes/Game.js";
import relicsBatch1 from "./data/relics_batch1.json";
import relicsBatch2 from "./data/relics_batch2.json";

const game = new Game({
  canvas: document.getElementById("game-canvas"),
  hudLayer: document.getElementById("hud-layer"),
  modalLayer: document.getElementById("modal-layer"),
  toastLayer: document.getElementById("toast-layer"),
  fadeLayer: document.getElementById("fade-layer"),
});

// Dev relic test bench (open with ?dev=1):
//   __pttDev.grantRelic("sun_lance_focusing_crystal")  socket one relic
//   __pttDev.grantAll()                                socket all 96
//   __pttDev.grantWeapon("scepter")                    unlock + select a weapon
//   __pttDev.clearRelics()                             unsocket everything
if (new URLSearchParams(window.location.search).has("dev")) {
  const defsById = new Map(
    (game.inventory.getEventRelicPool?.() || []).map((d) => [d.id, d]),
  );
  const catalog = [...(relicsBatch1.relics || []), ...(relicsBatch2.relics || [])];
  for (const d of catalog) if (!defsById.has(d.id)) defsById.set(d.id, d);
  window.__ptt = game;
  window.__pttDev = {
    game,
    grantRelic(id, itemId = null) {
      const def = defsById.get(id);
      if (!def) return { ok: false, reason: "unknown relic" };
      const relic = game.inventory.createBatch1Instance(def, null);
      const slot = itemId || `dev_${def.boundItem || "universal"}`;
      (game.inventory.enchantSockets[slot] ||= []).push(relic);
      return { ok: true, relic, slot };
    },
    grantAll() {
      const out = [];
      for (const id of defsById.keys()) out.push(this.grantRelic(id));
      return out.length;
    },
    clearRelics() {
      game.inventory.enchantSockets = {};
    },
    grantWeapon(weapon) {
      const trackId = weapon === "shotgun" ? "shotgun_bore" : weapon;
      game.inventory.ownedUpgrades[trackId] = Math.max(1, game.inventory.ownedUpgrades[trackId] || 0);
      game.inventory.selectedWeapon = weapon;
      game.player.weapon = weapon;
      return game.inventory.selectedWeapon;
    },
    startDive() {
      if (game.mode !== "TOMB") game._enterTomb();
    },
  };
  console.info("[dev] relic bench ready: window.__pttDev", [
    "grantRelic(id)", "grantAll()", "grantWeapon(name)", "clearRelics()", "startDive()",
  ]);
}

window.addEventListener("resize", () => game.resize());

const onFullscreenChange = () => {
  game.resize();
  game.modals?.refreshCurrentView?.();
};
document.addEventListener("fullscreenchange", onFullscreenChange);
document.addEventListener("webkitfullscreenchange", onFullscreenChange);

import "./style.css";
import { Game } from "./scenes/Game.js";

const game = new Game({
  canvas: document.getElementById("game-canvas"),
  hudLayer: document.getElementById("hud-layer"),
  modalLayer: document.getElementById("modal-layer"),
  toastLayer: document.getElementById("toast-layer"),
  fadeLayer: document.getElementById("fade-layer"),
});

window.addEventListener("resize", () => game.resize());

const onFullscreenChange = () => {
  game.resize();
  if (game.modals?.activeType === "menu" && game.modals._menuContext) {
    const savedIdx = game.modals._focusIndex;
    game.modals.openMainMenu(game.modals._menuContext);
    game.modals._focusIndex = savedIdx;
    game.modals._applyFocusClass();
  }
};
document.addEventListener("fullscreenchange", onFullscreenChange);
document.addEventListener("webkitfullscreenchange", onFullscreenChange);

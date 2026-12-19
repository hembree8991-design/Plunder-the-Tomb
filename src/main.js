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
  game.modals?.refreshCurrentView?.();
};
document.addEventListener("fullscreenchange", onFullscreenChange);
document.addEventListener("webkitfullscreenchange", onFullscreenChange);

const GAMEPAD_STICK_DEADZONE = 0.28;
const GAMEPAD_AIM_DEADZONE = 0.32;
const GAMEPAD_TRIGGER_THRESHOLD = 0.35;
const NAV_INITIAL_DELAY = 0.34;
const NAV_REPEAT_INTERVAL = 0.11;

export class Input {
  constructor(canvas, { onGamepadChange } = {}) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.keysPressed = new Set();
    this.keysReleased = new Set();

    this.mouseX = 0;
    this.mouseY = 0;
    this.pointerMoved = false;
    this.mouseDown = new Set();
    this.mousePressed = new Set();

    this.inputMode = "keyboard";
    this.gamepadConnected = false;
    this._activeGamepadIndex = null;
    this._onGamepadChange = onGamepadChange || null;
    this._prevGpActions = new Set();
    this._suppressedGpActions = new Set();
    this._gpDown = new Set();
    this._gpPressed = new Set();
    this._gpReleased = new Set();
    this._aimStick = null;
    this._navHeldDir = null;
    this._navRepeatTimer = 0;
    this._navPressed = new Set();

    this._onKeyDown = (e) => {
      if (
        e.code === "Space" ||
        e.code === "Tab" ||
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight"
      ) {
        e.preventDefault();
      }
      this.inputMode = "keyboard";
      if (!this.keysDown.has(e.code)) {
        this.keysPressed.add(e.code);
      }
      this.keysDown.add(e.code);
    };

    this._onKeyUp = (e) => {
      this.keysDown.delete(e.code);
      this.keysReleased.add(e.code);
    };

    this._onMouseMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const nextX = e.clientX - rect.left;
      const nextY = e.clientY - rect.top;
      if (Math.abs(nextX - this.mouseX) + Math.abs(nextY - this.mouseY) > 6) {
        this.inputMode = "keyboard";
      }
      this.mouseX = nextX;
      this.mouseY = nextY;
      this.pointerMoved = true;
    };

    this._onMouseDown = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
      this.inputMode = "keyboard";
      if (!this.mouseDown.has(e.button)) {
        this.mousePressed.add(e.button);
      }
      this.mouseDown.add(e.button);
    };

    this._onMouseUp = (e) => {
      this.mouseDown.delete(e.button);
    };

    this._onContextMenu = (e) => {
      e.preventDefault();
    };

    this._onBlur = () => {
      this.clearAll();
    };

    this._onGamepadConnected = (e) => {
      this._activeGamepadIndex = e.gamepad.index;
      this.gamepadConnected = true;
      this._onGamepadChange?.(true, e.gamepad.id);
    };

    this._onGamepadDisconnected = (e) => {
      if (e.gamepad.index !== this._activeGamepadIndex) return;
      const pads =
        typeof navigator !== "undefined" && typeof navigator.getGamepads === "function"
          ? navigator.getGamepads()
          : [];
      let nextPad = null;
      for (const p of pads) {
        if (p && p.connected && p.index !== e.gamepad.index) {
          nextPad = p;
          if (p.mapping === "standard") break;
        }
      }
      if (nextPad) {
        this._activeGamepadIndex = nextPad.index;
        this.gamepadConnected = true;
        return;
      }
      this._activeGamepadIndex = null;
      this.gamepadConnected = false;
      this._prevGpActions.clear();
      this._suppressedGpActions.clear();
      this._gpDown.clear();
      this._aimStick = null;
      this._navHeldDir = null;
      this.inputMode = "keyboard";
      this._onGamepadChange?.(false, e.gamepad.id);
    };

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
    window.addEventListener("gamepadconnected", this._onGamepadConnected);
    window.addEventListener("gamepaddisconnected", this._onGamepadDisconnected);
    canvas.addEventListener("mousemove", this._onMouseMove);
    canvas.addEventListener("mousedown", this._onMouseDown);
    window.addEventListener("mouseup", this._onMouseUp);
    canvas.addEventListener("contextmenu", this._onContextMenu);
  }

  poll(dt = 0.016) {
    let lx = 0;
    let ly = 0;
    let gp = null;

    if (typeof navigator !== "undefined" && typeof navigator.getGamepads === "function") {
      const pads = navigator.getGamepads();
      if (this._activeGamepadIndex !== null && pads[this._activeGamepadIndex]?.connected) {
        gp = pads[this._activeGamepadIndex];
      } else {
        for (const p of pads) {
          if (p && p.connected) {
            gp = p;
            if (p.mapping === "standard") break;
          }
        }
      }
    }

    if (!gp) {
      this._gpDown.clear();
      this._aimStick = null;
      this._prevGpActions.clear();
      this._suppressedGpActions.clear();
    } else {
      if (!this.gamepadConnected || this._activeGamepadIndex !== gp.index) {
        this.gamepadConnected = true;
        this._activeGamepadIndex = gp.index;
      }

      const isBtn = (idx) => {
        const b = gp.buttons?.[idx];
        return Boolean(b && (b.pressed || b.value > GAMEPAD_TRIGGER_THRESHOLD));
      };

      lx = gp.axes?.[0] || 0;
      ly = gp.axes?.[1] || 0;
      const rx = gp.axes?.[2] || 0;
      const ry = gp.axes?.[3] || 0;
      const rmag = Math.hypot(rx, ry);
      this._aimStick =
        rmag >= GAMEPAD_AIM_DEADZONE ? { x: rx / rmag, y: ry / rmag } : null;

      const current = new Set();
      if (lx < -GAMEPAD_STICK_DEADZONE || isBtn(14)) current.add("left");
      if (lx > GAMEPAD_STICK_DEADZONE || isBtn(15)) current.add("right");
      if (ly < -GAMEPAD_STICK_DEADZONE || isBtn(12)) current.add("up");
      if (ly > GAMEPAD_STICK_DEADZONE || isBtn(13)) current.add("down");
      // D-pad-only actions (stick excluded) so the surface weapon-swap tap
      // only reacts to the D-pad and not an analog stick flick.
      if (isBtn(14)) current.add("dpadLeft");
      if (isBtn(15)) current.add("dpadRight");
      if (isBtn(0)) {
        current.add("jump");
        current.add("confirm");
      }
      if (isBtn(1)) current.add("roll");
      if (isBtn(5)) current.add("shoot");
      if (isBtn(10)) current.add("reload");
      if (isBtn(1)) current.add("back");
      if (isBtn(2)) current.add("attack");
      if (isBtn(3)) current.add("interact");
      if (isBtn(4) || isBtn(6)) {
        current.add("flare");
        current.add("tabPrev");
      }
      if (isBtn(7)) current.add("grapple");
      if (isBtn(5) || isBtn(7)) current.add("tabNext");
      if (isBtn(8)) current.add("inventory");
      if (isBtn(9)) current.add("menu");
      if (isBtn(11)) current.add("mute");

      if (current.size > 0 || this._aimStick !== null) {
        this.inputMode = "gamepad";
        this.pointerMoved = false;
      }

      for (const act of [...this._suppressedGpActions]) {
        if (!current.has(act)) {
          this._suppressedGpActions.delete(act);
        }
      }

      this._gpDown.clear();
      for (const act of current) {
        if (this._suppressedGpActions.has(act)) continue;
        this._gpDown.add(act);
        if (!this._prevGpActions.has(act)) {
          this._gpPressed.add(act);
        }
      }

      for (const act of this._prevGpActions) {
        if (!current.has(act) && !this._suppressedGpActions.has(act)) {
          this._gpReleased.add(act);
        }
      }

      this._prevGpActions = current;
    }

    // Menu navigation hold-to-repeat (supports both Gamepad and Keyboard arrows/WASD, including single-frame taps)
    const leftDown =
      this._gpDown.has("left") || this.keysDown.has("ArrowLeft") || this.keysDown.has("KeyA");
    const rightDown =
      this._gpDown.has("right") || this.keysDown.has("ArrowRight") || this.keysDown.has("KeyD");
    const upDown =
      this._gpDown.has("up") || this.keysDown.has("ArrowUp") || this.keysDown.has("KeyW");
    const downDown =
      this._gpDown.has("down") || this.keysDown.has("ArrowDown") || this.keysDown.has("KeyS");

    if (this.keysPressed.has("ArrowLeft") || this.keysPressed.has("KeyA")) this._navPressed.add("left");
    if (this.keysPressed.has("ArrowRight") || this.keysPressed.has("KeyD")) this._navPressed.add("right");
    if (this.keysPressed.has("ArrowUp") || this.keysPressed.has("KeyW")) this._navPressed.add("up");
    if (this.keysPressed.has("ArrowDown") || this.keysPressed.has("KeyS")) this._navPressed.add("down");

    const hDir = leftDown && !rightDown ? "left" : rightDown && !leftDown ? "right" : null;
    const vDir = upDown && !downDown ? "up" : downDown && !upDown ? "down" : null;

    let navDir = null;
    if (hDir && vDir) {
      if (gp && (Math.abs(lx) > GAMEPAD_STICK_DEADZONE || Math.abs(ly) > GAMEPAD_STICK_DEADZONE)) {
        navDir = Math.abs(ly) > Math.abs(lx) ? vDir : hDir;
      } else {
        navDir = vDir;
      }
    } else {
      navDir = hDir || vDir;
    }

    if (!navDir) {
      this._navHeldDir = null;
      this._navRepeatTimer = 0;
    } else if (navDir !== this._navHeldDir) {
      this._navHeldDir = navDir;
      this._navRepeatTimer = NAV_INITIAL_DELAY;
      this._navPressed.add(navDir);
    } else {
      this._navRepeatTimer -= dt;
      if (this._navRepeatTimer <= 0) {
        this._navRepeatTimer += NAV_REPEAT_INTERVAL;
        this._navPressed.add(navDir);
      }
    }
  }

  gpDown(action) {
    return this._gpDown.has(action);
  }

  gpJustPressed(action) {
    return this._gpPressed.has(action);
  }

  gpJustReleased(action) {
    return this._gpReleased.has(action);
  }

  navJustPressed(dir) {
    return this._navPressed.has(dir);
  }

  getAimStick() {
    return this._aimStick;
  }

  isDown(code) {
    return this.keysDown.has(code);
  }

  anyDown(codes) {
    for (const c of codes) {
      if (this.keysDown.has(c)) return true;
    }
    return false;
  }

  justPressed(code) {
    return this.keysPressed.has(code);
  }

  anyJustPressed(codes) {
    for (const c of codes) {
      if (this.keysPressed.has(c)) return true;
    }
    return false;
  }

  justReleased(code) {
    return this.keysReleased.has(code);
  }

  anyJustReleased(codes) {
    for (const c of codes) {
      if (this.keysReleased.has(c)) return true;
    }
    return false;
  }

  mouseJustPressed(button) {
    return this.mousePressed.has(button);
  }

  clearAll() {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    for (const act of this._prevGpActions) {
      this._suppressedGpActions.add(act);
    }
    for (const act of this._gpDown) {
      this._suppressedGpActions.add(act);
    }
    this._gpDown.clear();
    this._gpPressed.clear();
    this._gpReleased.clear();
    this._navPressed.clear();
    this._navHeldDir = null;
    this._navRepeatTimer = 0;
  }

  endFrame() {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mousePressed.clear();
    this._gpPressed.clear();
    this._gpReleased.clear();
    this._navPressed.clear();
  }
}

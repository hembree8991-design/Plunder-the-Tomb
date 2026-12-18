export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.keysPressed = new Set();
    this.keysReleased = new Set();

    this.mouseX = 0;
    this.mouseY = 0;
    this.pointerMoved = false;
    this.mouseDown = new Set();
    this.mousePressed = new Set();

    this._onKeyDown = (e) => {
      if (
        e.code === "Space" ||
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight"
      ) {
        e.preventDefault();
      }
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
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
      this.pointerMoved = true;
    };

    this._onMouseDown = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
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

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
    canvas.addEventListener("mousemove", this._onMouseMove);
    canvas.addEventListener("mousedown", this._onMouseDown);
    window.addEventListener("mouseup", this._onMouseUp);
    canvas.addEventListener("contextmenu", this._onContextMenu);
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
  }

  endFrame() {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mousePressed.clear();
  }
}

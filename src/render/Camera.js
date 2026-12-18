export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 0.82;
    this.viewWidth = 1280;
    this.viewHeight = 720;
    this.dpr = 1;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
    this.shakeEnabled = true;
  }

  setShakeEnabled(enabled) {
    this.shakeEnabled = Boolean(enabled);
    if (!this.shakeEnabled) {
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  resize(width, height, mode = "SURFACE", dpr = 1) {
    this.viewWidth = Math.max(320, width);
    this.viewHeight = Math.max(240, height);
    this.dpr = dpr;
    if (mode === "TOMB") {
      this.zoom = Math.max(0.58, Math.min(0.94, this.viewHeight / 680));
    } else {
      this.zoom = Math.max(0.65, Math.min(1.04, this.viewHeight / 620));
    }
  }

  snap(targetX, targetY, bounds) {
    this.x = targetX;
    this.y = targetY;
    this._clamp(bounds);
  }

  shake(magnitude = 6, duration = 0.22) {
    if (!this.shakeEnabled) return;
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  update(dt, targetX, targetY, bounds) {
    this.x = targetX;
    this.y = targetY - 18;
    this._clamp(bounds);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer > 0 ? this.shakeMag : 0;
      this.shakeOffsetX = (Math.random() * 2 - 1) * decay;
      this.shakeOffsetY = (Math.random() * 2 - 1) * decay;
      if (this.shakeTimer <= 0) {
        this.shakeMag = 0;
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      }
    }
  }

  _clamp(bounds) {
    if (!bounds) return;
    const halfW = this.viewWidth / (2 * this.zoom);
    const halfH = this.viewHeight / (2 * this.zoom);

    const minX = bounds.minX || 0;
    const spanW = bounds.width - minX;
    if (spanW <= halfW * 2) {
      this.x = minX + spanW * 0.5;
    } else {
      this.x = Math.max(minX + halfW, Math.min(bounds.width - halfW, this.x));
    }

    if (bounds.height <= halfH * 2) {
      this.y = bounds.height * 0.5;
    } else {
      this.y = Math.max(halfH, Math.min(bounds.height - halfH, this.y));
    }
  }

  getVisibleWorldRect() {
    const halfW = this.viewWidth / (2 * this.zoom);
    const halfH = this.viewHeight / (2 * this.zoom);
    return {
      left: this.x - halfW - 64,
      right: this.x + halfW + 64,
      top: this.y - halfH - 64,
      bottom: this.y + halfH + 64,
    };
  }

  applyTransform(ctx) {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(
      this.viewWidth * 0.5 + this.shakeOffsetX,
      this.viewHeight * 0.5 + this.shakeOffsetY,
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.viewWidth * 0.5) / this.zoom + this.x,
      y: (sy - this.viewHeight * 0.5) / this.zoom + this.y,
    };
  }
}

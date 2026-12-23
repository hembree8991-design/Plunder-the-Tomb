let _nextStalkerId = 1;

export class CurseStalker {
  constructor(x, y) {
    this.id = _nextStalkerId++;
    this.x = x;
    this.y = y; // center-bottom
    this.w = 34;
    this.h = 54;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;

    this.damage = 2;
    this.stunTimer = 0;
    this.pushVx = 0;
    this.pushVy = 0;
    this.animTimer = Math.random() * 10;

    // Spectral wraith: chases at full speed and phases through terrain.
    this.chaseSpeed = 200;
  }

  get cx() {
    return this.x;
  }

  get cy() {
    return this.y - this.h * 0.5;
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  bump(knockX, knockY) {
    this.pushVx = knockX;
    this.pushVy = knockY;
  }

  update(dt, tileMap, player) {
    this.animTimer += dt;

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      // Knockback drifts while the wraith reels; it does not hunt.
      this.x += this.pushVx * dt;
      this.y += this.pushVy * dt;
      this.pushVx *= Math.max(0, 1 - dt * 9);
      this.pushVy *= Math.max(0, 1 - dt * 9);
      return;
    }

    // Hunt: dynamically face and steer toward the character every frame.
    const dx = player.cx - this.cx;
    const dy = player.cy - this.cy;
    const dist = Math.hypot(dx, dy) || 1;
    if (Math.abs(dx) > 2) this.facing = dx >= 0 ? 1 : -1;

    this.vx = (dx / dist) * this.chaseSpeed + this.pushVx;
    this.vy = (dy / dist) * this.chaseSpeed + this.pushVy;

    this.pushVx *= Math.max(0, 1 - dt * 9);
    this.pushVy *= Math.max(0, 1 - dt * 9);

    // Phase through walls — no terrain collision at all.
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }
}

export class Particles {
  constructor() {
    this.items = [];
    this.texts = [];
  }

  burst(x, y, color, count = 8, speed = 130, life = 0.45, size = 3.5) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.35 + Math.random() * 0.75);
      this.items.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 40,
        color,
        size: size * (0.7 + Math.random() * 0.6),
        life,
        maxLife: life,
        gravity: 340,
      });
    }
  }

  floatText(x, y, text, color = "#f2c94c", life = 1.0) {
    this.texts.push({
      x,
      y,
      vy: -38,
      text,
      color,
      life,
      maxLife: life,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        const last = this.items.length - 1;
        if (i !== last) this.items[i] = this.items[last];
        this.items.pop();
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        const last = this.texts.length - 1;
        if (i !== last) this.texts[i] = this.texts[last];
        this.texts.pop();
        continue;
      }
      t.y += t.vy * dt;
    }
  }

  clear() {
    this.items.length = 0;
    this.texts.length = 0;
  }
}

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1;
    this._lastScrubAt = 0;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
    return this.volume;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, duration, type = "sine", gainVal = 0.12, endFreq = null, delay = 0) {
    if (this.volume <= 0) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const peak = Math.max(0.0001, gainVal * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, gainVal = 0.1, filterFreq = 900, delay = 0) {
    if (this.volume <= 0) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    const peak = Math.max(0.0001, gainVal * this.volume);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  jump() {
    this._tone(240, 0.13, "triangle", 0.1, 440);
  }

  boostJump() {
    this._tone(340, 0.15, "triangle", 0.11, 640);
  }

  land() {
    this._noise(0.06, 0.06, 350);
  }

  roll() {
    this._noise(0.14, 0.09, 650);
  }

  swing() {
    this._noise(0.1, 0.08, 1200);
    this._tone(280, 0.08, "triangle", 0.06, 150);
  }

  rockHit() {
    this._tone(190, 0.09, "square", 0.08, 95);
    this._noise(0.06, 0.08, 1600);
  }

  rockBreak() {
    this._noise(0.22, 0.14, 480);
    this._tone(140, 0.18, "sawtooth", 0.08, 55);
  }

  enemyHit() {
    this._tone(300, 0.1, "square", 0.09, 140);
  }

  enemyDie() {
    this._tone(260, 0.14, "sawtooth", 0.09, 90);
    this._tone(180, 0.18, "triangle", 0.08, 70, 0.06);
  }

  venomSpit() {
    this._noise(0.11, 0.08, 1800);
    this._tone(520, 0.12, "triangle", 0.07, 190);
  }

  enemySlash() {
    this._noise(0.1, 0.09, 1100);
    this._tone(210, 0.11, "sawtooth", 0.06, 95);
  }

  shotgunBlast() {
    this._noise(0.18, 0.22, 950);
    this._noise(0.09, 0.16, 2600);
    this._tone(135, 0.18, "sine", 0.2, 38);
  }

  shotgunReload() {
    this._tone(420, 0.05, "square", 0.06, 620);
    this._tone(680, 0.06, "triangle", 0.07, 520, 0.08);
  }

  flareToss() {
    this._tone(380, 0.12, "sine", 0.07, 540);
  }

  flarePop() {
    this._noise(0.16, 0.12, 2200);
    this._tone(720, 0.2, "triangle", 0.1, 310);
  }

  grappleFire() {
    this._tone(520, 0.11, "sawtooth", 0.07, 920);
  }

  grappleLatch() {
    this._tone(840, 0.08, "square", 0.08, 420);
  }

  pickup() {
    this._tone(520, 0.1, "triangle", 0.09, 660);
    this._tone(780, 0.14, "triangle", 0.08, 920, 0.07);
  }

  coin() {
    this._tone(988, 0.08, "sine", 0.1);
    this._tone(1318.5, 0.18, "sine", 0.1, null, 0.07);
  }

  scrub() {
    const now = performance.now();
    if (now - this._lastScrubAt < 120) return;
    this._lastScrubAt = now;
    this._noise(0.06, 0.045, 2400);
  }

  cleanDone() {
    this._tone(523, 0.12, "triangle", 0.1);
    this._tone(659, 0.12, "triangle", 0.1, null, 0.08);
    this._tone(784, 0.2, "triangle", 0.11, null, 0.16);
  }

  packOpen() {
    this._noise(0.18, 0.1, 1800);
    this._tone(420, 0.16, "triangle", 0.09, 760);
  }

  revealCommon() {
    this._tone(523, 0.14, "triangle", 0.09);
    this._tone(659, 0.2, "triangle", 0.09, null, 0.09);
  }

  revealGilded() {
    this._tone(523.25, 0.14, "triangle", 0.11);
    this._tone(659.25, 0.14, "triangle", 0.11, null, 0.08);
    this._tone(783.99, 0.16, "triangle", 0.11, null, 0.16);
    this._tone(1046.5, 0.34, "sine", 0.12, null, 0.24);
  }

  doorSlam() {
    this._noise(0.24, 0.14, 300);
    this._tone(110, 0.25, "sawtooth", 0.11, 55);
  }

  doorOpen() {
    this._tone(240, 0.14, "triangle", 0.09, 360);
    this._tone(360, 0.2, "triangle", 0.09, 480, 0.1);
  }

  tilePulse() {
    this._tone(216, 0.28, "triangle", 0.085, 198);
    this._tone(324, 0.24, "sine", 0.05, 312, 0.015);
    this._noise(0.14, 0.035, 720);
  }

  chime() {
    this.tilePulse();
  }

  arrowFire() {
    this._noise(0.11, 0.1, 2100);
    this._tone(340, 0.09, "triangle", 0.07, 160);
  }

  splash() {
    this._noise(0.2, 0.13, 1300);
    this._tone(380, 0.14, "sine", 0.08, 140);
  }

  waveSurge() {
    this._noise(0.32, 0.16, 620);
    this._tone(160, 0.26, "triangle", 0.1, 90);
  }

  tombUnlock() {
    this._noise(0.32, 0.1, 320);
    this._tone(260, 0.2, "triangle", 0.1, 390, 0.05);
    this._tone(520, 0.34, "sine", 0.11, 620, 0.18);
  }

  tombSeal() {
    this._noise(0.34, 0.15, 240);
    this._tone(135, 0.32, "sawtooth", 0.11, 62);
    this._tone(92, 0.4, "sine", 0.1, 52, 0.08);
  }

  puzzleWin() {
    this._tone(523.25, 0.12, "sine", 0.11);
    this._tone(659.25, 0.12, "sine", 0.11, null, 0.1);
    this._tone(783.99, 0.26, "sine", 0.12, null, 0.2);
  }

  puzzleFail() {
    this._tone(220, 0.18, "sawtooth", 0.09, 140);
    this._tone(160, 0.24, "sawtooth", 0.09, 95, 0.12);
  }

  rumble() {
    this._noise(0.45, 0.12, 160);
    this._tone(68, 0.45, "sine", 0.12, 48);
  }

  stalkerSpawn() {
    this._noise(0.55, 0.14, 240);
    this._tone(130, 0.55, "sawtooth", 0.11, 58);
    this._tone(195, 0.5, "sine", 0.08, 86, 0.08);
  }

  immune() {
    this._tone(620, 0.08, "square", 0.06, 480);
  }

  hurt() {
    this._noise(0.14, 0.13, 600);
    this._tone(210, 0.18, "sawtooth", 0.11, 90);
  }

  death() {
    this._tone(240, 0.22, "sawtooth", 0.11, 120);
    this._tone(140, 0.38, "sawtooth", 0.11, 65, 0.18);
  }

  extract() {
    this._tone(440, 0.14, "triangle", 0.1);
    this._tone(554.37, 0.14, "triangle", 0.1, null, 0.1);
    this._tone(659.25, 0.14, "triangle", 0.1, null, 0.2);
    this._tone(880, 0.3, "triangle", 0.12, null, 0.3);
  }

  error() {
    this._tone(170, 0.12, "square", 0.06, 130);
  }

  uiMove() {
    this._tone(420, 0.045, "triangle", 0.045, 520);
  }

  uiConfirm() {
    this._tone(540, 0.06, "triangle", 0.06, 720);
  }
}

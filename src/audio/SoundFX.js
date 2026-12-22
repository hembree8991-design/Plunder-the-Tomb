const RAW_BASE = import.meta.env?.BASE_URL || "./";
const ASSET_BASE = RAW_BASE.endsWith("/") ? RAW_BASE : `${RAW_BASE}/`;
const audioUrl = (file) => `${ASSET_BASE}assets/audio/${file}`;

// Single-clip & multi-sample SFX manifest (ordered so core player/UI sounds decode first).
// Single-clip sounds keep ONLY the #1 largest/loudest portion (`maxSegments: 1`).
// Multi-sample packs keep ONLY the strongest bursts and discard weak fragments.
const SFX_DEFS = {
  // Core player & UI sounds (first batches)
  ui_button: {
    file: "select_button.mp3",
    minSilenceSec: 0.12,
    minSegSec: 0.03,
    maxSegSec: 0.25,
    maxSegments: 3,
  },
  shotgun: { file: "dennish18-shotgun-146188.mp3", maxSegSec: 1.2, maxSegments: 1 },
  shotgun_reload: {
    file: "freesound_community-realistic-shotgun-cocking-sound-38640.mp3",
    maxSegSec: 1.0,
    maxSegments: 1,
  },
  evacuate_rope: { file: "evacuate_rope.mp3", maxSegSec: 1.5, maxSegments: 1 },
  item_pickup: { file: "relic_pickup.mp3", maxSegSec: 0.8, maxSegments: 1 },
  drop_coin: { file: "spendrecieve_gold.mp3", maxSegSec: 1.0, maxSegments: 1 },
  take_damage: { file: "take_damage.mp3", maxSegSec: 0.85, maxSegments: 1 },
  item_swing: { file: "oxidvideos-item-swing-sfx-2-409076.mp3", maxSegSec: 0.75, maxSegments: 1 },
  swing_whoosh: { file: "grapple.mp3", maxSegSec: 0.6, maxSegments: 1 },
  enter_door: { file: "enter_door.mp3", minSilenceSec: 0.3, maxSegSec: 1.8, maxSegments: 1 },
  speed_boost: { file: "speed_boost.mp3", maxSegSec: 1.1, maxSegments: 1 },
  speed_platform: { file: "speed_platform.mp3", maxSegSec: 1.2, maxSegments: 1 },
  running: {
    file: "soumages-running-363346.mp3",
    minSilenceSec: 0.05,
    minSegSec: 0.06,
    maxSegSec: 0.18,
    maxSegments: 5,
  },

  // World, hazards & single-clip enemy sounds
  push_stone: { file: "floraphonic-push-stone-statue-4-204991.mp3", maxSegSec: 1.3, maxSegments: 1 },
  water_splash: { file: "universfield-water-splash-229315.mp3", maxSegSec: 1.0, maxSegments: 1 },
  burn_flesh: { file: "u_xjrmmgxfru-burn-flesh-01-266302.mp3", maxSegSec: 1.0, maxSegments: 1 },
  cinematic_hit: {
    file: "lordsonny-cinematic-hit-159487.mp3",
    minSilenceSec: 0.35,
    minSegSec: 0.4,
    maxSegSec: 2.2,
    maxSegments: 1,
  },
  croc_hiss: { file: "dragon-studio-crocodile-hissing-372480.mp3", maxSegSec: 1.2, maxSegments: 1 },
  snake_hiss: { file: "freesound_community-snake-hiss-95241.mp3", maxSegSec: 1.1, maxSegments: 1 },
  scorpion_attack: {
    file: "rcorpion_attack.mp3",
    maxSegSec: 1.0,
    maxSegments: 1,
  },
  monster_bite: {
    file: "freesound_community-monster-bite-44538.mp3",
    maxSegSec: 0.9,
    maxSegments: 1,
  },

  // Multi-sample enemy packs (keep top strongest bursts only)
  monster_roar: {
    file: "voicebosch-monster-roars-177261.mp3",
    minSilenceSec: 0.28,
    minSegSec: 0.3,
    maxSegSec: 1.5,
    maxSegments: 5,
  },
  knife_stab: {
    file: "freesound_community-knife-stab-sound-effect-36354.mp3",
    minSilenceSec: 0.16,
    minSegSec: 0.08,
    maxSegSec: 0.45,
    maxSegments: 4,
  },
  monster_growl: {
    file: "dragon-studio-monster-growl-376892.mp3",
    minSilenceSec: 0.22,
    minSegSec: 0.25,
    maxSegSec: 1.3,
    maxSegments: 3,
  },
  bug_crawl: {
    file: "bug_crawl.mp3",
    minSilenceSec: 0.22,
    minSegSec: 0.25,
    maxSegSec: 0.6,
    maxSegments: 3,
  },

  // Pistol 9mm pack: 8 sounds in file order (first 4 = reloads, last 4 = shots).
  // Ordered detection keeps file order so we can pick the 4th reload (#3) and
  // the 4th shot (#7) instead of the loudest bursts.
  pistol_pack: {
    file: "Pistol Sound Effects 9mm.mp3",
    minSilenceSec: 0.2,
    minSegSec: 0.05,
    maxSegSec: 1.2,
    maxSegments: 8,
    ordered: true,
  },
  scepter_attack: {
    file: "scepter_attack.mp3",
    minSilenceSec: 0.2,
    maxSegSec: 1.6,
    maxSegments: 1,
  },
};

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1;
    this.musicMuted = false;
    this.musicVolume = 0.45;

    this._lastScrubAt = 0;
    this._cooldowns = new Map();
    this._buffers = new Map();
    this._segments = new Map();
    this._sfxLoadingStarted = false;

    this._desiredTrack = "town";
    this._unlocked = false;
    this._tracks = {};
    this._marketAmbient = null;

    if (typeof window !== "undefined") {
      if (import.meta.env?.DEV) {
        window.__pttAudioDebug = this;
      }
      this._initStreams();
      const onUnlock = () => {
        this.unlock();
      };
      this._unlockHandler = onUnlock;
      window.addEventListener("pointerdown", onUnlock, { capture: true, passive: true });
      window.addEventListener("keydown", onUnlock, { capture: true, passive: true });
      window.addEventListener("touchstart", onUnlock, { capture: true, passive: true });
    }
  }

  _initStreams() {
    const makeStream = (file) => {
      const el = new Audio(audioUrl(file));
      el.loop = true;
      el.preload = "auto";
      el.volume = 0;
      return el;
    };
    this._tracks.town = makeStream("titlescreen_town.mp3");
    this._tracks.tomb = makeStream("allstages.mp3");
    this._marketAmbient = makeStream("market_crowdnoise.mp3");
  }

  _removeUnlockListeners() {
    if (typeof window === "undefined" || !this._unlockHandler) return;
    window.removeEventListener("pointerdown", this._unlockHandler, { capture: true });
    window.removeEventListener("keydown", this._unlockHandler, { capture: true });
    window.removeEventListener("touchstart", this._unlockHandler, { capture: true });
    this._unlockHandler = null;
  }

  unlock() {
    const wasUnlocked = this._unlocked;
    this._unlocked = true;
    const ctx = this._ensureCtx(true);
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    this.preloadSfx();
    this._startActiveMusicIfReady();
    if (!wasUnlocked) {
      this._removeUnlockListeners();
    }
  }

  _startActiveMusicIfReady() {
    if (!this._unlocked || this.musicMuted || this.musicVolume <= 0) return;
    const el = this._desiredTrack ? this._tracks[this._desiredTrack] : null;
    if (el && el.paused) {
      el.play().catch(() => {});
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
    return this.volume;
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
    return this.musicVolume;
  }

  setMusicTrack(trackKey) {
    if (trackKey !== "town" && trackKey !== "tomb" && trackKey !== null) return;
    this._desiredTrack = trackKey;
    if (this._unlocked) {
      this._startActiveMusicIfReady();
    }
  }

  update(dt = 0.016, { marketProximity = 0, paused = false } = {}) {
    const fadeRate = Math.min(1, 1.4 * Math.max(0.001, dt));

    for (const [key, el] of Object.entries(this._tracks)) {
      if (!el) continue;
      const isTarget = key === this._desiredTrack;
      const targetVol =
        !isTarget || this.musicMuted || this.musicVolume <= 0
          ? 0
          : this.musicVolume * (paused ? 0.55 : 1.0);

      if (targetVol > 0.005 && this._unlocked && el.paused) {
        el.play().catch(() => {});
      }

      const nextVol = el.volume + (targetVol - el.volume) * fadeRate;
      const clampedVol = Math.max(
        0,
        Math.min(1, Math.abs(nextVol - targetVol) < 0.003 ? targetVol : nextVol),
      );
      if (Math.abs(el.volume - clampedVol) > 0.0005) {
        el.volume = clampedVol;
      }

      if (targetVol === 0 && el.volume <= 0.003 && !el.paused) {
        if (el.volume !== 0) el.volume = 0;
        el.pause();
      }
    }

    const mEl = this._marketAmbient;
    if (mEl) {
      const mTarget =
        this.muted || this.volume <= 0 || paused
          ? 0
          : Math.max(0, Math.min(1, marketProximity)) * 0.45 * this.volume;
      if (mTarget > 0.01 && this._unlocked && mEl.paused) {
        mEl.play().catch(() => {});
      }
      const nextM = mEl.volume + (mTarget - mEl.volume) * fadeRate;
      const clampedM = Math.max(
        0,
        Math.min(1, Math.abs(nextM - mTarget) < 0.003 ? mTarget : nextM),
      );
      if (Math.abs(mEl.volume - clampedM) > 0.0005) {
        mEl.volume = clampedM;
      }
      if (mTarget === 0 && mEl.volume <= 0.003 && !mEl.paused) {
        if (mEl.volume !== 0) mEl.volume = 0;
        mEl.pause();
      }
    }
  }

  _ensureCtx(allowWhenMuted = false) {
    if (this.muted && !allowWhenMuted) return null;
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

  preloadSfx() {
    if (this._sfxLoadingStarted || typeof window === "undefined" || typeof fetch !== "function") {
      return;
    }
    const ctx = this._ensureCtx(true);
    if (!ctx) return;
    this._sfxLoadingStarted = true;

    const entries = Object.entries(SFX_DEFS);
    const loadOne = async ([key, def]) => {
      try {
        const res = await fetch(audioUrl(def.file));
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr.slice(0));
        this._buffers.set(key, buf);
        this._segments.set(key, this._detectSegments(buf, def));
      } catch {
        // Leave unset so procedural fallback plays seamlessly
      }
    };

    (async () => {
      const batchSize = 4;
      for (let i = 0; i < entries.length; i += batchSize) {
        await Promise.all(entries.slice(i, i + batchSize).map(loadOne));
      }
    })();
  }

  getSfxDiagnostics() {
    const out = {};
    for (const [key, buf] of this._buffers.entries()) {
      const segs = this._segments.get(key) || [];
      out[key] = {
        duration: Number(buf.duration.toFixed(3)),
        keptCount: segs.length,
        segments: segs.map((s) => ({
          start: Number(s.start.toFixed(3)),
          end: Number(s.end.toFixed(3)),
          dur: Number((s.end - s.start).toFixed(3)),
          peak: Number((s.peak || 0).toFixed(3)),
          energy: Number((s.energy || 0).toFixed(3)),
        })),
      };
    }
    return out;
  }

  _detectSegments(audioBuffer, opts = {}) {
    const relThreshold = opts.relThreshold ?? 0.14;
    const minSilenceSec = opts.minSilenceSec ?? 0.16;
    const minSegSec = opts.minSegSec ?? 0.04;
    const maxSegSec = opts.maxSegSec ?? 1.2;
    const maxSegments = opts.maxSegments ?? 1;

    const sr = audioBuffer.sampleRate;
    const numCh = audioBuffer.numberOfChannels || 1;
    const channels = [];
    for (let c = 0; c < numCh; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }
    const len = audioBuffer.length;
    const winSize = Math.max(1, Math.floor(sr * 0.01));
    const winCount = Math.floor(len / winSize);
    if (winCount === 0) {
      return [{ start: 0, end: Math.min(audioBuffer.duration, maxSegSec), peak: 0.5, energy: 1 }];
    }

    const winRms = new Float32Array(winCount);
    const winPeak = new Float32Array(winCount);
    let maxRms = 0;
    let maxPeak = 0;

    for (let w = 0; w < winCount; w++) {
      const off = w * winSize;
      let sumSq = 0;
      let pk = 0;
      for (let j = 0; j < winSize; j++) {
        let s = 0;
        for (let c = 0; c < numCh; c++) {
          const val = Math.abs(channels[c][off + j]);
          if (val > s) s = val;
        }
        sumSq += s * s;
        if (s > pk) pk = s;
      }
      const rms = Math.sqrt(sumSq / winSize);
      winRms[w] = rms;
      winPeak[w] = pk;
      if (rms > maxRms) maxRms = rms;
      if (pk > maxPeak) maxPeak = pk;
    }

    const effThreshold = Math.max(0.003, maxRms * relThreshold);
    const bridgeWins = Math.max(1, Math.round(minSilenceSec / 0.01));
    const candidates = [];
    let segStart = -1;
    let silentRun = 0;

    const pushCandidate = (startW, endW) => {
      const start = Math.max(0, startW * 0.01 - 0.008);
      const rawEnd = Math.min(audioBuffer.duration, endW * 0.01 + 0.03);
      const end = Math.min(rawEnd, start + maxSegSec);
      if (end - start < minSegSec) return;
      const capEndW = Math.min(endW, Math.ceil(end / 0.01));
      let energy = 0;
      let peak = 0;
      for (let i = startW; i < capEndW; i++) {
        energy += winRms[i] * winRms[i];
        if (winPeak[i] > peak) peak = winPeak[i];
      }
      if (peak > 0.001) {
        candidates.push({ start, end, peak, energy });
      }
    };

    for (let w = 0; w < winCount; w++) {
      if (winRms[w] >= effThreshold) {
        if (segStart === -1) segStart = w;
        silentRun = 0;
      } else if (segStart !== -1) {
        silentRun++;
        if (silentRun >= bridgeWins) {
          pushCandidate(segStart, w - silentRun + 1);
          segStart = -1;
          silentRun = 0;
        }
      }
    }

    if (segStart !== -1) {
      pushCandidate(segStart, winCount - silentRun);
    }

    if (candidates.length === 0) {
      return [
        {
          start: 0,
          end: Math.min(audioBuffer.duration, maxSegSec),
          peak: maxPeak || 0.5,
          energy: maxRms * maxRms || 1,
        },
      ];
    }

    // Ordered packs (e.g. the pistol SFX collection) keep candidates in file
    // order so callers can address sounds by their position in the source file.
    if (opts.ordered) {
      return candidates.slice(0, maxSegments);
    }

    // Sort strongest / largest portions first and discard weak secondary fragments
    candidates.sort((a, b) => b.energy - a.energy);
    const best = candidates[0];
    if (maxSegments <= 1) {
      return [best];
    }

    const filtered = candidates.filter(
      (s) => s.peak >= best.peak * 0.45 && s.energy >= best.energy * 0.25,
    );
    return filtered.slice(0, maxSegments);
  }

  _playSample(
    key,
    {
      gain = 0.6,
      rate = 1.0,
      rateJitter = 0.04,
      segmentIndex = "random",
      maxDuration = null,
      cooldownMs = 0,
    } = {},
  ) {
    if (this.muted || this.volume <= 0) return true;
    const buf = this._buffers.get(key);
    const segs = this._segments.get(key);
    if (!buf || !segs || segs.length === 0) return false;

    const nowMs = performance.now();
    if (cooldownMs > 0) {
      const prev = this._cooldowns.get(key) || 0;
      if (nowMs - prev < cooldownMs) return true;
      this._cooldowns.set(key, nowMs);
    }

    const ctx = this._ensureCtx();
    if (!ctx) return true;

    let seg;
    if (segmentIndex === "random") {
      seg = segs[Math.floor(Math.random() * segs.length)];
    } else {
      const idx = Math.max(0, Math.min(segs.length - 1, Number(segmentIndex) || 0));
      seg = segs[idx];
    }

    const dur = Math.max(
      0.02,
      Math.min(seg.end - seg.start, maxDuration ?? seg.end - seg.start),
    );
    const playbackRate = Math.max(
      0.4,
      Math.min(2.5, rate + (rateJitter ? (Math.random() * 2 - 1) * rateJitter : 0)),
    );

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const gNode = ctx.createGain();
    const now = ctx.currentTime;
    const norm = Math.min(3.5, 0.85 / Math.max(0.05, seg.peak || 0.5));
    const peak = Math.max(0.0001, Math.min(2.4, gain * norm) * this.volume);
    const playDur = dur / playbackRate;
    const fadeIn = Math.min(0.008, playDur * 0.25);
    const fadeOut = Math.min(0.04, playDur * 0.35);

    gNode.gain.setValueAtTime(0.0001, now);
    gNode.gain.linearRampToValueAtTime(peak, now + fadeIn);
    if (playDur > fadeIn + fadeOut) {
      gNode.gain.setValueAtTime(peak, now + playDur - fadeOut);
    }
    gNode.gain.exponentialRampToValueAtTime(0.0001, now + playDur);

    src.connect(gNode);
    gNode.connect(ctx.destination);
    src.start(now, seg.start, dur);
    src.stop(now + playDur + 0.02);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    if (!this.musicMuted) this._startActiveMusicIfReady();
    return this.musicMuted;
  }

  _tone(freq, duration, type = "sine", gainVal = 0.12, endFreq = null, delay = 0) {
    if (this.muted || this.volume <= 0) return;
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
    if (this.muted || this.volume <= 0) return;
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
    // Silent on normal jumps — only double/boost jumps play SFX
  }

  boostJump() {
    // Shares the dodge/roll whoosh so double jumps sound light and nimble
    this.roll();
  }

  footstep() {
    this._playSample("running", { gain: 0.24, rateJitter: 0.1, cooldownMs: 140 });
  }

  speedBoost() {
    if (this._playSample("speed_boost", { gain: 0.55, rateJitter: 0.04, cooldownMs: 320 })) return;
    this._tone(420, 0.14, "triangle", 0.09, 760);
  }

  // Speed-boost pad activation zap (public/assets/audio/speed_platform.mp3);
  // falls back to the generic momentum whoosh if the sample is missing.
  speedPlatform() {
    if (this._playSample("speed_platform", { gain: 0.6, rateJitter: 0.04, cooldownMs: 250 })) return;
    this.speedBoost();
  }

  land() {
    this._noise(0.06, 0.06, 350);
  }

  roll() {
    if (this._playSample("swing_whoosh", { gain: 0.48, rate: 0.92, rateJitter: 0.05 })) return;
    this._noise(0.14, 0.09, 650);
  }

  swing() {
    if (this._playSample("item_swing", { gain: 0.52, rateJitter: 0.08 })) return;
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
    if (this._playSample("knife_stab", { gain: 0.5, rateJitter: 0.1, cooldownMs: 55 })) return;
    this._tone(300, 0.1, "square", 0.09, 140);
  }

  enemyDie(kind = null, isElite = false) {
    if (isElite) {
      const a = this._playSample("cinematic_hit", { gain: 0.6, maxDuration: 1.6 });
      const b = this._playSample("monster_roar", { gain: 0.65 });
      if (a || b) return;
    }
    if (
      kind === "anubis" ||
      kind === "gilded_sphinx" ||
      kind === "spearcroc" ||
      kind === "husked_pharaoh" ||
      kind === "crowned_wraith"
    ) {
      if (this._playSample("monster_roar", { gain: 0.5, maxDuration: 1.0 })) return;
    } else if (
      kind === "mummy" ||
      kind === "damp_mummy" ||
      kind === "censer_mummy" ||
      kind === "crown_amalgam" ||
      kind === "ossuary_wheel"
    ) {
      if (this._playSample("monster_growl", { gain: 0.52, maxDuration: 0.9 })) return;
    } else if (kind === "croc") {
      if (this._playSample("croc_hiss", { gain: 0.46, rate: 0.85 })) return;
    } else if (kind === "snake") {
      if (this._playSample("snake_hiss", { gain: 0.46, rate: 0.82 })) return;
    } else if (kind === "scorpion") {
      if (this._playSample("scorpion_attack", { gain: 0.48, rate: 0.85 })) return;
    } else if (kind === "brazier_beetle") {
      if (this._playSample("burn_flesh", { gain: 0.55 })) return;
    } else if (kind === "split_mask_cantor" || kind === "weeping_stele") {
      if (this._playSample("monster_bite", { gain: 0.42, rate: 0.7 })) return;
    } else if (this._playSample("monster_bite", { gain: 0.45, rate: 0.82 })) {
      return;
    }
    this._tone(260, 0.14, "sawtooth", 0.09, 90);
    this._tone(180, 0.18, "triangle", 0.08, 70, 0.06);
  }

  venomSpit(kind = null, projectileKind = null) {
    if (projectileKind === "solar_fire") {
      const a = this._playSample("monster_roar", { gain: 0.48, maxDuration: 0.9 });
      const b = this._playSample("burn_flesh", { gain: 0.48, maxDuration: 0.6 });
      if (a || b) return;
    }
    if (projectileKind === "arcane") {
      if (this._playSample("snake_hiss", { gain: 0.42, rate: 1.35 })) return;
    }
    if (kind === "scorpion") {
      if (this._playSample("scorpion_attack", { gain: 0.58 })) return;
    } else if (this._playSample("snake_hiss", { gain: 0.58 })) {
      return;
    }
    this._noise(0.11, 0.08, 1800);
    this._tone(520, 0.12, "triangle", 0.07, 190);
  }

  enemySlash(kind = null) {
    if (kind === "croc" || kind === "spearcroc") {
      if (this._playSample("croc_hiss", { gain: 0.55 })) return;
    } else if (kind === "toad" || kind === "bastet_dancer" || kind === "scarab") {
      if (this._playSample("monster_bite", { gain: 0.56 })) return;
    } else if (kind === "mummy" || kind === "damp_mummy" || kind === "censer_mummy") {
      const a = this._playSample("monster_growl", { gain: 0.48 });
      const b = this._playSample("knife_stab", { gain: 0.42 });
      if (a || b) return;
    } else if (kind === "gilded_sphinx") {
      if (this._playSample("monster_roar", { gain: 0.55 })) return;
    } else if (this._playSample("knife_stab", { gain: 0.54 })) {
      return;
    }
    this._noise(0.1, 0.09, 1100);
    this._tone(210, 0.11, "sawtooth", 0.06, 95);
  }

  bugCrawl() {
    this._playSample("bug_crawl", { gain: 0.22, rateJitter: 0.1, cooldownMs: 1300 });
  }

  shotgunBlast() {
    if (this._playSample("shotgun", { gain: 1.25, rateJitter: 0.04 })) return;
    this._noise(0.18, 0.22, 950);
    this._noise(0.09, 0.16, 2600);
    this._tone(135, 0.18, "sine", 0.2, 38);
  }

  shotgunReload() {
    if (this._playSample("shotgun_reload", { gain: 0.42 })) return;
    this._tone(420, 0.05, "square", 0.06, 620);
    this._tone(680, 0.06, "triangle", 0.07, 520, 0.08);
  }

  pistolShot() {
    // 4th shot in the 9mm pack (file order)
    if (
      this._playSample("pistol_pack", {
        segmentIndex: 7,
        gain: 0.95,
        rate: 1.02,
        rateJitter: 0.05,
        cooldownMs: 45,
      })
    ) {
      return;
    }
    this._noise(0.09, 0.16, 1600);
    this._noise(0.05, 0.1, 3200);
    this._tone(180, 0.09, "sine", 0.12, 60);
  }

  pistolReload() {
    // 4th reload in the 9mm pack (file order) — kept louder than the shot's
    // companions so the rack/slide is clearly audible over combat.
    if (this._playSample("pistol_pack", { segmentIndex: 3, gain: 1.25, rateJitter: 0.03 })) return;
    this._tone(500, 0.05, "square", 0.11, 700);
    this._tone(760, 0.06, "triangle", 0.12, 560, 0.1);
  }

  scepterAttack() {
    if (this._playSample("scepter_attack", { gain: 0.8, rateJitter: 0.03 })) return;
    this._tone(620, 0.3, "sine", 0.1, 1240);
    this._tone(930, 0.24, "triangle", 0.07, 1860, 0.05);
    this._noise(0.18, 0.06, 2600);
  }

  flareToss() {
    if (this._playSample("swing_whoosh", { gain: 0.42, rate: 1.25 })) return;
    this._tone(380, 0.12, "sine", 0.07, 540);
  }

  flarePop() {
    if (this._playSample("burn_flesh", { gain: 0.45, rate: 1.3, maxDuration: 0.45 })) return;
    this._noise(0.16, 0.12, 2200);
    this._tone(720, 0.2, "triangle", 0.1, 310);
  }

  burn() {
    if (this._playSample("burn_flesh", { gain: 0.62, cooldownMs: 180 })) return;
    this._noise(0.18, 0.1, 1600);
  }

  grappleFire() {
    if (this._playSample("item_swing", { gain: 0.46, rate: 1.28 })) return;
    this._tone(520, 0.11, "sawtooth", 0.07, 920);
  }

  grappleLatch() {
    if (this._playSample("evacuate_rope", { gain: 0.58, rate: 1.25, maxDuration: 0.45 })) return;
    this._tone(840, 0.08, "square", 0.08, 420);
  }

  pickup() {
    if (this._playSample("item_pickup", { gain: 0.55, rateJitter: 0.05 })) return;
    this._tone(520, 0.1, "triangle", 0.09, 660);
    this._tone(780, 0.14, "triangle", 0.08, 920, 0.07);
  }

  coin() {
    if (this._playSample("drop_coin", { gain: 0.58, rateJitter: 0.07 })) return;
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
    const a = this._playSample("push_stone", { gain: 0.68, rate: 0.92 });
    const b = this._playSample("cinematic_hit", { gain: 0.42, maxDuration: 1.1 });
    if (a || b) return;
    this._noise(0.24, 0.14, 300);
    this._tone(110, 0.25, "sawtooth", 0.11, 55);
  }

  doorOpen() {
    if (this._playSample("enter_door", { gain: 0.58 })) return;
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
    if (this._playSample("water_splash", { gain: 0.58, rateJitter: 0.08, cooldownMs: 120 })) return;
    this._noise(0.2, 0.13, 1300);
    this._tone(380, 0.14, "sine", 0.08, 140);
  }

  waveSurge() {
    if (this._playSample("water_splash", { gain: 0.68, rate: 0.74 })) return;
    this._noise(0.32, 0.16, 620);
    this._tone(160, 0.26, "triangle", 0.1, 90);
  }

  gravVent() {
    // Grav-flux vent eruption — a rising sci-fi surge, fully synthesized
    // (deliberately no water-sample reuse so it never sounds like a splash).
    this._tone(110, 0.42, "sawtooth", 0.075, 660);
    this._tone(440, 0.3, "square", 0.04, 880, 0.06);
    this._noise(0.38, 0.08, 1600);
  }

  gravVentSputter() {
    // Pre-eruption sputter tell — quick cyan flicker crackle.
    this._noise(0.07, 0.045, 2400);
    this._tone(720, 0.06, "square", 0.03, 500);
  }

  tombUnlock() {
    if (this._playSample("push_stone", { gain: 0.58, rate: 1.08 })) return;
    this._noise(0.32, 0.1, 320);
    this._tone(260, 0.2, "triangle", 0.1, 390, 0.05);
    this._tone(520, 0.34, "sine", 0.11, 620, 0.18);
  }

  tombSeal() {
    const a = this._playSample("push_stone", { gain: 0.65, rate: 0.78 });
    const b = this._playSample("cinematic_hit", { gain: 0.48, maxDuration: 1.4 });
    if (a || b) return;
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
    if (this._playSample("push_stone", { gain: 0.52, rate: 0.68, cooldownMs: 500 })) return;
    this._noise(0.45, 0.12, 160);
    this._tone(68, 0.45, "sine", 0.12, 48);
  }

  stalkerSpawn() {
    const a = this._playSample("cinematic_hit", { gain: 0.62, maxDuration: 2.0 });
    const b = this._playSample("monster_roar", { gain: 0.52 });
    if (a || b) return;
    this._noise(0.55, 0.14, 240);
    this._tone(130, 0.55, "sawtooth", 0.11, 58);
    this._tone(195, 0.5, "sine", 0.08, 86, 0.08);
  }

  immune() {
    this._tone(620, 0.08, "square", 0.06, 480);
  }

  hurt() {
    if (this._playSample("take_damage", { gain: 0.68, cooldownMs: 120 })) return;
    this._noise(0.14, 0.13, 600);
    this._tone(210, 0.18, "sawtooth", 0.11, 90);
  }

  death() {
    const a = this._playSample("take_damage", { rate: 0.78, gain: 0.72 });
    const b = this._playSample("cinematic_hit", { gain: 0.55, maxDuration: 1.8 });
    if (a || b) return;
    this._tone(240, 0.22, "sawtooth", 0.11, 120);
    this._tone(140, 0.38, "sawtooth", 0.11, 65, 0.18);
  }

  extract() {
    if (this._playSample("evacuate_rope", { gain: 0.82 })) return;
    this._tone(440, 0.14, "triangle", 0.1);
    this._tone(554.37, 0.14, "triangle", 0.1, null, 0.1);
    this._tone(659.25, 0.14, "triangle", 0.1, null, 0.2);
    this._tone(880, 0.3, "triangle", 0.12, null, 0.3);
  }

  error() {
    this._tone(170, 0.12, "square", 0.06, 130);
  }

  uiMove() {
    if (
      this._playSample("ui_button", {
        segmentIndex: 0,
        gain: 0.28,
        rate: 1.12,
        rateJitter: 0.02,
        maxDuration: 0.14,
        cooldownMs: 35,
      })
    ) {
      return;
    }
    this._tone(420, 0.045, "triangle", 0.045, 520);
  }

  uiConfirm() {
    if (
      this._playSample("ui_button", {
        segmentIndex: 1,
        gain: 0.42,
        rate: 1.0,
        rateJitter: 0.02,
        maxDuration: 0.22,
        cooldownMs: 40,
      })
    ) {
      return;
    }
    this._tone(540, 0.06, "triangle", 0.06, 720);
  }
}

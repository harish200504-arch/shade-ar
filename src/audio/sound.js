/**
 * FESTIVE VISION sound engine.
 *
 * Every sound is synthesised with the Web Audio API at the moment it plays, so
 * there are no audio files to download, no broken URLs and no licences to worry
 * about. Audio runs on the browser's audio thread, so it never competes with the
 * camera / MediaPipe / Three.js loop on the main thread.
 *
 * - The AudioContext is created only after the user's first tap or key press
 *   (browsers block audio before that anyway, and we never autoplay).
 * - Each effect is randomised slightly (pitch, timing, pan) so repeats never
 *   sound mechanical.
 * - Preferences (muted, volume, music) are kept in sessionStorage.
 */

const PREF_KEY = 'festive-vision:sound';
const DEFAULTS = { muted: false, volume: 0.7, music: false };

function loadPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(sessionStorage.getItem(PREF_KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Bhupali (major pentatonic) on Sa = D4: festive, never dissonant.
const SA = 293.66;
const BHUPALI = [0, 2, 4, 7, 9]; // semitones
const note = (degree, octave = 0) => {
  const n = BHUPALI.length;
  const o = Math.floor(degree / n) + octave;
  const st = BHUPALI[((degree % n) + n) % n] + 12 * o;
  return SA * Math.pow(2, st / 12);
};

class SoundEngine {
  constructor() {
    this.prefs = loadPrefs();
    this.ctx = null;
    this.listeners = new Set();
    this.last = {}; // per-sound throttle timestamps
    this.musicTimer = 0;
  }

  // ---------- state ----------
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState() {
    return { ...this.prefs, ready: !!this.ctx };
  }

  _emit() {
    try {
      sessionStorage.setItem(PREF_KEY, JSON.stringify(this.prefs));
    } catch {
      /* private mode */
    }
    const s = this.getState();
    this.listeners.forEach((fn) => fn(s));
  }

  setMuted(muted) {
    this.prefs.muted = muted;
    this._applyVolume();
    this._emit();
  }

  setVolume(volume) {
    this.prefs.volume = Math.min(1, Math.max(0, volume));
    if (this.prefs.volume > 0 && this.prefs.muted) this.prefs.muted = false;
    this._applyVolume();
    this._emit();
  }

  setMusic(on) {
    this.prefs.music = on;
    this.unlock();
    if (on) this._startMusic();
    else this._stopMusic();
    this._emit();
  }

  /** Call from any user gesture. Safe to call many times. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        return false;
      }
      this._build();
      if (this.prefs.music) this._startMusic();
      this._emit();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  _build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor(); // keeps stacked fireworks from clipping
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);

    // Short shared room reverb for bells and music
    this.reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.reverb.buffer = ir;
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.28;
    this.reverb.connect(this.reverbGain).connect(this.master);

    // 2 s of white noise reused by every noisy effect
    const nlen = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

    this._applyVolume();
  }

  _applyVolume() {
    if (!this.ctx) return;
    const v = this.prefs.muted ? 0 : this.prefs.volume * this.prefs.volume; // perceptual curve
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
  }

  /** True if a sound may play now (audio unlocked, not muted, not spammed). */
  _ok(name, minGapMs = 0) {
    if (!this.ctx || this.prefs.muted || this.prefs.volume === 0) return false;
    if (this.ctx.state !== 'running') {
      this.ctx.resume();
      return false;
    }
    const now = performance.now();
    if (minGapMs && now - (this.last[name] || 0) < minGapMs) return false;
    this.last[name] = now;
    return true;
  }

  // ---------- building blocks ----------
  _out(pan = 0, wet = 0) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let node = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      node = p;
    }
    node.connect(this.sfx);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      node.connect(w).connect(this.reverb);
    }
    return g;
  }

  _tone({ type = 'sine', freq, freqEnd, t = this.ctx.currentTime, attack = 0.005, decay = 0.3, gain = 0.3, out, glide }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + (glide ?? decay));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  _noise({ t = this.ctx.currentTime, dur = 0.2, attack = 0.002, gain = 0.3, filter = 'bandpass', freq = 1000, freqEnd, q = 1, out }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * Math.max(0, 1.9 - attack - dur));
    src.stop(t + attack + dur + 0.05);
  }

  _bell(freq, t, gain, out) {
    // Inharmonic partials of a small temple bell
    [
      [1, 1, 1.6],
      [2.76, 0.45, 0.9],
      [5.4, 0.22, 0.5],
      [8.93, 0.1, 0.3],
    ].forEach(([ratio, amp, dec]) =>
      this._tone({ freq: freq * ratio, t, attack: 0.003, decay: dec, gain: gain * amp, out })
    );
  }

  // ---------- interaction sounds ----------
  /** Diya lit: soft bell chime + gentle flame catch. */
  diya(pan = 0) {
    if (!this._ok('diya', 90)) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan, 0.9);
    this._bell(note(Math.floor(rand(5, 10))), t, 0.16, out);
    // match strike + flame "whoomp"
    this._noise({ t, dur: 0.05, gain: 0.08, filter: 'highpass', freq: 3500, out });
    this._noise({ t: t + 0.03, dur: 0.45, attack: 0.12, gain: 0.12, filter: 'bandpass', freq: 350, freqEnd: 900, q: 0.7, out });
  }

  /** Rocket leaves the ground (whistle + hiss). Duration in seconds. */
  launch(pan = 0, dur = 0.45) {
    if (!this._ok('launch', 60)) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan * 0.8);
    const f0 = rand(700, 1000);
    this._tone({ type: 'sine', freq: f0, freqEnd: f0 * rand(2, 2.6), t, attack: 0.04, decay: dur, gain: 0.035, out });
    this._noise({ t, dur, attack: 0.03, gain: 0.07, filter: 'highpass', freq: 2500, freqEnd: 6000, out });
  }

  /** Burst: deep pop + body + crackling tail that pans with the burst. */
  burst(pan = 0, big = 1, crackle = true) {
    if (!this._ok('burst', 45)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = this._out(pan, 0.35);
    this._tone({ type: 'sine', freq: rand(140, 180), freqEnd: 38, t, attack: 0.002, decay: 0.35, gain: 0.55 * big, out });
    this._noise({ t, dur: 0.5, gain: 0.45 * big, filter: 'lowpass', freq: 2400, freqEnd: 300, q: 0.5, out });
    this._noise({ t, dur: 0.06, gain: 0.25 * big, filter: 'highpass', freq: 1800, out });
    if (!crackle) return;
    const n = Math.floor(rand(14, 26) * big);
    for (let i = 0; i < n; i++) {
      const ct = t + rand(0.25, 1.3) * (0.6 + Math.random() * 0.6);
      this._noise({
        t: ct,
        dur: rand(0.004, 0.018),
        attack: 0.001,
        gain: rand(0.05, 0.14),
        filter: 'bandpass',
        freq: rand(2500, 7000),
        q: 2,
        out: this._out(pan + rand(-0.35, 0.35)),
      });
    }
  }

  /** Eyewear switched: airy whoosh + soft click. */
  whoosh() {
    if (!this._ok('whoosh', 120)) return;
    const t = this.ctx.currentTime;
    const out = this._out(0, 0.25);
    this._noise({ t, dur: 0.3, attack: 0.09, gain: 0.13, filter: 'bandpass', freq: 400, freqEnd: 2600, q: 1.4, out });
    this._tone({ type: 'triangle', freq: 2100, t: t + 0.14, attack: 0.002, decay: 0.035, gain: 0.07, out });
  }

  /** Small UI tick (tabs, toggles). */
  tick() {
    if (!this._ok('tick', 50)) return;
    this._tone({ type: 'sine', freq: 1700, t: this.ctx.currentTime, attack: 0.002, decay: 0.03, gain: 0.05, out: this._out() });
  }

  /** Camera shutter: two mechanical clicks. */
  shutter() {
    if (!this._ok('shutter', 200)) return;
    const t = this.ctx.currentTime;
    const out = this._out(0, 0.1);
    [0, 0.075].forEach((dt, i) => {
      this._noise({ t: t + dt, dur: 0.035, gain: i ? 0.22 : 0.3, filter: 'bandpass', freq: i ? 2600 : 3400, q: 1.2, out });
      this._tone({ type: 'square', freq: i ? 180 : 240, freqEnd: 90, t: t + dt, attack: 0.001, decay: 0.03, gain: 0.05, out });
    });
  }

  /** Poster ready: short ascending sparkle. */
  sparkle() {
    if (!this._ok('sparkle', 400)) return;
    const t = this.ctx.currentTime;
    const out = this._out(0, 0.8);
    for (let i = 0; i < 7; i++) {
      this._bell(note(5 + i, 0), t + i * 0.055, 0.07, this._out(-0.6 + i * 0.2, 0.8));
    }
    this._noise({ t, dur: 0.7, attack: 0.15, gain: 0.05, filter: 'highpass', freq: 7000, out });
  }

  // ---------- background music ----------
  // A gentle generative instrumental: tanpura drone + santoor-like plucked
  // melody in raag Bhupali + soft hand-drum pulse. ~92 BPM.
  _startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const ctx = this.ctx;
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setTargetAtTime(0.32, ctx.currentTime, 1.2); // slow fade-in, never loud
    const beat = 60 / 92;
    this.nextBeat = ctx.currentTime + 0.1;
    this.beatIndex = 0;
    this.melodyDeg = 7;
    const schedule = () => {
      if (ctx.state !== 'running') return;
      while (this.nextBeat < ctx.currentTime + 0.6) {
        this._musicBeat(this.nextBeat, this.beatIndex, beat);
        this.nextBeat += beat;
        this.beatIndex++;
      }
    };
    schedule();
    this.musicTimer = setInterval(schedule, 200);
  }

  _stopMusic() {
    if (!this.musicTimer) return;
    clearInterval(this.musicTimer);
    this.musicTimer = 0;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  _musicOut(pan = 0, wet = 0.5) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let node = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      node = p;
    }
    node.connect(this.musicBus);
    const w = ctx.createGain();
    w.gain.value = wet;
    node.connect(w).connect(this.reverb);
    return g;
  }

  _pluck(freq, t, gain, out, decay = 1.2) {
    // brighter attack fading to a pure tone, like a struck string
    this._tone({ type: 'triangle', freq, t, attack: 0.004, decay, gain, out });
    this._tone({ type: 'sine', freq: freq * 2, t, attack: 0.002, decay: decay * 0.35, gain: gain * 0.4, out });
    this._tone({ type: 'sine', freq: freq * 3.01, t, attack: 0.002, decay: decay * 0.15, gain: gain * 0.15, out });
  }

  _musicBeat(t, i, beat) {
    const bar = i % 8;
    // Tanpura: Pa - Sa' - Sa' - Sa, one string every two beats
    if (i % 2 === 0) {
      const tan = [SA * 0.75, SA, SA, SA * 0.5][(i / 2) % 4];
      const out = this._musicOut(-0.3, 0.7);
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = tan;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1800, t);
      f.frequency.exponentialRampToValueAtTime(500, t + beat * 2.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 3);
      o.connect(f).connect(g).connect(out);
      o.start(t);
      o.stop(t + beat * 3 + 0.05);
    }
    // Hand drum: deep "dha" on 1 and 5, light "na" taps between
    const drum = this._musicOut(0.15, 0.15);
    if (bar === 0 || bar === 4) this._tone({ freq: 110, freqEnd: 70, t, attack: 0.003, decay: 0.35, gain: 0.16, out: drum });
    if (bar === 3 || bar === 6 || bar === 7)
      this._tone({ type: 'triangle', freq: 520, t, attack: 0.002, decay: 0.08, gain: 0.05, out: drum });
    // Melody: phrased random walk, rests on the last beats of each phrase
    const phrase = Math.floor(i / 8) % 4;
    if (bar < 6 || (phrase === 3 && bar < 7)) {
      const notes = Math.random() < 0.3 ? 2 : 1;
      for (let k = 0; k < notes; k++) {
        this.melodyDeg += pick([-2, -1, -1, 1, 1, 2, 0]);
        this.melodyDeg = Math.max(3, Math.min(12, this.melodyDeg));
        const nt = t + (k * beat) / notes + rand(0, 0.012);
        this._pluck(note(this.melodyDeg), nt, 0.07, this._musicOut(rand(-0.1, 0.4), 0.55), 1.1);
      }
    }
    if (bar === 7) this.melodyDeg = pick([5, 7, 10]); // return home to Sa / Pa
  }
}

export const sound = new SoundEngine();

// Unlock audio on the very first user gesture anywhere on the page.
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (sound.unlock()) {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

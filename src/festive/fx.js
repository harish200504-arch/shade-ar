import { sound } from '../audio/sound';
import { C } from './diya';

/**
 * 2D particle effects drawn on a transparent canvas above the camera:
 * tap fireworks (rocket -> burst -> crackle) and golden diya embers.
 *
 * It has no animation loop of its own: TryOn's single render loop calls
 * `update(now)` once per frame, right after the 3D glasses are drawn.
 */

const PALETTES = [
  [C.gold, C.goldLight, C.ivory],
  [C.flame, C.gold, C.white],
  [C.goldLight, C.ivory, C.white],
];
const TYPES = ['peony', 'ring', 'willow', 'peony'];
const MAX_PARTICLES = 1600;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class FestiveFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.rockets = [];
    this.flashes = [];
    this.emitters = new Map(); // id -> {x, y} (lit diyas)
    this.last = 0;
    this.clean = true;
    this.emberClock = 0;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.clean = false;
  }

  _pan(x) {
    return this.w ? (x / this.w) * 2 - 1 : 0;
  }

  /** Launch a rocket that explodes at (x, y) in CSS pixels of the stage. */
  firework(x, y, { delay = 0, silent = false, big = 1 } = {}) {
    const fromX = x + rand(-60, 60);
    const fromY = this.h + 20;
    const dur = Math.min(0.75, Math.max(0.32, (fromY - y) / 1400));
    this.rockets.push({
      fromX, fromY, x: fromX, y: fromY, toX: x, toY: y,
      t: -delay, dur, palette: pick(PALETTES), type: pick(TYPES), big, silent, launched: false,
    });
  }

  /** Golden particles bursting from a diya as it is lit. */
  embers(x, y, n = 36) {
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0);
      const s = rand(40, 210);
      this._add(x, y, Math.cos(a) * s * 0.8, Math.sin(a) * s - 60, rand(0.6, 1.4), pick([C.gold, C.goldLight, C.ivory, C.flame]), rand(1.4, 3), 'ember');
    }
  }

  setEmitter(id, pos) {
    if (pos) this.emitters.set(id, pos);
    else this.emitters.delete(id);
  }

  get busy() {
    return this.particles.length > 0 || this.rockets.length > 0 || this.flashes.length > 0 || this.emitters.size > 0;
  }

  _add(x, y, vx, vy, life, color, size, kind, drag = 1.6, grav = 120) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({ x, y, px: x, py: y, vx, vy, life, max: life, color, size, kind, drag, grav });
  }

  _burst(r) {
    const { toX: x, toY: y, palette, type, big } = r;
    const scale = Math.min(this.w, this.h) / 700;
    const speed = rand(220, 320) * Math.max(0.6, scale) * big;
    const n = Math.round((type === 'willow' ? 90 : 110) * big);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.04, 0.04);
      let s = speed;
      if (type === 'peony') s *= rand(0.35, 1);
      if (type === 'ring') s *= rand(0.92, 1);
      if (type === 'star') s *= 0.55 + 0.45 * Math.pow(Math.abs(Math.cos(a * 2.5)), 3); // 5-point star
      if (type === 'willow') s *= rand(0.4, 0.9);
      const color = palette[i % palette.length];
      this._add(
        x, y, Math.cos(a) * s, Math.sin(a) * s,
        type === 'willow' ? rand(1.6, 2.4) : rand(0.9, 1.5),
        type === 'willow' ? C.gold : color,
        rand(1.8, 3.2), 'spark',
        type === 'willow' ? 2.6 : 1.9,
        type === 'willow' ? 70 : 110
      );
    }
    // glitter that twinkles late (synced with the crackle sound)
    for (let i = 0; i < 28 * big; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(30, speed * 0.8);
      this._add(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(1, 1.6), C.ivory, rand(1, 1.8), 'glitter', 2.2, 60);
    }
    // pop-art starburst flash
    this.flashes.push({ x, y, t: 0, r: speed * 0.32, color: palette[0], color2: palette[2] });
    if (!r.silent) sound.burst(this._pan(x), big);
  }

  update(now) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016;
    this.last = now;
    this.resize();
    if (!this.busy) {
      if (!this.clean) {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.clean = true;
      }
      return;
    }
    this.clean = false;

    // ambient emitters
    this.emberClock += dt;
    if (this.emberClock > 0.16) {
      this.emberClock = 0;
      for (const p of this.emitters.values()) {
        if (Math.random() < 0.45) this._add(p.x + rand(-4, 4), p.y, rand(-12, 12), rand(-70, -40), rand(0.7, 1.2), pick([C.gold, C.goldLight, C.ivory]), rand(1, 2), 'ember', 0.6, -10);
      }
    }
    // rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt;
      if (r.t < 0) continue;
      if (!r.launched) {
        r.launched = true;
        if (!r.silent) sound.launch(this._pan(r.toX), r.dur);
      }
      const k = Math.min(r.t / r.dur, 1);
      const e = 1 - Math.pow(1 - k, 2);
      const nx = r.fromX + (r.toX - r.fromX) * e;
      const ny = r.fromY + (r.toY - r.fromY) * e;
      this._add(nx, ny, rand(-20, 20), rand(10, 60), rand(0.25, 0.5), pick([C.gold, C.goldLight, C.ivory]), rand(1, 2), 'ember', 2, 40);
      r.x = nx;
      r.y = ny;
      if (k >= 1) {
        this._burst(r);
        this.rockets.splice(i, 1);
      }
    }

    // particles
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].t += dt;
      if (this.flashes[i].t > 0.28) this.flashes.splice(i, 1);
    }

    this.draw(this.ctx, this.dpr);
  }

  /** Draws the current frame. Also used by the poster export at a different scale. */
  draw(ctx, scale) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (ctx === this.ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    ctx.globalCompositeOperation = 'lighter';
    for (const fl of this.flashes) {
      const k = fl.t / 0.28;
      const r = fl.r * (0.4 + k * 0.6);
      const g = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, r);
      g.addColorStop(0, 'rgba(255, 236, 190, ' + (0.55 * (1 - k)) + ')');
      g.addColorStop(1, 'rgba(255, 236, 190, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineCap = 'round';
    for (const p of this.particles) {
      const k = p.life / p.max;
      let a = Math.min(1, k * 1.6);
      if (p.kind === 'glitter') a *= Math.random() < 0.5 ? 1 : 0.15; // twinkle
      ctx.globalAlpha = a;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * (0.5 + k * 0.6);
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x + 0.01, p.y + 0.01);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // rocket heads
    for (const r of this.rockets) {
      if (r.t < 0) continue;
      ctx.fillStyle = C.ivory;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  dispose() {
    this.particles = [];
    this.rockets = [];
    this.flashes = [];
    this.emitters.clear();
  }
}

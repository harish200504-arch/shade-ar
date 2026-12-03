import { useEffect, useRef } from 'react';

/**
 * Festive string lights hanging in scallops under the homepage nav.
 *
 * A small Verlet rope simulation: gravity makes each span sag, the wire is a
 * chain of distance constraints, and every bulb dangles from the wire on its
 * own short link, so it swings and bounces naturally.
 *
 * - Mouse / finger moving through the lights pushes them aside.
 * - A tap or click near them gives a little burst.
 * - Scrolling the page makes the whole garland bounce.
 *
 * The canvas has pointer-events: none (listeners are on window), so it never
 * blocks clicks, text selection or page scrolling.
 */

const SPAN_TARGET = 300; // px between hooks
const SEGMENTS = 16; // wire links per span
const SLACK = 1.2; // wire length / hook distance (controls the sag)
const GRAVITY = 1400; // px/s²
const ITER = 8; // constraint iterations
const BULB_LINK = 11; // bulb hangs this far below the wire
const RADIUS = 70; // pointer influence radius
const COLORS = ['#F7E3B5', '#E6C887', '#F2B54A', '#F7E3B5', '#E6C887'];

function makePoint(x, y, pinned = false) {
  return { x, y, px: x, py: y, pinned };
}

function build(width) {
  const spans = Math.max(2, Math.round(width / SPAN_TARGET));
  const gap = width / spans;
  const restLen = (gap * SLACK) / SEGMENTS;
  const ropes = [];
  const bulbs = [];
  let colorIndex = 0;
  for (let s = 0; s < spans; s++) {
    const x0 = s * gap;
    const nodes = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      // start near the resting catenary so it settles quickly
      const t = i / SEGMENTS;
      const sag = Math.sin(Math.PI * t) * gap * 0.27;
      nodes.push(makePoint(x0 + gap * t, sag, i === 0 || i === SEGMENTS));
    }
    ropes.push({ nodes, restLen });
    for (let i = 2; i < SEGMENTS - 1; i += 2) {
      const n = nodes[i];
      bulbs.push({
        anchor: n,
        p: makePoint(n.x, n.y + BULB_LINK),
        color: COLORS[colorIndex++ % COLORS.length],
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
        energy: 0,
      });
    }
  }
  const hooks = ropes.map((r) => r.nodes[0]).concat(ropes[ropes.length - 1].nodes[SEGMENTS]);
  return { ropes, bulbs, hooks };
}

function satisfy(a, b, len) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 0.0001;
  const diff = (d - len) / d;
  if (a.pinned && b.pinned) return;
  if (a.pinned) {
    b.x -= dx * diff;
    b.y -= dy * diff;
  } else if (b.pinned) {
    a.x += dx * diff;
    a.y += dy * diff;
  } else {
    a.x += dx * diff * 0.5;
    a.y += dy * diff * 0.5;
    b.x -= dx * diff * 0.5;
    b.y -= dy * diff * 0.5;
  }
}

export default function StringLights() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let sim = null;
    let raf = 0;
    let visible = true;
    let last = 0;
    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, t: 0 };
    let lastScroll = window.scrollY;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (Math.round(r.width) === W && Math.round(r.height) === H) return;
      W = Math.round(r.width);
      H = Math.round(r.height);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      sim = build(W);
      // settle before the first paint
      for (let i = 0; i < 60; i++) step(1 / 60, 0);
    };

    const allPoints = () => {
      const pts = [];
      sim.ropes.forEach((r) => pts.push(...r.nodes));
      sim.bulbs.forEach((b) => pts.push(b.p));
      return pts;
    };

    // Push points out of the pointer's circle and hand them some of its speed.
    const pushFrom = (x, y, radius, strength, vx, vy) => {
      for (const p of allPoints()) {
        if (p.pinned) continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const d = Math.hypot(dx, dy);
        if (d >= radius || d === 0) continue;
        const f = (1 - d / radius) * strength;
        p.x += (dx / d) * f * 9 + vx * f * 0.25;
        p.y += (dy / d) * f * 9 + vy * f * 0.25;
      }
      for (const b of sim.bulbs) {
        const d = Math.hypot(b.p.x - x, b.p.y - y);
        if (d < radius) b.energy = Math.min(1, b.energy + (1 - d / radius) * 0.6);
      }
    };

    function step(dt, time) {
      const g = GRAVITY * dt * dt;
      const wind = reduce ? 0 : Math.sin(time * 0.0007) * 0.02 + Math.sin(time * 0.0019) * 0.01;
      for (const p of allPoints()) {
        if (p.pinned) continue;
        const vx = (p.x - p.px) * 0.985 + wind;
        const vy = (p.y - p.py) * 0.985;
        p.px = p.x;
        p.py = p.y;
        p.x += vx;
        p.y += vy + g;
      }
      if (pointer.active) pushFrom(pointer.x, pointer.y, RADIUS, 0.55, pointer.vx * dt, pointer.vy * dt);
      for (let k = 0; k < ITER; k++) {
        for (const r of sim.ropes) {
          for (let i = 0; i < r.nodes.length - 1; i++) satisfy(r.nodes[i], r.nodes[i + 1], r.restLen);
        }
        for (const b of sim.bulbs) satisfy(b.anchor, b.p, BULB_LINK);
      }
      for (const p of allPoints()) if (!p.pinned && p.y < 4) p.y = 4;
      for (const b of sim.bulbs) b.energy *= 0.96;
    }

    function draw(time) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // wire
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(245, 239, 228, 0.28)';
      for (const r of sim.ropes) {
        const n = r.nodes;
        ctx.beginPath();
        ctx.moveTo(n[0].x, n[0].y);
        for (let i = 1; i < n.length - 1; i++) {
          const mx = (n[i].x + n[i + 1].x) / 2;
          const my = (n[i].y + n[i + 1].y) / 2;
          ctx.quadraticCurveTo(n[i].x, n[i].y, mx, my);
        }
        ctx.lineTo(n[n.length - 1].x, n[n.length - 1].y);
        ctx.stroke();
      }

      // hooks
      ctx.fillStyle = 'rgba(201, 164, 92, 0.8)';
      for (const h of sim.hooks) {
        ctx.beginPath();
        ctx.arc(h.x, h.y + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // bulbs: soft glow first (additive), then the glass
      ctx.globalCompositeOperation = 'lighter';
      for (const b of sim.bulbs) {
        const tw = reduce ? 0.8 : 0.65 + 0.35 * Math.sin(time * 0.002 * b.speed + b.phase);
        const glow = Math.min(1, tw * 0.75 + b.energy);
        const r = 14 + glow * 16;
        const g = ctx.createRadialGradient(b.p.x, b.p.y + 4, 0, b.p.x, b.p.y + 4, r);
        g.addColorStop(0, `rgba(242, 190, 100, ${0.35 * glow})`);
        g.addColorStop(1, 'rgba(242, 190, 100, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(b.p.x - r, b.p.y + 4 - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const b of sim.bulbs) {
        const tw = reduce ? 0.8 : 0.65 + 0.35 * Math.sin(time * 0.002 * b.speed + b.phase);
        const a = Math.atan2(b.p.y - b.anchor.y, b.p.x - b.anchor.x) - Math.PI / 2;
        ctx.save();
        ctx.translate(b.anchor.x, b.anchor.y);
        ctx.rotate(a);
        ctx.fillStyle = '#6E5630'; // brass cap
        ctx.fillRect(-2.2, 1, 4.4, 4);
        ctx.globalAlpha = Math.min(1, 0.55 + tw * 0.4 + b.energy * 0.5);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.ellipse(0, BULB_LINK + 1, 3.6, 5.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(-1, BULB_LINK - 1, 0.9, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!visible || !sim) return;
      const dt = Math.min((now - (last || now)) / 1000, 1 / 30) || 1 / 60;
      last = now;
      if (!reduce) step(dt, now);
      // pointer velocity decays when the pointer stops moving
      pointer.vx *= 0.8;
      pointer.vy *= 0.8;
      draw(now);
    };

    // ---------- input (on window, so the canvas never blocks the page) ----------
    const toLocal = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e) => {
      const { x, y } = toLocal(e);
      const now = performance.now();
      if (pointer.active) {
        const dt = Math.max(8, now - pointer.t) / 1000;
        pointer.vx = (x - pointer.x) / dt;
        pointer.vy = (y - pointer.y) / dt;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      pointer.active = y > -RADIUS && y < H + RADIUS;
    };
    const onDown = (e) => {
      if (!sim || reduce) return;
      const { x, y } = toLocal(e);
      if (y < -RADIUS || y > H + RADIUS) return;
      pushFrom(x, y, RADIUS * 1.8, 1.4, 0, -600 / 60); // tap / click: a little burst
      onMove(e);
    };
    const onLeave = () => {
      pointer.active = false;
    };
    const onScroll = () => {
      if (!sim || reduce) return;
      const dy = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      const kick = Math.max(-14, Math.min(14, dy * 0.25));
      for (const p of allPoints()) if (!p.pinned) p.py += kick; // bounce with the scroll
      for (const b of sim.bulbs) b.energy = Math.min(1, b.energy + Math.abs(kick) * 0.02);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = 0;
    });
    io.observe(canvas);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    const onUp = (e) => e.pointerType === 'touch' && onLeave();
    window.addEventListener('pointerup', onUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    resize();
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return <canvas ref={canvasRef} className="string-lights" aria-hidden="true" />;
}

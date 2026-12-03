import * as THREE from 'three';

/**
 * Procedural 3D sunglasses built with Three.js geometry.
 *
 * Model units: 1 unit = distance between the outer corners of the eyes
 * (MediaPipe landmarks 33 and 263). That makes the fitting code trivial:
 * the whole model is scaled by the measured eye-corner distance in pixels.
 *
 * Local axes: +x = towards the right of the image, +y = up, +z = towards the camera.
 * The origin is the point where the bridge rests on the nose.
 */

const SEG = 120;

function superellipse(t, a, b, n) {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return {
    x: a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n),
    y: b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n),
    c,
    s,
  };
}

// Lens outlines for a lens whose temple side points towards +x.
// `g` grows the outline outwards (used to build the frame rim).
const OUTLINES = {
  classic: (t, g) => {
    const p = superellipse(t, 0.3 + g, 0.205 + g, 5);
    if (p.s < 0) p.x *= 1 - 0.07 * -p.s; // slightly tapered bottom
    return p;
  },
  aviator: (t, g) => {
    const p = superellipse(t, 0.29 + g, 0.235 + g, 2.3);
    if (p.s < 0) p.y *= 1.12 - 0.22 * p.c; // teardrop: deepest towards the nose
    else p.y *= 0.82; // flatter top
    return p;
  },
  round: (t, g) => superellipse(t, 0.245 + g, 0.245 + g, 2),
  cateye: (t, g) => {
    const p = superellipse(t, 0.31 + g, 0.195 + g, 3);
    if (p.s > 0 && p.c > 0) {
      const k = Math.pow(p.c, 2) * Math.pow(p.s, 0.6);
      p.y += 0.12 * k; // upswept outer corner
      p.x += 0.045 * k;
    }
    if (p.s < 0) p.x *= 1 - 0.12 * Math.max(p.c, 0) * -p.s;
    return p;
  },
};

const STYLE_CONFIG = {
  classic: {
    outline: OUTLINES.classic,
    cx: 0.37,
    offset: [0, -0.05, 0.08],
    rim: { type: 'acetate', width: 0.055, depth: 0.07 },
    frame: { color: 0x0c0c0c, metalness: 0.05, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15 },
    lens: { top: 0x0e0f10, bottom: 0x24272a, opacity: 0.9, curve: 0.22 },
    bridge: 'acetate',
    bridgeY: 0.075,
    hingeY: 0.12,
    arm: { radius: 0.03 },
    accent: { color: 0xd8d8d8, metalness: 1, roughness: 0.25 },
  },
  aviator: {
    outline: OUTLINES.aviator,
    cx: 0.35,
    offset: [0, -0.07, 0.085],
    rim: { type: 'metal', radius: 0.015 },
    frame: { color: 0xd9b25a, metalness: 1, roughness: 0.2 },
    lens: { top: 0x223322, bottom: 0x4a5a38, opacity: 0.85, curve: 0.12 },
    bridge: 'double',
    bridgeY: 0.09,
    hingeY: 0.12,
    arm: { radius: 0.013 },
    pads: true,
  },
  round: {
    outline: OUTLINES.round,
    cx: 0.325,
    offset: [0, -0.04, 0.08],
    rim: { type: 'metal', radius: 0.02 },
    frame: { color: 0x3a3b3e, metalness: 0.95, roughness: 0.28 },
    lens: { top: 0x2b1a0e, bottom: 0x6b4423, opacity: 0.86, curve: 0.12 },
    bridge: 'keyhole',
    bridgeY: 0.07,
    hingeY: 0.08,
    arm: { radius: 0.014 },
    pads: true,
  },
  cateye: {
    outline: OUTLINES.cateye,
    cx: 0.37,
    offset: [0, -0.05, 0.08],
    rim: { type: 'acetate', width: 0.06, depth: 0.07 },
    frame: { color: 0x3b0a16, metalness: 0.05, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 },
    lens: { top: 0x120708, bottom: 0x5a3a3e, opacity: 0.88, curve: 0.2 },
    bridge: 'acetate',
    bridgeY: 0.07,
    hingeY: 0.15,
    arm: { radius: 0.03 },
    accent: { color: 0xd9b25a, metalness: 1, roughness: 0.2 },
  },
};

export const STYLE_IDS = Object.keys(STYLE_CONFIG);

function outlinePoints(fn, grow, side, cx) {
  const pts = [];
  for (let i = 0; i < SEG; i++) {
    const p = fn((i / SEG) * Math.PI * 2, grow);
    pts.push(new THREE.Vector2(side * p.x + side * cx, p.y));
  }
  return pts;
}

function makeLens(cfg, side, material) {
  const pts = outlinePoints(cfg.outline, 0.004, side, 0).map((p) => p.clone());
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts), 1);
  // Curve the lens slightly (base curve) so it catches reflections like a real lens.
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(cfg.lens.top);
  const bottom = new THREE.Color(cfg.lens.bottom);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, -cfg.lens.curve * (x * x + y * y));
    const k = THREE.MathUtils.clamp((y + 0.25) / 0.5, 0, 1); // gradient: dark top, lighter bottom
    tmp.copy(bottom).lerp(top, k);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.translate(side * cfg.cx, 0, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 2;
  return mesh;
}

function makeAcetateRim(cfg, side, material) {
  const outer = outlinePoints(cfg.outline, cfg.rim.width, side, cfg.cx);
  const inner = outlinePoints(cfg.outline, 0, side, cfg.cx);
  const shape = new THREE.Shape(outer);
  shape.holes.push(new THREE.Path(inner));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: cfg.rim.depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 1,
  });
  geo.translate(0, 0, -cfg.rim.depth / 2);
  return new THREE.Mesh(geo, material);
}

function makeMetalRim(cfg, side, material) {
  const pts = outlinePoints(cfg.outline, 0, side, cfg.cx).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const geo = new THREE.TubeGeometry(curve, 200, cfg.rim.radius, 10, true);
  return new THREE.Mesh(geo, material);
}

function tube(points, radius, material, segments = 48) {
  const curve =
    points.length === 3
      ? new THREE.QuadraticBezierCurve3(...points)
      : new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 10, false), material);
}

function cap(position, radius, material) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), material);
  m.position.copy(position);
  return m;
}

/** Furthest point of the rim on the temple side at roughly hinge height. */
function outerEdgeX(cfg) {
  const grow = cfg.rim.type === 'acetate' ? cfg.rim.width : cfg.rim.radius;
  let best = 0;
  for (let i = 0; i < SEG; i++) {
    const p = cfg.outline((i / SEG) * Math.PI * 2, grow);
    if (Math.abs(p.y - cfg.hingeY) < 0.08) best = Math.max(best, p.x);
  }
  return cfg.cx + best;
}

/** Inner (nose side) edge of the rim at the bridge height. */
function innerEdgeX(cfg) {
  let best = Infinity;
  for (let i = 0; i < SEG; i++) {
    const p = cfg.outline((i / SEG) * Math.PI * 2, 0);
    if (Math.abs(p.y - cfg.bridgeY) < 0.05) best = Math.min(best, p.x);
  }
  return cfg.cx + best; // best is negative
}

export function createGlasses(id) {
  const cfg = STYLE_CONFIG[id] ?? STYLE_CONFIG.classic;
  const root = new THREE.Group();
  root.name = `glasses-${id}`;
  const g = new THREE.Group(); // inner group carries the per-style seat offset
  g.position.set(...cfg.offset);
  root.add(g);

  const frameMat = new THREE.MeshPhysicalMaterial({ envMapIntensity: 1.2, ...cfg.frame });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness: 0.25,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: cfg.lens.opacity,
    envMapIntensity: 1.6,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const accentMat = cfg.accent ? new THREE.MeshStandardMaterial(cfg.accent) : frameMat;

  const xo = outerEdgeX(cfg);
  const xi = innerEdgeX(cfg);
  const isMetal = cfg.rim.type === 'metal';

  for (const side of [-1, 1]) {
    // Lens + rim
    g.add(makeLens(cfg, side, lensMat));
    g.add(isMetal ? makeMetalRim(cfg, side, frameMat) : makeAcetateRim(cfg, side, frameMat));

    // Hinge / end piece
    if (isMetal) {
      g.add(
        tube(
          [
            new THREE.Vector3(side * (xo - 0.01), cfg.hingeY, 0),
            new THREE.Vector3(side * (xo + 0.035), cfg.hingeY + 0.005, -0.01),
            new THREE.Vector3(side * (xo + 0.045), cfg.hingeY, -0.06),
          ],
          cfg.rim.radius * 0.9,
          frameMat,
          16
        )
      );
    } else {
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.08), frameMat);
      hinge.position.set(side * (xo - 0.005), cfg.hingeY, -0.035);
      g.add(hinge);
      // Decorative rivets / accents on the front
      for (const dy of [0.025, -0.025]) {
        const rivet = cap(new THREE.Vector3(side * (xo - 0.03), cfg.hingeY + dy, cfg.rim.depth / 2 + 0.012), 0.009, accentMat);
        g.add(rivet);
      }
    }

    // Temple arm: runs back along -z, flares out slightly, then curls down behind the ear.
    const ax = side * (isMetal ? xo + 0.045 : xo);
    const flare = side * Math.max(Math.abs(ax) + 0.02, 0.76);
    const y = cfg.hingeY;
    const armPts = [
      new THREE.Vector3(ax, y, isMetal ? -0.06 : -0.05),
      new THREE.Vector3(flare, y - 0.005, -0.35),
      new THREE.Vector3(flare + side * 0.01, y - 0.03, -0.95),
      new THREE.Vector3(flare - side * 0.01, y - 0.11, -1.3),
      new THREE.Vector3(flare - side * 0.06, y - 0.26, -1.43),
    ];
    g.add(tube(armPts, cfg.arm.radius, frameMat, 64));
    g.add(cap(armPts[armPts.length - 1], cfg.arm.radius, frameMat));

    // Nose pads for metal frames
    if (cfg.pads) {
      const padPos = new THREE.Vector3(side * (xi - 0.012), -0.06, -0.07);
      g.add(
        tube(
          [new THREE.Vector3(side * xi, 0.0, 0), new THREE.Vector3(side * (xi - 0.004), -0.03, -0.04), padPos],
          0.006,
          frameMat,
          12
        )
      );
      const pad = new THREE.Mesh(
        new THREE.SphereGeometry(1, 14, 10),
        new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.55, roughness: 0.2 })
      );
      pad.scale.set(0.022, 0.04, 0.01);
      pad.position.copy(padPos);
      pad.rotation.y = side * 0.6;
      g.add(pad);
    }
  }

  // Bridge
  const by = cfg.bridgeY;
  if (cfg.bridge === 'acetate') {
    g.add(
      tube(
        [new THREE.Vector3(-(xi - 0.025), by, 0), new THREE.Vector3(0, by + 0.07, 0.012), new THREE.Vector3(xi - 0.025, by, 0)],
        0.032,
        frameMat
      )
    );
  } else if (cfg.bridge === 'double') {
    // Aviator: brow bar + arched nose bridge
    const topY = OUTLINES.aviator(Math.PI / 2, 0).y + 0.012;
    g.add(
      tube(
        [new THREE.Vector3(-cfg.cx + 0.05, topY, 0), new THREE.Vector3(0, topY + 0.02, 0.01), new THREE.Vector3(cfg.cx - 0.05, topY, 0)],
        0.011,
        frameMat
      )
    );
    g.add(
      tube(
        [new THREE.Vector3(-xi, by, 0), new THREE.Vector3(0, by + 0.055, 0.008), new THREE.Vector3(xi, by, 0)],
        0.013,
        frameMat
      )
    );
  } else {
    // Round: keyhole bridge
    g.add(
      tube(
        [new THREE.Vector3(-xi, by, 0), new THREE.Vector3(0, by + 0.11, 0.01), new THREE.Vector3(xi, by, 0)],
        0.016,
        frameMat
      )
    );
  }

  return root;
}

export function disposeObject(obj) {
  const materials = new Set();
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      (Array.isArray(child.material) ? child.material : [child.material]).forEach((m) => materials.add(m));
    }
  });
  materials.forEach((m) => m.dispose());
}

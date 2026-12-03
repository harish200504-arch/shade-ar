import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createGlasses, disposeObject, STYLE_IDS } from '../ar/glassesFactory';
import { GLASSES } from '../data/glasses';

const base = import.meta.env.BASE_URL;

/** Slowly turning 3D sunglasses for the homepage hero (falls back to an SVG). */
export default function HeroGlasses() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [label, setLabel] = useState(GLASSES[0].name);

  useEffect(() => {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, alpha: true, antialias: true });
    } catch (err) {
      console.warn('[shade-ar] WebGL unavailable for hero', err);
      setFailed(true);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    room.dispose?.();
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(1, 2, 3);
    scene.add(key);

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0.15, 3.6);
    camera.lookAt(0, 0, 0);

    const holder = new THREE.Group();
    scene.add(holder);
    const models = STYLE_IDS.map((id) => {
      const m = createGlasses(id);
      m.position.z = 0.55; // centre the frame (arms extend backwards)
      m.visible = false;
      holder.add(m);
      return m;
    });
    let index = 0;
    models[0].visible = true;
    let switchAt = performance.now();

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = wrapRef.current;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrapRef.current);
    resize();

    const pointer = { x: 0, y: 0 };
    const onMove = (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);

    let raf;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const t = now / 1000;
      if (now - switchAt > 3600) {
        models[index].visible = false;
        index = (index + 1) % models.length;
        models[index].visible = true;
        setLabel(GLASSES[index].name);
        switchAt = now;
      }
      const pop = Math.min((now - switchAt) / 500, 1);
      models[index].scale.setScalar(0.85 + 0.15 * (1 - Math.pow(1 - pop, 3)));
      holder.rotation.y += (Math.sin(t * 0.6) * 0.55 + pointer.x * 0.35 - holder.rotation.y) * 0.06;
      holder.rotation.x += (0.12 + pointer.y * 0.15 - holder.rotation.x) * 0.06;
      holder.position.y = Math.sin(t * 1.2) * 0.03;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      disposeObject(scene);
      env.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="hero-visual" ref={wrapRef}>
      <div className="hero-ring" aria-hidden="true" />
      {failed ? (
        <img className="hero-fallback" src={`${base}images/hero-shades.svg`} alt="Sunglasses illustration" />
      ) : (
        <canvas ref={canvasRef} className="hero-canvas" aria-label="Rotating 3D sunglasses" />
      )}
      <div className="hero-visual-label">
        <span>Now showing</span>
        <strong key={label}>{label}</strong>
      </div>
    </div>
  );
}

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createGlasses, disposeObject, STYLE_IDS } from './glassesFactory';

// MediaPipe Face Mesh landmark indices
const LM = {
  rightEyeOuter: 33, // subject's right eye, appears on the LEFT of the un-mirrored image
  leftEyeOuter: 263,
  noseBridge: 168,
  forehead: 10,
  chin: 152,
};

const clamp = THREE.MathUtils.clamp;
const easeOutBack = (t) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * Three.js scene that renders the glasses on a transparent canvas laid exactly
 * over the video. It uses an orthographic camera whose units are video pixels,
 * so MediaPipe's normalised landmarks map 1:1 onto the picture.
 *
 * Coordinates: origin at the centre of the video frame, +x right, +y up,
 * +z towards the camera. Both <video> and <canvas> are mirrored with CSS,
 * so all maths here happens in the un-mirrored camera image.
 */
export class ARScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true, // lets the capture read the last frame
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1); // canvas resolution == video resolution
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20000);
    this.camera.position.set(0, 0, 10000);
    this.camera.lookAt(0, 0, 0);

    // Studio-like reflections for metal and lenses
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(room, 0.04).texture;
    this.scene.environment = this.envTexture;
    room.dispose?.();
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(0.4, 1, 1.5);
    this.scene.add(key);

    // Anchor that follows the face (position = nose bridge, scale = eye-corner distance)
    this.anchor = new THREE.Group();
    this.anchor.visible = false;
    this.scene.add(this.anchor);

    // Invisible head that hides the far temple arm behind the face.
    const occluder = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.MeshBasicMaterial({ colorWrite: false })
    );
    occluder.scale.set(0.7, 0.98, 0.86);
    occluder.position.set(0, -0.18, -0.92);
    occluder.renderOrder = -1;
    this.anchor.add(occluder);

    this.models = {};
    for (const id of STYLE_IDS) {
      const m = createGlasses(id);
      m.visible = false;
      this.models[id] = m;
      this.anchor.add(m);
    }
    this.currentId = null;
    this.previousId = null;
    this.switchStart = 0;

    // Smoothed pose
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.scale = 1;
    this.hasPose = false;
    this.missedFrames = 0;

    // scratch objects (no per-frame allocations)
    this._v = Array.from({ length: 5 }, () => new THREE.Vector3());
    this._x = new THREE.Vector3();
    this._y = new THREE.Vector3();
    this._z = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._mm = new THREE.Matrix4();
    this._qL = new THREE.Quaternion();
    this._qM = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._mx = new THREE.Vector3();
    this._my = new THREE.Vector3();

    this.width = 0;
    this.height = 0;
  }

  setSize(width, height) {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.left = -width / 2;
    this.camera.right = width / 2;
    this.camera.top = height / 2;
    this.camera.bottom = -height / 2;
    this.camera.updateProjectionMatrix();
    this.hasPose = false;
  }

  setStyle(id) {
    if (!this.models[id] || id === this.currentId) return;
    if (this.previousId && this.previousId !== id) this.models[this.previousId].visible = false;
    this.previousId = this.currentId;
    this.currentId = id;
    this.switchStart = performance.now();
    this.models[id].visible = true;
  }

  _point(lm, index, out) {
    const p = lm[index];
    // x, y are normalised to the frame; z uses roughly the same scale as x.
    return out.set((p.x - 0.5) * this.width, -(p.y - 0.5) * this.height, -p.z * this.width);
  }

  /** Feed one MediaPipe FaceLandmarker result. Returns true if a face was found. */
  updateFace(result) {
    const lm = result?.faceLandmarks?.[0];
    if (!lm || !this.width) {
      this.missedFrames++;
      if (this.missedFrames > 6) {
        this.anchor.visible = false;
        this.hasPose = false; // next detection snaps instead of sliding across the screen
      }
      return false;
    }
    this.missedFrames = 0;

    const [eR, eL, bridge, top, chin] = this._v;
    this._point(lm, LM.rightEyeOuter, eR);
    this._point(lm, LM.leftEyeOuter, eL);
    this._point(lm, LM.noseBridge, bridge);
    this._point(lm, LM.forehead, top);
    this._point(lm, LM.chin, chin);

    // --- Orientation from landmarks: x across the eyes, y chin->forehead, z out of the face
    const x = this._x.subVectors(eL, eR);
    const eyeDist = x.length();
    x.normalize();
    const y = this._y.subVectors(top, chin).normalize();
    const z = this._z.crossVectors(x, y).normalize();
    y.crossVectors(z, x).normalize();
    this._m.makeBasis(x, y, z);
    this._qL.setFromRotationMatrix(this._m);

    // --- Orientation from MediaPipe's facial transformation matrix (when supported).
    // Blended in only if it agrees with the landmarks, which guards against any
    // convention mismatch and gives steadier yaw/pitch.
    let targetQuat = this._qL;
    const data = result.facialTransformationMatrixes?.[0]?.data;
    if (data && data.length === 16) {
      this._mm.fromArray(data);
      this._mm.decompose(this._p, this._qM, this._s);
      this._mx.set(1, 0, 0).applyQuaternion(this._qM);
      this._my.set(0, 1, 0).applyQuaternion(this._qM);
      if (this._mx.dot(x) > 0.9 && this._my.dot(y) > 0.85) {
        this._qL.slerp(this._qM, 0.4);
      }
    }

    // --- Adaptive smoothing: heavy when still (kills jitter), light when moving (no lag)
    if (!this.hasPose) {
      this.pos.copy(bridge);
      this.quat.copy(targetQuat);
      this.scale = eyeDist;
      this.hasPose = true;
    } else {
      const moveRel = bridge.distanceTo(this.pos) / Math.max(this.scale, 1);
      const aPos = clamp(0.22 + moveRel * 3.5, 0.22, 0.92);
      this.pos.lerp(bridge, aPos);

      const angle = this.quat.angleTo(targetQuat);
      const aRot = clamp(0.2 + angle * 2.5, 0.2, 0.9);
      this.quat.slerp(targetQuat, aRot);

      const scaleRel = Math.abs(eyeDist - this.scale) / Math.max(this.scale, 1);
      const aScale = clamp(0.15 + scaleRel * 4, 0.15, 0.85);
      this.scale += (eyeDist - this.scale) * aScale;
    }

    this.anchor.position.copy(this.pos);
    this.anchor.quaternion.copy(this.quat);
    this.anchor.scale.setScalar(this.scale);
    this.anchor.visible = true;
    return true;
  }

  render(now = performance.now()) {
    // Smooth style switch: new frame pops in, old one shrinks away.
    if (this.currentId) {
      const t = clamp((now - this.switchStart) / 380, 0, 1);
      const cur = this.models[this.currentId];
      const e = easeOutBack(t);
      cur.scale.setScalar(0.75 + 0.25 * e);
      cur.rotation.y = (1 - t) * 0.35;
      if (this.previousId) {
        const prev = this.models[this.previousId];
        const tp = clamp(t / 0.35, 0, 1);
        prev.visible = tp < 1;
        prev.scale.setScalar(1 - 0.4 * tp);
        if (tp >= 1) this.previousId = null;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    disposeObject(this.scene);
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}

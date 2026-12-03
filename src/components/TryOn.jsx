import { useCallback, useEffect, useRef, useState } from 'react';
import { ARScene } from '../ar/ARScene';
import { createFaceLandmarker } from '../ar/faceTracker';
import { GLASSES, DEFAULT_STYLE } from '../data/glasses';
import StyleCarousel from './StyleCarousel';
import CaptureModal from './CaptureModal';
import Logo from './Logo';
import SoundControl from './SoundControl';
import DiyaLedge from './DiyaLedge';
import { FestiveFX } from '../festive/fx';
import { composePhoto, composePoster } from '../festive/poster';
import { sound } from '../audio/sound';

const DIYA_COUNT = 5;

const ERRORS = {
  insecure: {
    title: 'Secure connection needed',
    message:
      'Browsers only allow the camera on HTTPS pages or on localhost. Open SHADE AR from its https:// GitHub Pages address or run it with npm run dev.',
  },
  unsupported: {
    title: 'Browser not supported',
    message:
      'This browser cannot access the camera. Please use a recent version of Chrome, Edge, Safari or Firefox.',
  },
  webgl: {
    title: '3D rendering unavailable',
    message:
      'Your browser or device could not start WebGL, which is needed to draw the 3D sunglasses. Try enabling hardware acceleration or another browser.',
  },
  denied: {
    title: 'Camera access required',
    message:
      'Camera access required. Please allow camera permissions. Click the camera icon in your browser’s address bar, choose “Allow”, then try again.',
  },
  notFound: {
    title: 'No camera found',
    message: 'We could not find a front-facing camera. Connect a webcam or open SHADE AR on a phone or laptop with a camera.',
  },
  busy: {
    title: 'Camera is busy',
    message: 'Your camera is being used by another app (for example Zoom or Teams). Close it and try again.',
  },
  mediapipe: {
    title: 'Face tracking failed to load',
    message:
      'The MediaPipe face tracking model could not be loaded. Check your internet connection and try again.',
  },
};

function cameraErrorKey(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'notFound';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'busy';
    default:
      return 'notFound';
  }
}

async function openCamera() {
  const ideal = {
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    audio: false,
  };
  try {
    return await navigator.mediaDevices.getUserMedia(ideal);
  } catch (err) {
    // Some cameras reject the constraints — retry with "any camera".
    if (err?.name === 'OverconstrainedError') {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    throw err;
  }
}

export default function TryOn({ onExit }) {
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const landmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const faceRef = useRef(false);
  const styleRef = useRef(DEFAULT_STYLE);

  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState('loading'); // loading | running | stopped | error
  const [loadingText, setLoadingText] = useState('Preparing your AR experience...');
  const [error, setError] = useState(null);
  const [faceFound, setFaceFound] = useState(false);
  const [styleId, setStyleId] = useState(DEFAULT_STYLE);
  const [shot, setShot] = useState(null);
  const [flash, setFlash] = useState(false);


  // ---------- festive state ----------
  const fxCanvasRef = useRef(null);
  const fxRef = useRef(null);
  const dockRef = useRef(null);
  const capRef = useRef(0);
  const [lit, setLit] = useState(() => Array(DIYA_COUNT).fill(false));
  const [dockH, setDockH] = useState(160);
  const [hint, setHint] = useState(true);

  // ---------- camera ----------
  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startStream = useCallback(async () => {
    const stream = await openCamera();
    streamRef.current = stream;
    const video = videoRef.current;
    video.srcObject = stream;
    await video.play();
    if (!video.videoWidth) {
      await new Promise((resolve) => video.addEventListener('loadedmetadata', resolve, { once: true }));
    }
  }, []);

  // ---------- the single render + tracking loop ----------
  const stopLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    let lastVideoTime = -1;
    let lostFrames = 0;
    const loop = (now) => {
      rafRef.current = requestAnimationFrame(loop);
      fxRef.current?.update(now); // 2D festive effects share this single loop
      const video = videoRef.current;
      const scene = sceneRef.current;
      if (!video || !scene || video.readyState < 2 || !video.videoWidth) return;

      scene.setSize(video.videoWidth, video.videoHeight); // no-op unless the size changed (e.g. rotation)

      const landmarker = landmarkerRef.current;
      if (landmarker && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        let result = null;
        try {
          result = landmarker.detectForVideo(video, performance.now());
        } catch (err) {
          console.warn('[shade-ar] detect failed', err);
        }
        const found = scene.updateFace(result);
        // Hysteresis so the status message doesn't flicker
        lostFrames = found ? 0 : lostFrames + 1;
        const visible = found || lostFrames < 10;
        if (visible !== faceRef.current) {
          faceRef.current = visible;
          setFaceFound(visible);
        }
      }
      scene.render();
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [stopLoop]);

  // ---------- start-up (re-runs when the user presses "Try again") ----------
  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    setError(null);
    setLoadingText('Preparing your AR experience...');

    const fail = (key) => {
      if (cancelled) return;
      setError(ERRORS[key]);
      setPhase('error');
    };

    (async () => {
      if (!window.isSecureContext) return fail('insecure');
      if (!navigator.mediaDevices?.getUserMedia) return fail('unsupported');

      try {
        sceneRef.current = new ARScene(canvasRef.current);
        sceneRef.current.setStyle(styleRef.current);
      } catch (err) {
        console.error(err);
        return fail('webgl');
      }

      // Load the model while the camera permission prompt is open.
      const landmarkerPromise = landmarkerRef.current
        ? Promise.resolve(landmarkerRef.current)
        : createFaceLandmarker();
      landmarkerPromise.catch(() => {}); // handled below

      setLoadingText('Waiting for camera permission...');
      try {
        await startStream();
      } catch (err) {
        console.error(err);
        return fail(cameraErrorKey(err));
      }
      if (cancelled) return;

      setLoadingText('Loading face tracking model...');
      try {
        landmarkerRef.current = await landmarkerPromise;
      } catch (err) {
        console.error(err);
        return fail('mediapipe');
      }
      if (cancelled) {
        landmarkerRef.current?.close();
        landmarkerRef.current = null;
        return;
      }

      startLoop();
      setPhase('running');
    })();

    return () => {
      cancelled = true;
      stopLoop();
      stopStream();
      sceneRef.current?.dispose();
      sceneRef.current = null;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
      faceRef.current = false;
      setFaceFound(false);
    };
  }, [attempt, startLoop, startStream, stopLoop, stopStream]);

  // ---------- festive layer ----------
  useEffect(() => {
    fxRef.current = new FestiveFX(fxCanvasRef.current);
    const stage = stageRef.current;
    const dock = dockRef.current;
    const ro = new ResizeObserver(() => {
      fxRef.current?.resize();
      setDockH(dock.offsetHeight);
    });
    ro.observe(stage);
    ro.observe(dock);
    return () => {
      ro.disconnect();
      fxRef.current?.dispose();
      fxRef.current = null;
    };
  }, []);

  // Keep the soft ember emitters on top of the lit diyas
  useEffect(() => {
    const f = fxRef.current;
    const stage = stageRef.current;
    if (!f || !stage) return;
    const sr = stage.getBoundingClientRect();
    const els = stage.querySelectorAll('.diya');
    lit.forEach((on, i) => {
      const el = els[i];
      if (on && el) {
        const r = el.getBoundingClientRect();
        f.setEmitter(`diya${i}`, { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height * 0.2 });
      } else f.setEmitter(`diya${i}`, null);
    });
  }, [lit, dockH]);

  // The "tap for fireworks" hint fades away on its own
  useEffect(() => {
    if (phase !== 'running' || !hint) return undefined;
    const t = setTimeout(() => setHint(false), 6000);
    return () => clearTimeout(t);
  }, [phase, hint]);

  const onStageTap = (e) => {
    if (phase !== 'running') return;
    const r = stageRef.current.getBoundingClientRect();
    fxRef.current?.firework(e.clientX - r.left, e.clientY - r.top);
    setHint(false);
  };

  const toggleDiya = (i, el) => {
    const on = !lit[i];
    setLit((l) => l.map((v, k) => (k === i ? on : v)));
    const r = el.getBoundingClientRect();
    const sr = stageRef.current.getBoundingClientRect();
    const x = r.left - sr.left + r.width / 2;
    if (on) {
      sound.diya((x / sr.width) * 2 - 1);
      fxRef.current?.embers(x, r.top - sr.top + r.height * 0.3);
    } else sound.tick();
  };

  // ---------- user actions ----------
  const selectStyle = (id) => {
    if (id !== styleRef.current) sound.whoosh();
    styleRef.current = id;
    setStyleId(id);
    sceneRef.current?.setStyle(id); // instant swap: camera + tracking keep running
  };

  const stopCamera = () => {
    stopLoop();
    stopStream();
    faceRef.current = false;
    setFaceFound(false);
    setPhase('stopped');
  };

  const restartCamera = async () => {
    setPhase('loading');
    setLoadingText('Restarting camera...');
    try {
      await startStream();
      startLoop();
      setPhase('running');
    } catch (err) {
      setError(ERRORS[cameraErrorKey(err)]);
      setPhase('error');
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    const scene = sceneRef.current;
    if (!video || !scene || !video.videoWidth || shot) return;
    scene.render(); // make sure the glasses canvas holds the current frame
    sound.shutter();
    setFlash(true);
    setTimeout(() => setFlash(false), 450);

    const style = GLASSES.find((g) => g.id === styleId);
    const name = `lawrence-mayo-festive-vision-${styleId}-${Date.now()}.png`;
    setShot({ url: null, name });
    const id = ++capRef.current;
    try {
      const stage = stageRef.current;
      const photo = await composePhoto({
        stage,
        video,
        glCanvas: scene.renderer.domElement,
        fx: fxRef.current,
        diyas: [...stage.querySelectorAll('.diya')].map((el, i) => ({ el, lit: lit[i] })),
      });
      const poster = await composePoster(photo, { styleName: style?.name ?? '' });
      const blob = await new Promise((resolve) => poster.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Poster encoding failed');
      if (capRef.current !== id) return; // user closed the preview meanwhile
      setShot({ url: URL.createObjectURL(blob), name });
      sound.sparkle();
    } catch (err) {
      console.error('[festive-vision] poster failed', err);
      setShot(null);
    }
  };

  const closeShot = () => {
    capRef.current++;
    if (shot?.url) URL.revokeObjectURL(shot.url);
    setShot(null);
  };

  const exit = () => {
    stopLoop();
    stopStream();
    onExit();
  };

  // ---------- UI ----------
  const running = phase === 'running';
  let statusText = loadingText;
  let statusKind = 'loading';
  if (running) {
    statusText = faceFound ? 'Face detected' : 'Look towards the camera';
    statusKind = faceFound ? 'ok' : 'warn';
  } else if (phase === 'stopped') {
    statusText = 'Camera stopped';
    statusKind = 'idle';
  } else if (phase === 'error') {
    statusText = error?.title;
    statusKind = 'error';
  }

  return (
    <div className="tryon" style={{ '--dock-h': `${dockH}px` }}>
      <div className="stage" ref={stageRef}>
        <video ref={videoRef} className="stage-media" playsInline muted autoPlay />
        <canvas ref={canvasRef} className="stage-media stage-canvas" />
        <div className="stage-vignette" />
        <div className="tap-layer" onPointerDown={onStageTap} />
        <canvas ref={fxCanvasRef} className="fx-canvas" />
        {running && <DiyaLedge lit={lit} onToggle={toggleDiya} />}

        {running && hint && faceFound && <p className="tap-hint">Tap anywhere for fireworks</p>}

        {running && !faceFound && (
          <div className="face-guide" aria-hidden="true">
            <div className="face-oval" />
            <p className="face-tip">Centre your face in the oval</p>
          </div>
        )}

        {phase === 'loading' && (
          <div className="overlay-panel">
            <div className="loader" />
            <p>{loadingText}</p>
          </div>
        )}

        {phase === 'stopped' && (
          <div className="overlay-panel">
            <h2>Camera stopped</h2>
            <p>Your camera is off. Start it again whenever you’re ready.</p>
            <div className="panel-actions">
              <button className="btn btn-gold" onClick={restartCamera}>
                Restart camera
              </button>
              <button className="btn btn-ghost" onClick={exit}>
                Back to home
              </button>
            </div>
          </div>
        )}

        {phase === 'error' && error && (
          <div className="overlay-panel" role="alert">
            <h2>{error.title}</h2>
            <p>{error.message}</p>
            <div className="panel-actions">
              <button className="btn btn-gold" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
              <button className="btn btn-ghost" onClick={exit}>
                Back to home
              </button>
            </div>
          </div>
        )}

        {flash && <div className="flash" />}
      </div>

      <header className="tryon-top">
        <button className="logo-btn" onClick={exit} aria-label="Back to home">
          <Logo small />
        </button>
        <div className={`status status-${statusKind}`} role="status" aria-live="polite">
          <span className="status-dot" />
          <span className="status-text">{statusText}</span>
        </div>
        <div className="top-actions">
          <SoundControl />
          <button
            className="icon-btn"
            onClick={running ? stopCamera : exit}
            aria-label={running ? 'Stop camera' : 'Close'}
            title={running ? 'Stop camera' : 'Close'}
          >
            {running ? (
              <svg viewBox="0 0 24 24" width="16" height="16"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            )}
          </button>
        </div>
      </header>

      <footer className="tryon-bottom" ref={dockRef}>
        <StyleCarousel items={GLASSES} activeId={styleId} onSelect={selectStyle} />
        <button
          className="capture-btn"
          onClick={capture}
          disabled={!running}
          aria-label="Capture my festive look"
          title="Capture my festive look"
        >
          <span className="capture-ring" />
          <span className="capture-label">Capture</span>
        </button>
      </footer>

      {shot && <CaptureModal shot={shot} onClose={closeShot} />}
    </div>
  );
}

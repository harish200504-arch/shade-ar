import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

// Resolve the (relative) Vite base into an absolute URL so MediaPipe can load its files.
const BASE = new URL(import.meta.env.BASE_URL, document.baseURI).href;
const MP_VERSION = '0.10.14'; // keep in sync with package.json

// Files bundled with the site (copied by scripts/setup-mediapipe.mjs)...
const LOCAL_WASM = `${BASE}mediapipe/wasm`;
const LOCAL_MODEL = `${BASE}mediapipe/face_landmarker.task`;
// ...and the official CDN copies used only if the local ones are missing.
const CDN_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const CDN_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function urlExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    // The Vite dev server answers unknown paths with index.html, so reject HTML.
    return res.ok && !(res.headers.get('content-type') || '').includes('text/html');
  } catch {
    return false;
  }
}

/**
 * Creates a MediaPipe FaceLandmarker in VIDEO mode with landmarks and
 * facial transformation matrices enabled. Tries local files first, then the CDN,
 * and GPU first, then CPU.
 */
export async function createFaceLandmarker() {
  const wasmPath = (await urlExists(`${LOCAL_WASM}/vision_wasm_internal.js`)) ? LOCAL_WASM : CDN_WASM;
  const modelPath = (await urlExists(LOCAL_MODEL)) ? LOCAL_MODEL : CDN_MODEL;

  const fileset = await FilesetResolver.forVisionTasks(wasmPath);

  let lastError;
  for (const delegate of ['GPU', 'CPU']) {
    try {
      return await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelPath, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
      });
    } catch (err) {
      lastError = err;
      console.warn(`[shade-ar] FaceLandmarker ${delegate} init failed`, err);
    }
  }
  throw lastError ?? new Error('Could not initialise MediaPipe Face Landmarker');
}

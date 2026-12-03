/**
 * Copies the MediaPipe WASM runtime out of node_modules into public/mediapipe/wasm
 * and downloads the Face Landmarker model into public/mediapipe/ if it is missing.
 *
 * Runs automatically on `npm install` (postinstall) and before `npm run build`,
 * so the deployed GitHub Pages site serves every MediaPipe file itself.
 * If anything fails here, the app still works: at runtime it falls back to the
 * official CDN copies of the same files.
 */
import { existsSync, mkdirSync, readdirSync, copyFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcWasm = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const outDir = join(root, 'public', 'mediapipe');
const outWasm = join(outDir, 'wasm');
const modelPath = join(outDir, 'face_landmarker.task');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

mkdirSync(outWasm, { recursive: true });

// 1. WASM runtime
if (existsSync(srcWasm)) {
  const files = readdirSync(srcWasm);
  for (const f of files) copyFileSync(join(srcWasm, f), join(outWasm, f));
  console.log(`[shade-ar] Copied ${files.length} MediaPipe WASM files -> public/mediapipe/wasm`);
} else {
  console.warn('[shade-ar] @mediapipe/tasks-vision not installed yet; skipping WASM copy.');
}

// 2. Face Landmarker model
const hasModel = existsSync(modelPath) && statSync(modelPath).size > 1_000_000;
if (hasModel) {
  console.log('[shade-ar] Face Landmarker model already present.');
} else {
  try {
    console.log('[shade-ar] Downloading Face Landmarker model...');
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(modelPath, buf);
    console.log(`[shade-ar] Saved model (${(buf.length / 1e6).toFixed(1)} MB) -> public/mediapipe/face_landmarker.task`);
  } catch (err) {
    console.warn(
      `[shade-ar] Could not download the model (${err.message}). The app will load it from the MediaPipe CDN at runtime instead.`
    );
  }
}

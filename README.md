# LAWRENCE & MAYO – FESTIVE VISION
### Diwali AR Eyewear Experience (built on SHADE AR)

> **LIGHT UP YOUR LOOK. CELEBRATE YOUR VISION.**

A minimal, premium Diwali campaign layer on top of the original SHADE AR try-on.
Palette: near-black, ivory and a single gold accent. The camera, MediaPipe face tracking,
Three.js glasses and style switching are unchanged.

## Festive features

- **Interactive string lights (homepage)** – a scalloped garland of warm bulbs under the header, simulated with gravity (Verlet rope). Move the cursor or drag a finger through it and the bulbs swing, bounce and glow; tap/click near it for a little burst; scrolling makes it bounce. Canvas never blocks clicks or scrolling and pauses when off-screen. (src/components/StringLights.jsx)
- **Light the diya** – five brass diyas above the eyewear bar. Tap to light (flame, glow, golden embers, soft bell); tap again to blow out. (`src/components/DiyaLedge.jsx`, `src/festive/diya.js`)
- **Touch fireworks** – tap anywhere on the camera for a gold firework at that spot. (`src/festive/fx.js`)
- **Virtual eyewear** – the four 3D frames in one horizontal carousel; switching never restarts the camera.
- **Festive sound** – all sounds are synthesised live with the Web Audio API (no audio files): diya chime, firework launch/pop/crackle, eyewear whoosh, camera shutter, poster sparkle, optional background instrumental. One sound button opens: sound effects on/off, festive music on/off, volume. Settings persist for the session; audio starts only after the first tap. (`src/audio/sound.js`, `src/components/SoundControl.jsx`)
- **Festive poster** – Capture composes the camera frame, the rendered 3D glasses, fireworks and diyas into a black-and-gold LAWRENCE & MAYO poster with the tagline. Preview, retake, download PNG. (`src/festive/poster.js`)

The effects canvas is driven by the same `requestAnimationFrame` loop as tracking and rendering.

---
# Original SHADE AR documentation
# SHADE AR – Virtual Eyewear Try-On

SHADE AR is a browser-based augmented reality app for trying on sunglasses.
It opens your front camera, tracks your face in real time with **MediaPipe Face Landmarker**
and draws real **3D sunglasses** (built with **Three.js**) that stay fitted to your face as you
move, turn and tilt your head. You can switch between four styles instantly and save a photo.

Everything runs on the device in the browser. There is no backend, no API key and no upload.

## Features

- **Real camera.** Live front-camera preview through the browser `getUserMedia` API.
- **Real face tracking.** MediaPipe Face Landmarker (478 landmarks plus the facial transformation matrix) in VIDEO mode.
- **Accurate fitting.**
  - Glasses are anchored on the nose bridge (landmark 168).
  - They are scaled from the distance between the outer eye corners (landmarks 33 and 263).
  - They are rotated from a head frame built from the eyes, forehead and chin, blended with MediaPipe's transformation matrix.
- **Smooth tracking.** Adaptive smoothing is heavy when you hold still (no jitter) and light when you move (no lag). After the face is lost, the glasses snap back instead of sliding across the screen.
- **Realistic occlusion.** An invisible head shape hides the far temple arm behind your head when you turn.
- **Four 3D styles.** Classic (black rectangular), Aviator (gold metal), Round (vintage) and Cat-Eye. Each has two tinted lenses, frame rims, a nose bridge, hinges and two temple arms.
- **Instant style switching.** Switching uses a small pop animation. The camera and tracking keep running.
- **Photo capture.** The mirrored camera frame and the 3D glasses are merged into one PNG that you can download.
- **Friendly errors.** The app shows a clear message for:
  - camera permission denied
  - no camera
  - camera busy
  - not HTTPS
  - no WebGL
  - MediaPipe failing to load
  - no face detected
- **Responsive layout.** Works on desktop and mobile, with one render loop and full clean-up of Three.js and the camera.

## Technologies

React 18 · Vite 5 · Three.js (WebGL) · MediaPipe Tasks Vision (Face Landmarker) · getUserMedia · HTML/CSS/JavaScript · GitHub Actions + GitHub Pages

## Project structure

```
shade-ar/
├─ .github/workflows/deploy.yml   # builds and deploys to GitHub Pages
├─ public/
│  ├─ images/                     # style thumbnails, hero fallback (SVG)
│  ├─ mediapipe/                  # WASM runtime + face_landmarker.task (filled automatically)
│  ├─ models/                     # README only – glasses are generated in code
│  └─ favicon.svg
├─ scripts/setup-mediapipe.mjs    # copies MediaPipe WASM + downloads the model
├─ src/
│  ├─ ar/
│  │  ├─ ARScene.js               # Three.js scene, face fitting, smoothing, occlusion
│  │  ├─ faceTracker.js           # MediaPipe Face Landmarker setup (local files + CDN fallback)
│  │  └─ glassesFactory.js        # the four procedural 3D sunglasses
│  ├─ components/                 # Home, TryOn, StyleCarousel, CaptureModal, HeroGlasses, Logo
│  ├─ data/glasses.js             # style catalogue
│  ├─ styles/global.css
│  ├─ App.jsx
│  └─ main.jsx
├─ index.html
├─ package.json
├─ vite.config.js                 # relative base: works with any repo name
└─ .gitignore
```

### About the MediaPipe files

`npm install` runs `scripts/setup-mediapipe.mjs` automatically, and `npm run build` runs it again. The script does two things:

1. It copies the WASM runtime from `node_modules/@mediapipe/tasks-vision/wasm` to `public/mediapipe/wasm/`.
2. It downloads `face_landmarker.task` (about 3.6 MB) to `public/mediapipe/` from Google's official MediaPipe model storage.

This means the deployed site serves all of its MediaPipe files itself. You do not have to download anything by hand.
If a local file is ever missing, the app automatically falls back to the official CDN copy.

## Installation and local development

You need **Node.js 18 or newer** (20 recommended).

```bash
cd shade-ar
npm install
npm run dev
```

Open <http://localhost:5173> and click **START VIRTUAL TRY-ON**.
The camera works on `localhost` because browsers treat it as secure.

To build and test the production version locally:

```bash
npm run build
npm run preview
```

Then open <http://localhost:4173/>.

> **Testing on a phone:** `npm run dev` prints a Network URL, but phones block the camera on plain `http://` addresses.
> To test on a phone, use the deployed GitHub Pages site, which is HTTPS.

## Upload to GitHub

1. Sign in to GitHub and create a **new repository** named exactly **`shade-ar`**. Make it Public, and don't add a README or .gitignore.
2. In a terminal, inside the `shade-ar` folder, run these commands. Replace `YOUR-USERNAME` with your GitHub username.

```bash
git init
git add .
git commit -m "SHADE AR virtual sunglasses try-on"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/shade-ar.git
git push -u origin main
```

Without git, you can upload the files in the browser instead: open the repo, choose **Add file → Upload files**, and drag in the *contents* of the `shade-ar` folder.
Do not upload `node_modules` or `dist`.
Make sure the hidden `.github` folder is uploaded too. Some file pickers hide it, and dragging the folder in usually works.

## Deploy with GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab. The **Deploy SHADE AR to GitHub Pages** workflow runs on every push to `main`. You can also start it with **Run workflow**.
4. When both jobs (build and deploy) show green ticks, your site is live at:

```
https://YOUR-USERNAME.github.io/shade-ar/
```

The workflow installs dependencies, builds with Vite, checks that the MediaPipe WASM and model are in `dist/`, and deploys `dist/` with the official `actions/upload-pages-artifact` and `actions/deploy-pages` actions.

> The build uses relative paths, so any repository name works (for example `virtual-try-on`).

## Camera permissions

- When you click **START VIRTUAL TRY-ON**, the browser asks to use your camera. Choose **Allow**.
- If you clicked **Block** by mistake:
  - **Chrome or Edge:** click the camera or lock icon in the address bar, set Camera to **Allow**, then press **Try again**.
  - **Safari on iPhone:** go to Settings → Safari → Camera → **Allow**, or use **aA → Website Settings**.
  - **Firefox:** click the camera icon in the address bar and remove the block.
- The camera only works on **HTTPS** or **localhost**. GitHub Pages is HTTPS.
- If the camera is "busy", close other apps that use it, such as Zoom, Teams or OBS.
- For the best tracking, face a light source, keep your whole face in view and stay about an arm's length from the screen.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies and prepares the MediaPipe files |
| `npm run dev` | Starts the dev server at http://localhost:5173 |
| `npm run build` | Builds the production site into `dist/` |
| `npm run preview` | Serves the built site at http://localhost:4173/ |

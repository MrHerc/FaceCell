// Central configuration. Local (vendored) copies are tried first, CDN is the fallback.
const CDN_VER = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${CDN_VER}`;
const GCS = 'https://storage.googleapis.com/mediapipe-models';
const U = (p) => new URL('../' + p, import.meta.url).href; // repo-root relative, valid in workers too

// v3.3 feature flags. Defaults keep v3.2 behaviour. URL overrides: ?gesture=1 ?faceSwap=1 ?smokeSanta=0 ?baldGlow=1
// ?newScenes=1 ?maxFaces=16 ?tags=0. Booleans accept 1/0/true/false/on/off; maxFaces a positive integer.
const _qs = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const _b = (k, d) => { const v = _qs.get(k); if (v == null) return d; return !/^(0|false|off|no)$/i.test(v); };
const _n = (k, d) => { const v = Number(_qs.get(k)); return _qs.get(k) != null && Number.isFinite(v) && v >= 1 ? Math.floor(v) : d; };
export const FLAGS = {
  gesture: _b('gesture', true),                     // hand open/close photo trigger (v3.3 C: on by default; ?gesture=0 disables). Uses models/hand_landmarker.task if present, else a skin-blob fallback
  faceSwap: _b('faceSwap', _b('faceswap', false)),  // ?faceswap=1 is accepted too (v3.3 F)
  smokeSanta: _b('smokeSanta', _b('smoke', true)),  // owner default: true; ?smoke=0 turns it off (v3.3 F)
  baldGlow: _b('baldGlow', true),                   // v3.3 C: golden halo + caption for sparse hair (?baldGlow=0 disables; ?glowThr=0.75 sets the threshold)
  newScenesInRotation: _b('newScenes', false),      // new v3.3 scenes join the idle rotation only when true
  maxFaces: _n('maxFaces', 10),                     // 16 later; not wired into CFG.maxFaces/levels yet (A does that)
  tags: _b('tags', true),                           // name tags; not wired yet, v3.2 behaviour is always on
};

export const CFG = {
  // [library module, wasm folder] pairs, tried in order
  // [ESM bundle (main thread), wasm folder, CJS bundle (classic worker)]
  libs: [
    [U('vendor/tasks-vision/vision_bundle.mjs'), U('vendor/tasks-vision/wasm'), U('vendor/tasks-vision/vision_bundle_classic.js')],  // the CJS bundle renamed to .js (MIME check for importScripts)
    [`${CDN}/vision_bundle.mjs`, `${CDN}/wasm`, `${CDN}/vision_bundle.cjs`],
  ],
  faceModels: [U('models/face_landmarker.task'), `${GCS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`],
  segModels: [U('models/selfie_segmenter.tflite'), `${GCS}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`],
  maxFaces: 16,          // v3.3: was 10 (full-frame landmarker numFaces and scheduler tile-skip rule)
  plaus: true,           // v3.3: landmark-geometry plausibility gate in mergeDetections (objects like bags/posters are not faces); false = off
  minDet: 0.15, minPres: 0.2,   // v3.2 (was 0.25 / 0.3): hair, glasses, tilt lower the landmark model's presence score
  detOpts: { norm: false, retry: true, tileRetry: false },   // v3.2: brightness/contrast normalised detector input for tiles/ROI + low-threshold second chance
  idleMs: 2000,          // no face for this long -> idle scenes / screensaver
  holdMs: 2000,          // v3.1 (was 1500)          // keep a lost face's costume this long
  leaveAfterMs: 1600,    // v3.1 (was 1100)    // face unseen this long -> LEAVE animation (v3: was 600; fade now ends exactly at holdMs, so a far face that flickers keeps its costume)
  leaveMs: 400,
  confirmHits: 2, confirmMs: 1000,   // v3.1 (was 700)
  farConfirmMs: 2000,    // v3.1 (was 1200)    // v3 D8: confirm window for a far candidate (w < farFrac), the small-tile sweep revisits it every 0.6-0.9 s
  bodyMaxW: 3.2,         // v3 conductor ruling: shoulder-level body pieces at most 2.8 face widths (sprite bbox); hats/collars uncapped.
                         // Body pieces are drawn under a clip that excludes every tracked face oval, so they never cover a neighbour's face. 0 = no cap.
  // v3.2 costume fit (render.js). All sizes are multiples of the face width, so scale follows distance with no clamps.
  fit: { bodyW0: 3.3, bodyW1: 3.7, nearLo: 0.06, nearHi: 0.28, bodyTop: 0.26, hatK: 1.14, hatLift: 0.07 },
  lockLeadMs: 140,       // v3 D7: costume pieces and tag start 140 ms after confirm, when the reticle lock snap is at t 0.6
  ghostMs: 45000,        // static-ghost suppression: unchanged face for this long fades out (?ghost=0 off, ?ghost=<s>)
  farFrac: 0.12,         // a face narrower than this share of the source width counts as "far"
  fovY: 63 * Math.PI / 180,
  maxSrc: [2560, 1440],  // source frames are capped to this before detection (v3; the governor lowers it per level, see levels[].src)
  budgetMs: 60,          // worker stops running jobs of a plan after this
  // Governor levels (4.4). v3.1 (RCA_DETECT_v3): enter if the worker's detectMs EMA > enter (was the whole cycle, which includes the
  // 2560 px bitmap resize and ratcheted to level 3 on the kiosk). Every level keeps medium + small tiles (level 3 used to drop them:
  // a full pass only, where a 2-3 m face is 4-6 px at the detector input). tileEvery = medium tile on every Nth odd frame.
  levels: [
    // small = small-face tiles per odd cycle while nobody is tracked (v3); src = longest source side kept for detection
    { enter: 0, full: [1280, 720], tileEvery: 1, maxRoi: 6, numFaces: 10, seg: true, rafSkip: 1, small: 3, src: 2560 },
    { enter: 60, full: [960, 540], tileEvery: 2, maxRoi: 4, numFaces: 10, seg: false, rafSkip: 1, small: 2, src: 2560 },
    { enter: 90, full: [720, 405], tileEvery: 2, maxRoi: 3, numFaces: 8, seg: false, rafSkip: 2, small: 2, src: 2560 },
    { enter: 130, full: [640, 360], tileEvery: 4, maxRoi: 2, numFaces: 6, seg: false, rafSkip: 2, small: 1, src: 1920 },
  ],
  dprMax: 2, canvasMaxW: 2560,
  ema: 0.55,
  // Playful "bald -> sun" heuristic (no extra model). Strict: RGB distance <= dist, luminance gap <= lum,
  // skin-hued strip (hue within `hue` degrees of the forehead, saturation >= sat), `frames` consecutive detections.
  winkSwap: false,       // F1: true (or ?wink=swap) swaps eyeBlinkLeft/Right if a real wink shows the star on the wrong eye
  bald: { dist: 20, lum: 20, hue: 18, sat: 0.18 },
  baldFrames: 20,
  // v3.3 C. glow: fires when sparseHair (tracker.estimate, 0..1) >= thr for holdMs; shows showMs; once per track per perTrackMs.
  // v3.3 I3: thr 0.75 -> 0.8. C measured max 0.69 on 40 people with hair (margin 0.06 at 0.75); 0.8 = forehead/strip RGB distance <= 12.
  glow: { thr: 0.8, holdMs: 2000, showMs: 4000, perTrackMs: 60000, maxYaw: 35, caption: 'Bu gün də çox parlaqsan!' },
  // v3.3 C. gesture: open hand (>= openN samples) then fist within closeMs; sample every sampleMs on a ~160 px copy of the frame.
  // model: if models/hand_landmarker.task exists it is used, otherwise the skin-blob fallback (gesture.js). cooldownMs between photos.
  gesture: { sampleMs: 110, openN: 3, closeMs: 1800, openSolid: 0.84, fistSolid: 0.88, shrink: 0.72, cooldownMs: 8000, countdown: 3, model: '' },   // model: '' = fallback only (no probe, no console error). After placing models/hand_landmarker.task set 'models/hand_landmarker.task' (or ?handModel=1)
  // 2027-01-01 00:00 Asia/Baku (UTC+4, no DST) = 2026-12-31 20:00 UTC
  target: Date.UTC(2026, 11, 31, 20, 0, 0),
};

// Central configuration. Local (vendored) copies are tried first, CDN is the fallback.
const CDN_VER = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${CDN_VER}`;
const GCS = 'https://storage.googleapis.com/mediapipe-models';

export const CFG = {
  // [library module, wasm folder] pairs, tried in order
  libs: [
    ['./vendor/tasks-vision/vision_bundle.mjs', './vendor/tasks-vision/wasm'],
    [`${CDN}/vision_bundle.mjs`, `${CDN}/wasm`],
  ],
  faceModels: [
    './models/face_landmarker.task',
    `${GCS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
  ],
  segModels: [
    './models/selfie_segmenter.tflite',
    `${GCS}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`,
  ],
  maxFaces: 6,
  idleMs: 2000,          // no face for this long -> screensaver
  holdMs: 1500,          // keep a lost face's costume this long
  match: 0.18,           // max nose distance (fraction of width) to match a track
  ema: 0.55,             // smoothing factor (higher = snappier)
  // Playful "bald -> sun" heuristic (no extra model). The strip above the forehead counts as skin when its
  // median RGB is within baldDist of the forehead colour AND brightness differs by < baldLum (0..255).
  // Very short light hair can trigger it. Needs baldFrames consecutive detections.
  baldDist: 42,
  baldLum: 38,
  baldFrames: 10,
  // 2027-01-01 00:00 Asia/Baku (UTC+4, no DST) = 2026-12-31 20:00 UTC
  target: Date.UTC(2026, 11, 31, 20, 0, 0),
};

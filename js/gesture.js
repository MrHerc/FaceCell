// v3.3 C2: open hand -> closed fist next to a face triggers a photo (photo.js). Disabled with ?gesture=0 (FLAGS.gesture).
// Two detectors feed the same state machine:
//  (a) MediaPipe HandLandmarker, used ONLY if models/hand_landmarker.task can be fetched (it is not in the repo as of v3.3 C; nothing is downloaded).
//  (b) fallback, no model: skin colour taken from the face itself (YCbCr), largest skin blob in a region beside/above the face (face, neck and other
//      faces excluded), then solidity = blob area / convex hull area (spread fingers ~0.55-0.78, fist ~0.88+) and the blob area change.
// The frame is read from the canvas in onBefore (video + scene, no costumes yet), downscaled to ~200 px wide, every cfg.gesture.sampleMs.
// shortcut: thresholds are calibrated on synthetic shapes only, not on real hands; tune CFG.gesture (openSolid, fistSolid, shrink).
import { CFG, FLAGS } from './config.js';
import { registerFeature } from './features.js';
import { photoInit, photoTrigger, photoFrame, photoBusy } from './photo.js';

/* ---------------- pure helpers (node-tested) ---------------- */

export const ycc = (r, g, b) => [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];

/** mean [y, cb, cr] of an RGBA image over a rect (clamped); null if empty */
export function meanYcc(d, w, h, x0, y0, x1, y1) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(h, y1 | 0);
  let n = 0, a = 0, b = 0, c = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4, q = ycc(d[i], d[i + 1], d[i + 2]); a += q[0]; b += q[1]; c += q[2]; n++; }
  return n ? [a / n, b / n, c / n] : null;
}

/** search rect + exclusion for one face (all in the small image px). face = { x, y, w, h } */
export function handRegion(face, W, H) {
  const x0 = Math.max(0, Math.floor(face.x - 2.4 * face.w)), x1 = Math.min(W, Math.ceil(face.x + 3.4 * face.w));
  const y0 = Math.max(0, Math.floor(face.y - 0.6 * face.h)), y1 = Math.min(H, Math.ceil(face.y + 2.4 * face.h));
  return { x0, y0, x1, y1 };
}

/** Skin mask of the region. Pixel is skin if Cb/Cr are close to ref, luma is not extreme, and it is outside every excluded face (ellipse x1.2)
 *  and outside the neck column under its own face. Returns Uint8Array(w*h). */
export function skinMask(d, w, h, ref, reg, face, others, tol = 13) {
  const m = new Uint8Array(w * h), ex = [face, ...others];
  for (let y = reg.y0; y < reg.y1; y++) for (let x = reg.x0; x < reg.x1; x++) {
    const i = (y * w + x) * 4, q = ycc(d[i], d[i + 1], d[i + 2]);
    if (Math.abs(q[1] - ref[1]) > tol || Math.abs(q[2] - ref[2]) > tol || q[0] < 35 || q[0] > 245 || Math.abs(q[0] - ref[0]) > 85) continue;
    let bad = false;
    for (const f of ex) {
      const dx = (x - (f.x + f.w / 2)) / (f.w * 0.6), dy = (y - (f.y + f.h / 2)) / (f.h * 0.6);
      if (dx * dx + dy * dy <= 1) { bad = true; break; }
    }
    if (!bad && x > face.x + 0.05 * face.w && x < face.x + 0.95 * face.w && y > face.y + 0.9 * face.h) bad = true;   // neck / chest under the face
    if (!bad) m[y * w + x] = 1;
  }
  return m;
}

/** largest 4-connected component of a mask inside reg. Returns { area, cx, cy, pts: row extremes } or null. */
export function largestBlob(m, w, h, reg) {
  const lab = new Int32Array(w * h); let best = null, id = 0; const stack = [];
  for (let y = reg.y0; y < reg.y1; y++) for (let x = reg.x0; x < reg.x1; x++) {
    const s = y * w + x; if (!m[s] || lab[s]) continue;
    id++; stack.length = 0; stack.push(s); lab[s] = id;
    let area = 0, sx = 0, sy = 0; const lo = new Map(), hi = new Map();
    while (stack.length) {
      const p = stack.pop(), px = p % w, py = (p / w) | 0; area++; sx += px; sy += py;
      if (!lo.has(py) || px < lo.get(py)) lo.set(py, px); if (!hi.has(py) || px > hi.get(py)) hi.set(py, px);
      for (const q of [p - 1, p + 1, p - w, p + w]) { if (q < 0 || q >= w * h || !m[q] || lab[q]) continue; const qx = q % w; if (Math.abs(qx - px) > 1) continue; lab[q] = id; stack.push(q); }
    }
    if (!best || area > best.area) { const pts = []; for (const [yy, a] of lo) { pts.push([a, yy], [hi.get(yy) + 1, yy], [a, yy + 1], [hi.get(yy) + 1, yy + 1]); } best = { area, cx: sx / area, cy: sy / area, pts }; }
  }
  return best;
}

export function hullArea(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return 0;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = []; for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = []; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1)); let a = 0;
  for (let i = 0; i < hull.length; i++) { const u = hull[i], v = hull[(i + 1) % hull.length]; a += u[0] * v[1] - v[0] * u[1]; }
  return Math.abs(a) / 2;
}

/** blob statistics for the state machine; faceArea in the same px units */
export function blobStat(blob, faceArea) {
  if (!blob) return null;
  const ha = hullArea(blob.pts), solidity = ha > 0 ? Math.min(1, blob.area / ha) : 1;
  return { area: blob.area, cx: blob.cx, cy: blob.cy, solidity, areaRatio: blob.area / faceArea };
}

/** Model path: finger-extension count from 21 hand landmarks ([{x,y}]). open: >= 4 fingers out; fist: <= 1. */
export function handKind(L) {
  const d = (a, b) => Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y);
  let ext = 0; for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]]) if (d(0, tip) > d(0, pip) * 1.15) ext++;
  return { kind: ext >= 4 ? 'open' : ext <= 1 ? 'closed' : null, ext };
}

/** open -> closed state machine. push(sample, now): sample null | { kind: 'open'|'closed', area?, cx?, cy? } -> true on trigger. */
export class GestureFSM {
  constructor(cfg) { this.cfg = cfg; this.reset(); }
  reset() { this.openN = 0; this.openArea = 0; this.openAt = 0; this.openC = null; this.closedN = 0; }
  push(s, now) {
    const c = this.cfg;
    if (this.openAt && now - this.openAt > c.closeMs) this.reset();
    if (s && s.kind === 'open') {
      this.openN++; this.openAt = now; this.closedN = 0;
      if (this.openN >= c.openN) { this.openArea = Math.max(this.openArea * 0.9, s.area || 0); this.openC = s.cx != null ? { x: s.cx, y: s.cy } : null; }
      return false;
    }
    if (s && s.kind === 'closed' && this.openN >= c.openN) {
      let ok = true;
      if (s.area != null && this.openArea) ok = s.area <= c.shrink * this.openArea && s.area >= 0.08 * this.openArea;
      if (ok && s.cx != null && this.openC && this.openArea) ok = Math.hypot(s.cx - this.openC.x, s.cy - this.openC.y) <= 1.6 * Math.sqrt(this.openArea);
      this.closedN = ok ? this.closedN + 1 : 0;
      if (this.closedN >= 2) { this.reset(); return true; }
      return false;
    }
    if (!s && this.openN < c.openN) this.openN = Math.max(0, this.openN - 1);
    return false;
  }
}

/** classify a blob stat with the cfg thresholds (fallback detector) */
export function classify(st, c) {
  if (!st) return null;
  if (st.areaRatio < 0.12 || st.areaRatio > 2.6) return null;
  if (st.solidity <= c.openSolid && st.areaRatio >= 0.25) return { kind: 'open', area: st.area, cx: st.cx, cy: st.cy };
  if (st.solidity >= c.fistSolid) return { kind: 'closed', area: st.area, cx: st.cx, cy: st.cy };
  return null;
}

/* ---------------- browser feature ---------------- */

const SW = 200;
let small = null, sctx = null, lastSample = 0, fsms = new Map(), model = null, modelState = 'unknown', dbg = { detector: 'none', samples: 0, triggers: 0, last: null };
function ensureSmall(W, H) {
  const sh = Math.max(40, Math.round(SW * H / W));
  if (!small) { small = document.createElement('canvas'); }
  if (small.width !== SW || small.height !== sh) { small.width = SW; small.height = sh; sctx = small.getContext('2d', { willReadFrequently: true }); }
  return sh;
}

async function loadModel() {
  modelState = 'loading';
  const path = CFG.gesture.model || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('handModel') === '1' ? 'models/hand_landmarker.task' : '');
  if (!path) { modelState = 'off'; dbg.detector = 'skin-blob'; return; }
  try {
    const url = new URL('../' + path, import.meta.url).href;
    const r = await fetch(url); if (!r.ok) throw new Error('no hand model (' + r.status + ')');
    const buf = new Uint8Array(await r.arrayBuffer());
    const lib = await import(CFG.libs[0][0]);
    const fs = await lib.FilesetResolver.forVisionTasks(CFG.libs[0][1]);
    model = await lib.HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: buf, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 });
    modelState = 'ready'; dbg.detector = 'model';
  } catch (e) { model = null; modelState = 'absent'; dbg.detector = 'skin-blob'; }
}

function modelSample(now) {
  // model path: nearest hand to any tracked face is not needed; any open/closed hand in view feeds one shared FSM keyed 'm'
  let res; try { res = model.detectForVideo(small, now); } catch (e) { return null; }
  if (!res || !res.landmarks || !res.landmarks.length) return null;
  let best = null;
  for (const L of res.landmarks) { const k = handKind(L); if (k.kind) { best = { kind: k.kind }; if (k.kind === 'open') break; } }
  return best;
}

function runDetect(f) {
  const sh = ensureSmall(f.W, f.H);
  sctx.drawImage(f.ctx.canvas, 0, 0, SW, sh);
  const img = sctx.getImageData(0, 0, SW, sh), d = img.data, k = SW / f.W;
  dbg.samples++;
  if (model) {
    const s = modelSample(f.now); if (!fsms.has('m')) fsms.set('m', new GestureFSM(CFG.gesture));
    dbg.last = s; return fsms.get('m').push(s, f.now);
  }
  const faces = f.tracks.filter((t) => t.state !== 'LEAVE').slice(0, 6).map((t) => ({ id: t.id, x: t.box.x * k, y: t.box.y * k, w: t.box.w * k, h: t.box.h * k }));
  let fire = false;
  for (const fc of faces) {
    const ref = meanYcc(d, SW, sh, fc.x + 0.3 * fc.w, fc.y + 0.45 * fc.h, fc.x + 0.7 * fc.w, fc.y + 0.85 * fc.h); if (!ref) continue;
    const reg = handRegion(fc, SW, sh), others = faces.filter((o) => o !== fc);
    const m = skinMask(d, SW, sh, ref, reg, fc, others), st = blobStat(largestBlob(m, SW, sh, reg), fc.w * fc.h * 0.8);
    const s = classify(st, CFG.gesture); dbg.last = st && { ...st, kind: s && s.kind };
    if (!fsms.has(fc.id)) fsms.set(fc.id, new GestureFSM(CFG.gesture));
    if (fsms.get(fc.id).push(s, f.now)) fire = true;
  }
  for (const id of [...fsms.keys()]) if (id !== 'm' && !faces.some((x) => x.id === id)) fsms.delete(id);
  return fire;
}

registerFeature({
  id: 'gesture',
  init() { if (!FLAGS.gesture) return; photoInit(); loadModel(); window.__v33 = Object.assign(window.__v33 || {}, { photo: (now) => photoTrigger(now == null ? performance.now() : now), gesture: dbg }); },
  onBefore(f) {
    if (!FLAGS.gesture || photoBusy(f.now) || !f.tracks.length || f.now - lastSample < CFG.gesture.sampleMs) return;
    lastSample = f.now;
    if (runDetect(f)) { dbg.triggers++; photoTrigger(f.now); }
  },
  onFrame(f) { if (FLAGS.gesture) photoFrame(f.ctx, f.W, f.H, f.now); },
});

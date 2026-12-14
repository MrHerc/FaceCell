// Pose math (DESIGN_v2 section 2). Owner: W1.
// Conventions: left/right = subject's own left/right. Canonical face space in cm:
// x toward the subject's left, y up, z out of the face. Camera space: x right, y up, z toward the viewer.
// Source px: x right, y DOWN (image coordinates). Canvas px: cover layout + mirror applied.

export const FOV_Y = 63 * Math.PI / 180;
export const focalPx = (sh, fovY = FOV_Y) => (sh / 2) / Math.tan(fovY / 2);
const D2R = Math.PI / 180;

// name -> [x, y, z, frame]. Single source of truth for anchors (2.7). Values are tuned by test/pose_selftest.mjs.
export const ANCHORS = {
  // calibrated on test/portrait.jpg + portrait_rotated.jpg (back-projected landmarks, MediaPipe canonical face, cm)
  foreheadTop: [0, 9.5, -0.5, 'head'],      // LM 10
  hairline: [0, 11.3, -1.8, 'head'],        // hat band centre
  headTop: [0, 15.2, -5.5, 'head'],         // crown, above skull
  noseTip: [0, -1.6, 4.25, 'head'],         // LM 1
  mouthCenter: [0, -3.3, 1.95, 'head'],     // LM 13
  chin: [0, -9.45, 0.7, 'head'],            // LM 152
  leftEye: [4.85, 4.4, -1.6, 'head'],       // LM 263
  rightEye: [-4.85, 4.4, -1.6, 'head'],     // LM 33
  leftTemple: [8.4, 4.1, -7.35, 'head'],    // LM 454
  rightTemple: [-8.4, 4.1, -7.35, 'head'],  // LM 234
  leftEar: [8.9, 0.5, -9.0, 'head'],
  rightEar: [-8.9, 0.5, -9.0, 'head'],
  leftCheek: [4.8, -0.3, 0.4, 'head'],      // LM 425
  rightCheek: [-4.8, -0.3, 0.4, 'head'],    // LM 205
  // v3.3 ear plane: three real 3D points of a side-ear frame (base top, base bottom, tip pointing out and slightly back).
  // Ear pieces fit on these instead of the frontal temple/cheek/eye triangle, which degenerates near yaw 30 (both edges lose their
  // x extent), so the ear now keeps its shape and turns with the head in frontal AND profile views.
  leftEarA: [8.7, 2.6, -8.8, 'head'], leftEarB: [8.9, -2.6, -8.8, 'head'], leftEarC: [15.0, 3.6, -11.4, 'head'],
  rightEarA: [-8.7, 2.6, -8.8, 'head'], rightEarB: [-8.9, -2.6, -8.8, 'head'], rightEarC: [-15.0, 3.6, -11.4, 'head'],
  neckBase: [0, -16.0, -4.0, 'head'],       // chin + 0.35 face heights
  leftShoulder: [19.0, -18.0, -5.0, 'body'],
  rightShoulder: [-19.0, -18.0, -5.0, 'body'],
  chestCenter: [0, -30.0, -3.0, 'body'],
  hemCenter: [0, -46.0, -3.0, 'body'],
};
export const TEMPLE_SPAN_CM = 16.8; // |leftTemple - rightTemple|
export const ANCHOR_NAMES = Object.keys(ANCHORS);
// Landmark index that matches an anchor (used by the self-test)
export const ANCHOR_LM = { foreheadTop: 10, chin: 152, noseTip: 1, leftTemple: 454, rightTemple: 234, leftEye: 263, rightEye: 33 };

// ---------- small matrix helpers (row-major 3x3 in Float32Array(9)) ----------
const rx = (p) => [1, 0, 0, 0, Math.cos(p), -Math.sin(p), 0, Math.sin(p), Math.cos(p)]; // not used for decomposition
function mul(a, b) {
  const o = new Float32Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}
// yaw about y (nose -> +x), pitch about x (nose -> +y), roll about z (up -> +x)
const Ry = (y) => Float32Array.of(Math.cos(y), 0, Math.sin(y), 0, 1, 0, -Math.sin(y), 0, Math.cos(y));
const Rxp = (p) => Float32Array.of(1, 0, 0, 0, Math.cos(p), -Math.sin(p), 0, Math.sin(p), Math.cos(p));
const Rz = (r) => Float32Array.of(Math.cos(r), Math.sin(r), 0, -Math.sin(r), Math.cos(r), 0, 0, 0, 1);
export function rotFromAngles(yaw, pitch, roll) { return mul(Rz(roll), mul(Ry(yaw), Rxp(pitch))); }

export function anglesFromR(R) {
  const nx = R[2], ny = R[5], nz = R[8];   // R * (0,0,1) = column 2
  const ux = R[1], uy = R[4];              // R * (0,1,0) = column 1
  return { yaw: Math.atan2(nx, nz), pitch: Math.atan2(ny, Math.hypot(nx, nz)), roll: Math.atan2(ux, uy) };
}

function toQuat(R) {
  const t = R[0] + R[4] + R[8]; let w, x, y, z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = s / 4; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = s / 4; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = s / 4; }
  const n = Math.hypot(w, x, y, z) || 1; return [w / n, x / n, y / n, z / n];
}
function fromQuat(q) {
  const [w, x, y, z] = q;
  return Float32Array.of(1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y));
}
function nlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  const q = [a[0] + (s * b[0] - a[0]) * t, a[1] + (s * b[1] - a[1]) * t, a[2] + (s * b[2] - a[2]) * t, a[3] + (s * b[3] - a[3]) * t];
  const n = Math.hypot(...q) || 1; return q.map((v) => v / n);
}

// ---------- pose from detector face ----------
// m: 16 floats. Returns FacePose or null.
export function poseFromMatrix(mIn, sw, sh, f) {
  let m = mIn;
  if (Math.abs(m[3]) + Math.abs(m[7]) + Math.abs(m[11]) > 1e-3) { // row-major data: transpose to column-major
    m = Float32Array.of(m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]);
  }
  const sc = Math.hypot(m[0], m[1], m[2]);
  const d = -m[14];
  if (!(sc > 1e-6) || !(d > 1)) return null;
  const R = Float32Array.of(m[0] / sc, m[4] / sc, m[8] / sc, m[1] / sc, m[5] / sc, m[9] / sc, m[2] / sc, m[6] / sc, m[10] / sc);
  return makePose(R, sc, sw / 2 + f * m[12] / d, sh / 2 - f * m[13] / d, d, f, sw, sh, true);
}

function makePose(R, sc, ox, oy, d, f, sw, sh, fromMatrix) {
  const a = anglesFromR(R);
  return { R, sc, ox, oy, d, f, sw, sh, t: [(ox - sw / 2) * d / f, -(oy - sh / 2) * d / f, -d], pxPerCm: f / d * sc, yaw: a.yaw, pitch: a.pitch, roll: a.roll, fromMatrix };
}

// Landmark fallback (2.5). landmarks: Float32Array(478*3) normalized (x,y of the source frame, z relative to width).
export function poseFromLandmarks(L, sw, sh, f) {
  const P = (i) => [L[i * 3] * sw, -L[i * 3 + 1] * sh, -L[i * 3 + 2] * sw]; // x right, y up, z toward viewer
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const cr = P(234), cl = P(454), top = P(10), chin = P(152);
  const span = sub(cl, cr);
  const xa = nrm(span), y0 = nrm(sub(top, chin));
  const za = nrm(cross(xa, y0));
  const ya = cross(za, xa);
  const R = Float32Array.of(xa[0], ya[0], za[0], xa[1], ya[1], za[1], xa[2], ya[2], za[2]);
  // The temple midpoint is canonical a = (0, 4.1, -7.35). Its distance follows from the measured span; solve t exactly
  // (camera point of the midpoint minus R*a), so the projection of the midpoint is exact.
  const ppcMid = Math.hypot(span[0], span[1]) / TEMPLE_SPAN_CM;             // image-plane span at the midpoint depth
  const Dm = f / ppcMid;
  const mx = (cr[0] + cl[0]) / 2, myImg = -(cr[1] + cl[1]) / 2;
  const a = [0, 4.1, -7.35];
  const Ra = [R[0] * a[0] + R[1] * a[1] + R[2] * a[2], R[3] * a[0] + R[4] * a[1] + R[5] * a[2], R[6] * a[0] + R[7] * a[1] + R[8] * a[2]];
  const tx = (mx - sw / 2) * Dm / f - Ra[0], ty = -(myImg - sh / 2) * Dm / f - Ra[1], tz = -Dm - Ra[2];
  const d = -tz;
  return makePose(R, 1, sw / 2 + f * tx / d, sh / 2 - f * ty / d, d, f, sw, sh, false);
}

// Same pose translated by (dx,dy) source px (used for motion prediction); keeps t consistent.
export function shiftPose(P, dx, dy) {
  const ox = P.ox + dx, oy = P.oy + dy;
  return Object.assign({}, P, { ox, oy, t: [(ox - P.sw / 2) * P.d / P.f, -(oy - P.sh / 2) * P.d / P.f, -P.d] });
}

export function derivePose(face, sw, sh, opt = {}) {
  const f = focalPx(sh, opt.fovY || FOV_Y);
  let P = face.matrix ? poseFromMatrix(face.matrix, sw, sh, f) : null;
  if (face.landmarks && (!P || opt.crossCheck)) {
    const Lp = poseFromLandmarks(face.landmarks, sw, sh, f);
    if (!P) return Lp;
    let dy = Math.abs(P.yaw - Lp.yaw); if (dy > Math.PI) dy = 2 * Math.PI - dy;
    if (dy > 25 * D2R) return Lp;
  }
  return P;
}

// ---------- projection ----------
// layout: { ox, oy, dw, dh } cover transform source -> canvas. out: {x,y,depth}
function projectCam(P, cx, cy, cz, layout, mirror, out) {
  // (cx,cy,cz): camera-axes offset from the canonical origin in cm (already rotated, not yet scaled)
  const sc = P.sc, z = P.d - cz * sc;
  const tx = P.t[0], ty = P.t[1]; // camera-space translation in cm (B1: project from camera space)
  const zz = z > 1 ? z : 1;
  const u = P.sw / 2 + P.f * (tx + cx * sc) / zz;
  const v = P.sh / 2 - P.f * (ty + cy * sc) / zz;
  out.x = mirror ? layout.ox + (1 - u / P.sw) * layout.dw : layout.ox + (u / P.sw) * layout.dw;
  out.y = layout.oy + (v / P.sh) * layout.dh;
  out.depth = z;
  return out;
}
export function project(P, a, layout, mirror, out = { x: 0, y: 0, depth: 0 }) {
  const R = P.R;
  return projectCam(P, R[0] * a[0] + R[1] * a[1] + R[2] * a[2], R[3] * a[0] + R[4] * a[1] + R[5] * a[2], R[6] * a[0] + R[7] * a[1] + R[8] * a[2], layout, mirror, out);
}

// All anchors for a face, body anchors rotated with the (weaker) body pose about neckBase (2.8)
export function computeAnchors(P, body, layout, mirror) {
  const R = P.R, nb = ANCHORS.neckBase;
  const Rb = mul(Rz(body.roll || 0), Ry(body.yaw || 0));
  const out = {};
  for (const name of ANCHOR_NAMES) {
    const a = ANCHORS[name], o = { x: 0, y: 0, depth: 0 };
    if (a[3] === 'body') {
      const dx = a[0] - nb[0], dy = a[1] - nb[1], dz = a[2] - nb[2];
      const hx = R[0] * nb[0] + R[1] * nb[1] + R[2] * nb[2], hy = R[3] * nb[0] + R[4] * nb[1] + R[5] * nb[2], hz = R[6] * nb[0] + R[7] * nb[1] + R[8] * nb[2];
      projectCam(P, hx + Rb[0] * dx + Rb[1] * dy + Rb[2] * dz, hy + Rb[3] * dx + Rb[4] * dy + Rb[5] * dz, hz + Rb[6] * dx + Rb[7] * dy + Rb[8] * dz, layout, mirror, o);
    } else project(P, a, layout, mirror, o);
    out[name] = o;
  }
  return out;
}

// Face oval in canvas px (used to clip body pieces, 3). 24-pt ellipse projected with the head pose, scaled `k`.
export function faceOval(P, layout, mirror, k = 1.04, n = 24) {
  const pts = new Float32Array(n * 2), o = { x: 0, y: 0, depth: 0 }, a = [0, 0, 3];
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2;
    a[0] = 7.2 * Math.cos(t) * k; a[1] = (9.5 * Math.sin(t) - 1) * k; a[2] = 3;
    project(P, a, layout, mirror, o); pts[i * 2] = o.x; pts[i * 2 + 1] = o.y;
  }
  return pts;
}

// ---------- FaceFrame ----------
const BS0 = Object.freeze({});
// s: { id, costume, state, stateT, age, sinceSeen, pose, body:{yaw,roll}, vel, bs, dpr, quality }
export function buildFaceFrame(s, layout, mirror) {
  const P = s.pose;
  const anchors = computeAnchors(P, s.body || { yaw: 0, roll: 0 }, layout, mirror);
  const lt = anchors.leftTemple, rt = anchors.rightTemple;
  const faceW = Math.hypot(lt.x - rt.x, lt.y - rt.y);
  const oval = faceOval(P, layout, mirror);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < oval.length; i += 2) { x0 = Math.min(x0, oval[i]); x1 = Math.max(x1, oval[i]); y0 = Math.min(y0, oval[i + 1]); y1 = Math.max(y1, oval[i + 1]); }
  const bs = s.bs || BS0;
  const g = (n) => bs[n] || 0;
  const u = [P.R[1], P.R[4]];
  return {
    id: s.id, costume: s.costume, state: s.state || 'ACTIVE', stateT: s.stateT || 0, age: s.age || 0, sinceSeen: s.sinceSeen || 0,
    pose: P, yawDeg: P.yaw / D2R, pitchDeg: P.pitch / D2R, rollDeg: P.roll / D2R,
    rollScreen: Math.atan2((mirror ? -1 : 1) * u[0], u[1]),
    anchors, faceW, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, oval,
    vel: s.vel || { x: 0, y: 0, rollScreen: 0, scale: 0 },
    bs, smile: (g('mouthSmileLeft') + g('mouthSmileRight')) / 2, jaw: g('jawOpen'), brow: g('browInnerUp'),
    blinkL: g('eyeBlinkLeft'), blinkR: g('eyeBlinkRight'),
    // MediaPipe/ARKit blendshape names refer to the subject's own eyes (eyeBlinkLeft = subject's left eye), mirror-independent.
    // shortcut: assumed from the ARKit convention, not yet verified on a real wink; verify with the camera test.
    // ?wink=swap (CFG.winkSwap, passed as s.winkSwap) swaps them after the real-camera check.
    blinkSubjectLeft: g(s.winkSwap ? 'eyeBlinkRight' : 'eyeBlinkLeft'), blinkSubjectRight: g(s.winkSwap ? 'eyeBlinkLeft' : 'eyeBlinkRight'),
    dpr: s.dpr || 1, quality: s.quality || 0, depth: anchors.noseTip.depth,
  };
}

// Build a 4x4 column-major matrix for a pose (used by mocks and the self-test)
export function matrixFromPose(yaw, pitch, roll, cxPx, cyPx, pxPerCm, sw, sh, fovY = FOV_Y) {
  const f = focalPx(sh, fovY), R = rotFromAngles(yaw, pitch, roll), d = f / pxPerCm;
  const tx = (cxPx - sw / 2) * d / f, ty = -(cyPx - sh / 2) * d / f;
  return Float32Array.of(R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, tx, ty, -d, 1);
}

// ---------- smoothing ----------
const alphaOf = (dt, cutoff) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / Math.max(dt, 1e-3)); };
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1) { this.mc = minCutoff; this.b = beta; this.dc = dCutoff; this.x = null; this.dx = 0; }
  filter(v, dt) {
    if (this.x === null) { this.x = v; return v; }
    const d = (v - this.x) / Math.max(dt, 1e-3);
    this.dx += (d - this.dx) * alphaOf(dt, this.dc);
    this.x += (v - this.x) * alphaOf(dt, this.mc + this.b * Math.abs(this.dx));
    return this.x;
  }
}

// Smoothed pose for one track. update(P, dt) on every detection; get() returns the smoothed FacePose.
// Scalar units: position px (beta scaled for px/s), scale px/cm. Rotation: quaternion nlerp with speed-adaptive alpha.
export class PoseSmoother {
  constructor(cfg = {}) {
    this.mc = cfg.minCutoff || 1.2; this.beta = cfg.beta || 0.02;
    // v3.1 (owner: costumes move WITH the person): position filter min cutoff 1.7, beta 0.05 (was 1.2 / 0.01). At 15 detections/s and
    // 400 px/s walking the lag falls from 9.6 px (24 ms) to 2.7 px (7 ms); still-jitter 0.39 -> 0.46 px (test/fix3_lag.mjs). Scale unchanged.
    this.fx = new OneEuro(1.7, 0.05); this.fy = new OneEuro(1.7, 0.05); this.fs = new OneEuro(this.mc, 0.4);
    this.q = null; this.P = null; this.vel = { x: 0, y: 0, rollScreen: 0, scale: 0 }; this.prevRoll = 0;
  }
  update(P, dt) {
    dt = Math.min(Math.max(dt, 1 / 120), 0.5);
    const q = toQuat(P.R);
    if (!this.q) { this.q = q; } else {
      let dot = Math.abs(this.q[0] * q[0] + this.q[1] * q[1] + this.q[2] * q[2] + this.q[3] * q[3]); dot = Math.min(1, dot);
      const speed = 2 * Math.acos(dot) / dt;
      this.q = nlerp(this.q, q, alphaOf(dt, this.mc + 0.8 * speed));
    }
    const ox = this.fx.filter(P.ox, dt), oy = this.fy.filter(P.oy, dt);
    const ppc = this.fs.filter(P.pxPerCm, dt);
    const R = fromQuat(this.q), d = P.f / ppc;
    const S = makePose(R, 1, ox, oy, d, P.f, P.sw, P.sh, P.fromMatrix);
    const first = !this.P;
    this.P = S;
    this.vel.x = this.fx.dx; this.vel.y = this.fy.dx;               // source px/s
    this.vel.scale = this.fs.dx / Math.max(ppc, 1e-3);
    const rs = S.roll; this.vel.rollScreen = first ? 0 : (rs - this.prevRoll) / dt; this.prevRoll = rs;
    return S;
  }
  get() { return this.P; }
}

// ---------- mock face for labs (no camera) ----------
// opts: { W, H, mirror, costume, yaw, pitch, roll (deg), size (px face width), x, y (canvas px), blendshapes, state, stateT, age, dpr, id }
export function mockFace(i, t, opts = {}) {
  const W = opts.W || 1920, H = opts.H || 1080, mirror = opts.mirror !== false;
  const layout = opts.layout || { ox: 0, oy: 0, dw: W, dh: H };
  const n = opts.count || 1, ts = t / 1000;
  const size = opts.size || (110 + (i * 53) % 260);                       // temple-to-temple px
  const cx = opts.x != null ? opts.x : W * (i + 0.5) / n, cy = opts.y != null ? opts.y : H * (0.42 + 0.06 * Math.sin(ts + i));
  const yaw = (opts.yaw != null ? opts.yaw : 60 * Math.sin(ts * 0.6 + i)) * D2R;
  const pitch = (opts.pitch != null ? opts.pitch : 10 * Math.sin(ts * 0.5 + i * 2)) * D2R;
  const roll = (opts.roll != null ? opts.roll : 8 * Math.sin(ts * 0.8 + i * 3)) * D2R;
  const pxPerCm = size / TEMPLE_SPAN_CM;
  const m = matrixFromPose(yaw, pitch, roll, mirror ? W - cx : cx, cy, pxPerCm, layout.dw, layout.dh);
  const P = poseFromMatrix(m, layout.dw, layout.dh, focalPx(layout.dh));
  const bs = opts.blendshapes || mockBlend(i, ts);
  return buildFaceFrame({
    id: opts.id != null ? opts.id : i + 1, costume: opts.costume, state: opts.state || 'ACTIVE', stateT: opts.stateT || 0,
    age: opts.age != null ? opts.age : t, sinceSeen: 0, pose: P, body: { yaw: P.yaw * 0.35, roll: P.roll * 0.5 },
    vel: { x: 0, y: 0, rollScreen: 0, scale: 0 }, bs, dpr: opts.dpr || 1, quality: 0,
  }, layout, mirror);
}
export function mockBlend(i, ts) {
  const ph = Math.floor((ts / 2 + i) % 4), k = 0.5 + 0.5 * Math.sin(ts * 3 + i);
  return {
    mouthSmileLeft: ph === 0 ? k : 0.05, mouthSmileRight: ph === 0 ? k : 0.05, jawOpen: ph === 1 ? k : 0.02,
    browInnerUp: ph === 2 ? k : 0.05, eyeBlinkLeft: ph === 3 ? k : 0.05, eyeBlinkRight: 0.05,
  };
}

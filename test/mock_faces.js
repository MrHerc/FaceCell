// Mock detector results for ?mock=N (no camera, no model). Produces the same `result` shape as detector.js,
// with synthetic transformation matrices, so tracker, pose, renderer and reactions are all exercised.
import { matrixFromPose, mockBlend, TEMPLE_SPAN_CM } from '../js/pose.js';

// face i % 9 runs one scripted reaction when opts.script is set (?mockScript=all)
const SCRIPTS = ['smile', 'jaw', 'brow', 'winkL', 'winkR', 'shake', 'nod', 'zzz', 'puff'];
// opts: { yaw (deg, fixed), smileAll, far, size, script }
export function mockResult(n, tMs, sw, sh, opts = {}) {
  const ts = tMs / 1000, faces = [];
  const cols = n <= 5 ? n : 5, rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) {
    const size = opts.size || (opts.far ? 60 : 60 + (i * 38) % 360);          // px temple-to-temple in the source
    let cx, cy;
    if (opts.far) { cx = sw * 0.12; cy = sh * 0.2; }
    else { const c = i % cols, r = Math.floor(i / cols); cx = sw * (c + 0.5) / cols + 25 * Math.sin(ts * 0.7 + i); cy = sh * (r + 0.55) / rows + 15 * Math.sin(ts * 0.9 + i * 2); }
    let yawDeg = opts.yaw != null ? opts.yaw : 60 * Math.sin(ts * 0.6 + i), pitchDeg = 10 * Math.sin(ts * 0.5 + i * 2);
    const scr = opts.script ? SCRIPTS[i % SCRIPTS.length] : null;
    // scripted expression: 1.6 s "on" every 4 s, so hysteresis (on 0.6 / off 0.3) and cooldowns are exercised
    const onPh = scr && (ts % 4) < 1.6;
    if (scr === 'shake') yawDeg = onPh ? 25 * Math.sin(ts * 2 * Math.PI * 2.5) : 0;
    if (scr === 'nod') pitchDeg = onPh ? 15 * Math.sin(ts * 2 * Math.PI * 2.5) : 0;
    if (scr === 'shake' || scr === 'nod') { if (scr === 'nod') yawDeg = 0; else pitchDeg = 0; }
    const yaw = yawDeg * Math.PI / 180;
    const pitch = pitchDeg * Math.PI / 180, roll = 8 * Math.sin(ts * 0.8 + i * 3) * Math.PI / 180;
    const matrix = matrixFromPose(yaw, pitch, roll, cx, cy, size / TEMPLE_SPAN_CM, sw, sh);
    const bw = size * 1.05, bh = bw * 1.3;
    let bs = opts.smileAll ? { mouthSmileLeft: 0.9, mouthSmileRight: 0.9 } : mockBlend(i, ts);
    if (scr) {
      const v = onPh ? 0.9 : 0.05, z = { mouthSmileLeft: 0.05, mouthSmileRight: 0.05, jawOpen: 0.02, browInnerUp: 0.05, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05, cheekPuff: 0.02 };
      if (scr === 'smile') { z.mouthSmileLeft = v; z.mouthSmileRight = v; }
      if (scr === 'jaw') z.jawOpen = v;
      if (scr === 'brow') z.browInnerUp = v;
      if (scr === 'winkL') z.eyeBlinkLeft = (ts % 4) < 0.35 ? 0.9 : 0.05;      // 350 ms wink (150-600 ms window)
      if (scr === 'winkR') z.eyeBlinkRight = (ts % 4) < 0.35 ? 0.9 : 0.05;
      if (scr === 'zzz') { z.eyeBlinkLeft = v; z.eyeBlinkRight = v; }
      if (scr === 'puff') z.cheekPuff = v;
      bs = z;
    }
    faces.push({ landmarks: null, matrix, blendshapes: bs, bald: null, from: 'full',
      box: [(cx - bw / 2) / sw, (cy - bh / 2) / sh, (cx + bw / 2) / sw, (cy + bh / 2) / sh] });
  }
  return { type: 'result', ts: tMs, jobs: [{ kind: 'full', rect: [0, 0, sw, sh], faces, ms: 1 }], detectMs: 3, skipped: 0, mask: null };
}

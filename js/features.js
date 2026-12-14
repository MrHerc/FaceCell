// v3.3 feature hook point. Feature modules live in their own file and register themselves here; the list is empty by default,
// so app.js behaviour is unchanged. Contract: see HANDOVER_V33_I0.md.
//
// A feature is { id, init?(ctx), onFrame?(ctx, dt) }. Registration (one line in the importing file, or in app.js's feature list):
//   import { registerFeature } from './features.js';  registerFeature({ id: 'gesture', init(ctx) {...}, onFrame(ctx, dt) {...} });
// A throwing feature is disabled after the first error (logged once); it never breaks the frame.

const features = [];

export function registerFeature(f) {
  if (!f || !f.id || features.some((x) => x.id === f.id)) { console.warn('registerFeature ignored:', f && f.id); return false; }
  features.push({ ...f, dead: false });
  return true;
}
export const listFeatures = () => features.map((f) => f.id);

/** Per-track contract (one entry per confirmed tracked face, rebuilt each frame from the tracker's face frames).
 *  Units: canvas px (mirror already applied), angles in degrees. Fields marked "A fills" are null until detector/tracker work lands;
 *  consumers must treat null as "unknown".
 *  { id: number,                       stable track id
 *    box: { x, y, w, h },              face oval bounding box
 *    eyes: { l: {x,y}, r: {x,y} },     eye points (screen left/right, after mirror)
 *    roll: number, yaw: number,        head roll / yaw, degrees
 *    confidence: number|null,          0..1 detector confidence (A fills)
 *    hairScore: number|null,           0..1 hair coverage above the forehead, low = bald (A fills)
 *    state: string,                    ENTER | ACTIVE | LEAVE
 *    costume: string|null }            costume key */
export function trackOf(ff) {
  const a = ff.anchors || {};
  const pt = (p) => (p ? { x: p.x, y: p.y } : null);
  return {
    id: ff.id, box: ff.box, eyes: { l: pt(a.leftEye), r: pt(a.rightEye) },
    roll: ff.rollDeg, yaw: ff.yawDeg,
    bb: ff.bb || null,                  // painted costume bbox [x0, y0, x1, y1] (v3.3 F), null when none
    confidence: ff.confidence != null ? ff.confidence : null, hairScore: ff.hairScore != null ? ff.hairScore : null,
    state: ff.state, costume: ff.costumeKey || null,
    // v3.3 C additions (read-only views of the face frame)
    sparseHair: ff.sparseHair != null ? ff.sparseHair : null, pitch: ff.pitchDeg != null ? ff.pitchDeg : null,
    headTop: a.headTop ? { x: a.headTop.x, y: a.headTop.y } : null, faceW: ff.faceW,
    hasHat: !!(ff.costume && ff.costume.pieces && ff.costume.pieces.some((p) => !p.kind && p.anchors && p.anchors[2] === 'headTop')),
  };
}

/** Context passed to features: { ctx (2D canvas context), W, H, tracks: [track], headcount, now (ms), state, flags }.
 *  The same object is reused each frame; do not keep references to `tracks` across frames. */
const fctx = { ctx: null, W: 0, H: 0, tracks: [], headcount: 0, now: 0, state: null, flags: null };

function run(f, name, ...args) {
  if (f.dead || typeof f[name] !== 'function') return;
  try { f[name](...args); } catch (e) { f.dead = true; console.warn('feature disabled after error:', f.id, name, e); }
}

/** Called once from app.js after scenes load. base = { ctx, state, flags } */
export function initFeatures(base) {
  Object.assign(fctx, base);
  for (const f of features) run(f, 'init', fctx);
  return fctx;
}

function fill(base, ffs, W, H, now) {
  Object.assign(fctx, base);
  fctx.W = W; fctx.H = H; fctx.now = now;
  fctx.tracks.length = 0;
  for (const ff of ffs) fctx.tracks.push(trackOf(ff));
  fctx.headcount = fctx.tracks.length;   // A may later replace this with a person count that includes non-face bodies
}

/** Called every rendered frame from app.js with the tracker's face frames (ffs). dt in seconds. */
export function onFrame(base, dt, ffs, W, H, now) {
  if (!features.length) return;
  fill(base, ffs, W, H, now);
  for (const f of features) run(f, 'onFrame', fctx, dt);
}

/** v3.3 C: called just BEFORE the costumes are drawn (video, scenes, snow, frame and detection overlay are already on the canvas).
 *  A feature's onBefore draws things that must sit under the costume layer. Same ctx object as onFrame. */
export function onBefore(base, dt, ffs, W, H, now) {
  if (!features.length) return;
  fill(base, ffs, W, H, now);
  for (const f of features) run(f, 'onBefore', fctx, dt);
}

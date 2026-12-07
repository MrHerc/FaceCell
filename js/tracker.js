// Face tracking by nearest-centroid matching. Each track owns a costume that stays
// stable while the face is tracked (and for holdMs after it is lost).
// Positions are stored as flat arrays: target (t) set by detection, current (c) eased every frame (EMA).

// MediaPipe FaceLandmarker indices for the points we use
export const KEYS = ['top', 'chin', 'nose', 'eA', 'eB', 'mouth', 'fl', 'fr', 'cl', 'cr'];
export const LM = { top: 10, chin: 152, nose: 1, eA: 33, eB: 263, mouth: 13, fl: 234, fr: 454, cl: 205, cr: 425 };
const K = Object.fromEntries(KEYS.map((k, i) => [k, i]));

export class Tracker {
  constructor(cfg, costumeCount) {
    this.cfg = cfg;
    this.n = costumeCount;
    this.tracks = [];
    this.nextId = 1;
  }

  // faces: [{ pts: Float32Array(20) in canvas px, smile: 0..1 }]
  update(faces, now, W, onNew) {
    const used = new Set();
    const pairs = [];
    faces.forEach((f, fi) => this.tracks.forEach((t, ti) => {
      const d = Math.hypot(f.pts[K.nose * 2] - t.t[K.nose * 2], f.pts[K.nose * 2 + 1] - t.t[K.nose * 2 + 1]);
      if (d < this.cfg.match * W) pairs.push([d, fi, ti]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const faceTrack = new Array(faces.length).fill(null);
    const usedT = new Set();
    for (const [, fi, ti] of pairs) {
      if (used.has(fi) || usedT.has(ti)) continue;
      used.add(fi); usedT.add(ti);
      faceTrack[fi] = this.tracks[ti];
    }
    faces.forEach((f, fi) => {
      let tr = faceTrack[fi];
      if (!tr) {
        tr = { id: this.nextId++, cos: this.pickCostume(now), t: new Float32Array(f.pts), c: new Float32Array(f.pts), born: now, lastSeen: now, smile: 0, smileAt: 0 };
        this.tracks.push(tr);
        if (onNew) onNew(tr);
      } else {
        tr.t.set(f.pts);
      }
      tr.lastSeen = now;
      tr.smile = f.smile || 0;
      // Bald heuristic: BALD_FRAMES consecutive "forehead-like" detections switch the track to the sun costume for good.
      if (f.bald === true) tr.baldN = (tr.baldN || 0) + 1; else if (f.bald === false) tr.baldN = 0;
      if (!tr.sun && (tr.baldN || 0) >= this.cfg.baldFrames) { tr.sun = true; tr.cos = this.n; if (onNew) onNew(tr); }
    });
    this.tracks = this.tracks.filter((t) => now - t.lastSeen <= this.cfg.holdMs);
  }

  pickCostume(now) {
    const counts = new Array(this.n).fill(0);
    this.tracks.forEach((t) => { if (t.cos < this.n && now - t.lastSeen <= this.cfg.holdMs) counts[t.cos]++; });
    const min = Math.min(...counts);
    const pool = counts.map((c, i) => (c === min ? i : -1)).filter((i) => i >= 0);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ease current points toward target (call every render frame)
  step() {
    const k = this.cfg.ema;
    for (const t of this.tracks) for (let i = 0; i < t.c.length; i++) t.c[i] += (t.t[i] - t.c[i]) * k;
  }

  visible(now) {
    return this.tracks.filter((t) => now - t.lastSeen <= this.cfg.holdMs);
  }

  // true when at least one face was detected within the last ms
  active(now, ms) {
    return this.tracks.some((t) => now - t.lastSeen <= ms);
  }
}

// derived geometry of a track's current pose
export function pose(t) {
  const c = t.c;
  const p = (k) => [c[K[k] * 2], c[K[k] * 2 + 1]];
  let a = p('eA'), b = p('eB');
  if (a[0] > b[0]) [a, b] = [b, a]; // left-most first, regardless of mirroring
  const fl = p('fl'), fr = p('fr');
  return {
    top: p('top'), chin: p('chin'), nose: p('nose'), mouth: p('mouth'), cl: p('cl'), cr: p('cr'),
    eyes: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    fw: Math.hypot(fl[0] - fr[0], fl[1] - fr[1]),
    roll: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}

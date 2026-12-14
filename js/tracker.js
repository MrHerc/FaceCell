// Tracker, detection merge and job scheduler (DESIGN_v2 sections 4.3 and 5). Owner: W1.
import { derivePose, PoseSmoother, buildFaceFrame, shiftPose } from './pose.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// v3.3 plausibility gate. The landmark mesh always looks like a face, but on an object it is distorted: features out of order along the
// head axis (eyes, nose, mouth, chin), eye span or mouth width out of proportion, nose far off the eye line. Axis = forehead (10) -> chin (152),
// so roll is free. Bounds are loose on purpose (yaw, tilt, beards, open mouth); second-chance faces use tighter bounds.
// shortcut: no texture/colour cue, a very face-like poster still passes (the static-ghost fade handles it after ghostMs).
export function facePlausible(L, sw, sh, low) {
  const P = (i) => [L[i * 3] * sw, L[i * 3 + 1] * sh];
  const top = P(10), chin = P(152), H = Math.hypot(chin[0] - top[0], chin[1] - top[1]);
  if (!(H > 8)) return false;
  const ux = (chin[0] - top[0]) / H, uy = (chin[1] - top[1]) / H, rx = -uy, ry = ux;
  const T = (p) => ((p[0] - top[0]) * ux + (p[1] - top[1]) * uy) / H, S = (p) => ((p[0] - top[0]) * rx + (p[1] - top[1]) * ry) / H;
  const eR = P(33), eL = P(263), nose = P(1), mL = P(61), mR = P(291), lipU = P(13), lipD = P(14);
  const eyeT = (T(eR) + T(eL)) / 2, noseT = T(nose), mouthT = (T(lipU) + T(lipD)) / 2;
  const io = Math.abs(S(eL) - S(eR)), mw = Math.abs(S(mL) - S(mR));
  if (io < 0.18 || io > 1.0) return false;                                 // eye span / head height
  if (eyeT < 0.1 || eyeT > 0.62) return false;
  if (noseT < eyeT + (low ? 0.08 : 0.04) || noseT > 0.9) return false;
  if (mouthT < noseT + (low ? 0.05 : 0.02) || mouthT > 0.97) return false;
  if (mw < 0.3 * io || mw > 1.8 * io) return false;                        // mouth width / eye span
  if (Math.abs(T(eR) - T(eL)) > 0.5 * io) return false;                    // eyes level along the head axis (roll is already removed by the axis)
  const mid = (S(eR) + S(eL)) / 2;
  if (Math.abs(S(nose) - mid) > (low ? 0.5 : 0.8) * io) return false;      // nose between the eyes (yaw moves it, not out of the eye span)
  return true;
}

// jaw width (landmarks 172/397, lower cheeks) / cheek width (234/454): wider jaw relative to cheeks reads as a squarer, more masculine face. Coarse, uncalibrated.
function jawRatio(L, sw, sh) {
  const D = (a, b) => Math.hypot((L[a * 3] - L[b * 3]) * sw, (L[a * 3 + 1] - L[b * 3 + 1]) * sh);
  const c = D(234, 454); return c > 8 ? D(172, 397) / c : 0;
}

// ---------- merge detections from all jobs of one result ----------
export function mergeDetections(jobs, sw, sh, cfg, tracks = []) {
  const all = [], byId = new Map(tracks.map((t) => [t.id, t]));
  for (const j of jobs) for (const f of j.faces) {
    const w = (f.box[2] - f.box[0]) * sw, h = (f.box[3] - f.box[1]) * sh;
    if (!(w > 8 && h > 8)) continue;
    if (j.kind === 'roi' && byId.has(j.id)) {                                  // M7: a ROI job must confirm the SAME face
      const t = byId.get(j.id), side = Math.max(t.w, t.h), r = w / t.w;
      const pc = Math.hypot((f.box[0] + f.box[2]) / 2 * sw - t.cx, (f.box[1] + f.box[3]) / 2 * sh - t.cy);
      if (pc > 0.6 * side || r < 0.6 || r > 1.6) continue;
      if (f.low && (pc > 0.35 * side || r < 0.8 || r > 1.25)) continue;     // v3.2: a second-chance fit must match the track's size and place (a part-face fit shrank a 300 px face, qa_v3 six faces)
    }
    if (j.kind === 'tile') {                                                 // v3.2: a tile fit inside a much larger tracked face is a fragment of it (low minPres let these through and shrank a 300 px face, qa_v3 six faces)
      const fx = (f.box[0] + f.box[2]) / 2 * sw, fy = (f.box[1] + f.box[3]) / 2 * sh;
      if (tracks.some((t) => t.w > 1.4 * w && Math.abs(fx - t.cx) < t.w / 2 && Math.abs(fy - t.cy) < t.h / 2)) continue;
    }
    const asp = w / h;
    if (asp < 0.4 || asp > 1.7) continue;                                    // sanity: aspect (v3.2: was 0.45-1.5; tilted heads widen the landmark box)
    if (f.box[0] < -0.05 || f.box[1] < -0.05 || f.box[2] > 1.05 || f.box[3] > 1.05) continue;
    if (f.landmarks && f.landmarks.length >= 264 * 3) {                      // sanity: inter-ocular / width
      const L = f.landmarks, io = Math.hypot((L[263 * 3] - L[33 * 3]) * sw, (L[263 * 3 + 1] - L[33 * 3 + 1]) * sh) / w;
      if (io < (f.low ? 0.22 : 0.15) || io > 0.7) continue;                  // v3.2: was 0.2-0.62; a yawed head has a short eye span, second-chance faces stay strict
      if (cfg.plaus !== false && !facePlausible(f.landmarks, sw, sh, !!f.low)) continue;   // v3.3: bags, posters, coats
    }
    all.push({ f, w, h, cx: (f.box[0] + f.box[2]) / 2 * sw, cy: (f.box[1] + f.box[3]) / 2 * sh, from: f.from || j.kind });
  }
  const far = (d) => d.w < cfg.farFrac * sw;
  const rank = (d) => (far(d) ? { roi: 0, tile: 1, full: 2 } : { roi: 0, full: 1, tile: 2 })[d.from] ?? 3;
  all.sort((a, b) => rank(a) - rank(b));
  const kept = [];
  for (const d of all) {
    let dup = false;
    for (const k of kept) {
      const ix = Math.max(0, Math.min(d.cx + d.w / 2, k.cx + k.w / 2) - Math.max(d.cx - d.w / 2, k.cx - k.w / 2));
      const iy = Math.max(0, Math.min(d.cy + d.h / 2, k.cy + k.h / 2) - Math.max(d.cy - d.h / 2, k.cy - k.h / 2));
      const inter = ix * iy, iou = inter / (d.w * d.h + k.w * k.h - inter);
      if (iou > 0.4 || Math.hypot(d.cx - k.cx, d.cy - k.cy) < 0.5 * Math.min(d.w, k.w)) { dup = true; break; }
      // v3: a small "face" whose centre lies inside a larger face box is a fragment of it (a tile cut through the big face)
      const big = d.w < k.w ? k : d.w > k.w ? d : null;
      if (big && Math.abs((big === k ? d : k).cx - big.cx) < big.w / 2 && Math.abs((big === k ? d : k).cy - big.cy) < big.h / 2) { if (big === k) { dup = true; break; } kept.splice(kept.indexOf(k), 1, d); dup = true; break; }
    }
    if (!dup) kept.push(d);
  }
  const out = [];
  for (const d of kept) {
    const pose = derivePose(d.f, sw, sh, { fovY: cfg.fovY, crossCheck: d.from !== 'full' });
    if (!pose) continue;
    out.push({ pose, cx: d.cx, cy: d.cy, w: d.w, h: d.h, bs: d.f.blendshapes || {}, bald: d.f.bald, fore: d.f.fore, lm: d.f.landmarks, from: d.from, low: !!d.f.low });
  }
  return out;
}

// ---------- job planning (4.3) ----------
export class Scheduler {
  constructor() { this.n = 0; this.sweepIdx = 0; this.tileCount = 0; }
  tiles(sw, sh) {
    const S = Math.round(0.556 * sh), c = Math.round(0.5 * sh), r = [];
    r.push([Math.round((sw - c) / 2), Math.round((sh - c) / 2), c, c]);            // centre first
    const sx = (sw - S) / 3, sy = sh - S;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) r.push([Math.round(i * sx), Math.round(j * sy), S, S]);
    return r;
  }
  // v3 small-face pass: tiles of 0.3*H (about 8x smaller area than the frame) with 25 % overlap over the upper 72 % where heads are.
  // A face of F px fills F/(0.3*H) of the tile instead of F/(0.556*H), so a 35-40 px face reaches the detector at its usable size.
  smallTiles(sw, sh) {
    const grid = (frac, yFrac) => {
      const S = Math.round(frac * sh), st = Math.round(S * 0.75), yMax = Math.round(yFrac * sh) - S, r = [];
      const nx = Math.ceil((sw - S) / st) + 1, ny = Math.ceil(yMax / st) + 1;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) r.push([Math.round(i * (sw - S) / (nx - 1)), Math.round(ny > 1 ? j * yMax / (ny - 1) : 0), S, S]);
      // centre-out order: people usually stand in front of the screen
      return r.sort((a, b) => Math.abs(a[0] + S / 2 - sw / 2) - Math.abs(b[0] + S / 2 - sw / 2));
    };
    return grid(0.3, 0.72).concat(grid(0.2, 0.6));       // coarse grid first (finds >= ~32 px), then the fine grid (>= ~24 px)
  }
  nextSmall(tracks, sw, sh) {
    if (!this.small || this.small.sw !== sw || this.small.sh !== sh) this.small = { sw, sh, list: this.smallTiles(sw, sh), i: 0 };
    const S = this.small; let r = S.list[S.i++ % S.list.length];
    for (let k = 0; k < S.list.length; k++) {         // skip tiles centred on an already tracked large face
      const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
      if (!tracks.some((t) => t.w >= 0.08 * sw && Math.abs(t.cx - cx) < r[2] / 2 && Math.abs(t.cy - cy) < r[3] / 2)) break;
      r = S.list[S.i++ % S.list.length];
    }
    return { kind: 'tile', rect: r, out: [512, 512], small: true };
  }
  next(tracks, now, lvl, sw, sh) {
    const jobs = [], n = this.n++;
    // 1. ROI jobs for small/far or stale tracks, oldest first
    const cand = tracks.filter((t) => t.w < 0.12 * sw || now - t.lastHit > 150).sort((a, b) => a.lastHit - b.lastHit).slice(0, lvl.maxRoi);
    for (const t of cand) {
      const px = t.cx + t.vx * 0.05, py = t.cy + t.vy * 0.05;
      let side = clamp(2.5 * Math.max(t.w, t.h), 256, Math.min(sw, sh));
      side = Math.round(side);
      const x = clamp(Math.round(px - side / 2), 0, sw - side), y = clamp(Math.round(py - side / 2), 0, sh - side);
      const o = side <= 256 ? 256 : 384;
      jobs.push({ kind: 'roi', rect: [x, y, side, side], out: [o, o], id: t.id, pred: [px / sw, py / sh] });
    }
    // 2. even: full frame, odd: one tile of the sweep
    if (n % 2 === 0 || lvl.tileEvery === 0 && tracks.length > 0) {
      const [fw, fh] = lvl.full;
      jobs.push({ kind: 'full', rect: [0, 0, sw, sh], out: [fw, Math.round(fw * sh / sw)] });
    } else {
      // odd cycle. Nobody tracked: small-face tiles (lvl.small per cycle) and every 3rd time one medium tile. Somebody tracked: the old
      // medium sweep plus one small tile every 6th cycle, so a second, far person is still found while the first one is being dressed.
      const idle = tracks.length === 0, ks = !lvl.small ? 0 : idle ? lvl.small : (lvl.small >= 2 ? 1 : n % 8 === 1 ? 1 : 0);
      const medium = lvl.tileEvery > 0 && (idle || this.tileCount++ % lvl.tileEvery === 0);
      if (medium) {
        const T = this.tiles(sw, sh);
        for (let k = 0; k < T.length; k++) {
          const r = T[this.sweepIdx++ % T.length];
          // skip a tile that only contains large tracks freshly updated by the full pass
          const covered = tracks.some((t) => t.w >= 0.12 * sw && n - t.lastFullN <= 6 && t.cx > r[0] && t.cx < r[0] + r[2] && t.cy > r[1] && t.cy < r[1] + r[3]);
          if (covered && tracks.length < 16) continue;
          jobs.push({ kind: 'tile', rect: r, out: [640, 640] }); break;
        }
      }
      for (let q = 0; q < ks; q++) jobs.push(this.nextSmall(tracks, sw, sh));
      if (!medium && !ks) {
        const [fw, fh] = lvl.full;
        jobs.push({ kind: 'full', rect: [0, 0, sw, sh], out: [fw, Math.round(fw * sh / sw)] });
      }
    }
    // The worker skips jobs once its time budget is spent (the first job always runs). P2 fix of the flaky six-face check: the old
    // rule moved only the LAST job (a small tile) to the front every 4th cycle, so the medium sweep tile stayed behind up to 6 ROI
    // jobs and was dropped by the budget; the sweep index still advanced, so whether a given tile (the one holding the 130 px face)
    // ever ran depended on timing. Now the medium sweep tile always runs first on its cycle, and every 4th cycle the small tiles
    // follow it ahead of the ROIs. Every tile of the sweep therefore runs exactly once per pass, independent of machine speed.
    const search = jobs.filter((j) => j.kind === 'tile' && !j.small), small = jobs.filter((j) => j.small), rest = jobs.filter((j) => j.kind !== 'tile');
    if (search.length || (n % 4 === 1 && small.length)) return n % 4 === 1 ? search.concat(small, rest) : search.concat(rest, small);
    return jobs;
  }
}

// ---------- tracker ----------
export class Tracker {
  // costumes: array of costume objects. opts: { randomCount, sunIndex, elfIndices, baldFrames }
  constructor(cfg, costumes, opts = {}) {
    this.cfg = cfg; this.costumes = costumes; this.tracks = []; this.nextId = 1;
    this.randomCount = opts.randomCount ?? costumes.length;
    this.sunIndex = opts.sunIndex ?? costumes.findIndex((c) => c.key === 'sun');
    this.elf = opts.elfIndices || costumes.map((c, i) => (/^elf/.test(c.key) ? i : -1)).filter((i) => i >= 0);
    this.elfParty = false; this.forced = null; this.override = null; this.frameN = 0;
    this.scheduler = new Scheduler(); this.onEvent = opts.onEvent || (() => {});
  }
  // random pool: every ready costume that is not the bald sun and not elf-party-only (key based, so order changes are safe)
  get pool() { const p = []; this.costumes.forEach((c, i) => { if (c && c.ready !== false && !c.elfParty && c.key !== 'sun') p.push(i); }); return p.length ? p : [0]; }

  leastUsed(pool, now, except) {
    const counts = new Map(pool.map((i) => [i, 0]));
    for (const t of this.tracks) if (t !== except && t.confirmed && counts.has(t.cos)) counts.set(t.cos, counts.get(t.cos) + 1);
    const min = Math.min(...counts.values()), c = pool.filter((i) => counts.get(i) === min);
    return c[Math.floor(Math.random() * c.length)];
  }

  // dets from mergeDetections; sw/sh source size; frameN counter of posted frames (for lastFullN)
  update(dets, now, n) {
    const used = new Set(), pairs = [];
    dets.forEach((d, di) => this.tracks.forEach((t, ti) => {
      const pc = [t.cx + t.vx * Math.min(0.15, (now - t.lastHit) / 1000), t.cy + t.vy * Math.min(0.15, (now - t.lastHit) / 1000)];
      const dist = Math.hypot(d.cx - pc[0], d.cy - pc[1]) / Math.max(d.w, t.w);
      if (dist < 1.0) pairs.push([dist, di, ti]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const usedT = new Set(), assign = new Array(dets.length).fill(null);
    for (const [, di, ti] of pairs) { if (used.has(di) || usedT.has(ti)) continue; used.add(di); usedT.add(ti); assign[di] = this.tracks[ti]; }
    dets.forEach((d, di) => {
      let t = assign[di];
      if (!t) {
        t = { id: this.nextId++, cos: 0, cosBase: null, born: now, firstHit: now, hits: 0, confirmed: false, state: 'ENTER', stateStart: now, stateT: 0,
          lastSeen: now, lastHit: now, lastFullN: -99, sm: new PoseSmoother(), bs: {}, baldN: 0, sun: false, cx: d.cx, cy: d.cy, w: d.w, h: d.h, vx: 0, vy: 0,
          bodyYaw: 0, bodyRoll: 0, lastUpdate: now, vel: { x: 0, y: 0, rollScreen: 0, scale: 0 } };
        this.tracks.push(t);
      }
      const dt = (now - t.lastHit) / 1000 || 1 / 30;
      t.hits++; if (!d.low) t.strong = (t.strong || 0) + 1; t.lastHit = now; t.lastSeen = now; t.cx = d.cx; t.cy = d.cy; t.w = d.w; t.h = d.h; t.far = d.w < this.cfg.farFrac * d.pose.sw;
      if (d.from === 'full') t.lastFullN = n;
      t.sm.update(d.pose, t.hits === 1 ? 1 / 30 : dt); t.vx = t.sm.vel.x; t.vy = t.sm.vel.y; t.vel = t.sm.vel; t.lastUpdate = now;
      for (const k in d.bs) t.bs[k] = t.bs[k] === undefined ? d.bs[k] : t.bs[k] + (d.bs[k] - t.bs[k]) * 0.55;
      if (d.bald === true) t.baldN++; else if (d.bald === false) t.baldN = 0;
      if (typeof d.fore === 'number') t.fore = t.fore === undefined ? d.fore : t.fore + (d.fore - t.fore) * 0.2;   // v3.3 estimate input
      if (d.lm && !d.low) { const j = jawRatio(d.lm, d.pose.sw, d.pose.sh); if (j) t.jaw = t.jaw === undefined ? j : t.jaw + (j - t.jaw) * 0.1; }
      this.ghostCheck(t, d, now);
      // v3.2: second-chance (low threshold) hits keep a track alive but cannot confirm it alone: one normal-threshold hit is required (ghost guard)
      if (!t.confirmed && ((t.hits >= this.cfg.confirmHits && t.strong >= 1) || t.hits >= 6 && t.strong >= 1 || (d.from === 'full' && d.w > this.cfg.farFrac * d.pose.sw))) this.confirm(t, now);
      if (t.confirmed && !t.sun && this.sunIndex >= 0 && t.baldN >= this.cfg.baldFrames) { t.sun = true; t.cos = this.sunIndex; this.onEvent('sun', t); }
    });
  }

  // Static-ghost suppression (review m11): a face whose position, size and expression stay inside a small tolerance
  // of a reference for cfg.ghostMs (a poster, a photo, a statue) is faded out; any real movement brings it back.
  // Tolerances are above the landmark jitter seen on still photos. cfg.ghostMs = 0 disables (?ghost=0).
  ghostCheck(t, d, now) {
    if (!this.cfg.ghostMs) { t.ghost = false; return; }
    const r = t.gRef;
    let bsDiff = 0;
    if (r) for (const k of ['jawOpen', 'mouthSmileLeft', 'eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp']) bsDiff = Math.max(bsDiff, Math.abs((d.bs[k] || 0) - (r.bs[k] || 0)));
    const moved = !r || Math.hypot(d.cx - r.cx, d.cy - r.cy) > 0.03 * r.w || Math.abs(d.w - r.w) > 0.05 * r.w || bsDiff > 0.12;
    if (moved) {
      t.gRef = { cx: d.cx, cy: d.cy, w: d.w, bs: { ...d.bs } }; t.stillSince = now;
      if (t.ghost) { t.ghost = false; t.ghostAt = 0; }
    } else if (!t.ghost && now - t.stillSince > this.cfg.ghostMs) { t.ghost = true; t.ghostAt = now; this.onEvent('ghost', t); }
  }

  confirm(t, now) {
    t.confirmed = true; t.born = now; t.state = 'ENTER'; t.stateStart = now;
    t.cos = this.elfParty && this.elf.length ? this.leastUsed(this.elf, now, t) : this.leastUsed(this.pool, now, t);
    this.onEvent('new', t);
  }

  // v3.3 per-face estimate for other modules (nothing is drawn). null while the track has no pose.
  // { yawDeg, rollDeg, pitchDeg: smoothed head angles; sparseHair 0..1: forehead colour equals the hairline strip (high = bald/sparse/shaved; needs cfg.bald on,
  //   NOT valid under a hat or for hair the same colour as skin; null if never sampled); male: coarse jaw/cheek width guess 0..1 (weak, wide jaw vs face height; null until ~5 hits) }
  estimate(t) {
    const P = t.sm && t.sm.get(); if (!P) return null;
    const R2D = 180 / Math.PI, sp = t.fore === undefined ? null : clamp(1 - t.fore / 60, 0, 1);
    return { yawDeg: P.yaw * R2D, rollDeg: P.roll * R2D, pitchDeg: P.pitch * R2D, sparseHair: sp, male: t.jaw === undefined || t.hits < 5 ? null : clamp((t.jaw - 0.78) / 0.14 + 0.5, 0, 1) };
  }

  setElfParty(on) {
    if (on === this.elfParty) return;
    this.elfParty = on;
    for (const t of this.tracks) {
      if (!t.confirmed || t.sun) continue;
      if (on) { t.cosBase = t.cos; t.cos = this.leastUsed(this.elf, 0, t); } else { t.cos = t.cosBase ?? t.cos; t.cosBase = null; }
    }
  }

  costumeOf(t, idx) {
    let i = this.forced != null ? this.forced : t.cos;
    if (this.override) i = this.override(t, idx);
    return this.costumes[((i % this.costumes.length) + this.costumes.length) % this.costumes.length];
  }

  enterDuration(c) { let m = 0; for (const p of (c && c.pieces) || []) m = Math.max(m, (p.enter && p.enter.duration) || 0); return m || 700; }

  step(dt, now) {
    this.frameN++;
    const cfg = this.cfg, kb = 1 - Math.exp(-dt * 8);
    for (const t of this.tracks) {
      if (!t.confirmed) continue;
      const since = now - t.lastSeen, P = t.sm.get();
      if (P) { t.bodyYaw += (0.35 * P.yaw - t.bodyYaw) * kb; t.bodyRoll += (0.5 * P.roll - t.bodyRoll) * kb; }
      if (since > cfg.leaveAfterMs && t.state !== 'LEAVE') { t.state = 'LEAVE'; t.stateStart = now; }
      else if (since <= cfg.leaveAfterMs && t.state === 'LEAVE') { t.state = 'ACTIVE'; t.stateStart = now; }
      if (t.state === 'ENTER') {
        const dur = this.enterDuration(this.costumeOf(t, 0));
        t.stateT = clamp((now - t.stateStart) / dur, 0, 1);
        if (t.stateT >= 1) { t.state = 'ACTIVE'; t.stateT = 0; }
      } else if (t.state === 'LEAVE') t.stateT = clamp((since - cfg.leaveAfterMs) / cfg.leaveMs, 0, 1);
      else t.stateT = 0;
    }
    // D8: a far candidate (narrower than farFrac of the source) gets cfg.farConfirmMs to collect its second hit, because the
    // small-tile sweep reaches a given far face only every 0.6-0.9 s; near candidates keep confirmMs.
    this.tracks = this.tracks.filter((t) => (t.confirmed ? now - t.lastSeen <= cfg.holdMs : now - t.firstHit <= this.confirmWindow(t)));
  }
  confirmWindow(t) { return t.far && this.cfg.farConfirmMs ? this.cfg.farConfirmMs : this.cfg.confirmMs; }

  // C3: unconfirmed tracks (source px) for the detection overlay
  candidates(now) {
    const out = [];
    for (const t of this.tracks) if (!t.confirmed && !t.ghost) out.push({ id: t.id, cx: t.cx, cy: t.cy, w: t.w, h: t.h, hits: t.hits, age: now - t.firstHit });
    return out;
  }

  // tracks the scheduler may consider (confirmed or pending)
  schedulerTracks() { return this.tracks; }
  visible() { return this.tracks.filter((t) => t.confirmed); }
  count(now, ms) { return this.tracks.filter((t) => t.confirmed && !t.ghost && now - t.lastSeen <= ms).length; }

  faceFrames(now, layout, mirror, dpr, quality) {
    const out = [], sgn = mirror ? -1 : 1;
    let idx = 0;
    for (const t of this.tracks) {
      if (!t.confirmed) continue;
      const P0 = t.sm.get(); if (!P0) continue;
      if (t.state === 'LEAVE' && t.stateT >= 1) continue;
      if (t.ghost && now - t.ghostAt > 1000) continue;          // fully faded ghost
      // v3: while a face is lost the costume keeps drifting with a decaying velocity (tau 0.35 s, up to 1.5 s) instead of freezing after 150 ms
      const dtp = Math.min(1.5, (now - t.lastUpdate) / 1000), ext = 0.35 * (1 - Math.exp(-dtp / 0.35));
      const P = dtp > 0 ? shiftPose(P0, t.vx * ext, t.vy * ext) : P0;
      const costume = this.costumeOf(t, idx++);
      const ff = buildFaceFrame({
        id: t.id, costume, state: t.state, stateT: t.stateT, age: now - t.born, sinceSeen: now - t.lastSeen, pose: P,
        body: { yaw: t.bodyYaw, roll: t.bodyRoll },
        vel: { x: t.vel.x * layout.dw / P.sw, y: t.vel.y * layout.dh / P.sh, rollScreen: sgn * t.vel.rollScreen, scale: t.vel.scale }, bs: t.bs, dpr, quality, winkSwap: !!this.cfg.winkSwap,
      }, layout, mirror);
      ff.costumeKey = costume && costume.key;
      ff.sparseHair = t.fore === undefined || t.hits < 5 ? null : clamp(1 - t.fore / 60, 0, 1);   // v3.3 C hook: same value as estimate().sparseHair, without the cost of a full estimate
      if (t.ghost) { ff.state = 'LEAVE'; ff.stateT = Math.min(1, (now - t.ghostAt) / 1000); ff.ghost = true; }
      out.push(ff);
    }
    return out;
  }
}

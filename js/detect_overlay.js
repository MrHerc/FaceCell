// Detection overlay (PLAN_v3 section 4, decisions D2 quiet, D5 not in captures, D6 under costumes, D7 lock 0.6, D16 status words).
// Owner: P2. One reticle per track id, pooled (no allocation per frame). All motion comes from motion.js, all colours from THEME.
//
//   const ov = createDetectOverlay();
//   ov.update(dtMs, { faces, candidates, W, H, level, idle, running, capturing })   // once per rendered frame
//   ov.draw(ctx)                                                                     // after video/scenes/snow, BEFORE costume pieces
//
// faces      FaceFrame[] of confirmed tracks (box in canvas px, id, state, sinceSeen, ghost)
// candidates [{ id, cx, cy, w, h, hits, age }] unconfirmed tracks in CANVAS px (use toCanvas() to convert tracker.candidates() output)
// Rules: one lit element (newest lock in Electric Blue, the others step down to Mid Purple at lower alpha); words only in #status
// (never on the drawing); calm = every value jumps to its target and every envelope is 0.
import { THEME } from './theme.js';
import { clampDt, follow, spring, smooth, burst, isCalm, SPRING } from './motion.js';

const POOL = 14, MAX_RET = 10, MAX_CAND = 4;
const T = { SNAP_FROM: 1.25, SNAP_TO: 1.02, LOCK_MS: 260, QUIET_AT: 0.7, HOLD_S: 0.32, LOST_S: 0.4, DIE_S: 0.16, STAGGER_S: 0.12, FAR_ALPHA: 0.7, HOLD_ALPHA: 0.7, CAND_ALPHA: 0.55, SWEEP_S: 2.4, SWEEP_ALPHA: 0.18, MIN_PX: 36 };
const PH = { FREE: 0, CAND: 1, LOCKING: 2, LOCKED: 3, HOLD: 4, LOST: 5, DYING: 6 };
const NAME = ['free', 'candidate', 'locking', 'locked', 'hold', 'lost', 'fading'];
const lerp = (a, b, t) => a + (b - a) * t;

// source-px candidate (tracker.candidates(now)) -> canvas px. layout = { ox, oy, dw, dh }, sw/sh = source frame size of the tracker coordinates.
export function toCanvas(c, sw, sh, layout, mirror, out = { id: 0, cx: 0, cy: 0, w: 0, h: 0, hits: 0, age: 0 }) {
  const kx = layout.dw / sw, ky = layout.dh / sh;
  out.id = c.id; out.hits = c.hits; out.age = c.age;
  out.cx = layout.ox + (mirror ? sw - c.cx : c.cx) * kx; out.cy = layout.oy + c.cy * ky;
  out.w = c.w * kx; out.h = c.h * ky;
  return out;
}

function makeReticle() {
  return { id: -1, phase: PH.FREE, t: 0, lockAt: -1, born: 0, cx: 0, cy: 0, w: 0, h: 0, tx: 0, ty: 0, tw: 0, th: 0, sc: { x: T.SNAP_FROM, v: 0 }, a: 0, aStart: 0, far: false,
    pendingAt: -1, seen: false, color: THEME.color.blue, lit: false, lostScale: 1, bracketPx: 0, ringAge: 9 };
}

export function createDetectOverlay(opts = {}) {
  const search = opts.search != null ? opts.search : (typeof location !== 'undefined' ? location.search : '');
  const qs = new URLSearchParams(search);
  const modeRaw = qs.get('overlay');
  const mode = modeRaw === '0' ? 0 : modeRaw === 'loud' ? 2 : 1;                  // unknown values fall back to the default (never NaN)
  const tsRaw = Number(qs.get('timeScale'));
  const TS = Number.isFinite(tsRaw) && tsRaw >= 0.01 && tsRaw <= 10 ? tsRaw : 1;
  const farFrac = opts.farFrac != null ? opts.farFrac : 0.12;
  const useDom = opts.dom !== false && typeof document !== 'undefined';
  const kiosk = !!opts.kiosk || qs.get('kiosk') === '1';

  const pool = Array.from({ length: POOL }, makeReticle);
  const col = THEME.color;
  const stats = { overlayMs: 0, overlayMsMax: 0, updateMs: 0, drawMs: 0, active: 0, drawn: 0 };
  let clock = 0, lastLock = -9, lockCount = 0, W = 1920, H = 1080, u = 1, level = 0, calm = false, capturing = false, running = false, idle = false;
  let state = 'none', nFaces = 0, nCand = 0, sweepA = 0, sweepT = 0, litId = -1, lastStatus = null, lastLockClock = -9, statusEl = null, frameMs = 0;

  const find = (id) => { for (let i = 0; i < POOL; i++) if (pool[i].phase !== PH.FREE && pool[i].id === id) return pool[i]; return null; };
  const alloc = (id) => { for (let i = 0; i < POOL; i++) if (pool[i].phase === PH.FREE) { const r = pool[i]; r.id = id; r.born = clock; return r; } return null; };
  const free = (r) => { r.phase = PH.FREE; r.id = -1; r.a = 0; r.seen = false; r.pendingAt = -1; };
  const setPhase = (r, p) => { r.phase = p; r.t = 0; r.aStart = r.a; };
  const target = (r, cx, cy, w, h) => { r.tx = cx; r.ty = cy; r.tw = w; r.th = h; };
  const jump = (r) => { r.cx = r.tx; r.cy = r.ty; r.w = r.tw; r.h = r.th; };

  function startLock(r) {
    setPhase(r, PH.LOCKING); r.lockAt = clock; r.ringAge = 0; r.pendingAt = -1; lockCount++;
    if (r.sc.x < 1.05 || calm) r.sc.x = T.SNAP_FROM;        // locked straight from nothing: still snap in
    r.sc.v = 0;
  }

  // f.steps: the governor's rafSkip (1-3). A frame that stands for 2-3 rAF ticks is integrated in that many <= 1/30 s steps,
  // so easing keeps real time at 20-30 fps while every single step stays inside the living-ui dt clamp.
  function update(dtMs, f) {
    const n = Math.max(1, Math.min(3, f.steps | 0 || 1));
    const t0 = performance.now();
    for (let i = 0; i < n; i++) updateOnce(dtMs / n, f);
    stats.updateMs = performance.now() - t0; frameMs = stats.updateMs;
  }
  function updateOnce(dtMs, f) {
    const t0 = performance.now();
    const dt = clampDt(dtMs) * TS;
    clock += dt; calm = isCalm();
    W = f.W || W; H = f.H || H; u = W / 1920; level = f.level || 0; capturing = !!f.capturing; running = f.running !== false; idle = !!f.idle;
    for (let i = 0; i < POOL; i++) pool[i].seen = false;
    nFaces = 0; nCand = 0;

    // ---- confirmed faces -> LOCKING / LOCKED / HOLD / LOST
    const faces = f.faces || [];
    for (let i = 0; i < faces.length; i++) {
      const ff = faces[i]; if (!ff || !ff.box) continue;
      let r = find(ff.id);
      const b = ff.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (ff.ghost) { if (r) { r.seen = true; if (r.phase !== PH.DYING) setPhase(r, PH.DYING); } continue; }   // static poster: no bracket
      if (!r) { if (ff.state === 'LEAVE') continue; r = alloc(ff.id); if (!r) continue; r.sc.x = T.SNAP_FROM; r.sc.v = 0; target(r, cx, cy, b.w, b.h); jump(r); r.phase = PH.CAND; r.t = 0; r.a = 0; r.pendingAt = -1; r.lockAt = -1; }
      r.seen = true; target(r, cx, cy, b.w, b.h);
      r.far = b.w < farFrac * W;
      const leaving = ff.state === 'LEAVE';
      switch (r.phase) {
        case PH.CAND: case PH.DYING:
          if (leaving) break;
          if (r.phase === PH.DYING) setPhase(r, PH.CAND);
          if (r.pendingAt < 0) { r.pendingAt = Math.max(clock, lastLockClock + T.STAGGER_S); lastLockClock = r.pendingAt; }   // two confirmations within 120 ms: stagger
          if (clock >= r.pendingAt) startLock(r);
          break;
        case PH.LOCKING: case PH.LOCKED: case PH.HOLD:
          if (leaving) { setPhase(r, PH.LOST); r.aStart = Math.max(r.a, 0.5); break; }
          if (r.phase === PH.HOLD && ff.sinceSeen * TS / 1000 <= T.HOLD_S) setPhase(r, PH.LOCKED);
          else if (r.phase === PH.LOCKED && ff.sinceSeen * TS / 1000 > T.HOLD_S) setPhase(r, PH.HOLD);
          break;
        case PH.LOST:
          if (!leaving && r.t < T.LOST_S) { setPhase(r, PH.LOCKED); r.sc.v = 0; }
          break;
        default: break;
      }
      if (!leaving) nFaces++;
    }

    // ---- unconfirmed candidates
    const cands = f.candidates || [];
    for (let i = 0; i < cands.length && nCand < 8; i++) {
      const c = cands[i]; if (!c) continue;
      let r = find(c.id);
      if (!r) { r = alloc(c.id); if (!r) continue; r.sc.x = T.SNAP_FROM; r.sc.v = 0; target(r, c.cx, c.cy, c.w, c.h); jump(r); r.phase = PH.CAND; r.t = 0; r.a = 0; r.pendingAt = -1; r.lockAt = -1; }
      r.seen = true; nCand++;
      if (r.phase === PH.DYING) setPhase(r, PH.CAND);
      if (r.phase === PH.CAND) target(r, c.cx, c.cy, c.w, c.h);
    }

    // ---- reticles whose track vanished
    for (let i = 0; i < POOL; i++) {
      const r = pool[i]; if (r.phase === PH.FREE || r.seen) continue;
      if (r.phase === PH.CAND) setPhase(r, PH.DYING);
      else if (r.phase === PH.LOCKING || r.phase === PH.LOCKED || r.phase === PH.HOLD) { setPhase(r, PH.LOST); r.aStart = Math.max(r.a, 0.5); }
    }

    // ---- lit element: the newest lock (rule F)
    let lit = null;
    for (let i = 0; i < POOL; i++) { const r = pool[i]; if ((r.phase === PH.LOCKING || r.phase === PH.LOCKED || r.phase === PH.HOLD) && (!lit || r.lockAt > lit.lockAt)) lit = r; }
    litId = lit ? lit.id : -1;
    let locking = false; for (let i = 0; i < POOL; i++) if (pool[i].phase === PH.LOCKING) locking = true;

    // ---- integrate
    let active = 0;
    for (let i = 0; i < POOL; i++) {
      const r = pool[i]; if (r.phase === PH.FREE) continue;
      r.t += dt; active++;
      if (r.ringAge < 9) r.ringAge += dt;
      const tau = r.phase === PH.CAND ? 0.12 : 0.08;
      if (r.phase !== PH.LOST && r.phase !== PH.DYING) {
        r.cx = follow(r.cx, r.tx, dt, tau, calm); r.cy = follow(r.cy, r.ty, dt, tau, calm); r.w = follow(r.w, r.tw, dt, tau, calm); r.h = follow(r.h, r.th, dt, tau, calm);
      }
      const isLit = r === lit; r.lit = isLit;
      r.color = r.phase === PH.LOST ? col.silver : r.phase === PH.CAND ? (locking ? col.mid : col.blue) : isLit ? col.blue : col.mid;
      const dim = r.phase === PH.CAND || isLit ? 1 : 0.6;
      switch (r.phase) {
        case PH.CAND: {
          if (calm) { r.sc.x = T.SNAP_FROM; r.sc.v = 0; } else { r.sc.x = follow(r.sc.x, T.SNAP_FROM, dt, 0.12); }
          r.a = T.CAND_ALPHA * (calm ? 1 : smooth(0, 0.08, r.t)) * dim;
          if (r.pendingAt >= 0 && clock >= r.pendingAt) startLock(r);
          break;
        }
        case PH.LOCKING: {
          spring(r.sc, T.SNAP_TO, dt, SPRING.snap.k, SPRING.snap.c, calm);
          r.a = lerp(r.aStart, 1, calm ? 1 : smooth(0, 0.1, r.t)) * dim;
          if (r.t * 1000 >= T.LOCK_MS || (calm && r.t > 0)) setPhase(r, PH.LOCKED);
          break;
        }
        case PH.LOCKED: case PH.HOLD: {
          spring(r.sc, T.SNAP_TO, dt, SPRING.snap.k, SPRING.snap.c, calm);
          const lockT = clock - r.lockAt;
          let aT;
          if (r.phase === PH.HOLD) aT = T.HOLD_ALPHA;
          else if (mode === 2) aT = 0.6;
          else if (lockT < T.QUIET_AT) aT = 1;
          else aT = r.far ? T.FAR_ALPHA : 0;
          r.a = follow(r.a, aT * dim, dt, r.phase === PH.HOLD ? 0.05 : 0.1, calm);
          break;
        }
        case PH.LOST: {
          const k = calm ? 1 : Math.min(1, r.t / T.LOST_S);
          r.sc.x = lerp(T.SNAP_TO, 1.3, k * k * k); r.a = r.aStart * (1 - smooth(0, 1, k));      // easeIn expansion, fade
          if (r.t >= T.LOST_S) free(r);
          break;
        }
        case PH.DYING: {
          const k = calm ? 1 : Math.min(1, r.t / T.DIE_S);
          r.a = r.aStart * (1 - smooth(0, 1, k));
          if (r.t >= T.DIE_S) free(r);
          break;
        }
        default: break;
      }
    }
    stats.active = active;

    // ---- sweep (one calm pass while nobody is found)
    const wantSweep = running && !idle && nFaces === 0 && nCand === 0 && level < 2 && mode !== 0 && !calm;
    sweepA = follow(sweepA, wantSweep ? 1 : 0, dt, 0.3, calm);
    if (wantSweep || sweepA > 0) sweepT = (sweepT + dt) % T.SWEEP_S;

    // ---- state + words
    state = !running ? 'none' : nCand > 0 || hasPending() ? 'candidate' : nFaces > 0 ? 'locked' : 'searching';
    if (useDom) writeDom();
    stats.updateMs = performance.now() - t0;
    frameMs = stats.updateMs;
  }
  const hasPending = () => { for (let i = 0; i < POOL; i++) if (pool[i].phase === PH.CAND && pool[i].pendingAt >= 0) return true; return false; };

  function words() {
    const boot = typeof document !== 'undefined' && document.body ? document.body.dataset.boot : '';
    if (boot && boot !== 'running') {
      if (boot.startsWith('failed')) return 'Kamera açılmır';
      if (boot === 'detector') return 'Detektor yüklənir…';
      return 'Kamera açılır…';
    }
    if (state === 'locked') return nFaces + ' nəfər';
    if (state === 'candidate') return 'Üz tapılır…';
    if (state === 'searching') return 'Üz axtarılır…';
    return '';
  }
  function writeDom() {
    const b = document.body; if (!b) return;
    if (b.dataset.detect !== state) b.dataset.detect = state;
    if (!statusEl || !statusEl.isConnected) statusEl = document.getElementById('status');
    if (!statusEl) return;                                  // P1 owns the element; never create it
    const w = words();
    if (w !== lastStatus) { statusEl.textContent = w; lastStatus = w; }
    if (kiosk) statusEl.classList.toggle('hide', state === 'locked' && clock - lastLockAt() > 2);   // D16: auto-hide 2 s after lock (P1 CSS #status.hide)
  }
  const lastLockAt = () => { let m = -9; for (let i = 0; i < POOL; i++) if (pool[i].lockAt > m && pool[i].phase !== PH.FREE) m = pool[i].lockAt; return m; };

  // ---------------------------------------------------------------- draw
  function corners(ctx, cx, cy, hw, hh, arm) {
    const x0 = cx - hw, x1 = cx + hw, y0 = cy - hh, y1 = cy + hh;
    ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0);
    ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
    ctx.moveTo(x1, y1 - arm); ctx.lineTo(x1, y1); ctx.lineTo(x1 - arm, y1);
    ctx.moveTo(x0 + arm, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - arm);
  }

  function draw(ctx) {
    if (capturing || mode === 0) { stats.drawMs = 0; stats.drawn = 0; stats.rings = 0; stats.overlayMs += (frameMs - stats.overlayMs) * 0.1; return; }
    const t0 = performance.now();
    const minSide = T.MIN_PX * Math.max(1, u);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
    let nr = 0, nc = 0;
    if (level < 2) {
      if (sweepA > 0.01 && !calm) {                          // M22: one thin line, alpha <= 0.18
        const p = sweepT / T.SWEEP_S, x = p * W;
        ctx.globalAlpha = T.SWEEP_ALPHA * sweepA * smooth(0, 0.15, p) * (1 - smooth(0.85, 1, p));
        ctx.strokeStyle = col.blue; ctx.lineWidth = Math.max(2, 2 * u);
        ctx.beginPath(); ctx.moveTo(x, H * 0.12); ctx.lineTo(x, H * 0.88); ctx.stroke();
      }
      for (let i = 0; i < POOL; i++) {
        const r = pool[i];
        if (r.phase === PH.FREE || r.a < 0.01) continue;
        if (r.phase === PH.CAND || r.phase === PH.DYING) { if (nc++ >= MAX_CAND) continue; } else if (nr++ >= MAX_RET) continue;
        const sc = r.sc.x, side = Math.max(Math.min(r.w, r.h) * sc, minSide);
        const hw = Math.max(r.w * sc, minSide) / 2, hh = Math.max(r.h * sc, minSide) / 2;
        const arm = Math.min(Math.max(0.22 * side, 8 * u), 0.45 * side);
        r.bracketPx = Math.round(Math.min(hw, hh) * 2);
        ctx.globalAlpha = r.a > 1 ? 1 : r.a; ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(3, 2 * u + 0.014 * side);
        ctx.beginPath(); corners(ctx, r.cx, r.cy, hw, hh, arm); ctx.stroke();
      }
    }
    // lock pulse (kept at every governor level): white ring from the centre to 1.4x, 60 ms rise / 160 ms fall
    let rings = 0;
    if (!calm) {
      for (let i = 0; i < POOL; i++) {
        const r = pool[i];
        if (r.phase === PH.FREE || r.phase === PH.LOST || r.phase === PH.DYING || r.ringAge > 0.6) continue;
        const a = burst(r.ringAge, 0.06, 0.16, false); if (a <= 0) continue;
        rings++;
        const base = Math.max(r.w, r.h, minSide) * 0.5, rad = base * (1.02 + 0.38 * smooth(0, 0.22, r.ringAge)), lw = Math.max(2, 2 * u + 0.008 * base * 2);
        ctx.globalAlpha = a * 0.35; ctx.strokeStyle = col.blue; ctx.lineWidth = lw * 2;
        ctx.beginPath(); ctx.arc(r.cx, r.cy, rad, 0, 6.2832); ctx.stroke();
        ctx.globalAlpha = a; ctx.strokeStyle = col.white; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(r.cx, r.cy, rad, 0, 6.2832); ctx.stroke();
      }
    }
    ctx.restore();
    stats.drawn = nr + nc; stats.rings = rings;
    stats.drawMs = performance.now() - t0;
    const total = frameMs + stats.drawMs;
    stats.overlayMs += (total - stats.overlayMs) * 0.1;
    if (total > stats.overlayMsMax) stats.overlayMsMax = total;
  }

  // QA hook (C6). Arrays are built on read only, never per frame.
  const detect = { };
  Object.defineProperties(detect, {
    state: { get: () => state, enumerable: true },
    candidates: { get: () => nCand, enumerable: true },
    lockCount: { get: () => lockCount, enumerable: true },
    litId: { get: () => litId, enumerable: true },
    mode: { get: () => ['off', 'quiet', 'loud'][mode], enumerable: true },
    timeScale: { get: () => TS, enumerable: true },
    poolSize: { get: () => POOL, enumerable: true },
    reticles: { get: () => pool.filter((r) => r.phase !== PH.FREE).map((r) => ({ id: r.id, state: NAME[r.phase], t: +r.t.toFixed(3), alpha: +r.a.toFixed(3), scale: +r.sc.x.toFixed(3), lit: r.lit, far: r.far, lockT: r.lockAt >= 0 ? +(clock - r.lockAt).toFixed(3) : -1, bracketPx: r.bracketPx, cx: Math.round(r.cx), cy: Math.round(r.cy), color: r.color })), enumerable: true },
  });
  return { update, draw, detect, stats, clock: () => clock, status: words, T, PH };
}

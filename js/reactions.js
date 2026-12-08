// Reactions, group effects and the "Qar dənəsi tut" mini-game (DESIGN_v2 3.1, 12.2-12.4, amended).
// Pure canvas 2D. All particles live in preallocated typed arrays (no per-frame allocation); sprites are pre-rendered once.
// Input = FaceFrame[] (section 3.1). Blink sides: uses ff.blinkSubjectLeft/Right (subject's own side: MediaPipe eyeBlinkLeft/Right
// mapped in js/pose.js by the ARKit naming convention; ?wink=swap swaps them if the kiosk check shows the wrong eye);
// falls back to ff.blinkL/blinkR only when those are missing.

import { THEME } from './theme.js';

const C = THEME.color;
const TAU = Math.PI * 2;
const CONFETTI = [C.mid, C.hlYellow, C.blue, C.hlGreen, C.primary, C.white];
const HEART = [C.mid, C.tint60, C.primary];
const K = { CONF: 0, HEART: 1, FLAKE: 2, SPARK: 3, STAR: 4, ZZZ: 5, EMBER: 6, TWINK: 7, DIZZY: 8 };
const ON = 0.6, OFF = 0.3, COOLDOWN = 2500;

function mkCanvas(w, h) { return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); }
function starPath(c, cx, cy, r, ir, rot) { for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr = i % 2 ? r * ir : r; c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); }
function flakePath(c, cx, cy, r) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a); c.moveTo(cx, cy); c.lineTo(cx + ca * r, cy + sa * r);
  for (const s of [-1, 1]) { const b = a + s * 0.7, bx = cx + ca * r * 0.6, by = cy + sa * r * 0.6; c.moveTo(bx, by); c.lineTo(bx + Math.cos(b) * r * 0.3, by + Math.sin(b) * r * 0.3); } } }

function buildSprites() {
  const S = {};
  S.heart = HEART.map((col) => { const c = mkCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = col; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 3; x.beginPath();
    x.moveTo(32, 54); x.bezierCurveTo(4, 34, 8, 8, 28, 10); x.bezierCurveTo(32, 11, 32, 16, 32, 18); x.bezierCurveTo(32, 16, 32, 11, 36, 10); x.bezierCurveTo(56, 8, 60, 34, 32, 54); x.fill(); x.stroke(); return c; });
  S.flake = [0, 1].map((k) => { const c = mkCanvas(64, 64), x = c.getContext('2d'); x.strokeStyle = k ? C.silver : C.white; x.lineWidth = 4; x.lineCap = 'round'; x.shadowColor = C.primary; x.shadowBlur = 6; x.beginPath(); flakePath(x, 32, 32, 26); x.stroke(); return c; });
  S.star = [C.white, C.silver, C.hlYellow, C.tint20].map((col) => { const c = mkCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = col; x.shadowColor = C.primary; x.shadowBlur = 10; x.beginPath(); starPath(x, 32, 32, 22, 0.3, -Math.PI / 2); x.fill(); return c; });
  S.glow = CONFETTI.map((col) => { const c = mkCanvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, col); g.addColorStop(0.25, col); g.addColorStop(1, 'rgba(255,255,255,0)'); x.globalAlpha = 0.9; x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; });
  S.heat = (() => { const c = mkCanvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(234,91,12,.25)'); g.addColorStop(0.5, 'rgba(234,91,12,.1)'); g.addColorStop(1, 'rgba(234,91,12,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; })();
  S.ember = (() => { const c = mkCanvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, C.white); g.addColorStop(0.3, C.hlYellow); g.addColorStop(1, 'rgba(235,189,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c; })();
  S.big = (() => { const c = mkCanvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(124,110,176,.35)'); g.addColorStop(1, 'rgba(124,110,176,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = C.white; x.lineWidth = 7; x.lineCap = 'round'; x.shadowColor = C.blue; x.shadowBlur = 12; x.beginPath(); flakePath(x, 64, 64, 46); x.stroke(); return c; })();
  return S;
}

/**
 * createReactions(opts) -> { update(faceFrames, now, dt), draw(ctx, now), clear(), drawBanner(ctx, W, H, t), drawTag(ctx, ff, tagRect),
 *                            setQuality(level), counts, scores(id), debugSpawnSpecial(x, y) }
 * @param {object}   [opts]
 * @param {number}   [opts.maxParticles=300]     particle cap; halved per governor level (setQuality 0..3, floor 24)
 * @param {function} [opts.onGroupPhoto=null]    called as onGroupPhoto(n) when n>=3 faces smile together for 0.6 s (at most once per 60 s)
 * @param {function} [opts.windImpulse=null]     called as windImpulse(dir) (dir = -1 or +1) when a face puffs its cheeks (W1's Snow blows sideways)
 * @param {number}   [opts.groupPhotoGapMs=60000] minimum time between onGroupPhoto calls
 * @param {number}   [opts.snowCatchMinMs=12000] earliest next special snowflake after the previous one
 * @param {number}   [opts.snowCatchMaxMs=25000] latest next special snowflake
 * @param {function} [opts.rand=Math.random]     random source (tests pass a seeded one)
 * @param {boolean}  [opts.garland=true]         draw the light garland between neighbouring heads
 * @param {number}   [opts.maxEmbersPerFace=40]  flame embers per flaming face (only the first 3 flaming faces emit)
 * update(): dt in seconds (values > 1 are taken as ms). `now` in ms (performance.now or Date.now, one clock only).
 * draw(): needs a canvas whose coordinate system is device px (identity transform). Never blends additively over a face.
 * counts: { smile, jaw, brow, winkL, winkR, shake, nod, zzz, puff, garland, groupPhoto, pairHearts, snowCatch } for QA.
 */
export function createReactions(opts = {}) {
  const o = { maxParticles: 300, onGroupPhoto: null, windImpulse: null, groupPhotoGapMs: 60000, snowCatchMinMs: 12000, snowCatchMaxMs: 25000, rand: Math.random, garland: false, maxEmbersPerFace: 40, ...opts };   // fix2 N8: no string between two people (opt-in only)
  const rand = o.rand;
  const S = buildSprites();
  const N = Math.max(24, o.maxParticles | 0);
  let cap = N, quality = 0;
  // particle pool
  const px = new Float32Array(N), py = new Float32Array(N), pvx = new Float32Array(N), pvy = new Float32Array(N), plife = new Float32Array(N), pmax = new Float32Array(N),
    psize = new Float32Array(N), prot = new Float32Array(N), pvr = new Float32Array(N), pkind = new Uint8Array(N), pcol = new Uint8Array(N), powner = new Int16Array(N).fill(-1);
  const alive = new Uint8Array(N); let ring = 0, nAlive = 0;
  const counts = { smile: 0, jaw: 0, brow: 0, winkL: 0, winkR: 0, shake: 0, nod: 0, zzz: 0, puff: 0, garland: 0, groupPhoto: 0, pairHearts: 0, snowCatch: 0 };
  const states = new Map(); let frame = 0; let W = 0, H = 0, dprNow = 1;
  const bubbles = Array.from({ length: 8 }, () => ({ a: 0, x: 0, y: 0, t: 0, fw: 0, txt: '' }));
  const specials = Array.from({ length: 8 }, () => ({ a: 0, x: 0, y: 0, vx: 0, vy: 0, rot: 0, size: 0, ph: 0 }));
  const sorted = new Array(16); let sortedN = 0, crowdN = 0;   // crowdN: faces this frame (fix2 N8)
  const pairCd = new Map();
  let wind = 0, windT = 0, smileHold = 0, lastPhoto = -1e9, nextSpecial = 0, garlandOn = false, bannerT = 0;

  function spawn(kind, x, y, vx, vy, life, size, col = 0, owner = -1) {
    if (nAlive >= cap) return -1;
    for (let k = 0; k < N; k++) { const i = (ring + k) % N; if (!alive[i]) {
      ring = (i + 1) % N; alive[i] = 1; nAlive++; px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; plife[i] = life; pmax[i] = life; psize[i] = size; prot[i] = rand() * TAU; pvr[i] = (rand() - 0.5) * 8;
      pkind[i] = kind; pcol[i] = col; powner[i] = owner; return i; } }
    return -1;
  }
  function kill(i) { if (alive[i]) { alive[i] = 0; nAlive--; if (powner[i] >= 0) { const s = ownerState(powner[i]); if (s) s.embers--; powner[i] = -1; } } }
  function ownerState(id) { return states.get(id); }

  function burst(kind, x, y, fw, n, speed, life, colRange = 6) {
    for (let i = 0; i < n; i++) { const a = rand() * TAU, v = fw * speed * (0.4 + rand() * 0.9);
      spawn(kind, x, y, Math.cos(a) * v, Math.sin(a) * v - fw * 0.5, life * (0.7 + rand() * 0.6), kind === K.CONF ? fw * (0.04 + rand() * 0.03) : fw * (0.07 + rand() * 0.06), (rand() * colRange) | 0); }
  }
  function stateOf(ff) {
    let s = states.get(ff.id);
    if (!s) { s = { on: { smile: false, jaw: false, brow: false, puff: false }, cd: { smile: 0, jaw: 0, brow: 0, puff: 0, shake: 0, nod: 0, winkL: 0, winkR: 0 }, winkL: 0, winkR: 0, winkFiredL: false, winkFiredR: false,
      yaw: { last: 0, dir: 0, ext: 0, t: new Float64Array(4), n: 0 }, pit: { last: 0, dir: 0, ext: 0, t: new Float64Array(4), n: 0 }, closed: 0, zzzNext: 0, zzzOn: false, score: 0, embers: 0, emberAcc: 0, sparkAcc: 0, seen: 0, init: false, gust: 0 };
      states.set(ff.id, s); }
    return s;
  }
  // swing detector: counts direction reversals with amplitude >= minSwing; true when 3 reversals happened inside 1200 ms
  function swing(d, v, now, minSwing) {
    if (!d.n && !d.dir && d.last === 0) { d.last = v; d.ext = v; }
    const dv = v - d.last; d.last = v;
    if (Math.abs(dv) < 0.15) return false;
    const dir = dv > 0 ? 1 : -1;
    if (d.dir === 0) { d.dir = dir; d.ext = v; d.startV = v - dv; return false; }
    if (dir === d.dir) { d.ext = d.dir > 0 ? Math.max(d.ext, v) : Math.min(d.ext, v); return false; }
    // reversal: amplitude is the distance travelled since the previous extreme (or the start of the movement)
    const travelled = Math.abs(d.ext - d.startV);
    d.startV = d.ext; d.dir = dir; d.ext = v;
    if (travelled < minSwing) return false;
    if (d.n < 4) d.t[d.n++] = now; else { d.t[0] = d.t[1]; d.t[1] = d.t[2]; d.t[2] = d.t[3]; d.t[3] = now; }
    let c = 0; for (let i = 0; i < d.n; i++) if (now - d.t[i] <= 1200) c++;
    if (c >= 3) { d.n = 0; d.dir = 0; return true; }
    return false;
  }
  function bubble(x, y, fw, txt) { if (crowdN >= 4) return; for (const b of bubbles) if (!b.a) {   // fix2 N8: no bubbles at >= 4 faces
 b.a = 1; b.x = x; b.y = y; b.t = 0; b.fw = fw; b.txt = txt; return; } }
  function sparkleAt(a, fw, n, spread = 0.35) { for (let i = 0; i < n; i++) spawn(K.SPARK, a.x + (rand() - 0.5) * fw * spread * 2, a.y + (rand() - 0.5) * fw * spread, (rand() - 0.5) * fw * 0.6, -fw * (0.2 + rand() * 0.5), 0.9 + rand() * 0.5, fw * (0.06 + rand() * 0.06), (rand() * 4) | 0); }

  function fireSmile(ff, s, now) {
    const m = ff.anchors.mouthCenter, fw = ff.faceW, kind = (ff.costume && ff.costume.reactions && ff.costume.reactions.smile) || 'confetti';
    if (kind === 'hearts') { for (let i = 0; i < 10; i++) spawn(K.HEART, m.x + (rand() - 0.5) * fw * 0.4, m.y, (rand() - 0.5) * fw * 0.8, -fw * (0.5 + rand() * 0.6), 1.6, fw * (0.1 + rand() * 0.07), (rand() * 3) | 0); }
    else if (kind === 'snow') { for (let i = 0; i < 18; i++) spawn(K.FLAKE, m.x, m.y, (rand() - 0.5) * fw * 1.6, -fw * (0.2 + rand() * 0.9), 1.7, fw * (0.08 + rand() * 0.07), rand() > 0.5 ? 1 : 0); }
    else if (kind === 'sparks') { burst(K.SPARK, m.x, m.y, fw, 22, 1.4, 1.2, 4); }
    else { burst(K.CONF, m.x, m.y - fw * 0.1, fw, 32, 1.7, 1.8); for (let i = 0; i < 5; i++) spawn(K.HEART, m.x, m.y, (rand() - 0.5) * fw, -fw * (0.6 + rand() * 0.5), 1.5, fw * 0.1, (rand() * 3) | 0); }
    counts.smile++;
  }

  function update(faces, now, dt) {
    if (dt > 1) dt /= 1000; dt = dt < 0 ? 0 : dt > 0.05 ? 0.05 : dt; frame++;
    const n = faces.length; crowdN = n; sortedN = 0; let activeN = 0, smilingN = 0, flaming = 0;
    for (let i = 0; i < n; i++) {
      const ff = faces[i]; if (!ff || !ff.anchors) continue;
      dprNow = ff.dpr || dprNow;
      const s = stateOf(ff); s.seen = frame;
      if (ff.state === 'LEAVE') { s.score = 0; continue; }       // score resets on LEAVE
      const fw = ff.faceW, A = ff.anchors;
      if (ff.state === 'ACTIVE') activeN++;
      // hysteresis triggers
      const v = { smile: ff.smile || 0, jaw: ff.jaw || 0, brow: ff.brow || 0, puff: ff.cheekPuff != null ? ff.cheekPuff : (ff.bs && ff.bs.cheekPuff) || 0 };
      if (v.smile > ON && !s.on.smile && now >= s.cd.smile) { s.on.smile = true; s.cd.smile = now + COOLDOWN; fireSmile(ff, s, now); } else if (v.smile < OFF) s.on.smile = false;
      if (v.jaw > ON && !s.on.jaw && now >= s.cd.jaw) { s.on.jaw = true; s.cd.jaw = now + COOLDOWN; counts.jaw++;
        bubble(A.headTop.x + fw * 0.55, A.headTop.y - fw * 0.25, fw, 'Ho-ho-ho!');
        const m = A.mouthCenter; for (let k = 0; k < 14; k++) spawn(K.FLAKE, m.x, m.y + fw * 0.08, (rand() - 0.5) * fw * 0.7, fw * (0.15 + rand() * 0.5), 1.4, fw * (0.06 + rand() * 0.05), 0); } else if (v.jaw < OFF) s.on.jaw = false;
      if (v.brow > ON && !s.on.brow && now >= s.cd.brow) { s.on.brow = true; s.cd.brow = now + COOLDOWN; counts.brow++; sparkleAt(A.foreheadTop, fw, 12, 0.5); } else if (v.brow < OFF) s.on.brow = false;
      if (v.puff > 0.5 && !s.on.puff && now >= s.cd.puff) { s.on.puff = true; s.cd.puff = now + COOLDOWN; counts.puff++;
        const dir = ff.yawDeg > 8 ? -1 : ff.yawDeg < -8 ? 1 : (A.mouthCenter.x < (W || 1920) / 2 ? 1 : -1);
        wind = dir * 700; windT = 1.5; s.gust = 1.5; if (o.windImpulse) o.windImpulse(dir); } else if (v.puff < 0.3) s.on.puff = false;
      if (s.gust > 0) { s.gust -= dt; const m = A.mouthCenter; if (rand() < 0.6) spawn(K.FLAKE, m.x, m.y, Math.sign(wind) * fw * (1.2 + rand()), (rand() - 0.5) * fw * 0.4, 1.0, fw * 0.07, 1); }
      // winks (subject-side blinks)
      const bl = ff.blinkSubjectLeft != null ? ff.blinkSubjectLeft : (ff.blinkL || 0), br = ff.blinkSubjectRight != null ? ff.blinkSubjectRight : (ff.blinkR || 0);
      if (bl > ON && br < OFF) { s.winkL += dt * 1000; if (s.winkL >= 150 && s.winkL <= 600 && !s.winkFiredL && now >= s.cd.winkL) { s.winkFiredL = true; s.cd.winkL = now + COOLDOWN; counts.winkL++; burst(K.STAR, A.leftEye.x, A.leftEye.y, fw, 7, 0.8, 1.1, 4); } } else if (bl < OFF) { s.winkL = 0; s.winkFiredL = false; }
      if (br > ON && bl < OFF) { s.winkR += dt * 1000; if (s.winkR >= 150 && s.winkR <= 600 && !s.winkFiredR && now >= s.cd.winkR) { s.winkFiredR = true; s.cd.winkR = now + COOLDOWN; counts.winkR++; burst(K.STAR, A.rightEye.x, A.rightEye.y, fw, 7, 0.8, 1.1, 4); } } else if (br < OFF) { s.winkR = 0; s.winkFiredR = false; }
      // zzz: both eyes closed for 1 s
      if (bl > ON && br > ON) { s.closed += dt * 1000; if (s.closed >= 1000) { if (!s.zzzOn) { s.zzzOn = true; counts.zzz++; s.zzzNext = 0; }
        s.zzzNext -= dt; if (s.zzzNext <= 0) { s.zzzNext = 0.7; spawn(K.ZZZ, A.headTop.x + fw * 0.35, A.headTop.y + fw * 0.1, fw * 0.12, -fw * 0.3, 2.2, fw * (0.14 + rand() * 0.06), 0); } } }
      else if (bl < OFF && br < OFF) { s.closed = 0; s.zzzOn = false; }
      // head shake / nod
      if (now >= s.cd.shake && swing(s.yaw, ff.yawDeg, now, 12)) { s.cd.shake = now + COOLDOWN; counts.shake++; const h = A.headTop; for (let k = 0; k < 4; k++) { const i2 = spawn(K.DIZZY, h.x, h.y, 0, 0, 1.6, fw * 0.1, (rand() * 4) | 0); if (i2 >= 0) { prot[i2] = k * TAU / 4; pvr[i2] = 7; powner[i2] = -1; } } }
      if (now >= s.cd.nod && swing(s.pit, ff.pitchDeg, now, 8)) { s.cd.nod = now + COOLDOWN; counts.nod++; const f = A.foreheadTop; for (let k = 0; k < 10; k++) spawn(K.SPARK, f.x + (rand() - 0.5) * fw * 0.3, f.y + k * fw * 0.04, (rand() - 0.5) * fw * 0.3, fw * (0.4 + k * 0.06), 0.8, fw * 0.07, (rand() * 4) | 0); }
      if (ff.state === 'ACTIVE' && (ff.smile || 0) > 0.55) smilingN++;
      // costume effects
      const fx = ff.costume && ff.costume.fx;
      if (fx && fx.embers && flaming < 3) { flaming++; s.emberAcc += dt * (14 + 6 * (1 - quality / 3)); while (s.emberAcc >= 1) { s.emberAcc -= 1; if (s.embers >= Math.min(o.maxEmbersPerFace, 40 >> (quality > 1 ? 1 : 0))) break;
        const h = A.headTop, k = spawn(K.EMBER, h.x + (rand() - 0.5) * fw * 0.7, h.y - fw * (0.05 + rand() * 0.25), (rand() - 0.5) * fw * 0.3, -fw * (0.5 + rand() * 0.8), 1.4 + rand(), fw * (0.015 + rand() * 0.02), 0, ff.id); if (k >= 0) s.embers++; } }
      if (ff.costume && ff.costume.sparkles) { s.sparkAcc += dt * 3; if (s.sparkAcc >= 1) { s.sparkAcc -= 1; const a = rand() * TAU, r = fw * (0.55 + rand() * 0.2); spawn(K.TWINK, A.headTop.x + Math.cos(a) * r, A.headTop.y + fw * 0.2 + Math.sin(a) * r * 0.6, 0, -fw * 0.05, 0.9, fw * (0.05 + rand() * 0.04), (rand() * 4) | 0); } }
      sorted[sortedN++] = ff;
    }
    for (const [k, s] of states) if (s.seen !== frame) states.delete(k);
    // group photo
    if (smilingN >= 3) { smileHold += dt * 1000; if (smileHold >= 600 && now - lastPhoto > o.groupPhotoGapMs) { lastPhoto = now; counts.groupPhoto++; smileHold = 0; if (o.onGroupPhoto) o.onGroupPhoto(smilingN); } } else smileHold = 0;
    // sort by x for garland / pairs (insertion sort, no allocation)
    for (let i = 1; i < sortedN; i++) { const f = sorted[i], x = f.anchors.headTop.x; let j = i - 1; while (j >= 0 && sorted[j].anchors.headTop.x > x) { sorted[j + 1] = sorted[j]; j--; } sorted[j + 1] = f; }
    const gOn = sortedN >= 2; if (gOn && !garlandOn) counts.garland++; garlandOn = gOn;
    // pair hearts
    for (let i = 0; i < sortedN; i++) for (let j = i + 1; j < sortedN; j++) {
      const a = sorted[i], b = sorted[j], big = Math.max(a.faceW, b.faceW), dx = a.anchors.noseTip.x - b.anchors.noseTip.x, dy = a.anchors.noseTip.y - b.anchors.noseTip.y;
      if (dx * dx + dy * dy < (1.3 * big) * (1.3 * big)) { const key = a.id < b.id ? a.id * 64 + b.id : b.id * 64 + a.id; if (now >= (pairCd.get(key) || 0)) { pairCd.set(key, now + 4000); counts.pairHearts++;
        const mx = (a.anchors.noseTip.x + b.anchors.noseTip.x) / 2, my = (a.anchors.noseTip.y + b.anchors.noseTip.y) / 2;
        for (let k = 0; k < 7; k++) spawn(K.HEART, mx + (rand() - 0.5) * big * 0.3, my, (rand() - 0.5) * big * 0.5, -big * (0.3 + rand() * 0.4), 2, big * (0.08 + rand() * 0.05), (rand() * 3) | 0);
        for (let k = 0; k < 6; k++) spawn(K.FLAKE, mx + (rand() - 0.5) * big * 0.5, my, (rand() - 0.5) * big * 0.4, -big * (0.15 + rand() * 0.3), 2.2, big * 0.07, 0); } }
    }
    // mini-game: specials
    if (activeN > 0 && W > 0) { if (nextSpecial === 0) nextSpecial = now + o.snowCatchMinMs * 0.5 + rand() * 4000;
      if (now >= nextSpecial) { nextSpecial = now + o.snowCatchMinMs + rand() * (o.snowCatchMaxMs - o.snowCatchMinMs); spawnSpecial(W * (0.15 + rand() * 0.7), -40, sorted[0] ? sorted[0].faceW : 200); } }
    for (const sp of specials) if (sp.a) {
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.rot += dt * 0.6; sp.x += Math.sin(now * 0.002 + sp.ph) * dt * 20;
      if (sp.y > H + 80 && H > 0) { sp.a = 0; continue; }
      for (let i = 0; i < sortedN; i++) { const f = sorted[i]; if (f.state !== 'ACTIVE' || (f.jaw || 0) <= 0.5) continue;
        const m = f.anchors.mouthCenter, dx = m.x - sp.x, dy = m.y - sp.y, r = 0.35 * f.faceW + sp.size * 0.25;
        if (dx * dx + dy * dy < r * r) { sp.a = 0; const s = states.get(f.id); if (s) s.score++; counts.snowCatch++; burst(K.SPARK, sp.x, sp.y, f.faceW, 22, 1.2, 1.1, 4); burst(K.FLAKE, sp.x, sp.y, f.faceW, 6, 0.8, 1.2, 2); break; } }
    }
    // particles
    if (windT > 0) { windT -= dt; if (windT <= 0) wind = 0; }
    for (let i = 0; i < N; i++) { if (!alive[i]) continue;
      plife[i] -= dt; if (plife[i] <= 0) { kill(i); continue; }
      const k = pkind[i];
      if (k === K.CONF) pvy[i] += 900 * dt * (psize[i] / 8); else if (k === K.FLAKE || k === K.HEART) { pvy[i] += 80 * dt; if (k === K.FLAKE) pvx[i] += wind * dt * 0.6; } else if (k === K.SPARK || k === K.STAR) pvy[i] += 160 * dt * (psize[i] / 12);
      else if (k === K.EMBER) { pvx[i] += (Math.sin(now * 0.004 + i) * 40 + wind * 0.2) * dt; }
      pvx[i] *= 1 - Math.min(0.9, dt * 0.9); px[i] += pvx[i] * dt; py[i] += pvy[i] * dt; prot[i] += pvr[i] * dt;
    }
    for (const b of bubbles) if (b.a) { b.t += dt; if (b.t > 1.5) b.a = 0; }
  }

  function spawnSpecial(x, y, fw) { for (const sp of specials) if (!sp.a) { sp.a = 1; sp.x = x; sp.y = y; sp.vx = (rand() - 0.5) * 20; sp.vy = Math.max(60, (H || 1080) * 0.13); sp.rot = 0; sp.ph = rand() * 6; sp.size = Math.min(170 * dprNow, Math.max(70 * dprNow, fw * 0.55)); return true; } return false; }

  function img(ctx, im, x, y, size, rot, alpha) {
    const c = Math.cos(rot) * size / 64, s = Math.sin(rot) * size / 64; ctx.globalAlpha = alpha; ctx.setTransform(c, s, -s, c, x, y); ctx.drawImage(im, -32, -32);
  }
  function draw(ctx, now) {
    W = ctx.canvas.width; H = ctx.canvas.height;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    // heat tint behind flames (soft, alpha <= .18, source-over): drawn first so particles stay on top
    for (let i = 0; i < sortedN; i++) { const f = sorted[i]; if (f.state === 'LEAVE' || !(f.costume && f.costume.fx && f.costume.fx.heat)) continue;
      const h = f.anchors.headTop, r = f.faceW * 1.1; ctx.globalAlpha = 0.16 * (0.85 + 0.15 * Math.sin(now * 0.012 + f.id)); ctx.drawImage(S.heat, h.x - r, h.y - r * 1.3, r * 2, r * 2); }
    // garland
    if (o.garland && sortedN >= 2 && sortedN < 4) drawGarland(ctx, now);   // fix2 N8: never at >= 4 faces
    for (let i = 0; i < N; i++) { if (!alive[i]) continue;
      const k = pkind[i], t = plife[i] / pmax[i], size = psize[i];
      switch (k) {
        case K.CONF: { const a = Math.min(1, t * 3); ctx.globalAlpha = a; ctx.setTransform(Math.cos(prot[i]), Math.sin(prot[i]), -Math.sin(prot[i]), Math.cos(prot[i]), px[i], py[i]); ctx.fillStyle = CONFETTI[pcol[i] % 6]; ctx.fillRect(-size * 0.5, -size * 0.25 * Math.abs(Math.sin(prot[i] * 2) + 0.3), size, size * 0.5); break; }
        case K.HEART: img(ctx, S.heart[pcol[i] % 3], px[i], py[i], size, Math.sin(prot[i]) * 0.3, Math.min(1, t * 2.5)); break;
        case K.FLAKE: img(ctx, S.flake[pcol[i] & 1], px[i], py[i], size, prot[i], Math.min(1, t * 2.5)); break;
        case K.SPARK: case K.STAR: case K.TWINK: img(ctx, S.star[pcol[i] % 4], px[i], py[i], size * (0.5 + t), prot[i] * 0.3, Math.min(1, t * 3)); break;
        case K.DIZZY: { const ang = prot[i]; const cx = px[i] + Math.cos(ang) * size * 3.2, cy = py[i] - size * 1.2 + Math.sin(ang) * size * 1.2; img(ctx, S.star[pcol[i] % 4], cx, cy, size * 1.6, ang, Math.min(1, t * 3)); break; }
        case K.ZZZ: { ctx.globalAlpha = Math.min(1, t * 2); ctx.setTransform(1, 0, 0, 1, px[i], py[i]); ctx.font = `700 ${size * (1.1 - t * 0.3)}px "Segoe UI",Arial,sans-serif`; ctx.fillStyle = C.white; ctx.strokeStyle = C.primary; ctx.lineWidth = Math.max(2, size * 0.14); ctx.strokeText('z', 0, 0); ctx.fillText('z', 0, 0); break; }
        case K.EMBER: { const e = size * 5 * (0.4 + t); ctx.globalAlpha = Math.min(1, t * 2.2); ctx.globalCompositeOperation = 'lighter'; ctx.setTransform(1, 0, 0, 1, px[i], py[i]); ctx.drawImage(S.ember, -e, -e, e * 2, e * 2); ctx.globalCompositeOperation = 'source-over'; break; }
        default: break;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    if (crowdN < 4) for (const b of bubbles) if (b.a) drawBubble(ctx, b);
    for (const sp of specials) if (sp.a) { const g = 0.85 + 0.15 * Math.sin(now * 0.006 + sp.ph); ctx.globalAlpha = g; ctx.setTransform(Math.cos(sp.rot) * sp.size / 128, Math.sin(sp.rot) * sp.size / 128, -Math.sin(sp.rot) * sp.size / 128, Math.cos(sp.rot) * sp.size / 128, sp.x, sp.y); ctx.drawImage(S.big, -64, -64); }
    ctx.restore();
  }
  function drawBubble(ctx, b) {
    const a = b.t < 0.15 ? b.t / 0.15 : b.t > 1.1 ? Math.max(0, 1 - (b.t - 1.1) / 0.4) : 1, fs = Math.max(13 * dprNow, b.fw * 0.17), y = b.y - b.t * b.fw * 0.25;
    ctx.save(); ctx.globalAlpha = a; ctx.font = `${THEME.font.bold} ${fs}px ${THEME.font.family}`; const w = ctx.measureText(b.txt).width + fs * 1.2, h = fs * 1.8, sc = 0.7 + 0.3 * Math.min(1, b.t / 0.2);
    // review B1: the bubble stays 1.4 grid units inside every canvas edge (clear of the frame-bulb lane)
    const cw = ctx.canvas.width, chh = ctx.canvas.height, sm = 1.4 * chh / 24;
    const bx = Math.max(sm + w / 2, Math.min(cw - sm - w / 2, b.x)), by = Math.max(sm + h / 2, Math.min(chh - sm - h, y));
    ctx.translate(bx, by); ctx.scale(sc, sc); ctx.fillStyle = C.white; ctx.strokeStyle = C.primary; ctx.lineWidth = Math.max(2, fs * 0.14);
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h / 2); ctx.moveTo(-w * 0.28, h / 2 - 1); ctx.lineTo(-w * 0.42, h / 2 + fs * 0.7); ctx.lineTo(-w * 0.1, h / 2 - 1); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.primary; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.txt, 0, 1); ctx.restore();
  }
  function drawGarland(ctx, now) {
    let bulbs = 0; ctx.lineCap = 'round';
    for (let i = 0; i + 1 < sortedN && bulbs < 120; i++) {
      const a = sorted[i], b = sorted[i + 1]; if (a.state === 'LEAVE' || b.state === 'LEAVE') continue;
      const A = a.anchors.headTop, B = b.anchors.headTop, fw = (a.faceW + b.faceW) / 2, dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy); if (dist > fw * 6) continue;
      const ya = A.y - a.faceW * 0.02, yb = B.y - b.faceW * 0.02, sag = Math.min(fw * 0.7, dist * 0.22 + fw * 0.12), seg = 14;
      ctx.globalAlpha = 0.95; ctx.strokeStyle = C.primary; ctx.lineWidth = Math.max(2, fw * 0.02); ctx.beginPath();
      for (let k = 0; k <= seg; k++) { const t = k / seg, x = A.x + dx * t, y = ya + (yb - ya) * t + sag * 4 * t * (1 - t); ctx[k ? 'lineTo' : 'moveTo'](x, y); } ctx.stroke();
      const nb = Math.max(3, Math.round(dist / (fw * 0.3)));
      for (let k = 0; k <= nb && bulbs < 120; k++) { const t = k / nb, x = A.x + dx * t, y = ya + (yb - ya) * t + sag * 4 * t * (1 - t), ci = (k + i) % 6, tw = 0.65 + 0.35 * Math.sin(now * 0.006 + k * 1.9 + i);
        const r = fw * 0.075; ctx.globalAlpha = tw * 0.55; ctx.drawImage(S.glow[ci], x - r * 2.2, y - r * 2.2 + r * 0.6, r * 4.4, r * 4.4); ctx.globalAlpha = 1; ctx.fillStyle = CONFETTI[ci]; ctx.beginPath(); ctx.arc(x, y + r * 0.8, r * 0.55, 0, TAU); ctx.fill(); bulbs++; }
    }
    ctx.globalAlpha = 1;
  }
  /** Pill with an SVG-drawn snowflake and the score, placed to the right of the name tag. tagRect = {x,y,w,h} canvas px. */
  function drawTag(ctx, ff, tagRect) {
    const s = states.get(ff.id); if (!s || !tagRect || s.score <= 0) return;   // v3: no empty "0" pill on the costume (owner: no overlap)
    const h = tagRect.h * 0.9, fs = h * 0.62, x = tagRect.x + tagRect.w + h * 0.25, y = tagRect.y + (tagRect.h - h) / 2, txt = String(s.score);
    ctx.save(); ctx.font = `800 ${fs}px "Segoe UI",Arial,sans-serif`; const w = h * 1.5 + ctx.measureText(txt).width * 0.6;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = C.primary; ctx.lineWidth = Math.max(1.5, h * 0.08); ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.blue; ctx.lineWidth = Math.max(1.2, h * 0.07); ctx.lineCap = 'round'; ctx.beginPath(); flakePath(ctx, x + h * 0.5, y + h / 2, h * 0.3); ctx.stroke();
    ctx.fillStyle = C.primary; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + h * 0.95, y + h / 2 + 1); ctx.restore();
  }
  /** Group-photo banner "Azercell ailəsi" (during the photo countdown and in the captured frame). t = ms clock for the shimmer. */
  // Banner geometry (owner rule: no overlap). Stars sit OUTSIDE the measured text with a 0.6 em gap, the pill grows to fit
  // (text + 2 x (gap + star diameter + padding)), and the whole pill is clamped inside the canvas at any width (font shrinks).
  function bannerLayout(ctx, W2, H2) {
    const txt = 'Azercell ailəsi', FONT = (s) => `${THEME.font.bold} ${s}px ${THEME.font.family}`;
    let fs = Math.max(10, H2 * 0.06); ctx.save(); ctx.font = FONT(fs);
    const em = ctx.measureText(txt).width / fs, side = 0.6 + 2 * 0.22 * 1.9 + 0.5, units = em + 2 * side;   // em units of fs
    fs = Math.min(fs, (0.96 * W2) / units); ctx.font = FONT(fs);
    const tw = ctx.measureText(txt).width, h = fs * 1.9, R = h * 0.22, gap = 0.6 * fs, w = tw + 2 * (gap + 2 * R + 0.5 * fs);
    ctx.restore();
    // bottom edge 0.12 H above the canvas bottom: clear of the 0.10 H capture band (no overlap in the saved photo)
    const x = Math.max(0, Math.min(W2 - w, (W2 - w) / 2)), y = Math.max(0, H2 - h - H2 * 0.12), cx = x + w / 2;
    return { txt, font: FONT(fs), fs, x, y, w, h, R, text: { x: cx - tw / 2, y: y + h / 2 - fs * 0.5, w: tw, h: fs },
      stars: [{ cx: cx - tw / 2 - gap - R, cy: y + h / 2, R }, { cx: cx + tw / 2 + gap + R, cy: y + h / 2, R }] };
  }
  function drawBanner(ctx, W2, H2, t) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const L = bannerLayout(ctx, W2, H2), { fs, txt, x, y, w, h } = L; ctx.font = L.font;
    // BRAND_SPEC p.35/p.70: solid white pill, 1 px Mid Purple stroke, Purple Bold text, no gradient, no glow, no shimmer.
    // Stars: Highlight Yellow (used sparingly, p.30) with a thin Purple outline so they read on white; fixed, no spin.
    ctx.fillStyle = THEME.color.white; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = THEME.color.mid; ctx.lineWidth = Math.max(1, W2 / 1920); ctx.stroke();
    ctx.fillStyle = THEME.color.primary; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + w / 2, y + h / 2 + fs * 0.04);
    ctx.fillStyle = THEME.color.hlYellow; ctx.strokeStyle = THEME.color.primary; ctx.lineWidth = Math.max(1, fs * 0.04);
    for (const s of L.stars) { ctx.beginPath(); starPath(ctx, s.cx, s.cy, s.R, 0.4, -Math.PI / 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  function clear() { alive.fill(0); nAlive = 0; powner.fill(-1); states.clear(); for (const b of bubbles) b.a = 0; for (const s of specials) s.a = 0; wind = 0; windT = 0; smileHold = 0; nextSpecial = 0; pairCd.clear(); sortedN = 0; }
  function setQuality(q) { quality = q < 0 ? 0 : q > 3 ? 3 : q | 0; cap = Math.max(24, Math.floor(N / (1 << quality))); }
  return { update, draw, clear, drawBanner, bannerLayout, drawTag, setQuality, counts, scores: (id) => (states.get(id) || { score: 0 }).score, debugSpawnSpecial: (x, y, fw) => spawnSpecial(x, y, fw || 200), get aliveCount() { return nAlive; } };
}

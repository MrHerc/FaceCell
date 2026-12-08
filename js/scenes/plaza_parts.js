// Painters and small simulations for the Plaza and Yolka scenes (P3b). No allocation in update/draw paths.
// Shapes come from assets/plaza/plaza_shapes.js (shared with build_plaza.mjs). Palette: THEME (js/theme.js, C1).
import { THEME } from '../theme.js';
import { clampDt, spring, smooth as smoothstep, isCalm } from '../motion.js';
import { mk, g2, freeCanvas } from './util.js';

export { clampDt, spring, isCalm };
export const CO = THEME.color;
export const FONT = THEME.font.family;
const TAU = Math.PI * 2;
export const sstep = (a, b, x) => smoothstep(a, b, x);

/* ------------------------------------------------------------------ raster of one shape layer */
const pathCache = new Map();
const pathOf = (d) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };

/** Paint layer.shapes (world coords) into a new canvas of layer.w*rs x layer.h*rs. */
/** Opaque full-frame back layer: sky gradient, stars, skyline. Drawn 1:1 each frame (a scaled or gradient-filled full frame costs 3-6 ms in software). */
export function rasterBack(W, H, S, ox, skyline, stars) {
  const cv = mk(W, H), c = g2(cv);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, CO.primary); g.addColorStop(0.55, '#6B4A9C'); g.addColorStop(0.9, CO.mid); g.addColorStop(1, CO.mid);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.setTransform(S, 0, 0, S, ox, 0); c.fillStyle = CO.white; c.globalAlpha = 0.7; c.fill(stars); c.globalAlpha = 1;
  paintShapes(c, skyline.shapes);
  return cv;
}
export function rasterLayer(layer, rs) {
  const cv = mk(Math.ceil(layer.w * rs), Math.ceil(layer.h * rs)), c = g2(cv);
  c.scale(rs, rs); c.translate(-layer.x, -layer.y);
  paintShapes(c, layer.shapes);
  return cv;
}
function paintShapes(c, sh) {
  {
  for (let i = 0; i < sh.length; i++) {
    const s = sh[i], p = pathOf(s.d);
    c.globalAlpha = s.o;
    if (s.f) { c.fillStyle = s.f; if (s.eo) c.fill(p, 'evenodd'); else c.fill(p); }
    if (s.s) { c.strokeStyle = s.s; c.lineWidth = s.sw; c.stroke(p); }
  }
  c.globalAlpha = 1;
  }
}
export function freeRaster(cv) { freeCanvas(cv); }

/** logo (HTMLImageElement of assets/logo.webp) drawn UNMODIFIED, aspect kept, contain-fit and centred in slot, on the building raster. */
export function paintLogo(cv, layer, rs, slot, img) {
  const c = g2(cv); const ar = img.naturalWidth / img.naturalHeight;
  let w = slot.w, h = w / ar; if (h > slot.h) { h = slot.h; w = h * ar; }
  const x = slot.x + (slot.w - w) / 2, y = slot.y + (slot.h - h) / 2;
  c.save(); c.setTransform(rs, 0, 0, rs, -layer.x * rs, -layer.y * rs); c.imageSmoothingQuality = 'high'; c.drawImage(img, x, y, w, h); c.restore();
  return { x, y, w, h };
}

/* ------------------------------------------------------------------ sky */
export function makeStars(rand) {
  const p = new Path2D();
  for (let i = 0; i < 90; i++) { const x = rand() * 1920, y = Math.pow(rand(), 1.5) * 560, r = 0.8 + rand() * 1.3; p.rect(x, y, r * 1.6, r * 1.6); }
  return p;
}
export function makeSkyGrad(ctx, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, CO.primary); g.addColorStop(0.55, '#6B4A9C'); g.addColorStop(0.9, CO.mid); g.addColorStop(1, CO.mid);
  return g;
}

/* ------------------------------------------------------------------ figures (8 original vector people, no likeness) */
// 3 body types; coats Purple / Blue / Silver; small Santa hats on figures 1, 4, 6. Skin = Silver, hair = Purple / Mid.
const TYPES = [{ bw: 30, h: 132 }, { bw: 40, h: 126 }, { bw: 50, h: 118 }];
const FIG = [
  { x: 420, t: 1, coat: CO.primary, hair: CO.mid, hat: 0, side: 1 }, { x: 474, t: 0, coat: CO.silver, hair: CO.primary, hat: 1, side: -1 },
  { x: 528, t: 2, coat: CO.blue, hair: CO.primary, hat: 0, side: 1 }, { x: 582, t: 0, coat: CO.primary, hair: CO.mid, hat: 0, side: -1 },
  { x: 634, t: 1, coat: CO.blue, hair: CO.mid, hat: 1, side: 1 }, { x: 884, t: 2, coat: CO.silver, hair: CO.primary, hat: 0, side: -1 },
  { x: 934, t: 0, coat: CO.primary, hair: CO.primary, hat: 1, side: 1 }, { x: 984, t: 1, coat: CO.silver, hair: CO.mid, hat: 0, side: -1 },
];
export function makeFigures(rand) {
  return FIG.map((f, i) => ({
    ...f, i, ang: { x: 0.12, v: 0 }, jy: { x: 0, v: 0 }, waveT: -1, nextWave: 0.3 + i * 0.17 * WAVE_PERIOD,   // fix2 N10: neighbours 0.17 period apart blinkT: -1, nextBlink: 1 + rand() * 4, jumpAt: -1, jumped: false, tw: 0,
  }));
}
const RAISED = 2.55;
// fix2 N10: every figure waves once per WAVE_PERIOD, neighbours offset by 0.17 period (0.92 s = 1.5 beats of 0.6 s), so no two
// adjacent arms rise together; the rhythm stays a slow ripple along the row instead of random coincidences.
const WAVE_PERIOD = 5.4;
export function updateFigure(f, dt, rand, calm, jumpNow) {
  if (calm) { f.ang.x = RAISED; f.ang.v = 0; f.jy.x = 0; f.blinkT = -1; return; }
  f.nextWave -= dt; f.nextBlink -= dt;
  if (f.waveT < 0 && f.nextWave <= 0) f.waveT = 0;
  let target = 0.12;
  if (f.waveT >= 0) {
    f.waveT += dt; const w = f.waveT;
    if (w < 0.25) target = RAISED; else if (w < 2.2) target = (((w - 0.25) / 0.3) | 0) % 2 ? 2.9 : 2.2; else target = 0.12;
    if (w > 2.9) { f.waveT = -1; f.nextWave = WAVE_PERIOD - 2.9; }
  }
  spring(f.ang, target, dt, 120, 12, false);
  if (f.blinkT >= 0) { f.blinkT += dt; if (f.blinkT > 0.12) { f.blinkT = -1; f.nextBlink = 3 + rand() * 3; } } else if (f.nextBlink <= 0) f.blinkT = 0;
  // one jump on `jumpNow` (00:00): staggered by 60 ms, target up for 0.26 s then back, spring k 220 c 14
  if (jumpNow && f.jumpAt < 0 && !f.jumped) { f.jumpAt = -f.i * 0.06; f.jumped = true; }
  let jt = 0;
  if (f.jumpAt > -1) { f.jumpAt += dt; if (f.jumpAt > 0 && f.jumpAt < 0.26) jt = -34; if (f.jumpAt > 0.6) f.jumpAt = -9; }
  spring(f.jy, jt, dt, 220, 14, false);
}
export function resetJump(f) { f.jumpAt = -1; f.jumped = false; }

/** draw one figure; ctx transform is world->screen; feet at (f.x, ground). `armRaised` = settled pose (calm) */
export function drawFigure(ctx, f, ground) {
  const T = TYPES[f.t], bw = T.bw, h = T.h, hy = -h + 18, sy = -h + 40;
  ctx.save(); ctx.translate(f.x, ground + f.jy.x);
  // legs and shoes
  ctx.fillStyle = f.coat === CO.primary ? CO.mid : CO.primary;
  ctx.fillRect(-bw * 0.3, -36, bw * 0.24, 34); ctx.fillRect(bw * 0.06, -36, bw * 0.24, 34);
  ctx.fillStyle = CO.white; ctx.fillRect(-bw * 0.34, -4, bw * 0.3, 4); ctx.fillRect(bw * 0.04, -4, bw * 0.3, 4);
  // far arm (rest) then coat then wave arm
  const wv = f.side, a = f.ang.x;
  const arm = (side, ang) => {
    ctx.save(); ctx.translate(side * bw * 0.5, sy); ctx.rotate(-side * ang);
    ctx.lineCap = 'round'; ctx.strokeStyle = f.coat; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.stroke();
    ctx.strokeStyle = CO.white; ctx.lineWidth = 2; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(-4.5, 27); ctx.lineTo(4.5, 27); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, 35, 4.8, 0, TAU); ctx.fill();
    ctx.restore();
  };
  arm(-wv, 0.12);
  ctx.fillStyle = f.coat; ctx.beginPath();
  ctx.moveTo(-bw * 0.5, sy - 2); ctx.quadraticCurveTo(0, sy - 12, bw * 0.5, sy - 2); ctx.lineTo(bw * 0.62, -32); ctx.lineTo(-bw * 0.62, -32); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = f.coat === CO.silver ? CO.mid : CO.white; ctx.globalAlpha = f.coat === CO.silver ? 0.6 : 0.8; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-bw * 0.62, -33); ctx.lineTo(bw * 0.62, -33); ctx.moveTo(0, sy + 2); ctx.lineTo(0, -33); ctx.stroke(); ctx.globalAlpha = 1;
  arm(wv, a);
  // head, hair, face
  ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, hy, 13, 0, TAU); ctx.fill();
  ctx.strokeStyle = CO.mid; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = f.hair; ctx.beginPath(); ctx.arc(0, hy, 13.4, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(7, hy - 9, 0, hy - 10); ctx.quadraticCurveTo(-8, hy - 9, -13.4, hy); ctx.fill();
  if (f.t === 2) { ctx.beginPath(); ctx.arc(0, hy - 14, 5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.primary; ctx.lineWidth = 1.6;
  if (f.blinkT >= 0) { ctx.beginPath(); ctx.moveTo(-6.5, hy + 1.5); ctx.lineTo(-2.5, hy + 1.5); ctx.moveTo(2.5, hy + 1.5); ctx.lineTo(6.5, hy + 1.5); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(-4.5, hy + 1.5, 1.7, 0, TAU); ctx.arc(4.5, hy + 1.5, 1.7, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, hy + 4, 4, 0.25, Math.PI - 0.25); ctx.stroke();
  if (f.hat) {
    ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.moveTo(-13, hy - 6); ctx.quadraticCurveTo(-8, hy - 24, 9, hy - 26); ctx.quadraticCurveTo(12, hy - 14, 13, hy - 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = CO.silver; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = CO.white; ctx.fillRect(-14, hy - 8, 28, 5); ctx.beginPath(); ctx.arc(10, hy - 26, 3.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ sleigh + 8 drones (D15) */
export const SLEIGH = { logoW: 160, logoH: 160 / 2.282, logoCX: -52, logoCY: 28 };
let hullP = null, rimP = null, runP = null;
function sleighPaths() {
  if (hullP) return;
  hullP = new Path2D('M-150 92L-146 -14Q-144 -24 -130 -24H100Q130 -24 150 -58Q168 -34 164 -2Q160 44 118 74L108 92Z');
  rimP = new Path2D('M-146 -14Q-144 -24 -130 -24H100Q130 -24 150 -58');
  runP = new Path2D('M-140 104H110Q150 104 158 72M-120 92V104M-20 92V104M70 92V104');
}
const DRONES = [];
for (let a = -1; a <= 1; a += 2) for (let i = 0; i < 4; i++) DRONES.push({ x: 520 - 62 * i, y: a * (18 + 34 * i), ph: (i * 0.9 + (a > 0 ? 0.4 : 0)) });

/** draw sleigh + 8 drones at (x,y) with scale k and tilt (rad). biq = ready canvas of biq_white.svg (or null -> placeholder rect). Faces +x always. */
export function drawSleighGroup(ctx, x, y, k, tilt, t, biq, cordPrev) {
  sleighPaths();
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(tilt);
  // trails (Mid Purple fading to transparent) behind each drone
  ctx.lineCap = 'round'; ctx.lineWidth = 3;
  ctx.strokeStyle = CO.mid;
  for (let d = 0; d < 8; d++) {
    const D = DRONES[d], by = D.y + Math.sin(t * 1.9 + D.ph) * 3;
    for (let s = 0; s < 4; s++) { ctx.globalAlpha = 0.42 - s * 0.1; ctx.beginPath(); ctx.moveTo(D.x - 8 - s * 28, by); ctx.lineTo(D.x - 8 - (s + 1) * 28, by); ctx.stroke(); }
  }
  // cords from the hitch to each drone
  ctx.globalAlpha = 0.32; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1.4; ctx.beginPath();
  for (let d = 0; d < 8; d++) { const D = DRONES[d]; ctx.moveTo(150, -6); ctx.lineTo(D.x, D.y + Math.sin(t * 1.9 + D.ph) * 3); }
  ctx.stroke(); ctx.globalAlpha = 1;
  // runners and hull
  ctx.strokeStyle = CO.silver; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke(runP);
  ctx.fillStyle = CO.primary; ctx.fill(hullP);
  ctx.lineWidth = 3; ctx.strokeStyle = CO.silver; ctx.stroke(hullP);
  ctx.lineWidth = 6; ctx.strokeStyle = CO.white; ctx.stroke(rimP);
  // gifts at the back (Blue / Silver / Mid, white ribbons)
  const gift = (gx, gy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(gx, gy, w, h); ctx.fillStyle = CO.white; ctx.fillRect(gx + w / 2 - 2.5, gy, 5, h); ctx.fillRect(gx, gy + h * 0.4, w, 5); };
  gift(-138, -62, 42, 38, CO.blue); gift(-92, -50, 34, 26, CO.silver); gift(-124, -88, 28, 26, CO.mid);
  // Santa: purple coat and hat, white trim, Silver outline against the purple sky
  ctx.lineWidth = 2.5; ctx.strokeStyle = CO.silver;
  ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.roundRect(36, -84, 58, 62, 16); ctx.fill(); ctx.stroke();
  ctx.fillStyle = CO.white; ctx.fillRect(40, -30, 52, 8); ctx.fillRect(72, -78, 5, 48);      // hem trim and coat opening only (no cross)
  ctx.fillStyle = CO.mid; ctx.fillRect(38, -52, 56, 6);
  ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(74, -98, 14, 0, TAU); ctx.fill();
  ctx.fillStyle = CO.white; ctx.beginPath(); ctx.moveTo(60, -96); ctx.quadraticCurveTo(74, -66, 90, -96); ctx.quadraticCurveTo(76, -100, 60, -96); ctx.fill();
  ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(80, -98.5, 1.8, 0, TAU); ctx.arc(70, -98.5, 1.8, 0, TAU); ctx.fill();
  ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.moveTo(60, -104); ctx.quadraticCurveTo(66, -134, 98, -128); ctx.quadraticCurveTo(92, -116, 88, -104); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = CO.white; ctx.fillRect(58, -108, 32, 7); ctx.beginPath(); ctx.arc(99, -128, 6, 0, TAU); ctx.fill();
  ctx.strokeStyle = CO.silver; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(90, -60); ctx.lineTo(150, -6); ctx.stroke();
  // BIQ logo: biq_white.svg unmodified, upright (only the sleigh tilt applies), centred in the clear panel
  const lw = SLEIGH.logoW, lh = SLEIGH.logoH, lx = SLEIGH.logoCX - lw / 2, ly = SLEIGH.logoCY - lh / 2;
  if (biq) ctx.drawImage(biq, lx, ly, lw, lh); else { ctx.globalAlpha = 0.28; ctx.fillStyle = CO.white; ctx.fillRect(lx, ly, lw, lh); ctx.globalAlpha = 1; }
  // drones: body, rotor arms, Electric Blue rotor discs (12 Hz shimmer), no nav lights
  for (let d = 0; d < 8; d++) {
    const D = DRONES[d], dy = D.y + Math.sin(t * 1.9 + D.ph) * 3;
    ctx.save(); ctx.translate(D.x, dy); ctx.scale(1.6, 1.6);
    ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-11, -4, 22, 9, 4); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = CO.silver; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(20, -6); ctx.stroke();
    ctx.fillStyle = CO.blue;
    const sh = 0.5 + 0.18 * Math.sin(t * TAU * 12 + D.ph * 3);
    ctx.globalAlpha = sh; ctx.beginPath(); ctx.ellipse(-20, -7, 14, 3.4, 0, 0, TAU); ctx.ellipse(20, -7, 14, 3.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.restore();
  }
  ctx.restore();
}

/** Bake biq_white.svg to a canvas at the largest drawn size (logo px * scale * dpr) so each frame is one drawImage. */
export function bakeBiq(img, widthPx) {
  const w = Math.max(64, Math.ceil(widthPx)), h = Math.round(w / 2.282), cv = mk(w, h);
  g2(cv).drawImage(img, 0, 0, w, h);
  return cv;
}

/* ------------------------------------------------------------------ snow (cap 150 here, D13: none under calm) */
export function makeSnow(n, rand) {
  const s = { n, x: new Float32Array(n), y: new Float32Array(n), v: new Float32Array(n), r: new Float32Array(n), ph: new Float32Array(n) };
  for (let i = 0; i < n; i++) { s.x[i] = rand() * 1920; s.y[i] = rand() * 1080; s.v[i] = 16 + rand() * 30; s.r[i] = 1 + rand() * 1.8; s.ph[i] = rand() * TAU; }
  return s;
}
export function updateSnow(s, dt, t) {
  for (let i = 0; i < s.n; i++) { s.y[i] += s.v[i] * dt; s.x[i] += Math.sin(t * 0.6 + s.ph[i]) * 8 * dt; if (s.y[i] > 905) { s.y[i] = -6; } if (s.x[i] > 1925) s.x[i] = -4; else if (s.x[i] < -5) s.x[i] = 1920; }
}
export function drawSnow(ctx, s, topY, botY) {
  ctx.fillStyle = CO.white; ctx.globalAlpha = 0.8;
  for (let i = 0; i < s.n; i++) { const y = s.y[i]; if (y < topY || y > botY) continue; const r = s.r[i]; ctx.fillRect(s.x[i], y, r, r); }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ fireworks in brand colours (accents 1 burst in 6) */
const FW_COL = [CO.white, CO.blue, CO.mid, CO.silver, CO.blue, CO.white];
const FW_ACC = [CO.yellow, CO.orange, CO.green];
export function makeFW(n = 260) {
  return { n, x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), life: new Float32Array(n), ttl: new Float32Array(n), col: new Uint8Array(n), kind: new Uint8Array(n), tgt: new Float32Array(n), cnt: 0, bursts: 0, lastBurstT: -9, cur: 0 };
}
const FWC = FW_COL.concat(FW_ACC);
export function fwLaunch(f, x, ground, ty, col, i0) {
  for (let k = 0; k < f.n; k++) { const i = (f.cur + k) % f.n; if (f.life[i] <= 0) { f.cur = i + 1; f.x[i] = x; f.y[i] = ground; f.vx[i] = 0; f.tgt[i] = ty; f.vy[i] = (ty - ground) / 0.8; f.life[i] = f.ttl[i] = 0.8; f.col[i] = col; f.kind[i] = 0; return; } }
}
export function fwUpdate(f, dt, S) {
  for (let i = 0; i < f.n; i++) {
    if (f.life[i] <= 0) continue;
    f.life[i] -= dt;
    if (f.kind[i] === 0) {
      f.y[i] += f.vy[i] * dt;
      if (f.life[i] <= 0) { // burst
        f.bursts++; const c = f.col[i], cx = f.x[i], cy = f.y[i]; let m = 0;
        for (let k = 0; k < f.n && m < 54; k++) {
          const j = (f.cur + k) % f.n; if (f.life[j] > 0) continue;
          const a = (m / 54) * TAU, sp = (120 + (m % 3) * 34) * S;
          f.x[j] = cx; f.y[j] = cy; f.vx[j] = Math.cos(a) * sp; f.vy[j] = Math.sin(a) * sp; f.life[j] = f.ttl[j] = 1.3 + (m % 4) * 0.12; f.col[j] = c; f.kind[j] = 1; m++;
        }
      }
    } else { f.vx[i] *= Math.exp(-1.2 * dt); f.vy[i] = f.vy[i] * Math.exp(-1.2 * dt) + 55 * S * dt; f.x[i] += f.vx[i] * dt; f.y[i] += f.vy[i] * dt; }
  }
}
export function fwDraw(f, ctx, alpha, S) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let c = 0; c < FWC.length; c++) {
    let started = false;
    for (let i = 0; i < f.n; i++) {
      if (f.life[i] <= 0 || f.col[i] !== c) continue;
      if (!started) { ctx.fillStyle = FWC[c]; started = true; }
      const u = f.life[i] / f.ttl[i]; ctx.globalAlpha = alpha * (f.kind[i] === 0 ? 1 : Math.min(1, u * 1.6));
      const r = (f.kind[i] === 0 ? 3.6 : 6 * (0.5 + u * 0.5)) * S; ctx.fillRect(f.x[i] - r / 2, f.y[i] - r / 2, r, r);
    }
  }
  ctx.restore();
}
export function fwCount(f) { let c = 0; for (let i = 0; i < f.n; i++) if (f.life[i] > 0) c++; return c; }
/** colour index of the k-th burst: accent exactly every 6th */
export function fwColor(k) { return k % 6 === 5 ? 6 + ((k / 6) | 0) % 3 : k % 5; }

/* ------------------------------------------------------------------ tree lights / star (shared by plaza and yolka) */
export function drawTreeLights(ctx, lights, t, calm, size) {
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const tw = calm ? 0.85 : 0.55 + 0.4 * Math.sin(t * TAU * (0.3 + 0.3 * ((i * 7) % 3) / 2) + l.ph * TAU);
    ctx.globalAlpha = 0.25 * tw; ctx.fillStyle = l.c; ctx.beginPath(); ctx.arc(l.x, l.y, size * 2.6, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.78 + 0.12 * tw; ctx.beginPath(); ctx.arc(l.x, l.y, size, 0, TAU); ctx.fill();   // fix2 N13: crisp core ~.9
  }
  ctx.globalAlpha = 1;
}
export { mk, g2, freeCanvas };

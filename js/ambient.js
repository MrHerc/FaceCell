// Ambient light layer (PLAN_v3 P3a deliverable A). Owner: P3a. Lowest layer of the canvas stack.
//
//   import { ambient, ambientEnabled } from './ambient.js';
//   if (ambientEnabled(location.search)) ambient.render(ctx, tSeconds, { mode: 'idle' | 'live', faces });
//
// What it draws: a slow flowing light field on a silver canvas: 4 soft ribbons (10-20 s cycles, sums of sines),
// 28 bokeh orbs with parallax, a faint sparkle field (at most one sparkle per 400x400 region) and a light vignette.
// Colours come only from THEME (brand purples, blue, silver, white). No highlights as fills, no gradients outside the field.
//
// Cost: the field (ribbons, orbs, vignette, holes) is drawn into one small offscreen canvas (<= 512 px wide) and
// scaled up with one drawImage, so the cost barely grows with the output size on a GPU canvas (measured 0.27 ms at 1080p,
// ~1 ms at 4K, test/p3a_gpu_bench.mjs). Software canvas (--disable-gpu): one full-frame blit costs ~6 ms at 1080p whatever
// is in it, so there the layer needs ambient=0 or the governor. Sparkles are drawn at full size (<= ~20 sprites).
//
// Modes: 'idle' = full strength, opaque silver base (sits under the idle scenes).
//        'live' = dims to 35 %, keeps the centre ellipse and every face oval clear, no base fill (translucent light only).
// Mode changes are eased (exp. follow, tau 0.6 s). Reduced motion (prefers-reduced-motion or ?calm=1): ribbons and orbs hold
// one fixed pleasing frame, no sparkles, mode changes jump.
// Nothing here allocates per frame except the few gradients the canvas API needs.

import { THEME } from './theme.js';
import { follow, smooth, isCalm } from './motion.js';

const TAU = Math.PI * 2;
const LIVE_LEVEL = 0.35;               // strength in live mode
const STATIC_T = 7.3;                  // frozen time under reduced motion
const MAX_LW = 512;                    // offscreen width cap
const CELL = 400;                      // sparkle region size at 1920 wide (scaled with the output)

const mkCanvas = (w, h) => {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (hex, a) => { const c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ?ambient=0|1 (default 1). Anything else counts as 1.
export function ambientEnabled(search) {
  const m = /(?:^|[?&])ambient=([^&]*)/.exec(search || '');
  return !(m && m[1] === '0');
}

// ---------------------------------------------------------------- static art (built once per colour set)
function disc(color, size, ring) {            // soft bokeh disc: flat core, slightly brighter rim, soft edge
  const c = mkCanvas(size, size), g = c.getContext('2d'), h = size / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, rgba(color, 0.55));
  gr.addColorStop(0.7, rgba(color, 0.7));
  gr.addColorStop(0.86, rgba(color, ring));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
function star(color, size) {                  // four-point sparkle with a faint halo
  const c = mkCanvas(size, size), g = c.getContext('2d'), h = size / 2;
  const halo = g.createRadialGradient(h, h, 0, h, h, h * 0.55);
  halo.addColorStop(0, rgba(color, 0.35)); halo.addColorStop(1, rgba(color, 0));
  g.fillStyle = halo; g.fillRect(0, 0, size, size);
  g.fillStyle = rgba(color, 0.95);
  g.beginPath();
  g.moveTo(h, 0); g.quadraticCurveTo(h, h, size, h); g.quadraticCurveTo(h, h, h, size);
  g.quadraticCurveTo(h, h, 0, h); g.quadraticCurveTo(h, h, h, 0);
  g.fill();
  return c;
}

let art = null;
function buildArt() {
  const C = THEME.color;
  art = {
    orbs: [disc(C.primary, 96, 0.9), disc(C.mid, 96, 0.9), disc(C.blue, 96, 0.9), disc(C.white, 96, 1)],
    stars: [star(C.blue, 64), star(C.mid, 64), star(C.primary, 64)],
  };
}

// ---------------------------------------------------------------- field definition (deterministic)
function buildField() {
  const C = THEME.color, r = rng(2027);
  const ribbons = [
    { c0: rgba(C.primary, 0), c1: rgba(C.primary, 0.30), y: 0.30, a1: 0.07, a2: 0.04, f1: 0.8, f2: 1.7, f3: 1.1, th: 0.16, tilt: 0.10, T1: 17, T2: 13, p1: 0.4, p2: 2.1 },
    { c0: rgba(C.mid, 0),     c1: rgba(C.mid, 0.34),     y: 0.52, a1: 0.08, a2: 0.05, f1: 0.6, f2: 1.4, f3: 0.9, th: 0.18, tilt: -0.12, T1: 20, T2: 15, p1: 2.7, p2: 0.9 },
    { c0: rgba(C.blue, 0),    c1: rgba(C.blue, 0.26),    y: 0.72, a1: 0.06, a2: 0.04, f1: 1.0, f2: 1.9, f3: 1.3, th: 0.13, tilt: 0.08, T1: 12, T2: 18, p1: 4.4, p2: 5.0 },
    { c0: rgba(C.mid, 0),     c1: rgba(C.primary, 0.20), y: 0.14, a1: 0.05, a2: 0.03, f1: 0.7, f2: 1.6, f3: 1.0, th: 0.10, tilt: -0.06, T1: 15, T2: 11 + 4, p1: 1.3, p2: 3.3 },
  ];
  const orbs = [];
  for (let i = 0; i < 28; i++) {
    const d = 0.3 + 0.7 * r();                                  // depth: 1 is near (bigger, moves more)
    const pick = r();
    orbs.push({
      u: r(), v: r(), d,
      rad: (0.018 + 0.05 * r()) * (0.5 + d),                    // of the output height
      sprite: pick < 0.34 ? 0 : pick < 0.64 ? 1 : pick < 0.88 ? 2 : 3,
      a: 0.10 + 0.14 * d * (0.6 + 0.4 * r()),
      ax: 0.012 + 0.03 * d * r(), ay: 0.01 + 0.025 * d * r(),
      tx: 14 + 16 * r(), ty: 16 + 14 * r(), px: TAU * r(), py: TAU * r(),
      tb: 9 + 8 * r(), pb: TAU * r(),                            // slow breathing of the alpha
    });
  }
  return { ribbons, orbs };
}

// ---------------------------------------------------------------- the layer
const N = 20;
const topY = new Float32Array(N + 1), botY = new Float32Array(N + 1);

function createAmbient() {
  let field = null, W = 0, H = 0, Lw = 0, Lh = 0, L = null, lg = null, base = null, vig = null;
  let k = 1, lastT = null, cols = 1, rows = 1;
  const stats = { ms: 0, frames: 0, k: 1, calm: false, lw: 0, lh: 0 };

  function size(w, h) {
    W = w; H = h;
    Lw = Math.min(MAX_LW, Math.max(64, Math.ceil(w / 4))); Lh = Math.max(36, Math.round(Lw * h / w));
    L = mkCanvas(Lw, Lh); lg = L.getContext('2d');
    // glow: white light pool behind the ribbons; vignette: faint primary at the corners (both at field resolution)
    base = mkCanvas(Lw, Lh); let g = base.getContext('2d');
    let gr = g.createRadialGradient(Lw / 2, Lh * 0.45, 0, Lw / 2, Lh * 0.45, Lw * 0.62);
    gr.addColorStop(0, rgba(THEME.color.white, 0.85)); gr.addColorStop(1, rgba(THEME.color.white, 0));
    g.fillStyle = gr; g.fillRect(0, 0, Lw, Lh);
    vig = mkCanvas(Lw, Lh); g = vig.getContext('2d');
    gr = g.createRadialGradient(Lw / 2, Lh / 2, Lh * 0.45, Lw / 2, Lh / 2, Lw * 0.62);
    gr.addColorStop(0, rgba(THEME.color.primary, 0)); gr.addColorStop(1, rgba(THEME.color.primary, 0.13));
    g.fillStyle = gr; g.fillRect(0, 0, Lw, Lh);
    const cell = CELL * (w / 1920);
    cols = Math.max(1, Math.ceil(w / cell)); rows = Math.max(1, Math.ceil(h / cell));
    stats.lw = Lw; stats.lh = Lh;
  }

  function ribbon(c, r, t) {
    const ph1 = t * TAU / r.T1 + r.p1, ph2 = t * TAU / r.T2 + r.p2;
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i <= N; i++) {
      const x = i / N;
      const cy = (r.y + r.a1 * Math.sin(x * TAU * r.f1 + ph1) + r.a2 * Math.sin(x * TAU * r.f2 - ph2) + (x - 0.5) * r.tilt) * Lh;
      const th = r.th * (0.75 + 0.25 * Math.sin(x * TAU * r.f3 + ph2 * 0.7)) * Lh;
      topY[i] = cy - th; botY[i] = cy + th;
      if (topY[i] < y0) y0 = topY[i];
      if (botY[i] > y1) y1 = botY[i];
    }
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, r.c0); g.addColorStop(0.5, r.c1); g.addColorStop(1, r.c0);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, topY[0]);
    for (let i = 1; i <= N; i++) c.lineTo(i / N * Lw, topY[i]);
    for (let i = N; i >= 0; i--) c.lineTo(i / N * Lw, botY[i]);
    c.closePath(); c.fill();
  }

  function hole(c, cx, cy, rx, ry, a) {      // soft clear patch in the field canvas (destination-out)
    if (!(a > 0.003)) return;
    c.save(); c.translate(cx, cy); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(0.55, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
  }

  function render(ctx, t, o) {
    const t0 = (typeof performance !== 'undefined') ? performance.now() : 0;
    o = o || {};
    const cv = ctx.canvas, w = cv.width, h = cv.height;
    if (!(w > 0 && h > 0)) return;
    if (!art) buildArt();
    if (!field) field = buildField();
    if (w !== W || h !== H || !L) size(w, h);
    if (!(t >= 0)) t = 0;
    const calm = isCalm();
    const live = o.mode === 'live', goal = live ? LIVE_LEVEL : 1;
    const first = lastT == null;
    const dt = first ? 0 : Math.min(1 / 30, Math.max(0, t - lastT)); lastT = t;
    k = first ? goal : follow(k, goal, dt, 0.6, calm);
    const tt = calm ? STATIC_T : t;
    const cw = 1 - smooth(LIVE_LEVEL, 1, k);                       // 1 in live mode, 0 in idle: weight of the clear zones
    const baseA = o.base === false ? 0 : (o.base === true ? 1 : smooth(LIVE_LEVEL, 1, k));

    // ----- field into the small canvas
    const c = lg;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.clearRect(0, 0, Lw, Lh);
    c.drawImage(base, 0, 0);
    for (let i = 0; i < field.ribbons.length; i++) ribbon(c, field.ribbons[i], tt);
    // orbs with parallax: the global sway moves near orbs more than far ones
    const sway = Math.sin(tt * TAU / 37) * 0.012;
    for (let i = 0; i < field.orbs.length; i++) {
      const b = field.orbs[i];
      const x = (b.u + b.ax * Math.sin(tt * TAU / b.tx + b.px) + sway * b.d) * Lw;
      const y = (b.v + b.ay * Math.sin(tt * TAU / b.ty + b.py)) * Lh;
      const r = b.rad * Lh;
      c.globalAlpha = b.a * (0.8 + 0.2 * Math.sin(tt * TAU / b.tb + b.pb));
      c.drawImage(art.orbs[b.sprite], x - r, y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
    c.drawImage(vig, 0, 0);
    if (cw > 0.003) {                                               // keep the middle and every face clear (live mode)
      c.globalCompositeOperation = 'destination-out';
      hole(c, Lw * 0.5, Lh * 0.5, Lw * 0.32, Lh * 0.46, cw);
      const fs = o.faces, sx = Lw / w, sy = Lh / h;
      if (fs) for (let i = 0; i < fs.length; i++) {
        const f = fs[i], rx = (f.rx || (f.w || 0) / 2) * 1.7, ry = (f.ry || (f.h || 0) / 2) * 1.7;
        if (rx > 0 && ry > 0) hole(c, f.x * sx, f.y * sy, rx * sx, ry * sy, cw);
      }
      c.globalCompositeOperation = 'source-over';
    }

    // ----- onto the target
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    if (baseA > 0.003) { ctx.globalAlpha = baseA; ctx.fillStyle = THEME.color.silver; ctx.fillRect(0, 0, w, h); }   // solid fill: the cheap path
    ctx.globalAlpha = k; ctx.drawImage(L, 0, 0, w, h);

    // ----- sparkles (full size, none under reduced motion)
    let nSp = 0;
    if (!calm) {
      const cell = CELL * (w / 1920), fs = o.faces;
      for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
        const id = cy * cols + cx, P = 3.4 + hash(id, 7) * 2.4, off = hash(id, 11) * P;
        const u = t + off, cyc = Math.floor(u / P), age = u - cyc * P;
        if (age > 1.8 || hash(id, cyc + 100) > 0.7) continue;      // 1 sparkle per region, about 40 % of the time
        const px = (cx + 0.12 + 0.76 * hash(id, cyc + 31)) * cell, py = (cy + 0.12 + 0.76 * hash(id, cyc + 57)) * cell;
        if (px > w || py > h) continue;
        let skip = false;
        if (cw > 0.5) { const ex = (px - w / 2) / (0.32 * w), ey = (py - h / 2) / (0.46 * h); if (ex * ex + ey * ey < 1) skip = true; }
        if (!skip && fs) for (let i = 0; i < fs.length; i++) {
          const f = fs[i], rr = Math.max(f.rx || (f.w || 0) / 2, f.ry || (f.h || 0) / 2) * 1.8;
          if ((px - f.x) * (px - f.x) + (py - f.y) * (py - f.y) < rr * rr) { skip = true; break; }
        }
        if (skip) continue;
        const env = smooth(0, 0.4, age) * (1 - smooth(0.7, 1.8, age));
        const sz = (16 + 14 * hash(id, cyc + 77)) * (w / 1920) * (0.7 + 0.3 * env);
        ctx.globalAlpha = Math.min(1, k * 0.7 * env);
        ctx.drawImage(art.stars[(id + cyc) % 3], px - sz, py - sz, sz * 2, sz * 2);
        nSp++;
      }
    }
    ctx.restore();
    stats.k = k; stats.calm = calm; stats.sparkles = nSp; stats.frames++;
    if (t0) stats.ms = performance.now() - t0;
  }

  return {
    render, stats,
    reset() { k = 1; lastT = null; },
    dispose() { L = lg = base = vig = null; W = H = 0; },
  };
}

export const ambient = createAmbient();
export { createAmbient };

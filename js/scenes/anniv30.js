// Scene `anniv30` (v3.3.5, 40 s seamless loop): Azercell 30th anniversary. Purple theatre curtains part, a warm and a cool spotlight sweep onto the
// glossy "30 səninlə başlayır" logo, a small firework and confetti mark the reveal, garland lights twinkle in waves along the top valance, snow and
// bokeh drift, then the curtains close again.
// The curtains are drawn procedurally at full resolution (same purple), so the scene is sharp at 1080p and 4K; the light behind the lettering is
// drawn before it, nothing is painted over it except a few tiny sparkles at its rim.
// Loop seam: every moving part has a period dividing 40 s (snow, bokeh, garland, glow, sparkles use integer cycles per loop; the timeline starts and
// ends closed). Flash rate: garland 0.25 Hz, sparkles <= 0.4 Hz, bursts at most 2 per second. Calm (reduced motion): one still frame at 14 s.
// v3.3.9: the photo logo and the separate tagline are gone. The lettering "30 il səninlə başlayır" is redrawn as vector strokes (logo30.js):
// after the curtains open it is written stroke by stroke (6.6-12.4 s), a light shine sweeps across (13-15.5 s), then a slow glow pulse (period 5 s).
import { mk, g2, freeCanvas, glowSprite, dotSprite, mulberry32, TAU, safeBox, smooth } from './util.js';
import { logo30View } from './logo30.js';
import { C, mix, shade, rgb } from './brand.js';
import { isCalm } from '../motion.js';

const T = 40, CALM_T = 14;
const fr = (x) => x - Math.floor(x);
const sm = (a, b, x) => smooth((x - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
export const anniv30Debug = { crop: null, mode: 'vector' };

/* ------------------------------------------------------------------ palette */
const DEEP = shade(C.primary, 0.3), VALLEY = shade(C.primary, 0.42), RIDGE = mix(C.primary, C.mid, 0.28);
const GOLD = mix(C.hlYellow, '#FFFFFF', 0.18);
const TINT = [[255, 214, 120], [255, 244, 222], [120, 214, 246], [205, 172, 255]];           // gold, warm white, brand blue (light), lilac
const CONF = [GOLD, '#FFFFFF', mix(C.blue, '#FFFFFF', 0.25), mix(C.mid, '#FFFFFF', 0.45), mix(C.hlOrange, C.hlYellow, 0.4), C.silver];
const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';

export default function create(shared) {
  const rand = mulberry32(3030);
  let W = 0, H = 0, S = 1, built = false, st = 0, gen = 0, tt = 0;
  const logo = logo30View();
  let cx = 0, cy = 0, lw = 0, lh = 0, gapHalf = 0, gL = 0, gR = 0, ov = 0, closedL = 0, closedR = 0;
  let bg = null, pL = null, pR = null, hL = null, hR = null, top = null;
  let sGlow = null, sDot = null, sStar = null, sCone = null, sBokeh = null, sPool = null;
  let bulbs = null, snow = null, bok = null, spk = null, conf = null, bursts = null, sparks = null;
  const free = () => {
    [bg, pL, pR, hL, hR, top, sDot, sPool].forEach(freeCanvas); logo.free();
    [sGlow, sStar, sCone, sBokeh].forEach((a) => a && a.forEach(freeCanvas));
    bg = pL = pR = hL = hR = top = sDot = sPool = sGlow = sStar = sCone = sBokeh = null; built = false;
  };

  function layout() {
    const asp = logo.aspect, lwN = 780 * S, lhN = lwN / asp, box = safeBox(W, H, lwN * 1.3, lhN * 1.5);
    lw = Math.round(Math.min(lwN, box.w * 0.8, W * 0.8)); lh = Math.round(lw / asp);
    if (lh > H * 0.6) { lh = Math.round(H * 0.6); lw = Math.round(lh * asp); }
    cx = W / 2; cy = H * 0.45;
    if (box.cut === 1 && cx + lw * 0.62 > box.w) cx = Math.max(lw * 0.62, box.w - lw * 0.62);
    if (box.cut === 2 && cy + lh * 0.75 > box.h) cy = Math.max(lh * 0.75, box.h - lh * 0.75);
    ov = Math.round(W * 0.02);
    gapHalf = Math.min(Math.max(lw * 0.78, W * 0.26), W * 0.4);
    closedL = cx + ov; closedR = W - cx + ov;
    gL = Math.max(W * 0.1, cx - gapHalf); gR = Math.max(W * 0.1, W - cx - gapHalf);
  }

  function bakeBg() {
    bg = mk(W, H); const c = g2(bg);
    let g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, shade(C.primary, 0.22)); g.addColorStop(0.5, shade(C.primary, 0.52)); g.addColorStop(1, shade(C.primary, 0.26));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const R = Math.max(W, H) * 0.62;
    g = c.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, 'rgba(176,110,236,0.62)'); g.addColorStop(0.35, 'rgba(128,64,190,0.34)'); g.addColorStop(1, 'rgba(92,36,131,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    g = c.createLinearGradient(cx - W * 0.16, 0, cx + W * 0.16, 0);                               // central light shaft
    g.addColorStop(0, 'rgba(210,170,255,0)'); g.addColorStop(0.5, 'rgba(210,170,255,0.16)'); g.addColorStop(1, 'rgba(210,170,255,0)');
    c.fillStyle = g; c.fillRect(cx - W * 0.16, 0, W * 0.32, H);
    g = c.createLinearGradient(0, H * 0.86, 0, H);                                                // stage floor sheen
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.4, 'rgba(210,170,255,0.12)'); g.addColorStop(1, 'rgba(20,6,34,0.5)');
    c.fillStyle = g; c.fillRect(0, H * 0.86, W, H * 0.14);
    g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.56);   // vignette
    g.addColorStop(0, 'rgba(10,2,20,0)'); g.addColorStop(1, 'rgba(10,2,20,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  /** Curtain panel texture (pw x H/4, stretched vertically when drawn). hi = additive fold highlights only. */
  function bakePanel(pw, seed, hi, leftSide) {
    const th = Math.max(64, Math.ceil(H / 4)), cv = mk(pw, th), c = g2(cv), rn = mulberry32(seed);
    const nf = Math.max(3, Math.round(pw / (118 * S))), fo = [];
    for (let i = 0; i < nf + 2; i++) fo.push(0.8 + rn() * 0.4);
    const v = rgb(VALLEY), r = rgb(RIDGE);
    for (let x = 0; x < pw; x += 2) {
      const f = (x / pw) * nf, i = Math.floor(f), u = f - i;
      let p = 0.5 - 0.5 * Math.cos(TAU * u); p = Math.pow(p, 1.25) * fo[i] + 0.12 * Math.sin(TAU * f * 3.3 + i);
      p = Math.max(0, Math.min(1, p));
      if (hi) { const a = Math.pow(p, 3.2) * 0.55; if (a > 0.01) { c.fillStyle = 'rgba(214,176,255,' + a.toFixed(3) + ')'; c.fillRect(x, 0, 2, th); } }
      else { c.fillStyle = 'rgb(' + Math.round(lerp(v[0], r[0], p)) + ',' + Math.round(lerp(v[1], r[1], p)) + ',' + Math.round(lerp(v[2], r[2], p)) + ')'; c.fillRect(x, 0, 2, th); }
    }
    if (!hi) {
      const g = c.createLinearGradient(0, 0, 0, th);                                              // top shadow, lit middle, dark foot
      g.addColorStop(0, 'rgba(8,0,16,0.55)'); g.addColorStop(0.2, 'rgba(8,0,16,0.1)'); g.addColorStop(0.55, 'rgba(255,200,255,0.07)'); g.addColorStop(1, 'rgba(8,0,16,0.6)');
      c.fillStyle = g; c.fillRect(0, 0, pw, th);
      const e = c.createLinearGradient(leftSide ? pw - 14 * S : 0, 0, leftSide ? pw : 14 * S, 0);   // leading edge: dark rim
      e.addColorStop(leftSide ? 0 : 1, 'rgba(8,0,16,0)'); e.addColorStop(leftSide ? 1 : 0, 'rgba(8,0,16,0.5)');
      c.fillStyle = e; c.fillRect(leftSide ? pw - 14 * S : 0, 0, 14 * S, th);
    } else {
      const g = c.createLinearGradient(0, 0, 0, th); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.15, 'rgba(0,0,0,0.3)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, pw, th);
    }
    return cv;
  }

  function bakeTop() {
    const vh = H * 0.07, sd = H * 0.05, n = Math.max(5, Math.round(W / (H * 0.2))), sw = W / n, nb = 7;
    top = mk(W, Math.ceil(vh + sd * 2 + 24 * S)); const c = g2(top);
    c.save(); c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 20 * S; c.shadowOffsetY = 7 * S;
    const g = c.createLinearGradient(0, 0, 0, vh + sd); g.addColorStop(0, shade(C.primary, 0.2)); g.addColorStop(1, shade(C.primary, 0.5));
    c.fillStyle = g; c.beginPath(); c.moveTo(-4, 0); c.lineTo(W + 4, 0); c.lineTo(W + 4, vh);
    for (let i = n - 1; i >= 0; i--) c.quadraticCurveTo((i + 0.5) * sw, vh + 2 * sd, i * sw, vh);
    c.closePath(); c.fill(); c.restore();
    c.strokeStyle = 'rgba(8,0,16,0.28)'; c.lineWidth = 2 * S;                                      // pleats
    for (let i = 0; i < n * 6; i++) { const x = (i + 0.5) * sw / 6; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, vh + sd * 0.8 * Math.sin(Math.PI * (i % 6 + 0.5) / 6)); c.stroke(); }
    const tg = c.createLinearGradient(0, 0, W, 0); tg.addColorStop(0, GOLD); tg.addColorStop(0.5, mix(GOLD, '#FFFFFF', 0.5)); tg.addColorStop(1, GOLD);
    c.strokeStyle = tg; c.lineWidth = 4 * S; c.beginPath(); c.moveTo(0, vh);
    for (let i = 0; i < n; i++) c.quadraticCurveTo((i + 0.5) * sw, vh + 2 * sd, (i + 1) * sw, vh);
    c.stroke(); c.fillStyle = GOLD; c.fillRect(0, vh - 6 * S, W, 5 * S);
    bulbs = { n: n * nb, x: new Float32Array(n * nb), y: new Float32Array(n * nb), u: new Float32Array(n * nb), k: new Uint8Array(n * nb) };
    for (let i = 0; i < n; i++) for (let j = 0; j < nb; j++) {
      const s = (j + 1) / (nb + 1), a = (1 - s) * (1 - s), b = 2 * s * (1 - s), d = s * s, q = i * nb + j;
      bulbs.x[q] = i * sw * a + (i + 0.5) * sw * b + (i + 1) * sw * d; bulbs.y[q] = vh * a + (vh + 2 * sd) * b + vh * d + 4 * S;
      bulbs.u[q] = bulbs.x[q] / W; bulbs.k[q] = (q * 5 + (q >> 2)) % 4;
      c.fillStyle = 'rgba(255,240,210,0.35)'; c.beginPath(); c.arc(bulbs.x[q], bulbs.y[q], 3.6 * S, 0, TAU); c.fill();
    }
  }

  function bakeSprites() {
    sGlow = TINT.map((t) => glowSprite(Math.max(24, Math.round(64 * S)), t[0], t[1], t[2], 0.95));
    sDot = dotSprite(32);
    sStar = TINT.slice(0, 3).map((t) => {
      const d = 96, cv = mk(d, d), c = g2(cv), h = d / 2;
      const rg = c.createRadialGradient(h, h, 0, h, h, h * 0.5); rg.addColorStop(0, rgba(t, 0.9)); rg.addColorStop(1, rgba(t, 0)); c.fillStyle = rg; c.fillRect(0, 0, d, d);
      let l = c.createLinearGradient(0, 0, d, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = l; c.fillRect(0, h - 1.5, d, 3);
      l = c.createLinearGradient(0, 0, 0, d); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = l; c.fillRect(h - 1.5, 0, 3, d);
      return cv;
    });
    sBokeh = TINT.map((t) => {
      const d = 128, cv = mk(d, d), c = g2(cv), h = d / 2, rg = c.createRadialGradient(h, h, 0, h, h, h);
      rg.addColorStop(0, rgba(t, 0.5)); rg.addColorStop(0.8, rgba(t, 0.6)); rg.addColorStop(0.92, rgba(t, 0.85)); rg.addColorStop(1, rgba(t, 0));
      c.fillStyle = rg; c.fillRect(0, 0, d, d); return cv;
    });
    sCone = [TINT[0], [180, 220, 255]].map((t) => {
      const w = 256, hh = 512, cv = mk(w, hh), c = g2(cv), id = c.createImageData(w, hh), D = id.data;
      for (let y = 0; y < hh; y++) {
        const v = y / hh, hw = 6 + 122 * v, al = Math.pow(1 - v, 1.3) * sm(0, 0.05, v);
        for (let x = 0; x < w; x++) {
          const u = Math.abs(x - 128) / hw, a = u >= 1 ? 0 : sm(1, 0.25, u) * al * 0.62, p = (y * w + x) * 4;
          D[p] = t[0]; D[p + 1] = t[1]; D[p + 2] = t[2]; D[p + 3] = Math.round(a * 255);
        }
      }
      c.putImageData(id, 0, 0); return cv;
    });
    sPool = glowSprite(256, 255, 214, 160, 0.95);
  }

  function bakeParticles() {
    const r = mulberry32(77), nS = Math.max(90, Math.min(220, Math.round(120 * W * H / 2073600)));
    snow = { n: nS, x: new Float32Array(nS), ph: new Float32Array(nS), m: new Uint8Array(nS), amp: new Float32Array(nS), u: new Float32Array(nS), nn: new Uint8Array(nS), r: new Float32Array(nS), a: new Float32Array(nS) };
    for (let i = 0; i < nS; i++) {
      const sz = r(); snow.x[i] = r() * W; snow.ph[i] = r(); snow.m[i] = 1 + Math.floor(r() * 3); snow.amp[i] = (8 + r() * 30) * S; snow.u[i] = r();
      snow.nn[i] = 3 + Math.floor(sz * 3.99); snow.r[i] = (1.1 + sz * sz * 2.6) * S; snow.a[i] = 0.45 + sz * 0.5;
    }
    const nB = 22; bok = { n: nB, x: new Float32Array(nB), ph: new Float32Array(nB), u: new Float32Array(nB), nn: new Uint8Array(nB), s: new Float32Array(nB), a: new Float32Array(nB), k: new Uint8Array(nB), m: new Uint8Array(nB) };
    for (let i = 0; i < nB; i++) { bok.x[i] = r() * W; bok.ph[i] = r(); bok.u[i] = r(); bok.nn[i] = 1 + Math.floor(r() * 3); bok.s[i] = (36 + r() * 110) * S; bok.a[i] = 0.07 + r() * 0.12; bok.k[i] = Math.floor(r() * 4); bok.m[i] = 1 + Math.floor(r() * 2); }
    const PER = [2.5, 4, 5, 8, 10], nK = 42;
    spk = { n: 0, x: new Float32Array(nK), y: new Float32Array(nK), p: new Float32Array(nK), ph: new Float32Array(nK), s: new Float32Array(nK), k: new Uint8Array(nK), halo: new Uint8Array(nK) };
    for (let i = 0; i < nK; i++) {
      let x, y; const halo = i >= 30;
      if (halo) { const an = r() * TAU, rr = 0.58 + r() * 0.2; x = cx + Math.cos(an) * lw * rr; y = cy + Math.sin(an) * lh * rr * 1.25; }
      else do { x = r() * W; y = r() * H * 0.95; } while (((x - cx) / (lw * 0.56)) ** 2 + ((y - cy) / (lh * 0.7)) ** 2 < 1);
      spk.x[i] = x; spk.y[i] = y; spk.p[i] = T / Math.round(T / PER[Math.floor(r() * 5)]); spk.ph[i] = r(); spk.s[i] = (16 + r() * 22) * S; spk.k[i] = Math.floor(r() * 3); spk.halo[i] = halo ? 1 : 0; spk.n++;
    }
    // confetti: wave 1 at the reveal, a small wave 2 at 22 s. Position = analytic function of (t - t0): no state.
    const nC = 96; conf = { n: nC, t0: new Float32Array(nC), x: new Float32Array(nC), vx: new Float32Array(nC), vy: new Float32Array(nC), w: new Float32Array(nC), sp: new Float32Array(nC), fl: new Float32Array(nC), k: new Uint8Array(nC), ph: new Float32Array(nC) };
    for (let i = 0; i < nC; i++) {
      conf.t0[i] = i < 72 ? 6 + r() * 2.2 : 22 + r() * 1.6; conf.x[i] = r() * W; conf.vx[i] = (r() - 0.5) * 70 * S; conf.vy[i] = (95 + r() * 90) * S;
      conf.w[i] = (6 + r() * 7) * S; conf.sp[i] = (r() - 0.5) * 7; conf.fl[i] = 0.9 + r() * 1.3; conf.k[i] = Math.floor(r() * CONF.length); conf.ph[i] = r() * TAU;
    }
    bursts = [[6.0, cx - lw * 0.62, cy - lh * 0.95, 56, 0], [6.0, cx + lw * 0.62, cy - lh * 0.95, 56, 2], [6.55, cx, cy - lh * 1.25, 64, 1], [22.4, cx, cy - lh * 1.15, 44, 3]];
    for (const b of bursts) { b[1] = Math.max(W * 0.1, Math.min(W * 0.9, b[1])); b[2] = Math.max(H * 0.14, b[2]); }
    const nP = bursts.reduce((s, b) => s + b[3], 0); sparks = { n: nP, b: new Uint8Array(nP), a: new Float32Array(nP), v: new Float32Array(nP), k: new Uint8Array(nP) };
    let q = 0;
    bursts.forEach((b, bi) => { for (let i = 0; i < b[3]; i++, q++) { sparks.b[q] = bi; sparks.a[q] = (i / b[3] + (r() - 0.5) / b[3]) * TAU; sparks.v[q] = (170 + r() * 190) * S * (0.55 + 0.45 * r()); sparks.k[q] = r() < 0.55 ? b[4] : (b[4] + 1 + Math.floor(r() * 3)) % 4; } });
  }

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080; layout();
    bakeBg(); bakeSprites(); bakeTop(); bakeParticles();
    pL = bakePanel(Math.max(8, Math.ceil(closedL)), 11, false, true); pR = bakePanel(Math.max(8, Math.ceil(closedR)), 23, false, false);
    hL = bakePanel(pL.width, 11, true, true); hR = bakePanel(pR.width, 23, true, false);
    logo.size(lw); built = true;
  }

  /** timeline pieces, all a function of tt in [0, 40) */
  const openAt = (t) => {
    let o = t < 34 ? sm(0.8, 6.5, t) : 1 - sm(34, 40, t);
    if (t > 6.5 && t < 12) o += Math.exp(-3 * (t - 6.5)) * 0.014 * Math.sin(TAU * 0.7 * (t - 6.5));
    return o;
  };
  function drawCone(c, ax, ay, tx, ty, off, sway, spr, a) {
    if (a <= 0.004) return;
    const th = Math.atan2(-(tx - ax), ty - ay) + off + sway, L = Math.hypot(tx - ax, ty - ay) * 1.75;
    c.save(); c.translate(ax, ay); c.rotate(th); c.globalAlpha = a; c.drawImage(spr, -128 * (L / 512) * 1.35, 0, 256 * (L / 512) * 1.35, L); c.restore();
  }

  return {
    name: 'anniv30', duration: T * 1000, warm: 0,
    init(ctx, w, h) { st = 0; build(w, h); globalThis.__anniv30 = { get T() { return tt; } }; },
    resize(w, h) { build(w, h); },
    update(dt) { st += dt; },
    draw(ctx) {
      if (!built) return;
      const calm = isCalm(), t = calm ? CALM_T : st % T; tt = t;
      const o = openAt(t), rv = sm(5.2, 6.7, t) * (1 - sm(33, 36, t)), wp = sm(6.6, 12.4, t), ls = (t - 13) / 2.5, ci = sm(1, 3.5, t) * (1 - sm(32, 36, t));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(bg, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      // bokeh (behind everything lit)
      if (!calm) for (let i = 0; i < bok.n; i++) {
        const f = fr(bok.u[i] + bok.nn[i] * t / T), y = H * (1.12 - f * 1.3), x = bok.x[i] + Math.sin(TAU * (bok.m[i] * t / T + bok.ph[i])) * 30 * S, e = Math.sin(Math.PI * Math.min(1, Math.max(0, (1.12 - y / H) / 1.3)));
        ctx.globalAlpha = bok.a[i] * e * (0.6 + 0.4 * ci + 0.2 * o); const s = bok.s[i]; ctx.drawImage(sBokeh[bok.k[i]], x - s / 2, y - s / 2, s, s);
      }
      // spotlights: warm from the left, cool from the right, converging on the logo
      const sw = Math.sin(TAU * t / 10) * 0.035, off = 0.8 * (1 - sm(1, 5, t));
      drawCone(ctx, W * 0.18, -H * 0.04, cx, cy - lh * 0.1, off, sw, sCone[0], 0.62 * ci);
      drawCone(ctx, W * 0.82, -H * 0.04, cx, cy - lh * 0.1, -off, -sw, sCone[1], 0.5 * ci);
      // soft light behind the logo (drawn before it)
      const pulse = 0.8 + 0.2 * Math.sin(TAU * t / 5);
      ctx.globalAlpha = 0.5 * ci * pulse; ctx.drawImage(sPool, cx - lw * 0.95, cy - lh * 1.5, lw * 1.9, lh * 3);
      ctx.globalCompositeOperation = 'source-over';
      // lettering: handwriting reveal (6.6-12.4 s), shine sweep (13-15.5 s), slow glow pulse (period 5 s, divides 40 s)
      logo.draw(ctx, cx, cy, { p: wp, alpha: 1 - sm(33, 36, t), pulse: 0.5 + 0.5 * Math.sin(TAU * t / 5), shine: ls });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      // curtains
      const wl = lerp(closedL, gL, o), wr = lerp(closedR, gR, o), fl = Math.sin(TAU * t / 20), H4 = H;
      ctx.drawImage(pL, 0, 0, wl, H4); ctx.drawImage(pR, W - wr, 0, wr, H4);
      ctx.globalCompositeOperation = 'lighter';
      const ha = 0.5 + 0.28 * Math.sin(TAU * t / 10 + 1) + 0.25 * ci, dx = fl * 0.012;
      ctx.globalAlpha = ha; ctx.drawImage(hL, -wl * dx, 0, wl * (1 + dx), H4); ctx.drawImage(hR, W - wr, 0, wr * (1 + dx), H4);
      // a slow moving light band across the open curtains
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(top, 0, 0);
      // garland lights: travelling waves, period 4 s
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < bulbs.n; i++) {
        const w = 0.5 + 0.5 * Math.sin(TAU * (t / 4 - bulbs.u[i] * 2 + bulbs.k[i] * 0.11)), a = 0.3 + 0.7 * w * w, s = 46 * S * (0.75 + 0.25 * w);
        ctx.globalAlpha = a * 0.85; ctx.drawImage(sGlow[bulbs.k[i]], bulbs.x[i] - s / 2, bulbs.y[i] - s / 2, s, s);
        ctx.globalAlpha = 0.35 + 0.65 * w; ctx.drawImage(sDot, bulbs.x[i] - 4.2 * S, bulbs.y[i] - 4.2 * S, 8.4 * S, 8.4 * S);
      }
      // sparkles
      for (let i = 0; i < spk.n; i++) {
        const b = Math.pow(Math.max(0, Math.sin(TAU * (t / spk.p[i] + spk.ph[i]))), 4) * (spk.halo[i] ? rv : 0.35 + 0.65 * o);
        if (b < 0.03) continue; const s = spk.s[i] * (0.55 + 0.45 * b); ctx.globalAlpha = b; ctx.drawImage(sStar[spk.k[i]], spk.x[i] - s, spk.y[i] - s, s * 2, s * 2);
      }
      if (!calm) {
        // snow in front of curtains
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < snow.n; i++) {
          const f = fr(snow.u[i] + snow.nn[i] * t / T), y = H * (f * 1.1 - 0.05), x = snow.x[i] + Math.sin(TAU * (snow.m[i] * t / T + snow.ph[i])) * snow.amp[i], r = snow.r[i];
          ctx.globalAlpha = snow.a[i]; ctx.drawImage(sDot, x - r, y - r, r * 2, r * 2);
        }
        // firework sparks + flash
        ctx.globalCompositeOperation = 'lighter';
        for (let bi = 0; bi < bursts.length; bi++) {
          const b = bursts[bi], tau = t - b[0]; if (tau < 0 || tau > 0.45) continue;
          const fa = 0.4 * (1 - tau / 0.45), fs = 260 * S * (0.6 + tau); ctx.globalAlpha = fa; ctx.drawImage(sGlow[1], b[1] - fs, b[2] - fs, fs * 2, fs * 2);
        }
        for (let i = 0; i < sparks.n; i++) {
          const b = bursts[sparks.b[i]], tau = t - b[0]; if (tau < 0 || tau > 1.8) continue;
          const kk = 2.2, d = (1 - Math.exp(-kk * tau)) / kk, vx = Math.cos(sparks.a[i]) * sparks.v[i], vy = Math.sin(sparks.a[i]) * sparks.v[i], gy = 0.5 * 150 * S * tau * tau;
          const x = b[1] + vx * d, y = b[2] + vy * d + gy, al = Math.pow(1 - tau / 1.8, 1.5) * (0.75 + 0.25 * Math.sin(TAU * (tau * 3 + i * 0.37))), s = (9 + 7 * (1 - tau / 1.8)) * S;
          ctx.globalAlpha = al; ctx.drawImage(sGlow[sparks.k[i]], x - s, y - s, s * 2, s * 2);
          const tau2 = tau - 0.07; if (tau2 > 0) { const d2 = (1 - Math.exp(-kk * tau2)) / kk; ctx.globalAlpha = al * 0.4; ctx.drawImage(sGlow[sparks.k[i]], b[1] + vx * d2 - s * 0.7, b[2] + vy * d2 + 0.5 * 150 * S * tau2 * tau2 - s * 0.7, s * 1.4, s * 1.4); }
        }
        // confetti
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < conf.n; i++) {
          const tau = t - conf.t0[i]; if (tau < 0 || tau > 9) continue;
          const x = conf.x[i] + conf.vx[i] * tau + Math.sin(tau * 1.7 + conf.ph[i]) * 22 * S, y = -0.04 * H + conf.vy[i] * tau, al = Math.min(1, tau * 3) * (1 - sm(7.5, 9, tau));
          const flip = Math.abs(Math.cos(tau * conf.fl[i] * 3 + conf.ph[i])), w = conf.w[i];
          ctx.setTransform(1, 0, 0, 1, x, y); ctx.rotate(tau * conf.sp[i]); ctx.globalAlpha = al; ctx.fillStyle = CONF[conf.k[i]]; ctx.fillRect(-w / 2, -w * 0.28 * flip, w, w * 0.56 * flip + 0.5);
        }
      }
      ctx.restore();
    },
    dispose() { free(); gen++; if (globalThis.__anniv30) globalThis.__anniv30 = null; },
  };
}

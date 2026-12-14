// Shared helpers for the idle scenes (W3). No per-frame allocation in anything called from update/draw.
import { N } from './brand.js';
export const TAU = Math.PI * 2;
export const FONT = '"InterV","Inter","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** v3.3.1: the part of the canvas (anchored top-left, canvas px) that stays clear of the brand card (#brand, bottom right).
 *  A scene that must not be covered lays itself out inside this box instead of the whole canvas. ww x hh is the world size it needs;
 *  the box is either "left of the card" or "above the card", whichever lets the scene stay larger. Portrait canvases (card below the
 *  content), a missing card or a missing DOM give the full canvas. The brand card itself is never touched. */
export function safeBox(W, H, ww, hh) {
  const full = { w: W, h: H, cut: 0 };
  if (W < H || typeof document === 'undefined') return full;
  const el = document.getElementById('brand'); if (!el) return full;
  const r = el.getBoundingClientRect(), cw = document.documentElement.clientWidth;
  if (!(r.width > 0) || !(cw > 0) || r.left <= 0) return full;
  const k = W / cw, gap = Math.round(H * 0.02);
  const a = { w: Math.round(r.left * k - gap), h: H, cut: 1 }, b = { w: W, h: Math.round(r.top * k - gap), cut: 2 };
  const sc = (o) => Math.min(o.w / ww, o.h / hh);
  return sc(a) >= sc(b) ? a : b;
}

/** Offscreen canvas (OffscreenCanvas when available). */
export function mk(w, h) {
  w = Math.max(1, w | 0); h = Math.max(1, h | 0);
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
export const g2 = (c) => c.getContext('2d');
export function freeCanvas(c) { if (c) { c.width = 1; c.height = 1; } }

/** Smooth pseudo noise in about [-1, 1], no tables, no allocation. */
export function wave(x) {
  return (Math.sin(x * 1.7) + Math.sin(x * 2.9 + 1.3) * 0.5 + Math.sin(x * 5.1 + 2.1) * 0.25) * 0.5714;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/* ------------------------------------------------------------------ particle pool */
export class Lease {
  constructor(pool, s, n) { this.p = pool; this.s = s; this.e = s + n; this.n = n; this.cur = s; }
  /** index of a free slot or -1 (slot is NOT marked alive; the caller sets life > 0) */
  spawn() {
    const life = this.p.life;
    for (let k = 0; k < this.n; k++) {
      const i = this.cur++; if (this.cur >= this.e) this.cur = this.s;
      if (life[i] <= 0) return i;
    }
    return -1;
  }
  clear() { this.p.life.fill(0, this.s, this.e); this.cur = this.s; }
  count() { const l = this.p.life; let c = 0; for (let i = this.s; i < this.e; i++) if (l[i] > 0) c++; return c; }
}

/** One set of typed arrays for all scenes; every scene leases a fixed range. */
export class ParticlePool {
  constructor(cap = 4096) {
    this.cap = cap; this.top = 0; this.leases = new Map();
    this.x = new Float32Array(cap); this.y = new Float32Array(cap);
    this.vx = new Float32Array(cap); this.vy = new Float32Array(cap);
    this.life = new Float32Array(cap); this.ttl = new Float32Array(cap);
    this.size = new Float32Array(cap); this.hue = new Float32Array(cap);
    this.kind = new Uint8Array(cap);
    this.a = new Float32Array(cap); this.b = new Float32Array(cap); // free-use aux
  }
  lease(name, n) {
    let l = this.leases.get(name);
    if (l) return l;
    if (this.top + n > this.cap) throw new Error('ParticlePool exhausted');
    l = new Lease(this, this.top, n); this.top += n; this.leases.set(name, l); return l;
  }
  count() { let c = 0; this.leases.forEach((l) => { c += l.count(); }); return c; }
}

/* ------------------------------------------------------------------ sprites */
/** Soft glow sprite, d px wide. rgb 0..255. */
export function glowSprite(d, r, g, b, core = 0.9) {
  d = Math.max(4, d | 0);
  const c = mk(d, d), x = g2(c), h = d / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  const wr = (255 + r) >> 1, wg = (255 + g) >> 1, wb = (255 + b) >> 1;
  gr.addColorStop(0, `rgba(${wr},${wg},${wb},${core})`);
  gr.addColorStop(0.18, `rgba(${r},${g},${b},${core * 0.7})`);
  gr.addColorStop(0.5, `rgba(${r},${g},${b},0.16)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, d, d);
  return c;
}
/** Hard-edged soft dot (snow flake) */
export function dotSprite(d, r = 255, g = 255, b = 255) {
  d = Math.max(4, d | 0);
  const c = mk(d, d), x = g2(c), h = d / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.55, `rgba(${r},${g},${b},0.85)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, d, d);
  return c;
}

export function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}

/** Draw n static stars into ctx. */
export function paintStars(ctx, rand, W, H, ymax, n, S) {
  for (let i = 0; i < n; i++) {
    const x = rand() * W, y = Math.pow(rand(), 1.4) * ymax, r = (0.5 + rand() * 1.4) * S;
    ctx.globalAlpha = 0.35 + rand() * 0.65;
    ctx.fillStyle = rand() < 0.2 ? N.star[4] : rand() < 0.3 ? N.star[3] : N.star[0];
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A pine tree silhouette (stacked triangles) at x, base y, height h */
export function pine(ctx, x, y, h, fill, snow) {
  const w = h * 0.42;
  ctx.fillStyle = fill;
  for (let i = 0; i < 4; i++) {
    const ty = y - h + (h * 0.22) * i, by = y - h * 0.72 + (h * 0.27) * i, ww = w * (0.45 + i * 0.2);
    ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x + ww, by); ctx.lineTo(x - ww, by); ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(x - w * 0.06, y - h * 0.1, w * 0.12, h * 0.1);
  if (snow) {
    ctx.fillStyle = snow;
    for (let i = 0; i < 4; i++) {
      const ty = y - h + (h * 0.22) * i, by = y - h * 0.72 + (h * 0.27) * i, ww = w * (0.45 + i * 0.2);
      ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x + ww * 0.55, ty + (by - ty) * 0.55); ctx.lineTo(x - ww * 0.55, ty + (by - ty) * 0.55); ctx.closePath(); ctx.fill();
    }
  }
}

/* ------------------------------------------------------------------ clock */
const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
/** Countdown to `target` (ms). tick(now) only builds strings when the second changes. */
export function makeClock(target) {
  const c = {
    target, remMs: 0, sec: -999999, days: 0, line: '', big: '', hms: '', done: false,
    tick(now) {
      c.remMs = target - now;
      const rem = Math.ceil(c.remMs / 1000);
      if (rem === c.sec) return c;
      c.sec = rem;
      if (rem <= 0) { c.done = true; c.big = '0'; c.line = '2027'; c.hms = '00:00:00'; return c; }
      c.done = false;
      const d = Math.floor(rem / 86400), h = Math.floor((rem % 86400) / 3600), m = Math.floor((rem % 3600) / 60), s = rem % 60;
      c.days = d; c.big = '' + rem;
      c.hms = pad2(h) + ':' + pad2(m) + ':' + pad2(s);
      c.line = (d > 0 ? d + ' gün  ' : '') + c.hms;
      return c;
    },
  };
  return c;
}

/** Scales: everything is authored for H = 1080 and multiplied by S = H / 1080. */
export const scaleOf = (H) => H / 1080;

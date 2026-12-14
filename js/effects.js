// Snow, sparkles, festive frame and background scene (PLAN_v3 M15-M17). Owner: P2.
// Time-based motion from motion.js, colours from THEME only, nothing allocated per frame except short-lived sparkle objects.
import { star } from './costumes.js';
import { THEME } from './theme.js';
import { clampDt, burst, isCalm } from './motion.js';

const C = THEME.color;
// frame-bulb highlights (BRAND_SPEC p.30: sparingly): top lane only, 1 in 12
const HIGHLIGHT = [C.hlYellow, C.hlOrange, C.hlGreen];
const SPARK = [C.white, C.silver, C.mid, C.blue];
const SNOW_BURST = [C.white, C.silver, C.tint40];

function flakeSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);        // soft flake sprite (not UI chrome): white core, Mid Purple halo
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.9)');
  g.addColorStop(.8, 'rgba(124,110,176,.35)'); g.addColorStop(1, 'rgba(124,110,176,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return c;
}

export function hitsAny(rects, x, y, s) {
  for (const r of rects) if (x < r[2] && x + s > r[0] && y < r[3] && y + s > r[1]) return true;
  return false;
}

export class Snow {
  constructor(n = 150) {
    this.sprite = flakeSprite();
    this.f = Array.from({ length: Math.min(n, 150) }, () => ({ x: Math.random(), y: Math.random(), r: .4 + Math.random() * 1.1, v: .02 + Math.random() * .05, ph: Math.random() * 6.28 }));
    this.last = 0; this.wind = 0;
  }
  windImpulse(dir = 1) { this.wind = 0.5 * dir; }       // sideways gust (reaction "puff"); decays in ~1.5 s
  // t: ms clock. Under reduced motion there is no snow at all (D13).
  // skip (v3.3 I3, m4/R4): optional [x0, y0, x1, y1] canvas rects of DOM panels; a flake touching one is not drawn, so no flake is cut by a panel edge
  draw(ctx, W, H, t, boost = 1, skip = null) {
    const dt = this.last ? clampDt(t - this.last) : 1 / 60; this.last = t;
    if (isCalm()) return;
    const u = W / 1920;
    this.wind *= Math.exp(-dt * 1.5);
    for (const p of this.f) {
      p.y += p.v * dt * boost; p.x += (Math.sin(t / 1500 + p.ph) * .012 + this.wind * (0.6 + p.r * 0.3)) * dt;
      if (p.x > 1.03) p.x = -.03; else if (p.x < -.03) p.x = 1.03;
      if (p.y > 1.03) { p.y = -.03; p.x = Math.random(); }
      const s = (6 + p.r * 14) * u, fx = p.x * W - s / 2, fy = p.y * H - s / 2;
      if (skip && hitsAny(skip, fx, fy, s)) continue;
      ctx.drawImage(this.sprite, fx, fy, s, s);
    }
  }
}

// One-shot sparkles: alpha is the event envelope over the particle age (80 ms rise, ~400 ms fall), never a linear ramp.
export class Sparkles {
  constructor() { this.p = []; }
  burst(x, y, size, n = 18, colors = SPARK) {
    if (isCalm()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = size * (.4 + Math.random() * 1.2);
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - size * .3, age: 0, r: size * (.03 + Math.random() * .05), c: colors[i % colors.length] });
    }
  }
  snowBurst(x, y, size) { this.burst(x, y, size, 40, SNOW_BURST); }
  draw(ctx, dt) {
    dt = dt > 0 ? Math.min(dt, 1 / 30) : 0;
    let w = 0;
    for (let i = 0; i < this.p.length; i++) {
      const s = this.p[i];
      s.age += dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 140 * dt * (s.r / 6);
      const a = burst(s.age, 0.08, 0.16, false);
      if (s.age > 0.08 && a === 0) continue;                   // envelope over: drop the particle
      if (a > 0) { ctx.globalAlpha = a; star(ctx, s.x, s.y, s.r * (.5 + a), s.c); }
      this.p[w++] = s;
    }
    this.p.length = w;
    ctx.globalAlpha = 1;
  }
}

// Frame: thin solid Purple rim (0.4 grid unit, D10) cached per size. Bulbs (design review B1/M3): ONE clockwise index round the
// whole perimeter, spacing 2.4 units, radius 3 px at 1080p, colours white / mid / blue in turn, a highlight only on every 12th bulb
// of the top lane (never two within 4 bulbs), alpha 0.35-0.6 with a travelling phase of 0.15 s per bulb (a slow ripple, 0.3 Hz).
// No bulbs at 4+ faces (clarity). The frame is drawn under costumes and text (app.js layer order), so it never covers them.
export class Frame {
  constructor() { this.cache = null; this.bulbs = []; this.w = 0; this.h = 0; }
  build(W, H) {
    this.w = W; this.h = H;
    const u = THEME.unit(H), t = Math.max(6, u * 0.4);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.lineWidth = t; x.strokeStyle = C.primary;
    x.strokeRect(t / 2, t / 2, W - t, H - t);
    this.cache = c;
    this.bulbs = [];
    const m = t * 2.4, step0 = 2.4 * u;
    const lane = (x0, y0, x1, y1, top) => {                  // even spacing per lane, corners shared once
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / step0));
      for (let k = 0; k < n; k++) this.bulbs.push({ x: x0 + (x1 - x0) * k / n, y: y0 + (y1 - y0) * k / n, top, i: 0, col: '' });
    };
    lane(m, m, W - m, m, true); lane(W - m, m, W - m, H - m, false); lane(W - m, H - m, m, H - m, false); lane(m, H - m, m, m, false);
    const PAL = [C.white, C.mid, C.blue];
    let hl = 0;
    this.bulbs.forEach((b, i) => { b.i = i; b.col = b.top && i % 12 === 11 ? HIGHLIGHT[hl++ % 3] : PAL[i % 3]; });
    this.r = Math.max(2, 3 * W / 1920);
  }
  draw(ctx, W, H, t, faces = 0) {
    if (this.w !== W || this.h !== H) this.build(W, H);
    ctx.drawImage(this.cache, 0, 0);
    if (faces >= 4) return;
    const calm = isCalm(), s = t / 1000;
    for (const b of this.bulbs) {
      ctx.globalAlpha = calm ? 0.5 : 0.475 + 0.125 * Math.sin(6.2832 * 0.3 * (s - b.i * 0.15));
      ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(b.x, b.y, this.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Snowy Azercell scene used for background replacement (cached per size): flat palette bands, no gradient.
export function buildScene(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = C.primary; x.fillRect(0, 0, W, H);
  x.fillStyle = C.mid; x.fillRect(0, H * .34, W, H * .66);
  x.fillStyle = C.tint60; x.fillRect(0, H * .62, W, H * .38);
  x.fillStyle = C.white; x.beginPath(); x.arc(W * .78, H * .2, H * .08, 0, 6.283); x.fill();
  for (let i = 0; i < 60; i++) { x.globalAlpha = .3 + Math.random() * .6; x.fillStyle = C.white; x.fillRect(Math.random() * W, Math.random() * H * .3, 2, 2); }
  x.globalAlpha = 1;
  // fir trees
  x.fillStyle = C.primary;
  for (let i = 0; i < 9; i++) {
    const bx = (i + .5) * W / 9 + (Math.random() - .5) * 60, bh = H * (.22 + Math.random() * .2), bw = bh * .5, by = H * .82;
    for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(bx, by - bh + k * bh * .22); x.lineTo(bx + bw * (.5 + k * .25), by - bh * (.5 - k * .27)); x.lineTo(bx - bw * (.5 + k * .25), by - bh * (.5 - k * .27)); x.closePath(); x.fill(); }
  }
  x.fillStyle = C.white;
  x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * .86); x.bezierCurveTo(W * .25, H * .78, W * .55, H * .92, W, H * .82); x.lineTo(W, H); x.fill();
  return c;
}

// Snow, sparkles, festive frame and background scene. Sprites are cached; nothing is allocated per frame
// except short-lived sparkle objects.
import { star } from './costumes.js';

const BULB = ['#ff4b8b', '#ffd24a', '#4d9bff', '#8cf06a', '#c06bff', '#ffffff'];

function flakeSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.9)');
  g.addColorStop(.8, 'rgba(190,150,255,.35)'); g.addColorStop(1, 'rgba(190,150,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return c;
}

export class Snow {
  constructor(n = 150) {
    this.sprite = flakeSprite();
    this.f = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: .4 + Math.random() * 1.1, v: .02 + Math.random() * .05, ph: Math.random() * 6.28 }));
    this.last = 0;
  }
  draw(ctx, W, H, t, boost = 1) {
    const dt = this.last ? Math.min(.05, (t - this.last) / 1000) : .016; this.last = t;
    const u = W / 1920;
    for (const p of this.f) {
      p.y += p.v * dt * boost; p.x += Math.sin(t / 1500 + p.ph) * .012 * dt;
      if (p.y > 1.03) { p.y = -.03; p.x = Math.random(); }
      const s = (6 + p.r * 14) * u;
      ctx.drawImage(this.sprite, p.x * W - s / 2, p.y * H - s / 2, s, s);
    }
  }
}

export class Sparkles {
  constructor() { this.p = []; }
  burst(x, y, size, n = 26, colors = ['#fff', '#fff6b8', '#e7c8ff', '#ff9ad0']) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = size * (.4 + Math.random() * 1.2);
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - size * .3, life: 1, r: size * (.03 + Math.random() * .05), c: colors[i % colors.length] });
    }
  }
  snowBurst(x, y, size) { this.burst(x, y, size, 40, ['#fff', '#e7d2ff', '#cfe0ff']); }
  draw(ctx, dt) {
    for (const s of this.p) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 140 * dt * (s.r / 6); s.life -= dt * .9;
      if (s.life > 0) { ctx.globalAlpha = Math.max(0, s.life); star(ctx, s.x, s.y, s.r * (.5 + s.life), s.c); }
    }
    ctx.globalAlpha = 1;
    this.p = this.p.filter((s) => s.life > 0);
  }
}

// Static decorative frame (purple gradient rim + wire) cached per size; bulbs twinkle each frame.
export class Frame {
  constructor() { this.cache = null; this.bulbs = []; this.w = 0; this.h = 0; }
  build(W, H) {
    this.w = W; this.h = H;
    const t = Math.max(8, W * .011);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#5b2c8f'); g.addColorStop(.5, '#9b3fd9'); g.addColorStop(1, '#e0489f');
    x.lineWidth = t; x.strokeStyle = g; x.shadowColor = 'rgba(180,75,224,.9)'; x.shadowBlur = t * 2;
    x.strokeRect(t / 2, t / 2, W - t, H - t);
    x.shadowBlur = 0; x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.8)';
    x.strokeRect(t + 2, t + 2, W - 2 * t - 4, H - 2 * t - 4);
    this.cache = c;
    this.bulbs = [];
    const step = W / 34, m = t * 1.9;
    for (let x0 = m; x0 < W - m; x0 += step) { this.bulbs.push([x0, m, 0], [x0, H - m, 0]); }
    for (let y0 = m + step; y0 < H - m - step / 2; y0 += step) { this.bulbs.push([m, y0, 0], [W - m, y0, 0]); }
    this.bulbs.forEach((b, i) => { b[2] = i; });
    this.r = Math.max(3, W * .0042);
  }
  draw(ctx, W, H, t) {
    if (this.w !== W || this.h !== H) this.build(W, H);
    ctx.drawImage(this.cache, 0, 0);
    for (const [x, y, i] of this.bulbs) {
      const a = .55 + .45 * Math.sin(t / 380 + i * 1.7);
      ctx.globalAlpha = a; ctx.fillStyle = BULB[i % BULB.length];
      ctx.beginPath(); ctx.arc(x, y, this.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Snowy Azercell-purple scene used for background replacement (cached per size).
export function buildScene(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3d1a73'); g.addColorStop(.55, '#7b3fc0'); g.addColorStop(1, '#d56bd0');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const m = x.createRadialGradient(W * .78, H * .22, 0, W * .78, H * .22, H * .3);
  m.addColorStop(0, 'rgba(255,255,255,.95)'); m.addColorStop(.2, 'rgba(255,255,255,.5)'); m.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = m; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${.3 + Math.random() * .6})`; x.fillRect(Math.random() * W, Math.random() * H * .55, 2, 2); }
  // fir trees
  for (let i = 0; i < 9; i++) {
    const bx = (i + .5) * W / 9 + (Math.random() - .5) * 60, bh = H * (.22 + Math.random() * .2), bw = bh * .5, by = H * .82;
    x.fillStyle = 'rgba(44,16,92,.85)';
    for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(bx, by - bh + k * bh * .22); x.lineTo(bx + bw * (.5 + k * .25), by - bh * (.5 - k * .27)); x.lineTo(bx - bw * (.5 + k * .25), by - bh * (.5 - k * .27)); x.closePath(); x.fill(); }
  }
  x.fillStyle = '#f7f1ff';
  x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * .86); x.bezierCurveTo(W * .25, H * .78, W * .55, H * .92, W, H * .82); x.lineTo(W, H); x.fill();
  return c;
}

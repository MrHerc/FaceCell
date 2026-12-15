// Torch scene centre-band content (v3.3.8): a soft light column rising from the brazier, a slow "relay wreath" of
// flames orbiting above it, and calm fireworks over the bay. All loops divide T = 36 s, so the seam is smooth.
// Low contrast on purpose: the camera overlay (faces/costumes) sits in this band.
import { TAU } from './util.js';

const T = 36, NW = 20, NB = 6, NS = 26;

// spr: {w: big warm glow, f: [yellow, orange, soft orange], b: brand-coloured glows}
export function drawHero(ctx, t, W, H, S, flick, spr) {
  const cx = W * 0.5, cy = H * 0.4, rx = Math.min(W * 0.3, H * 0.34), ry = rx * 0.62;
  // 1. light column from brazier to the upper sky (pulses slowly, period 12 s)
  const pulse = 0.5 + 0.5 * Math.sin(t * TAU / 12);
  ctx.globalAlpha = 0.16 + 0.07 * pulse; ctx.drawImage(spr.w, cx - W * 0.13, H * 0.06, W * 0.26, H * 0.82);
  // 2. wreath: flames orbit once per 36 s on a tilted ellipse, depth-scaled (back ones smaller and dimmer)
  const ph = t * TAU / T;
  for (let i = 0; i < NW; i++) {
    const a = ph + i * TAU / NW, s = Math.sin(a), z = 0.5 + 0.5 * s;   // z: 0 back .. 1 front
    const x = cx + Math.cos(a) * rx, y = cy + s * ry * 0.5 - Math.abs(Math.cos(a)) * ry * 0.15;
    const fk = 0.8 + 0.25 * Math.sin(t * 7 + i * 2.3), d = (34 + 30 * z) * S * fk;
    ctx.globalAlpha = (0.18 + 0.2 * z) * flick; ctx.drawImage(spr.w, x - d * 1.3, y - d * 1.3, d * 2.6, d * 2.6);
    ctx.globalAlpha = 0.4 + 0.3 * z; ctx.drawImage(spr.f[1], x - d * 0.6, y - d * 0.8, d * 1.2, d * 1.6);
    ctx.globalAlpha = 0.35 + 0.35 * z; ctx.drawImage(spr.f[0], x - d * 0.3, y - d * 0.45, d * 0.6, d * 0.9);
  }
  // 3. fireworks over the bay: 6 slots, one every 6 s, each lives 2.6 s (max 1 new burst per 6 s, no strobe)
  for (let b = 0; b < NB; b++) {
    const u = (((t - b * 6) % T) + T) % T;
    if (u > 2.6) continue;
    const k = u / 2.6, e = 1 - (1 - k) * (1 - k), fade = Math.min(1, k * 8) * (1 - k) * (1 - k);
    const bx = W * (0.3 + 0.4 * (((b * 0.618) % 1))), by = H * (0.2 + 0.2 * ((b * 0.37) % 1)), R = H * (0.12 + 0.03 * (b % 3)) * e;
    const col = spr.b[b % spr.b.length], d = 20 * S;
    for (let s = 0; s < NS; s++) {
      const a = s * TAU / NS + b, sp = 0.75 + 0.25 * ((s * 7) % 5) / 4;
      ctx.globalAlpha = 0.6 * fade; ctx.drawImage(col, bx + Math.cos(a) * R * sp - d / 2, by + Math.sin(a) * R * sp + 40 * S * k * k - d / 2, d, d);
    }
    ctx.globalAlpha = 0.25 * fade; ctx.drawImage(col, bx - R * 0.5, by - R * 0.5, R, R);
  }
}

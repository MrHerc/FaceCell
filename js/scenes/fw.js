// Firework engine used by fireworks, finalMinute and celebration. Pooled, no allocation per frame.
import { TAU, glowSprite } from './util.js';
import { C, FW_PAL } from './brand.js';

// Brand palette (brand.js): blue, purples, white, silver, 2 highlights of 12 (index 4 yellow = willow gold, index 9 orange).
export const PAL = FW_PAL;
const PALS = PAL.map((c) => `rgb(${c[0]},${c[1]},${c[2]})`);
export const T_PEONY = 0, T_WILLOW = 1, T_CRACKLE = 2, T_RING = 3;
const K_ROCKET = 0, K_SPARK = 1, K_WILLOW = 2, K_CRACKLE = 3;

export function createFW(lease, S, rand) {
  const p = lease.p;
  const glows = PAL.map((c) => glowSprite(128, c[0], c[1], c[2], 1));
  const FL = 8, fx = new Float32Array(FL), fy = new Float32Array(FL), ft = new Float32Array(FL), fh = new Float32Array(FL), fs = new Float32Array(FL);
  let fi = 0;
  const eng = {
    flash: 0, flashHue: 4, bursts: 0,
    launch(x, type, hue, ty, ground, ttl = 1.1) {
      const i = lease.spawn(); if (i < 0) return;
      p.kind[i] = K_ROCKET; p.x[i] = x; p.vx[i] = (rand() - 0.5) * 40 * S; p.a[i] = ground; p.b[i] = ty;
      p.life[i] = p.ttl[i] = ttl * (0.85 + rand() * 0.3); p.size[i] = type; p.hue[i] = hue; p.y[i] = ground; p.vy[i] = 0;
    },
    burst(x, y, type, hue, hue2 = -1, power = 1) {
      eng.bursts++;
      const n = type === T_WILLOW ? 46 : type === T_CRACKLE ? 42 : type === T_RING ? 44 : 62;
      const v0 = (type === T_WILLOW ? 215 : type === T_RING ? 300 : 290) * S * power;
      const tilt = rand() * TAU, ry = 0.35 + rand() * 0.5;
      for (let k = 0; k < n; k++) {
        const i = lease.spawn(); if (i < 0) break;
        const a = type === T_RING ? (k / n) * TAU : rand() * TAU;
        let sp = v0 * (0.9 + rand() * 0.1);
        if (type !== T_RING) sp *= 0.25 + 0.75 * Math.sqrt(rand()) * (rand() < 0.35 ? 1 : 0.96);
        let vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
        if (type === T_RING) { const ca = Math.cos(tilt), sa = Math.sin(tilt), yy = vy * ry; const xx = vx; vx = xx * ca - yy * sa; vy = xx * sa + yy * ca; }
        p.x[i] = x; p.y[i] = y; p.vx[i] = vx; p.vy[i] = vy;
        p.kind[i] = type === T_WILLOW ? K_WILLOW : type === T_CRACKLE ? K_CRACKLE : K_SPARK;
        p.life[i] = p.ttl[i] = type === T_WILLOW ? 3.2 + rand() * 1.1 : type === T_CRACKLE ? 1.5 + rand() * 0.6 : 1.5 + rand() * 0.8;
        p.size[i] = (type === T_WILLOW ? 2.8 : 3.4) * S * (0.8 + rand() * 0.5);
        p.hue[i] = type === T_WILLOW ? 4 : (hue2 >= 0 && (k & 1) ? hue2 : hue);
        p.a[i] = rand() * 6.28;
      }
      fx[fi] = x; fy[fi] = y; ft[fi] = 1; fh[fi] = hue; fs[fi] = power; fi = (fi + 1) % FL;
      eng.flash = Math.min(1, eng.flash + 0.45 * power); eng.flashHue = hue;
    },
    update(dt) {
      const dPe = Math.exp(-1.0 * dt), dWi = Math.exp(-1.6 * dt), dCr = Math.exp(-1.9 * dt);
      const gP = 80 * S * dt, gW = 120 * S * dt;
      for (let i = lease.s; i < lease.e; i++) {
        if (p.life[i] <= 0) continue;
        p.life[i] -= dt;
        const k = p.kind[i];
        if (k === K_ROCKET) {
          p.x[i] += p.vx[i] * dt;
          const u = 1 - p.life[i] / p.ttl[i], e = 1 - (1 - u) * (1 - u);
          p.y[i] = p.a[i] + (p.b[i] - p.a[i]) * e;
          if (p.life[i] <= 0) eng.burst(p.x[i], p.y[i], p.size[i] | 0, p.hue[i] | 0, (p.size[i] | 0) === T_PEONY && p.a[i] < 0 ? -1 : -1);
        } else {
          const d = k === K_WILLOW ? dWi : k === K_CRACKLE ? dCr : dPe;
          p.vx[i] *= d; p.vy[i] = p.vy[i] * d + (k === K_WILLOW ? gW : gP);
          p.x[i] += p.vx[i] * dt; p.y[i] += p.vy[i] * dt;
        }
      }
      for (let f = 0; f < FL; f++) if (ft[f] > 0) ft[f] -= dt * 3.2;
      eng.flash *= Math.exp(-3.4 * dt);
    },
    /** waterY > 0 also draws the mirrored reflection below that line (caller sets the clip). */
    draw(ctx, waterY, alpha) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (let pass = 0; pass < (waterY > 0 ? 2 : 1); pass++) {
        const refl = pass === 1, am = refl ? alpha * 0.3 : alpha, sg = refl ? -1 : 1, oy = refl ? 2 * waterY : 0;
        for (let f = 0; f < FL; f++) {
          if (ft[f] <= 0) continue;
          const d = 520 * S * fs[f] * (1.2 - ft[f] * 0.3);
          ctx.globalAlpha = Math.min(1, ft[f]) * 0.75 * am;
          ctx.drawImage(glows[fh[f] | 0], fx[f] - d / 2, (refl ? oy - fy[f] : fy[f]) - d / 2, d, d);
        }
        for (let i = lease.s; i < lease.e; i++) {
          const life = p.life[i]; if (life <= 0 || (refl && p.y[i] > waterY)) continue;
          const k = p.kind[i], x = p.x[i], y = refl ? oy - p.y[i] : p.y[i];
          if (k === K_ROCKET) {
            const u = 1 - life / p.ttl[i], u0 = u > 0.08 ? u - 0.08 : 0, e0 = 1 - (1 - u0) * (1 - u0);
            const y0 = p.a[i] + (p.b[i] - p.a[i]) * e0, yy = refl ? oy - y0 : y0;
            ctx.globalAlpha = 0.9 * am; ctx.strokeStyle = C.white; ctx.lineWidth = 2.4 * S;
            ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x, y); ctx.stroke();
            ctx.globalAlpha = 0.55 * am; ctx.drawImage(glows[4], x - 14 * S, y - 14 * S, 28 * S, 28 * S);
            continue;
          }
          const fr = life / p.ttl[i];
          let a = fr > 0.5 ? 1 : fr * 2; a = a * a * (k === K_WILLOW ? 1.0 : 0.95);
          if (k === K_CRACKLE && fr < 0.55) a *= Math.sin(life * 70 + p.a[i]) > -0.1 ? 1.25 : 0.12;
          if (a <= 0.01) continue;
          const tl = k === K_WILLOW ? 0.11 : 0.055;
          ctx.globalAlpha = Math.min(1, a) * am;
          ctx.strokeStyle = fr > 0.88 ? C.white : PALS[p.hue[i] | 0];
          ctx.lineWidth = p.size[i] * (0.5 + fr * 0.7);
          ctx.beginPath(); ctx.moveTo(x - p.vx[i] * tl, y - p.vy[i] * tl * sg); ctx.lineTo(x, y); ctx.stroke();
        }
      }
      ctx.restore();
    },
    reset() { lease.clear(); eng.flash = 0; for (let f = 0; f < FL; f++) ft[f] = 0; },
    dispose() { for (let i = 0; i < glows.length; i++) { glows[i].width = 1; } },
  };
  return eng;
}

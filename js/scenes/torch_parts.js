// Torch scene helpers: Baku night skyline with reflection, lantern garlands, torch-bearer silhouettes.
// All colours come from brand.js (THEME tokens). Authored for H = 1080, multiplied by S.
import { TAU, vgrad } from './util.js';
import { C, bt, bta } from './brand.js';

/** Random skyline blocks (x, w, h) so the mirrored reflection reuses the same shapes. */
export function cityBlocks(W, S, rand) {
  const out = []; let px = -20 * S;
  while (px < W + 20 * S) {
    const w = (22 + rand() * 46) * S, nearTower = Math.abs(px - W * 0.76) < W * 0.1;
    const h = (12 + rand() * (nearTower ? 38 : 64)) * S;
    const win = [];
    for (let k = 0, n = Math.round(w * h / (S * S) / 420); k < n; k++) win.push(rand(), rand(), rand());
    out.push([px, w, h, win]); px += w * (0.55 + rand() * 0.5);
  }
  return out;
}

function flameTower(x, cx, base, bw, h, lean) {
  x.beginPath(); x.moveTo(cx - bw / 2, base);
  x.bezierCurveTo(cx - bw * 0.62, base - h * 0.45, cx - bw * 0.12, base - h * 0.78, cx + lean, base - h);
  x.bezierCurveTo(cx + bw * 0.66, base - h * 0.68, cx + bw * 0.6, base - h * 0.32, cx + bw / 2, base);
  x.closePath();
}

/** The skyline in silhouette: blocks, Maiden Tower, Flame Towers. lit=false for the reflection (no window dots). */
export function drawCity(x, W, S, base, blocks, lit) {
  x.fillStyle = bt(C.primary, 0.15);
  for (const b of blocks) x.fillRect(b[0], base - b[2], b[1], b[2] + 1);
  if (lit) {
    for (const b of blocks) {
      const win = b[3];
      for (let k = 0; k < win.length; k += 3) {
        x.fillStyle = win[k + 2] < 0.7 ? bta(C.hlYellow, 0.8, 0.55) : bta(C.blue, 0.85, 0.6);
        x.fillRect(b[0] + 3 * S + win[k] * (b[1] - 8 * S), base - b[2] + 4 * S + win[k + 1] * (b[2] - 8 * S), 2.4 * S, 3.2 * S);
      }
    }
  }
  // Maiden Tower
  const mx = W * 0.3, mb = base;
  x.fillStyle = bt(C.mid, 0.3);
  x.beginPath(); x.moveTo(mx - 38 * S, mb); x.lineTo(mx - 30 * S, mb - 104 * S); x.lineTo(mx + 30 * S, mb - 104 * S); x.lineTo(mx + 38 * S, mb); x.closePath(); x.fill();
  x.fillRect(mx - 32 * S, mb - 112 * S, 64 * S, 9 * S);
  x.beginPath(); x.moveTo(mx - 22 * S, mb - 112 * S); x.lineTo(mx - 13 * S, mb - 150 * S); x.lineTo(mx + 13 * S, mb - 150 * S); x.lineTo(mx + 22 * S, mb - 112 * S); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(mx - 15 * S, mb - 150 * S); x.lineTo(mx, mb - 172 * S); x.lineTo(mx + 15 * S, mb - 150 * S); x.closePath(); x.fill();
  x.fillRect(mx + 14 * S, mb - 128 * S, 30 * S, 18 * S);                 // the side buttress
  if (lit) { x.fillStyle = bta(C.hlYellow, 0.85, 0.7); x.fillRect(mx - 3 * S, mb - 70 * S, 6 * S, 12 * S); x.fillRect(mx - 3 * S, mb - 138 * S, 6 * S, 9 * S); }
  // Flame Towers: three leaning blades
  const tw = [[0, 62, 340, -6], [0.03, 56, 300, -4], [0.054, 48, 258, -2]];
  for (const [dx, bw, h, lean] of tw) {
    const cx = W * (0.74 + dx);
    x.fillStyle = vgrad(x, base - h * S, base, [0, bt(C.blue, 0.6), 0.45, bt(C.mid, 0.38), 1, bt(C.primary, 0.2)]);
    flameTower(x, cx, base, bw * S, h * S, lean * S); x.fill();
    if (lit) {
      x.strokeStyle = bta(C.blue, 0.85, 0.45); x.lineWidth = 1.6 * S; flameTower(x, cx, base, bw * S, h * S, lean * S); x.stroke();
      x.strokeStyle = bta(C.white, 0.9, 0.12); x.lineWidth = 1.2 * S; x.beginPath();
      for (let k = 1; k < 6; k++) { x.moveTo(cx - bw * S * 0.12 + k * bw * S * 0.1 - 1 * S, base - h * S * 0.9); x.lineTo(cx - bw * S * 0.3 + k * bw * S * 0.12, base); }
      x.stroke();
    }
  }
}

/** Mirror of the city in the bay, faded out to the water colour, plus ripple lines. */
export function drawReflection(x, W, S, base, bottom, blocks, rand, x0 = 0, ww = W) {
  x.save(); x.beginPath(); x.rect(x0, base, ww, bottom - base); x.clip();
  x.globalAlpha = 0.34; x.translate(0, base * 2); x.scale(1, -1);
  drawCity(x, W, S, base, blocks, false);
  x.restore();
  x.fillStyle = vgrad(x, base, bottom, [0, bta(C.mid, 0.4, 0.15), 1, bta(C.blue, 0.6, 0.95)]); x.fillRect(x0, base, ww, bottom - base);
  x.fillStyle = bta(C.blue, 0.9, 0.3);
  for (let i = 0; i < 70; i++) { const y = base + rand() * (bottom - base), l = (18 + rand() * 80) * S; x.fillRect(x0 + rand() * ww, y, l, 1.3 * S); }
  // warm glints from the tower LEDs
  x.fillStyle = bta(C.hlYellow, 0.85, 0.25);
  for (let i = 0; i < 24; i++) x.fillRect(W * 0.7 + rand() * W * 0.12, base + rand() * (bottom - base) * 0.8, (6 + rand() * 20) * S, 1.5 * S);
}

/** Garland swags. Returns bulb arrays [x, y, kind] and paints the wire into x. */
export function garlands(x, W, H, S) {
  const bulbs = [];
  const sets = [[0.028, 0.06, 3, 7], [0.078, 0.062, 4, 6]];
  x.strokeStyle = bt(C.primary, 0.1); x.lineWidth = 2 * S; x.lineCap = 'round';
  for (const [ay, sag, n, per] of sets) {
    const sw = W / n;
    for (let s = 0; s < n; s++) {
      const x0 = s * sw, x1 = x0 + sw, y0 = H * ay, cy = H * (ay + sag * 2);
      x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2, cy, x1, y0); x.stroke();
      x.fillStyle = bt(C.primary, 0.12); x.beginPath(); x.arc(x0, y0, 4 * S, 0, TAU); x.fill();
      for (let k = 1; k <= per; k++) {
        const u = k / (per + 1), v = 1 - u;
        bulbs.push(v * v * x0 + 2 * u * v * (x0 + x1) / 2 + u * u * x1, v * v * y0 + 2 * u * v * cy + u * u * y0, (bulbs.length / 3 + s) % 6);
      }
    }
  }
  return bulbs;
}

/** Walker silhouette; returns nothing, flame position written to out[0], out[1]. dir: +1 faces right. */
export function drawWalker(c, px, py, h, dir, ph, a, out) {
  const sh = py - 0.7 * h;
  c.globalAlpha = a; c.fillStyle = c.strokeStyle = bt(C.primary, 0.09); c.lineCap = 'round';
  const hx = px + dir * 0.15 * h, hy = py - 0.62 * h, tx = px + dir * 0.21 * h, ty = py - 1.0 * h, sw = Math.sin(ph) * 0.08 * h;
  c.lineWidth = 0.07 * h; c.beginPath();
  c.moveTo(px - 0.05 * h, py - 0.32 * h); c.lineTo(px - 0.05 * h + sw, py);
  c.moveTo(px + 0.05 * h, py - 0.32 * h); c.lineTo(px + 0.05 * h - sw, py); c.stroke();
  c.beginPath(); c.moveTo(px - 0.1 * h, sh); c.lineTo(px + 0.1 * h, sh); c.lineTo(px + 0.16 * h, py - 0.28 * h); c.lineTo(px - 0.16 * h, py - 0.28 * h); c.closePath(); c.fill();
  c.beginPath(); c.arc(px, py - 0.8 * h, 0.075 * h, 0, TAU); c.fill();
  c.lineWidth = 0.05 * h; c.beginPath(); c.moveTo(px + dir * 0.06 * h, sh + 0.03 * h); c.lineTo(hx, hy); c.stroke();
  c.lineWidth = 0.035 * h; c.beginPath(); c.moveTo(hx - dir * 0.01 * h, hy + 0.06 * h); c.lineTo(tx, ty); c.stroke();
  c.fillStyle = bt(C.blue, 0.55); c.fillRect(px - 0.085 * h, sh - 0.02 * h, 0.17 * h, 0.04 * h);   // scarf
  out[0] = tx; out[1] = ty - 0.03 * h;
}

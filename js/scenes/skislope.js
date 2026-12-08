// Scene 5: Shahdag-style ski slope at dusk. Falling snow, chairlift with lights, lit chalet, slow parallax.
import { TAU, mk, g2, freeCanvas, vgrad, pine, glowSprite, dotSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('skislope', 360);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, sky = null, m1 = null, m2 = null, m3 = null, fore = null, sprS = null, sprG = null, chair = null, built = false;
  let ax = 0, ay = 0, bx = 0, by = 0; // cable ends
  const NCH = 9, NLT = 36;
  let smokeT = 0;

  function ridge(w, h, base, amp, seedPh, c1, c2, snowC, n) {
    const c = mk(w, h), x = g2(c);
    const pts = [];
    for (let px = 0; px <= w; px += 6) {
      const u = px / w * TAU * 1; // tileable: sums of whole-number frequencies
      const tri = (v) => 1 - Math.abs(((v / Math.PI) % 2 + 2) % 2 - 1); // 0..1 triangle wave: sharp peaks
      const y = base - amp * (0.55 * tri(u * 3 + seedPh) + 0.3 * tri(u * 7 + seedPh * 2) + 0.15 * tri(u * 19 + seedPh * 3));
      pts.push(px, y);
    }
    x.fillStyle = vgrad(x, base - amp, base, [0, c1, 1, c2]);
    x.beginPath(); x.moveTo(0, h); for (let i = 0; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.lineTo(w, h); x.fill();
    // snow caps: same outline filled with a gradient that is white at the peaks and clear lower down
    x.fillStyle = vgrad(x, base - amp, base - amp * 0.4, [0, snowC, 1, bta(C.white, 1.0, 0)]);
    x.beginPath(); x.moveTo(0, h); for (let i = 0; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.lineTo(w, h); x.fill();
    return c;
  }

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    sky = mk(W, H); const x = g2(sky);
    x.fillStyle = vgrad(x, 0, H * 0.7, [0, bt(C.primary, 0.15), 0.4, bt(C.mid, 0.36), 0.75, bt(C.mid, 0.64), 1, bt(C.mid, 0.82)]); x.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { x.globalAlpha = 0.3 + rand() * 0.6; x.fillStyle = C.white; x.fillRect(rand() * W, rand() * H * 0.3, 1.6 * S, 1.6 * S); }
    x.globalAlpha = 1;
    const sun = glowSprite(256, ...btr(C.mid, 0.85), 0.9); x.globalAlpha = 0.8; x.drawImage(sun, W * 0.3 - H * 0.5, H * 0.58 - H * 0.35, H * 1.0, H * 0.7); x.globalAlpha = 1; freeCanvas(sun);
    m1 = ridge(W * 2, H, H * 0.62, H * 0.3, 0.3, bt(C.mid, 0.47), bt(C.mid, 0.7), bta(C.white, 1.0, 0.85));
    m2 = ridge(W * 2, H, H * 0.7, H * 0.22, 1.7, bt(C.primary, 0.34), bt(C.mid, 0.58), bta(C.mid, 0.97, 0.9));
    m3 = ridge(W * 2, H, H * 0.78, H * 0.12, 3.1, bt(C.primary, 0.23), bt(C.mid, 0.46), bta(C.white, 1.0, 0.95));
    // foreground: the lit slope, pines, pylons, chalet
    fore = mk(W, H); const f = g2(fore);
    f.fillStyle = vgrad(f, H * 0.62, H, [0, C.white, 0.4, bt(C.blue, 0.91), 1, bt(C.blue, 0.76)]);
    f.beginPath(); f.moveTo(0, H * 0.8); f.bezierCurveTo(W * 0.3, H * 0.64, W * 0.65, H * 0.74, W, H * 0.7); f.lineTo(W, H); f.lineTo(0, H); f.fill();
    // ski tracks
    f.strokeStyle = bta(C.blue, 0.52, 0.22); f.lineWidth = 2 * S;
    for (let i = 0; i < 6; i++) { f.beginPath(); f.moveTo(W * (0.2 + i * 0.1), H * 0.7); f.bezierCurveTo(W * (0.15 + i * 0.12), H * 0.8, W * (0.3 + i * 0.1), H * 0.9, W * (0.2 + i * 0.13), H); f.stroke(); }
    for (let i = 0; i < 26; i++) { const px = rand() * W, side = px < W * 0.12 || px > W * 0.55; if (!side) continue; pine(f, px, H * (0.76 + rand() * 0.2), (80 + rand() * 120) * S, bt(C.primary, 0.14), bta(C.white, 1.0, 0.9)); }
    for (let i = 0; i < 20; i++) pine(f, W * 0.6 + rand() * W * 0.4, H * (0.7 + rand() * 0.06), (50 + rand() * 60) * S, bt(C.primary, 0.2), bta(C.white, 1.0, 0.9));
    // chairlift geometry
    ax = W * 0.04; ay = H * 0.9; bx = W * 0.97; by = H * 0.32;
    f.strokeStyle = bt(C.primary, 0.14); f.lineWidth = 5 * S;
    for (let k = 0; k < 4; k++) {
      const u = 0.12 + k * 0.26, px = ax + (bx - ax) * u, py = ay + (by - ay) * u;
      f.beginPath(); f.moveTo(px, py + 16 * S + (1 - u) * 90 * S); f.lineTo(px, py); f.stroke();
      f.beginPath(); f.moveTo(px - 18 * S, py + 3 * S); f.lineTo(px + 18 * S, py - 3 * S); f.stroke();
    }
    f.lineWidth = 2.2 * S; f.beginPath(); f.moveTo(ax, ay); f.lineTo(bx, by); f.stroke();
    // chalet (lower right)
    const cxx = W * 0.8, cyy = H * 0.86, cw = H * 0.26, chh = H * 0.13;
    f.fillStyle = bt(C.hlOrange, 0.26); f.fillRect(cxx, cyy - chh, cw, chh);
    f.fillStyle = bt(C.primary, 0.21); f.beginPath(); f.moveTo(cxx - cw * 0.08, cyy - chh); f.lineTo(cxx + cw * 0.5, cyy - chh - cw * 0.34); f.lineTo(cxx + cw * 1.08, cyy - chh); f.closePath(); f.fill();
    f.fillStyle = C.white; f.beginPath(); f.moveTo(cxx - cw * 0.08, cyy - chh); f.lineTo(cxx + cw * 0.5, cyy - chh - cw * 0.34); f.lineTo(cxx + cw * 1.08, cyy - chh); f.lineTo(cxx + cw * 1.0, cyy - chh - 4 * S); f.lineTo(cxx + cw * 0.5, cyy - chh - cw * 0.3); f.lineTo(cxx, cyy - chh - 4 * S); f.fill();
    f.fillStyle = bt(C.hlYellow, 0.83); f.fillRect(cxx + cw * 0.1, cyy - chh * 0.8, cw * 0.2, chh * 0.5); f.fillRect(cxx + cw * 0.4, cyy - chh * 0.8, cw * 0.2, chh * 0.5); f.fillRect(cxx + cw * 0.7, cyy - chh * 0.8, cw * 0.2, chh * 0.5);
    f.fillStyle = bt(C.primary, 0.21); f.fillRect(cxx + cw * 0.78, cyy - chh - cw * 0.3, cw * 0.07, cw * 0.18);
    // chair sprite
    chair = mk(40, 50); const c = g2(chair);
    c.strokeStyle = bt(C.primary, 0.14); c.lineWidth = 2; c.beginPath(); c.moveTo(20, 0); c.lineTo(20, 20); c.stroke();
    c.fillStyle = bt(C.primary, 0.43); c.fillRect(8, 20, 24, 6); c.fillRect(6, 10, 4, 18); c.fillStyle = bt(C.primary, 0.24); c.fillRect(6, 26, 28, 3);
    c.fillStyle = bt(C.primary, 0.14); c.beginPath(); c.arc(16, 17, 3, 0, TAU); c.arc(25, 17, 3, 0, TAU); c.fill();
    sprS = dotSprite(32); sprG = glowSprite(64, ...btr(C.hlYellow, 0.8), 1);
    built = true;
  }
  function free() { freeCanvas(sky); freeCanvas(m1); freeCanvas(m2); freeCanvas(m3); freeCanvas(fore); freeCanvas(sprS); freeCanvas(sprG); freeCanvas(chair); sky = m1 = m2 = m3 = fore = sprS = sprG = chair = null; built = false; }
  function flake(top) {
    const i = L.spawn(); if (i < 0) return;
    const d = rand();
    P.x[i] = rand() * W; P.y[i] = top ? rand() * H : -8 * S; P.size[i] = (1.2 + d * d * 4.5) * S; P.vy[i] = (20 + d * 70) * S; P.vx[i] = (-8 + rand() * 6) * S; P.life[i] = 1; P.a[i] = rand() * 6.28; P.b[i] = d;
  }

  return {
    name: 'skislope', warm: 0,
    init(ctx, w, h) { build(w, h); L.clear(); for (let i = 0; i < 260; i++) flake(true); },
    resize(w, h) { build(w, h); L.clear(); for (let i = 0; i < 260; i++) flake(true); },
    update(dt) {
      const t = shared.time.t;
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        P.x[i] += (P.vx[i] + Math.sin(t * 0.8 + P.a[i]) * 12 * S * P.b[i]) * dt; P.y[i] += P.vy[i] * dt;
        if (P.y[i] > H + 8 * S) { P.y[i] = -8 * S; P.x[i] = rand() * W; }
        if (P.x[i] < -8 * S) P.x[i] += W + 16 * S;
      }
    },
    draw(ctx) {
      if (!built) return;
      const t = shared.time.t;
      ctx.drawImage(sky, 0, 0);
      ctx.drawImage(m1, -((t * 3 * S) % (W * 2)), 0); ctx.drawImage(m1, W * 2 - ((t * 3 * S) % (W * 2)), 0);
      ctx.drawImage(m2, -((t * 7 * S) % (W * 2)), 0); ctx.drawImage(m2, W * 2 - ((t * 7 * S) % (W * 2)), 0);
      ctx.drawImage(m3, -((t * 14 * S) % (W * 2)), 0); ctx.drawImage(m3, W * 2 - ((t * 14 * S) % (W * 2)), 0);
      ctx.drawImage(fore, 0, 0);
      // chairs on the cable
      for (let k = 0; k < NCH; k++) {
        const u = ((k / NCH + t * 0.022) % 1);
        const px = ax + (bx - ax) * u, py = ay + (by - ay) * u + Math.sin(t * 1.5 + k) * 1.5 * S, d = 38 * S * (0.7 + 0.5 * u);
        ctx.drawImage(chair, px - d * 0.5, py, d, d * 1.25);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < NLT; k++) { // string lights along the cable
        const u = (k + 0.5) / NLT, px = ax + (bx - ax) * u, py = ay + (by - ay) * u, a = 0.45 + 0.5 * Math.max(0, Math.sin(t * 3 + k * 0.9)), d = 26 * S;
        ctx.globalAlpha = a; ctx.drawImage(sprG, px - d / 2, py - d / 2, d, d);
      }
      // chalet window glow + smoke
      const cxx = W * 0.8, cyy = H * 0.86, cw = H * 0.26, chh = H * 0.13;
      ctx.globalAlpha = 0.5 + 0.1 * Math.sin(t * 4); ctx.drawImage(sprG, cxx - cw * 0.2, cyy - chh * 1.4, cw * 1.4, chh * 2.3);
      for (let i = 0; i < 6; i++) { const u = ((t * 0.18 + i / 6) % 1); ctx.globalAlpha = 0.25 * (1 - u); const d = (14 + u * 40) * S; ctx.drawImage(sprS, cxx + cw * 0.815 + Math.sin(t + i) * 10 * S * u - d / 2, cyy - chh - cw * 0.3 - u * 120 * S, d, d); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.9;
      for (let i = L.s; i < L.e; i++) { if (P.life[i] <= 0) continue; const d = P.size[i] * 2; ctx.drawImage(sprS, P.x[i] - d / 2, P.y[i] - d / 2, d, d); }
      ctx.globalAlpha = 1;
    },
    dispose() { free(); L.clear(); },
  };
}

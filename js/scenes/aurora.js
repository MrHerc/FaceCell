// Scene 3: Azercell-purple aurora over a frozen lake with floating lanterns.
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, pine, glowSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('aurora', 250);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, bg = null, cols = null, lant = null, lantGlow = null, built = false, colW = 12;
  // ribbons: [base y frac, amplitude, speed, freq, height frac, alpha, sprite index]
  const RB = [[0.2, 0.07, 0.28, 2.1, 0.5, 0.75, 0], [0.27, 0.06, 0.2, 1.6, 0.46, 0.7, 1], [0.15, 0.05, 0.34, 2.8, 0.4, 0.55, 2], [0.32, 0.05, 0.16, 1.3, 0.34, 0.45, 0]];
  const COL = [btr(C.mid, 0.55), btr(C.blue, 0.6), btr(C.primary, 0.4)];   // brand ribbons (was magenta / pink)
  const twk = new Float32Array(40 * 3);

  function colSprite(r, g, b) {
    const c = mk(8, 256), x = g2(c), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, `rgba(${r},${g},${b},0)`); gr.addColorStop(0.12, `rgba(${r},${g},${b},0.35)`);
    gr.addColorStop(0.22, `rgba(${(r + 255) >> 1},${(g + 255) >> 1},${(b + 255) >> 1},0.85)`);
    gr.addColorStop(0.45, `rgba(${r},${g},${b},0.4)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 8, 256); return c;
  }
  function build(w, h) {
    free(); W = w; H = h; S = h / 1080; colW = Math.max(8, Math.round(20 * S));
    bg = mk(W, H); const x = g2(bg), ly = H * 0.74;
    x.fillStyle = vgrad(x, 0, ly, [0, bt(C.primary, 0.07), 0.5, bt(C.primary, 0.15), 1, bt(C.primary, 0.27)]); x.fillRect(0, 0, W, ly + 2);
    paintStars(x, rand, W, H, ly * 0.8, Math.round(170 * W * H / 2073600), S);
    // far snowy mountains
    x.fillStyle = bt(C.mid, 0.37); x.beginPath(); x.moveTo(0, ly);
    for (let px = 0; px <= W; px += 10) x.lineTo(px, ly - H * 0.09 * (0.5 + 0.5 * Math.abs(Math.sin(px / W * 7 + 1))) - H * 0.03 * Math.sin(px / W * 19));
    x.lineTo(W, ly); x.fill();
    x.fillStyle = bta(C.mid, 0.91, 0.55); x.beginPath(); x.moveTo(0, ly);
    for (let px = 0; px <= W; px += 10) x.lineTo(px, ly - H * 0.075 * (0.5 + 0.5 * Math.abs(Math.sin(px / W * 7 + 1))) - H * 0.02 * Math.sin(px / W * 19));
    x.lineTo(W, ly); x.fill();
    // lake
    x.fillStyle = vgrad(x, ly, H, [0, bt(C.mid, 0.41), 0.35, bt(C.primary, 0.19), 1, bt(C.primary, 0.1)]); x.fillRect(0, ly, W, H - ly);
    x.fillStyle = C.white;
    for (let i = 0; i < 80; i++) { x.globalAlpha = 0.04 + rand() * 0.1; x.fillRect(rand() * W, ly + rand() * (H - ly), (30 + rand() * 160) * S, 1.5 * S); }
    x.globalAlpha = 1;
    // forest on both shores
    for (let i = 0; i < 60; i++) {
      const px = (i < 30 ? rand() * 0.34 : 0.66 + rand() * 0.34) * W, hh = (50 + rand() * 120) * S;
      pine(x, px, ly + 6 * S, hh, bt(C.primary, 0.1), bta(C.mid, 0.87, 0.6));
    }
    // aurora ribbons sprites
    cols = COL.map((c) => colSprite(c[0], c[1], c[2]));
    lant = mk(64, 96); const lx = g2(lant);
    const lg = lx.createLinearGradient(0, 8, 0, 90); lg.addColorStop(0, bt(C.hlYellow, 0.91)); lg.addColorStop(0.5, bt(C.hlYellow, 0.73)); lg.addColorStop(1, bt(C.hlOrange, 0.57));
    lx.fillStyle = lg; lx.beginPath(); lx.moveTo(18, 6); lx.lineTo(46, 6); lx.lineTo(56, 80); lx.lineTo(8, 80); lx.closePath(); lx.fill();
    lx.fillStyle = bta(C.white, 1.0, 0.55); lx.fillRect(28, 8, 8, 72);
    lx.fillStyle = bt(C.hlOrange, 0.27); lx.fillRect(14, 2, 36, 6); lx.fillRect(10, 80, 44, 6);
    lantGlow = glowSprite(128, ...btr(C.hlYellow, 0.71), 0.9);
    for (let i = 0; i < 40; i++) { twk[i * 3] = rand() * W; twk[i * 3 + 1] = rand() * ly * 0.7; twk[i * 3 + 2] = rand() * 6.28; }
    built = true;
  }
  function free() { freeCanvas(bg); bg = null; if (cols) cols.forEach(freeCanvas); cols = null; freeCanvas(lant); freeCanvas(lantGlow); lant = lantGlow = null; built = false; }
  function spawn(init) {
    const i = L.spawn(); if (i < 0) return;
    const d = rand(); // depth 0 far .. 1 near
    P.x[i] = W * (0.1 + rand() * 0.8); P.y[i] = init ? H * (0.1 + rand() * 0.8) : H * (1.0 + rand() * 0.1);
    P.size[i] = (22 + d * 40) * S; P.vy[i] = -(10 + d * 26) * S; P.vx[i] = (rand() - 0.2) * 6 * S;
    P.life[i] = P.ttl[i] = 1e9; P.b[i] = rand() * 6.28; P.a[i] = 0.55 + d * 0.45;
  }

  return {
    name: 'aurora', warm: 3,
    init(ctx, w, h) { build(w, h); L.clear(); for (let i = 0; i < 16; i++) spawn(true); },
    resize(w, h) { build(w, h); L.clear(); for (let i = 0; i < 16; i++) spawn(true); },
    update(dt) {
      const t = shared.time.t;
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        P.x[i] += (P.vx[i] + Math.sin(t * 0.6 + P.b[i]) * 10 * S) * dt; P.y[i] += P.vy[i] * dt;
        if (P.y[i] < -P.size[i] * 2) { P.life[i] = 0; spawn(false); }
      }
    },
    draw(ctx) {
      if (!built) return;
      ctx.drawImage(bg, 0, 0);
      const t = shared.time.t, ly = H * 0.74;
      ctx.fillStyle = C.white;
      for (let i = 0; i < 40; i++) { ctx.globalAlpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.4 + twk[i * 3 + 2])); ctx.fillRect(twk[i * 3], twk[i * 3 + 1], 2 * S, 2 * S); }
      ctx.globalCompositeOperation = 'lighter';
      const n = Math.ceil(W / colW);
      for (let r = 0; r < RB.length; r++) {
        const b = RB[r], spr = cols[b[6]];
        for (let c = 0; c < n; c++) {
          const u = c / n, wv = wave(u * b[3] * 6 + t * b[2] * 2 + r * 3), wv2 = wave(u * 11 + t * 0.9 + r);
          const yt = H * (b[0] + b[1] * wv), hh = H * b[4] * (0.65 + 0.35 * wave(u * 4 + t * 0.4 + r * 2));
          ctx.globalAlpha = 0.55 * b[5] * (0.55 + 0.45 * wv2) * (0.4 + 0.6 * Math.sin(u * 3.14159));
          ctx.drawImage(spr, c * colW - colW * 0.6, yt, colW * 2.2, hh);
        }
      }
      // aurora light on the lake (soft reflection)
      for (let r = 0; r < 3; r++) {
        const cx = W * (0.25 + 0.25 * r + 0.06 * Math.sin(t * 0.3 + r));
        ctx.globalAlpha = 0.16; ctx.drawImage(lantGlow, cx - W * 0.2, ly + H * 0.01, W * 0.4, H * 0.22);
      }
      // lanterns
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        const s = P.size[i], x = P.x[i], y = P.y[i], tw2 = 0.85 + 0.15 * Math.sin(t * 5 + P.b[i]);
        ctx.globalAlpha = 0.55 * P.a[i] * tw2; ctx.drawImage(lantGlow, x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        const s = P.size[i];
        ctx.globalAlpha = P.a[i]; ctx.drawImage(lant, P.x[i] - s * 0.4, P.y[i] - s * 0.6, s * 0.8, s * 1.2);
      }
      ctx.globalAlpha = 1;
    },
    dispose() { free(); L.clear(); },
  };
}

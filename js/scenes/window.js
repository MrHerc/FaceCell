// Scene 7: candlelit window, frost crystals growing on the glass, breath mist.
import { TAU, mk, g2, freeCanvas, vgrad, glowSprite, dotSprite, wave, pine } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('window', 160);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, bg = null, frost = null, fctx = null, sprW = null, sprF = null, sprM = null, sprS = null, built = false;
  let wx = 0, wy = 0, ww = 0, wh = 0;          // window glass rect
  let seg = null, nseg = 0, drawn = 0, prog = 0.12, mist = 3;
  const cand = [];                              // candle positions (x,y)
  let cands = new Float32Array(6);

  // frost growth: dendrite segments sorted by start time, built once in build()
  function genFrost() {
    const max = 2600; seg = new Float32Array(max * 6); nseg = 0; // x1,y1,x2,y2,width,t0
    const stack = [];
    const addTree = (x, y, ang, len, w, t0, depth) => {
      if (nseg >= max - 8 || depth > 5 || len < 5 * S) return;
      const steps = Math.max(2, Math.round(len / (9 * S)));
      let px = x, py = y, a = ang;
      for (let i = 0; i < steps && nseg < max - 8; i++) {
        a += (rand() - 0.5) * 0.35; const l = len / steps, nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l;
        // keep frost away from the candle glow
        const dx = nx - cands[0], dy = ny - cands[1];
        if (dx * dx + dy * dy < (H * 0.16) * (H * 0.16)) return;
        const o = nseg * 6; seg[o] = px; seg[o + 1] = py; seg[o + 2] = nx; seg[o + 3] = ny; seg[o + 4] = w; seg[o + 5] = t0 + (i / steps) * (0.06 + depth * 0.02); nseg++;
        px = nx; py = ny;
        if (i > 0 && i % 2 === 0 && rand() < 0.7) { addTree(px, py, a + 0.9, len * 0.5, w * 0.7, t0 + (i / steps) * 0.08, depth + 1); addTree(px, py, a - 0.9, len * 0.5, w * 0.7, t0 + (i / steps) * 0.08, depth + 1); }
      }
    };
    // seeds along the glass edges and corners, growth inward
    const nsd = 70;
    for (let i = 0; i < nsd; i++) {
      const e = rand(), side = (rand() * 4) | 0; let x, y, a;
      if (side === 0) { x = wx + e * ww; y = wy; a = Math.PI / 2; } else if (side === 1) { x = wx + e * ww; y = wy + wh; a = -Math.PI / 2; }
      else if (side === 2) { x = wx; y = wy + e * wh; a = 0; } else { x = wx + ww; y = wy + e * wh; a = Math.PI; }
      if (side === 1 && Math.abs(x - cands[0]) < ww * 0.2) continue;
      addTree(x, y, a + (rand() - 0.5) * 0.8, (50 + rand() * 120) * S * (side === 1 ? 1.4 : 1), (1.5 + rand() * 1.5) * S, rand() * 0.82, 0);
    }
    // sort by t0 (insertion on indexes; array is small)
    const idx = new Uint16Array(nseg); for (let i = 0; i < nseg; i++) idx[i] = i;
    idx.sort((a, b) => seg[a * 6 + 5] - seg[b * 6 + 5]);
    const out = new Float32Array(nseg * 6); for (let i = 0; i < nseg; i++) for (let k = 0; k < 6; k++) out[i * 6 + k] = seg[idx[i] * 6 + k];
    seg = out;
  }

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    ww = H * 0.62; wh = H * 0.74; wx = W / 2 - ww / 2; wy = H * 0.08;
    cands[0] = W / 2 - ww * 0.18; cands[1] = wy + wh - H * 0.02; cands[2] = W / 2 + ww * 0.08; cands[3] = wy + wh - H * 0.01; cands[4] = W / 2 + ww * 0.3; cands[5] = wy + wh - H * 0.015;
    bg = mk(W, H); const x = g2(bg);
    // room wall (warm, light-ish purple)
    x.fillStyle = vgrad(x, 0, H, [0, bt(C.mid, 0.37), 0.6, bt(C.mid, 0.46), 1, bt(C.primary, 0.56)]); x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.08; x.fillStyle = C.white;
    for (let px = 0; px < W; px += 46 * S) x.fillRect(px, 0, 14 * S, H);
    x.globalAlpha = 1;
    // outside night view inside the glass
    x.save(); x.beginPath(); x.rect(wx, wy, ww, wh); x.clip();
    x.fillStyle = vgrad(x, wy, wy + wh, [0, bt(C.primary, 0.07), 0.55, bt(C.primary, 0.19), 1, bt(C.mid, 0.41)]); x.fillRect(wx, wy, ww, wh);
    x.fillStyle = C.white; for (let i = 0; i < 70; i++) { x.globalAlpha = 0.3 + rand() * 0.7; x.fillRect(wx + rand() * ww, wy + rand() * wh * 0.5, 1.8 * S, 1.8 * S); } x.globalAlpha = 1;
    const mg = glowSprite(256, ...btr(C.hlYellow, 0.93), 0.9); x.globalAlpha = 0.8; x.drawImage(mg, wx + ww * 0.62 - H * 0.12, wy + wh * 0.12 - H * 0.12, H * 0.24, H * 0.24); x.globalAlpha = 1; freeCanvas(mg);
    x.fillStyle = bt(C.hlYellow, 0.97); x.beginPath(); x.arc(wx + ww * 0.62, wy + wh * 0.12, H * 0.022, 0, TAU); x.fill();
    // snowy hill, pines, village roofs with lit windows
    x.fillStyle = vgrad(x, wy + wh * 0.6, wy + wh, [0, bt(C.blue, 0.89), 1, bt(C.blue, 0.71)]); x.beginPath(); x.moveTo(wx, wy + wh);
    for (let px = 0; px <= ww; px += 10) x.lineTo(wx + px, wy + wh * 0.68 + Math.sin(px / ww * 4 + 1) * wh * 0.05); x.lineTo(wx + ww, wy + wh); x.fill();
    for (let i = 0; i < 9; i++) pine(x, wx + ww * (0.05 + i * 0.11), wy + wh * 0.72 + Math.sin(i) * wh * 0.02, (60 + rand() * 60) * S, bt(C.primary, 0.14), bta(C.white, 1.0, 0.9));
    for (let i = 0; i < 4; i++) {
      const hx = wx + ww * (0.15 + i * 0.22), hy = wy + wh * 0.8, hw = 54 * S, hh = 36 * S;
      x.fillStyle = bt(C.primary, 0.19); x.fillRect(hx, hy - hh, hw, hh); x.fillStyle = C.white; x.beginPath(); x.moveTo(hx - 6 * S, hy - hh); x.lineTo(hx + hw / 2, hy - hh - 26 * S); x.lineTo(hx + hw + 6 * S, hy - hh); x.fill();
      x.fillStyle = bt(C.hlYellow, 0.83); x.fillRect(hx + hw * 0.2, hy - hh * 0.7, hw * 0.2, hh * 0.35); x.fillRect(hx + hw * 0.6, hy - hh * 0.7, hw * 0.2, hh * 0.35);
    }
    x.restore();
    // frame (cream wood), mullions, sill
    const fw = 22 * S;
    x.fillStyle = bt(C.hlYellow, 0.93); x.fillRect(wx - fw, wy - fw, ww + fw * 2, fw); x.fillRect(wx - fw, wy + wh, ww + fw * 2, fw); x.fillRect(wx - fw, wy - fw, fw, wh + fw * 2); x.fillRect(wx + ww, wy - fw, fw, wh + fw * 2);
    x.fillRect(wx + ww / 2 - 8 * S, wy, 16 * S, wh); x.fillRect(wx, wy + wh * 0.46, ww, 14 * S);
    x.fillStyle = vgrad(x, wy + wh + fw, wy + wh + fw + 50 * S, [0, bt(C.hlOrange, 0.59), 1, bt(C.hlOrange, 0.36)]); x.fillRect(wx - fw * 2.4, wy + wh + fw, ww + fw * 4.8, 40 * S);
    // curtains
    for (let side = 0; side < 2; side++) {
      const cx0 = side ? wx + ww + fw : wx - fw - ww * 0.3, cw = ww * 0.3;
      x.fillStyle = vgrad(x, wy - fw, wy + wh, [0, bt(C.primary, 0.24), 1, bt(C.primary, 0.15)]); x.fillRect(cx0, wy - fw * 2, cw, wh + fw * 2.8);
      x.strokeStyle = bta(C.white, 1.0, 0.12); x.lineWidth = 6 * S;
      for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(cx0 + cw * (k + 0.5) / 6, wy - fw * 2); x.lineTo(cx0 + cw * (k + 0.5) / 6 + (side ? 8 : -8) * S, wy + wh + fw * 0.8); x.stroke(); }
      x.fillStyle = bt(C.hlYellow, 0.83); x.fillRect(cx0, wy - fw * 2, cw, 6 * S);
    }
    x.fillStyle = bt(C.hlYellow, 0.83); x.fillRect(wx - fw * 2.8, wy - fw * 2.1, ww + fw * 5.6, 8 * S);
    // candles on the sill
    const sy0 = wy + wh + fw;
    for (let i = 0; i < 3; i++) {
      const cxp = cands[i * 2], ch = (70 + i * 22) * S, cw2 = 26 * S;
      x.fillStyle = bt(C.hlYellow, 0.91); x.fillRect(cxp - cw2 / 2, sy0 - ch, cw2, ch); x.fillStyle = bt(C.hlYellow, 0.79); x.fillRect(cxp - cw2 / 2, sy0 - ch, 5 * S, ch);
      x.fillStyle = bt(C.primary, 0.24); x.fillRect(cxp - cw2 * 0.7, sy0 - 6 * S, cw2 * 1.4, 8 * S);
      cands[i * 2 + 1] = sy0 - ch - 16 * S;
    }
    // holly sprig
    x.fillStyle = bt(C.hlGreen, 0.35); for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(cands[4] + 70 * S + i * 14 * S, sy0 - 8 * S, 16 * S, 7 * S, (i % 2 ? 0.5 : -0.5), 0, TAU); x.fill(); }
    x.fillStyle = bt(C.hlOrange, 0.37); for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(cands[4] + 80 * S + i * 18 * S, sy0 - 14 * S, 5 * S, 0, TAU); x.fill(); }

    frost = mk(W, H); fctx = g2(frost); fctx.lineCap = 'round';
    sprW = glowSprite(256, ...btr(C.hlYellow, 0.68), 0.9); sprF = glowSprite(64, ...btr(C.hlYellow, 0.8), 1); sprM = glowSprite(128, ...btr(C.white, 1.0), 0.5); sprS = dotSprite(32);
    drawn = 0; prog = 0.3;
    genFrost();
    built = true;
  }
  function free() { freeCanvas(bg); freeCanvas(frost); freeCanvas(sprW); freeCanvas(sprF); freeCanvas(sprM); freeCanvas(sprS); bg = frost = sprW = sprF = sprM = sprS = null; fctx = null; seg = null; built = false; }
  function flake(top) {
    const i = L.spawn(); if (i < 0) return;
    P.kind[i] = 0; P.x[i] = wx + rand() * ww; P.y[i] = top ? wy + rand() * wh : wy - 6 * S; P.size[i] = (1.5 + rand() * 3) * S; P.vy[i] = (24 + rand() * 40) * S; P.vx[i] = (rand() - 0.5) * 12 * S; P.life[i] = 1; P.a[i] = rand() * 6.28;
  }

  return {
    name: 'window', warm: 0,
    init(ctx, w, h) { build(w, h); L.clear(); for (let i = 0; i < 90; i++) flake(true); },
    resize(w, h) { build(w, h); L.clear(); for (let i = 0; i < 90; i++) flake(true); },
    update(dt) {
      const t = shared.time.t;
      prog = Math.min(1, prog + dt / 44);
      // reveal newly grown frost segments onto the frost layer (incremental, no per-frame full redraw)
      fctx.strokeStyle = bta(C.blue, 0.96, 0.92);
      while (drawn < nseg && seg[drawn * 6 + 5] <= prog) {
        const o = drawn * 6; fctx.lineWidth = seg[o + 4] * 1.5; fctx.beginPath(); fctx.moveTo(seg[o], seg[o + 1]); fctx.lineTo(seg[o + 2], seg[o + 3]); fctx.stroke(); drawn++;
      }
      mist -= dt;
      if (mist <= 0) { mist = 6 + rand() * 4; const i = L.spawn(); if (i >= 0) { P.kind[i] = 1; P.x[i] = wx + ww * (0.2 + rand() * 0.6); P.y[i] = wy + wh * (0.35 + rand() * 0.4); P.size[i] = (110 + rand() * 80) * S; P.life[i] = P.ttl[i] = 4.5; } }
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        if (P.kind[i] === 1) { P.life[i] -= dt; continue; }
        P.x[i] += (P.vx[i] + Math.sin(t + P.a[i]) * 8 * S) * dt; P.y[i] += P.vy[i] * dt;
        if (P.y[i] > wy + wh) { P.y[i] = wy; P.x[i] = wx + rand() * ww; }
      }
    },
    draw(ctx) {
      if (!built) return;
      const t = shared.time.t;
      ctx.drawImage(bg, 0, 0);
      // snow outside, clipped to the glass
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      ctx.globalAlpha = 0.9;
      for (let i = L.s; i < L.e; i++) { if (P.life[i] <= 0 || P.kind[i] !== 0) continue; const d = P.size[i] * 2; ctx.drawImage(sprS, P.x[i] - d / 2, P.y[i] - d / 2, d, d); }
      ctx.globalAlpha = 0.85; ctx.drawImage(frost, 0, 0);
      // breath mist patches (fade in and out)
      for (let i = L.s; i < L.e; i++) { if (P.life[i] <= 0 || P.kind[i] !== 1) continue; const u = 1 - P.life[i] / P.ttl[i], a = Math.sin(u * Math.PI); ctx.globalAlpha = 0.5 * a; ctx.drawImage(sprM, P.x[i] - P.size[i], P.y[i] - P.size[i], P.size[i] * 2, P.size[i] * 2); }
      // candle reflection ghosts on the glass
      ctx.globalCompositeOperation = 'lighter';
      for (let c = 0; c < 3; c++) { const fl = 0.7 + 0.3 * wave(t * 8 + c * 5); ctx.globalAlpha = 0.18 * fl; const d = 90 * S; ctx.drawImage(sprF, cands[c * 2] - d / 2, cands[c * 2 + 1] - wh * 0.22 - d / 2, d, d * 1.4); }
      ctx.restore();
      // warm candle light on sill, frame and wall (sprites; no per-frame gradients)
      ctx.globalCompositeOperation = 'lighter';
      for (let c = 0; c < 3; c++) {
        const fl = 0.75 + 0.25 * wave(t * 9 + c * 4) + 0.08 * wave(t * 23 + c), fx = cands[c * 2], fy = cands[c * 2 + 1];
        ctx.globalAlpha = 0.15 * fl; ctx.drawImage(sprW, fx - H * 0.4, fy - H * 0.42, H * 0.8, H * 0.8);
        ctx.globalAlpha = 0.55; const dw = 20 * S * (0.85 + 0.2 * fl), dh = 52 * S * (0.9 + 0.25 * fl);
        ctx.drawImage(sprF, fx - dw * 1.6, fy - dh * 0.8, dw * 3.2, dh * 1.9);
        ctx.globalAlpha = 0.5; ctx.drawImage(sprF, fx - dw * 0.7, fy - dh * 0.3, dw * 1.4, dh * 0.9);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    },
    dispose() { free(); L.clear(); },
  };
}

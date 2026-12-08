// Scene 4: snow globe with a tiny village. Shake, then the snow settles.
import { TAU, FONT, mk, g2, freeCanvas, vgrad, pine, glowSprite, dotSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('snowglobe', 300);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, bg = null, inner = null, glass = null, sprS = null, sprG = null, built = false;
  let cx = 0, cy = 0, R = 0, groundY = 0, shake = 0, nextShake = 1.2, rot = 0, font = '';
  const win = new Float32Array(14 * 3);
  let nwin = 0;

  function house(x, base, w, h, wall, roof, ix) {
    x.fillStyle = wall; x.fillRect(ix.x, base - h, w, h);
    x.fillStyle = roof; x.beginPath(); x.moveTo(ix.x - w * 0.1, base - h); x.lineTo(ix.x + w / 2, base - h - w * 0.55); x.lineTo(ix.x + w * 1.1, base - h); x.closePath(); x.fill();
    x.fillStyle = C.white; x.beginPath(); x.moveTo(ix.x - w * 0.1, base - h); x.lineTo(ix.x + w / 2, base - h - w * 0.55); x.lineTo(ix.x + w * 1.1, base - h); x.lineTo(ix.x + w * 1.1 - 2 * S, base - h - 3 * S); x.lineTo(ix.x + w / 2, base - h - w * 0.55 + 4 * S); x.lineTo(ix.x - w * 0.1 + 2 * S, base - h - 3 * S); x.closePath(); x.fill();
    x.fillStyle = bt(C.hlYellow, 0.83); x.fillRect(ix.x + w * 0.18, base - h * 0.7, w * 0.22, h * 0.3); x.fillRect(ix.x + w * 0.6, base - h * 0.7, w * 0.22, h * 0.3);
    if (nwin < 14) { win[nwin * 3] = ix.x + w * 0.29; win[nwin * 3 + 1] = base - h * 0.55; win[nwin * 3 + 2] = rand() * 6.28; nwin++; win[nwin * 3] = ix.x + w * 0.71; win[nwin * 3 + 1] = base - h * 0.55; win[nwin * 3 + 2] = rand() * 6.28; nwin++; }
  }
  function build(w, h) {
    free(); W = w; H = h; S = h / 1080; cx = W / 2; cy = H * 0.45; R = H * 0.34; groundY = cy + R * 0.58;
    font = '800 ' + Math.round(R * 0.2) + 'px ' + FONT;
    bg = mk(W, H); const x = g2(bg);
    x.fillStyle = vgrad(x, 0, H, [0, bt(C.primary, 0.18), 0.55, bt(C.primary, 0.33), 1, bt(C.primary, 0.52)]); x.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { // bokeh
      const bx = rand() * W, by = rand() * H, br = (20 + rand() * 70) * S, c = (rand() < 0.5 ? btr(C.mid, 0.75) : btr(C.blue, 0.8)).join(',');
      const g = x.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, `rgba(${c},0.35)`); g.addColorStop(0.8, `rgba(${c},0.18)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    // table surface + pedestal
    x.fillStyle = vgrad(x, H * 0.86, H, [0, bt(C.primary, 0.2), 1, bt(C.primary, 0.13)]); x.fillRect(0, H * 0.86, W, H * 0.14);
    const pw = R * 1.5, py = cy + R * 0.82;
    x.fillStyle = vgrad(x, py, H * 0.9, [0, bt(C.mid, 0.4), 1, bt(C.primary, 0.2)]);
    x.beginPath(); x.moveTo(cx - pw * 0.55, py); x.lineTo(cx + pw * 0.55, py); x.lineTo(cx + pw * 0.68, H * 0.9); x.lineTo(cx - pw * 0.68, H * 0.9); x.closePath(); x.fill();
    x.fillStyle = bt(C.hlYellow, 0.83); x.fillRect(cx - pw * 0.56, py - 2 * S, pw * 1.12, 6 * S); x.fillRect(cx - pw * 0.69, H * 0.9 - 4 * S, pw * 1.38, 6 * S);
    x.fillStyle = bt(C.hlYellow, 0.91); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font; x.fillText('2027', cx, py + (H * 0.9 - py) * 0.68);
    // table glow
    const gl = glowSprite(256, ...btr(C.mid, 0.82), 0.8); x.globalAlpha = 0.35; x.drawImage(gl, cx - R * 1.3, H * 0.84, R * 2.6, H * 0.12); x.globalAlpha = 1; freeCanvas(gl);

    // interior (square 2R)
    const D = Math.ceil(R * 2); inner = mk(D, D); const ix = g2(inner), o = { x: 0 };
    ix.fillStyle = vgrad(ix, 0, D, [0, bt(C.primary, 0.13), 0.5, bt(C.primary, 0.31), 0.75, bt(C.mid, 0.64), 1, bt(C.mid, 0.8)]); ix.fillRect(0, 0, D, D);
    ix.fillStyle = C.white; for (let i = 0; i < 40; i++) { ix.globalAlpha = 0.3 + rand() * 0.6; ix.fillRect(rand() * D, rand() * D * 0.4, 1.8 * S, 1.8 * S); } ix.globalAlpha = 1;
    const gy = groundY - (cy - R);
    ix.fillStyle = bt(C.mid, 0.75); ix.beginPath(); ix.moveTo(0, gy - 30 * S); for (let px = 0; px <= D; px += 8) ix.lineTo(px, gy - 36 * S - Math.sin(px / D * 6) * 22 * S); ix.lineTo(D, D); ix.lineTo(0, D); ix.fill();
    for (let i = 0; i < 7; i++) pine(ix, D * (0.04 + i * 0.15) + rand() * 20 * S, gy - 28 * S, (40 + rand() * 40) * S, bt(C.primary, 0.14), bta(C.white, 1.0, 0.9));
    ix.fillStyle = vgrad(ix, gy - 20 * S, D, [0, C.white, 1, bt(C.blue, 0.87)]); ix.beginPath(); ix.moveTo(0, gy - 8 * S); for (let px = 0; px <= D; px += 8) ix.lineTo(px, gy - 8 * S - Math.sin(px / D * 5 + 1) * 8 * S); ix.lineTo(D, D); ix.lineTo(0, D); ix.fill();
    nwin = 0;
    const hs = [[0.1, 84, 70, bt(C.primary, 0.43), bt(C.primary, 0.33)], [0.27, 104, 86, bt(C.hlYellow, 0.73), bt(C.primary, 0.42)], [0.5, 92, 74, bt(C.blue, 0.62), bt(C.primary, 0.24)], [0.66, 110, 90, bt(C.hlOrange, 0.59), bt(C.primary, 0.33)], [0.84, 74, 62, bt(C.hlYellow, 0.83), bt(C.primary, 0.43)]];
    for (const hh of hs) { o.x = D * hh[0]; house(ix, gy - 6 * S, hh[1] * S, hh[2] * S, hh[3], hh[4], o); }
    pine(ix, D * 0.4, gy - 4 * S, 120 * S, bt(C.primary, 0.1), bta(C.white, 1.0, 0.9)); pine(ix, D * 0.94, gy - 4 * S, 130 * S, bt(C.primary, 0.1), bta(C.white, 1.0, 0.9)); pine(ix, D * 0.05, gy - 4 * S, 100 * S, bt(C.primary, 0.1), bta(C.white, 1.0, 0.9));
    // snowman
    ix.fillStyle = C.white; ix.beginPath(); ix.arc(D * 0.53, gy - 14 * S, 12 * S, 0, TAU); ix.arc(D * 0.53, gy - 33 * S, 8.5 * S, 0, TAU); ix.fill();
    ix.fillStyle = bt(C.hlOrange, 0.57); ix.fillRect(D * 0.53, gy - 34 * S, 8 * S, 2.5 * S);
    // glass overlay: rim + highlights
    glass = mk(D, D); const gx = g2(glass);
    const rg = gx.createRadialGradient(D / 2, D / 2, D * 0.38, D / 2, D / 2, D / 2);
    rg.addColorStop(0, bta(C.white, 1.0, 0)); rg.addColorStop(0.8, bta(C.mid, 0.78, 0.12)); rg.addColorStop(1, bta(C.white, 1.0, 0.5));
    gx.fillStyle = rg; gx.beginPath(); gx.arc(D / 2, D / 2, D / 2, 0, TAU); gx.fill();
    gx.strokeStyle = bta(C.white, 1.0, 0.8); gx.lineWidth = 6 * S; gx.lineCap = 'round';
    gx.beginPath(); gx.arc(D / 2, D / 2, D * 0.42, Math.PI * 1.08, Math.PI * 1.42); gx.stroke();
    gx.lineWidth = 3 * S; gx.beginPath(); gx.arc(D / 2, D / 2, D * 0.42, Math.PI * 1.47, Math.PI * 1.52); gx.stroke();
    gx.strokeStyle = bta(C.white, 1.0, 0.25); gx.lineWidth = 8 * S; gx.beginPath(); gx.arc(D / 2, D / 2, D * 0.45, Math.PI * 0.1, Math.PI * 0.3); gx.stroke();
    sprS = dotSprite(32); sprG = glowSprite(48, ...btr(C.hlYellow, 0.83), 1);
    built = true;
  }
  function free() { freeCanvas(bg); freeCanvas(inner); freeCanvas(glass); freeCanvas(sprS); freeCanvas(sprG); bg = inner = glass = sprS = sprG = null; built = false; }
  function seed() {
    L.clear();
    for (let n = 0; n < 280; n++) {
      const i = L.spawn(); if (i < 0) break;
      P.x[i] = cx + (rand() - 0.5) * R * 1.5; P.y[i] = cy - R * 0.6 + rand() * R * 1.2; P.vx[i] = 0; P.vy[i] = 0;
      P.size[i] = (1.8 + rand() * 3.2) * S; P.life[i] = 1; P.a[i] = rand() * 6.28; P.b[i] = 0.6 + rand() * 0.8;
    }
  }

  return {
    name: 'snowglobe', warm: 0,
    init(ctx, w, h) { build(w, h); seed(); nextShake = 1.5; },
    resize(w, h) { build(w, h); seed(); },
    update(dt) {
      const t = shared.time.t;
      nextShake -= dt;
      if (nextShake <= 0) {
        nextShake = 21; shake = 1;
        for (let i = L.s; i < L.e; i++) if (P.life[i] > 0) { P.vx[i] = (rand() - 0.5) * 420 * S; P.vy[i] = -(200 + rand() * 520) * S; }
      }
      shake *= Math.exp(-dt * 0.42); // turbulence fades over about 6 s
      rot = Math.sin(t * 26) * 0.045 * Math.min(1, shake * 2.5) * (nextShake > 18.5 ? 1 : 0) + 0;
      const drag = Math.exp(-1.3 * dt), g = 70 * S, r2 = (R - 6 * S) * (R - 6 * S);
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        let vx = P.vx[i] * drag, vy = P.vy[i] * drag;
        const rest = P.y[i] >= groundY - P.b[i] * 5 * S && shake < 0.12;
        if (!rest) {
          vy += g * P.b[i] * dt * 0.55;
          vx += wave(t * 1.1 + P.a[i]) * (14 + 220 * shake) * S * dt;
          vy += wave(t * 1.3 + P.a[i] * 2) * 220 * shake * S * dt;
          P.x[i] += vx * dt; P.y[i] += vy * dt;
          if (vy > 26 * S) vy = 26 * S + (vy - 26 * S) * 0.9; // terminal drift speed
          if (P.y[i] > groundY - P.b[i] * 5 * S && shake < 0.12) { P.y[i] = groundY - P.b[i] * 5 * S; vx = 0; vy = 0; }
        }
        const dx = P.x[i] - cx, dy = P.y[i] - cy, d2 = dx * dx + dy * dy;
        if (d2 > r2) { const d = Math.sqrt(d2), k = (R - 6 * S) / d; P.x[i] = cx + dx * k; P.y[i] = cy + dy * k; vx *= -0.3; vy *= -0.3; }
        if (P.y[i] > groundY + 4 * S) P.y[i] = groundY;
        P.vx[i] = vx; P.vy[i] = vy;
      }
    },
    draw(ctx) {
      if (!built) return;
      ctx.drawImage(bg, 0, 0);
      const t = shared.time.t, D = R * 2;
      ctx.save();
      ctx.translate(cx, cy + R * 0.7); ctx.rotate(rot); ctx.translate(-cx, -(cy + R * 0.7));
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
      ctx.drawImage(inner, cx - R, cy - R, D, D);
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < nwin; k++) { ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 3 + win[k * 3 + 2]); const d = 26 * S; ctx.drawImage(sprG, cx - R + win[k * 3] - d / 2, cy - R + win[k * 3 + 1] - d / 2, d, d); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.95;
      for (let i = L.s; i < L.e; i++) { if (P.life[i] <= 0) continue; const d = P.size[i] * 2; ctx.drawImage(sprS, P.x[i] - d / 2, P.y[i] - d / 2, d, d); }
      ctx.restore();
      ctx.globalAlpha = 1; ctx.drawImage(glass, cx - R, cy - R, D, D);
      ctx.restore();
    },
    dispose() { free(); L.clear(); },
  };
}

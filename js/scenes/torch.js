// Scene 1: snowy night with a brazier and two torches. Flame + ember particles, warm flicker light on the snow.
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, pine, glowSprite, dotSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export default function create(shared) {
  const L = shared.pool.lease('torch', 600);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, bg = null, fl = null, sprF = null, sprW = null, sprE = null, sprS = null, built = false;
  const twk = new Float32Array(30 * 3);
  const fires = [0, 0, 0]; // x, base y, scale for [main, left, right] set in build
  const fx = new Float32Array(3), fy = new Float32Array(3), fsc = new Float32Array(3);
  let flick = 1, acc = 0;

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    bg = mk(W, H); const x = g2(bg), gy = H * 0.7;
    x.fillStyle = vgrad(x, 0, gy, [0, bt(C.primary, 0.11), 0.4, bt(C.primary, 0.23), 0.75, bt(C.mid, 0.44), 1, bt(C.mid, 0.71)]); x.fillRect(0, 0, W, gy + 2);
    paintStars(x, rand, W, H, gy * 0.65, Math.round(150 * W * H / 2073600), S);
    // moon
    const mg = glowSprite(256, ...btr(C.hlYellow, 0.93), 0.9); x.globalAlpha = 0.7; x.drawImage(mg, W * 0.14 - H * 0.2, H * 0.16 - H * 0.2, H * 0.4, H * 0.4); x.globalAlpha = 1;
    x.fillStyle = bt(C.hlYellow, 0.97); x.beginPath(); x.arc(W * 0.14, H * 0.16, H * 0.042, 0, TAU); x.fill();
    freeCanvas(mg);
    // hills (3 layers)
    const layers = [[0.62, bt(C.mid, 0.52), bt(C.mid, 0.62), 0.05, 0.9], [0.67, bt(C.mid, 0.64), bt(C.mid, 0.76), 0.04, 1.7], [0.72, bt(C.blue, 0.83), bt(C.blue, 0.93), 0.03, 2.6]];
    for (let li = 0; li < 3; li++) {
      const [yb, c1, c2, amp, ph] = layers[li];
      x.fillStyle = vgrad(x, H * (yb - amp), H, [0, c2, 1, c1]);
      x.beginPath(); x.moveTo(0, H);
      for (let px = 0; px <= W; px += 12) x.lineTo(px, H * yb - Math.sin(px / W * 5 + ph) * H * amp - Math.sin(px / W * 11 + ph * 2) * H * amp * 0.35);
      x.lineTo(W, H); x.closePath(); x.fill();
      // pines on this layer
      const n = 14 + li * 6;
      for (let k = 0; k < n; k++) {
        const px = rand() * W, py = H * yb - Math.sin(px / W * 5 + ph) * H * amp - Math.sin(px / W * 11 + ph * 2) * H * amp * 0.35 + 8 * S;
        if (li === 2 && Math.abs(px - W * 0.5) < W * 0.16) continue;
        pine(x, px, py, (60 + rand() * 80) * S * (0.7 + li * 0.35), li === 0 ? bt(C.primary, 0.21) : li === 1 ? bt(C.primary, 0.17) : bt(C.primary, 0.14), bta(C.mid, 0.93, 0.9));
      }
    }
    // foreground snow
    x.fillStyle = vgrad(x, H * 0.74, H, [0, bt(C.mid, 0.96), 0.5, bt(C.blue, 0.9), 1, bt(C.blue, 0.77)]); x.beginPath(); x.moveTo(0, H);
    for (let px = 0; px <= W; px += 12) x.lineTo(px, H * 0.78 + Math.sin(px / W * 3 + 0.5) * H * 0.012);
    x.lineTo(W, H); x.closePath(); x.fill();
    // snow sparkles
    x.fillStyle = C.white;
    for (let i = 0; i < 160; i++) { x.globalAlpha = 0.3 + rand() * 0.7; x.fillRect(rand() * W, H * 0.8 + rand() * H * 0.2, 1.5 * S, 1.5 * S); }
    x.globalAlpha = 1;
    // fire positions
    fx[0] = W * 0.5; fy[0] = H * 0.86; fsc[0] = 1;
    fx[1] = W * 0.17; fy[1] = H * 0.77; fsc[1] = 0.42;
    fx[2] = W * 0.83; fy[2] = H * 0.77; fsc[2] = 0.42;
    // brazier + torches (static bodies)
    x.lineCap = 'round';
    x.strokeStyle = bt(C.primary, 0.16); x.lineWidth = 9 * S;
    for (let k = 1; k < 3; k++) {
      x.lineWidth = 11 * S; x.strokeStyle = bt(C.primary, 0.2); x.beginPath(); x.moveTo(fx[k], fy[k] + 150 * S); x.lineTo(fx[k], fy[k] - 8 * S); x.stroke();
      x.fillStyle = bt(C.primary, 0.12); x.beginPath(); x.moveTo(fx[k] - 20 * S, fy[k] - 28 * S); x.lineTo(fx[k] + 20 * S, fy[k] - 28 * S); x.lineTo(fx[k] + 11 * S, fy[k] + 6 * S); x.lineTo(fx[k] - 11 * S, fy[k] + 6 * S); x.closePath(); x.fill();
    }
    const bx = fx[0], by = fy[0];
    x.strokeStyle = bt(C.primary, 0.12); x.lineWidth = 12 * S;
    x.beginPath(); x.moveTo(bx - 60 * S, by + 110 * S); x.lineTo(bx - 14 * S, by + 4 * S); x.moveTo(bx + 60 * S, by + 110 * S); x.lineTo(bx + 14 * S, by + 4 * S); x.moveTo(bx, by + 118 * S); x.lineTo(bx, by + 4 * S); x.stroke();
    x.fillStyle = bt(C.primary, 0.15); x.beginPath(); x.moveTo(bx - 84 * S, by - 30 * S); x.lineTo(bx + 84 * S, by - 30 * S); x.quadraticCurveTo(bx + 70 * S, by + 24 * S, bx, by + 34 * S); x.quadraticCurveTo(bx - 70 * S, by + 24 * S, bx - 84 * S, by - 30 * S); x.fill();
    x.fillStyle = bt(C.hlYellow, 0.66); x.fillRect(bx - 84 * S, by - 33 * S, 168 * S, 5 * S);
    x.strokeStyle = bt(C.hlOrange, 0.23); x.lineWidth = 14 * S;
    x.beginPath(); x.moveTo(bx - 56 * S, by - 28 * S); x.lineTo(bx + 52 * S, by - 40 * S); x.moveTo(bx - 50 * S, by - 40 * S); x.lineTo(bx + 56 * S, by - 28 * S); x.stroke();
    // sprites
    sprF = [glowSprite(96, ...btr(C.hlYellow, 0.82), 0.9), glowSprite(96, ...btr(C.hlOrange, 0.55), 0.85), glowSprite(96, ...btr(C.hlOrange, 0.31), 0.7)];
    sprW = glowSprite(256, ...btr(C.hlOrange, 0.56), 0.9); sprE = glowSprite(24, ...btr(C.hlYellow, 0.8), 1); sprS = dotSprite(32);
    for (let i = 0; i < 30; i++) { twk[i * 3] = rand() * W; twk[i * 3 + 1] = rand() * H * 0.45; twk[i * 3 + 2] = rand() * 6.28; }
    built = true;
  }
  function free() { freeCanvas(bg); bg = null; if (sprF) sprF.forEach(freeCanvas); freeCanvas(sprW); freeCanvas(sprE); freeCanvas(sprS); sprF = sprW = sprE = sprS = null; built = false; }

  function emit(k, dt) {
    // flames: cone converging to a tip
    const n = Math.round((k === 0 ? 150 : 38) * dt) + (rand() < ((k === 0 ? 150 : 38) * dt) % 1 ? 1 : 0);
    for (let q = 0; q < n; q++) {
      const i = L.spawn(); if (i < 0) return;
      const w = (k === 0 ? 70 : 18) * S;
      P.x[i] = fx[k] + (rand() - 0.5) * w; P.y[i] = fy[k] - 28 * S * fsc[k];
      P.vx[i] = (rand() - 0.5) * 30 * S; P.vy[i] = -(110 + rand() * 120) * S * (0.5 + fsc[k] * 0.5);
      P.life[i] = P.ttl[i] = 0.8 + rand() * 0.55; P.size[i] = (40 + rand() * 30) * S * fsc[k] ** 0.85; P.kind[i] = 0; P.a[i] = fx[k]; P.b[i] = rand() * 6.28;
    }
  }
  function ember(dt) {
    acc += dt * 26;
    while (acc >= 1) {
      acc -= 1; const i = L.spawn(); if (i < 0) return;
      const k = rand() < 0.75 ? 0 : (rand() < 0.5 ? 1 : 2);
      P.x[i] = fx[k] + (rand() - 0.5) * 60 * S * fsc[k]; P.y[i] = fy[k] - 40 * S * fsc[k];
      P.vx[i] = (rand() - 0.3) * 50 * S; P.vy[i] = -(60 + rand() * 140) * S;
      P.life[i] = P.ttl[i] = 2 + rand() * 2.4; P.size[i] = (3 + rand() * 4) * S; P.kind[i] = 1; P.b[i] = rand() * 6.28;
    }
  }
  function snowSpawn(top) {
    const i = L.spawn(); if (i < 0) return;
    P.x[i] = rand() * W; P.y[i] = top ? rand() * H : -10 * S; P.size[i] = (1.4 + rand() * 3.2) * S;
    P.vy[i] = (22 + P.size[i] / S * 12) * S; P.vx[i] = (rand() - 0.5) * 14 * S; P.life[i] = P.ttl[i] = 1e9; P.kind[i] = 2; P.b[i] = rand() * 6.28;
  }

  return {
    name: 'torch', warm: 4,
    init(ctx, w, h) { build(w, h); L.clear(); for (let i = 0; i < 130; i++) snowSpawn(true); },
    resize(w, h) { build(w, h); L.clear(); for (let i = 0; i < 130; i++) snowSpawn(true); },
    update(dt) {
      const t = shared.time.t;
      flick = 0.82 + 0.18 * wave(t * 9) + 0.07 * wave(t * 23 + 3);
      for (let k = 0; k < 3; k++) emit(k, dt);
      ember(dt);
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        const kd = P.kind[i];
        if (kd === 2) {
          P.x[i] += (P.vx[i] + Math.sin(t * 0.7 + P.b[i]) * 12 * S) * dt; P.y[i] += P.vy[i] * dt;
          if (P.y[i] > H) { P.y[i] = -8 * S; P.x[i] = rand() * W; }
          continue;
        }
        P.life[i] -= dt;
        if (kd === 0) {
          const fr = P.life[i] / P.ttl[i];
          P.vx[i] += (P.a[i] - P.x[i]) * (2.2 + (1 - fr) * 4) * dt + wave(t * 3 + P.b[i]) * 40 * S * dt;
          P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt;
        } else {
          P.vx[i] += wave(t * 1.3 + P.b[i]) * 90 * S * dt; P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt;
        }
      }
    },
    draw(ctx) {
      if (!built) return;
      ctx.drawImage(bg, 0, 0);
      const t = shared.time.t;
      ctx.fillStyle = C.white;
      for (let i = 0; i < 30; i++) { ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.6 + twk[i * 3 + 2])); ctx.fillRect(twk[i * 3], twk[i * 3 + 1], 2.2 * S, 2.2 * S); }
      // snow behind the fire
      ctx.globalAlpha = 0.9;
      for (let i = L.s; i < L.e; i++) if (P.life[i] > 0 && P.kind[i] === 2) { const d = P.size[i] * 2; ctx.drawImage(sprS, P.x[i] - d / 2, P.y[i] - d / 2, d, d); }
      // warm flicker light painted on the snow (source-over keeps it orange, not white)
      ctx.globalAlpha = 0.42 * flick; ctx.drawImage(sprW, fx[0] - H * 0.7, fy[0] - H * 0.5, H * 1.4, H * 1.0);
      ctx.globalAlpha = 0.3 * flick; ctx.drawImage(sprW, fx[0] - H * 0.6, fy[0] - 0.06 * H, H * 1.2, H * 0.26);
      for (let k = 1; k < 3; k++) { ctx.globalAlpha = 0.34 * flick; ctx.drawImage(sprW, fx[k] - H * 0.28, fy[k] - H * 0.26, H * 0.56, H * 0.52); }
      ctx.globalCompositeOperation = 'lighter';
      // flames and embers
      for (let i = L.s; i < L.e; i++) {
        if (P.life[i] <= 0) continue;
        const kd = P.kind[i];
        if (kd === 0) {
          const fr = P.life[i] / P.ttl[i], d = P.size[i] * (0.35 + 0.65 * fr);
          ctx.globalAlpha = Math.min(1, fr * 1.6) * 0.42;
          ctx.drawImage(sprF[fr > 0.62 ? 0 : fr > 0.28 ? 1 : 2], P.x[i] - d / 2, P.y[i] - d / 2, d, d);
        } else if (kd === 1) {
          const fr = P.life[i] / P.ttl[i], d = P.size[i] * (2.5 + 2 * Math.sin(t * 14 + P.b[i]) * 0.2);
          ctx.globalAlpha = Math.min(1, fr * 2);
          ctx.drawImage(sprE, P.x[i] - d / 2, P.y[i] - d / 2, d, d);
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    },
    dispose() { free(); L.clear(); },
  };
}

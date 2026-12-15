// Scene 1: snowy night with a brazier and torches. Baku skyline across the bay, lantern garlands,
// torch-bearers walking two snow paths to the brazier (each arrival gives a soft flare), flames, embers, snow.
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, pine, glowSprite, dotSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';
import { cityBlocks, drawCity, drawReflection, garlands, drawWalker } from './torch_parts.js';
import { drawHero } from './torch_hero.js';

const NW = 6, T = 36;            // walkers per path, seconds for one walk (arrival every T / (2 * NW) = 3 s)

export default function create(shared) {
  const L = shared.pool.lease('torch', 600);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, far = null, near = null, pad = 0, built = false;
  let sprF = null, sprW = null, sprE = null, sprS = null, sprB = null;
  const twk = new Float32Array(30 * 3);
  const NF = 5, NR = 9, NL = 9;   // flames (brazier + 4 poles), ridge bearers, sky lanterns spread over the full width
  const fx = new Float32Array(NF), fy = new Float32Array(NF), fsc = new Float32Array(NF);
  let ws = 1, flick = 1, acc = 0, bump = 0, bulbs = [], wacc = 0;
  const last = new Float32Array(2 * NW), fo = [0, 0];
  const paths = [[0.985, 0.735, 0.8, 0.79, 0.565, 0.85, -1], [0.015, 0.735, 0.2, 0.79, 0.435, 0.85, 1]];   // x0 y0 cx cy x1 y1 dir

  function pt(p, u, o) {
    const v = 1 - u;
    o[0] = (v * v * p[0] + 2 * u * v * p[2] + u * u * p[4]) * W; o[1] = (v * v * p[1] + 2 * u * v * p[3] + u * u * p[5]) * H;
  }

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080; ws = Math.min(S, W / 1920 * 1.1); const ex = (100 * S + 45 * ws) / W; paths[0][4] = 0.5 + ex; paths[1][4] = 0.5 - ex; pad = Math.round(W * 0.025);
    const wf = W + 2 * pad, base = H * 0.62, wb = H * 0.7;
    // ---- far layer (sways a little): sky, stars, moon, skyline, bay with reflection, garlands
    far = mk(wf, H); const x = g2(far);
    x.fillStyle = vgrad(x, 0, wb, [0, bt(C.primary, 0.11), 0.4, bt(C.primary, 0.23), 0.75, bt(C.mid, 0.44), 1, bt(C.mid, 0.71)]); x.fillRect(0, 0, wf, wb + 2);
    paintStars(x, rand, wf, H, base * 0.9, Math.round(170 * wf * H / 2073600), S);
    const mg = glowSprite(256, ...btr(C.hlYellow, 0.93), 0.9); x.globalAlpha = 0.7; x.drawImage(mg, wf * 0.12 - H * 0.2, H * 0.22 - H * 0.2, H * 0.4, H * 0.4); x.globalAlpha = 1;
    x.fillStyle = bt(C.hlYellow, 0.97); x.beginPath(); x.arc(wf * 0.12, H * 0.22, H * 0.04, 0, TAU); x.fill();
    freeCanvas(mg);
    // warm glow behind the middle of the skyline so the centre of the frame is not a blank sky
    const cg = glowSprite(256, ...btr(C.hlOrange, 0.5), 0.9); x.globalAlpha = 0.34; x.drawImage(cg, wf / 2 - H * 0.75, base - H * 0.5, H * 1.5, H * 0.8); x.globalAlpha = 1; freeCanvas(cg);
    // skyline sits in pad-shifted coordinates so Flame Towers / Maiden Tower use the visible width
    const blocks = cityBlocks(wf, S, rand);
    x.save(); x.translate(pad, 0);
    const wv = W; // tower positions are fractions of the visible width
    x.fillStyle = vgrad(x, base - 60 * S, base, [0, bta(C.blue, 0.8, 0), 1, bta(C.blue, 0.8, 0.25)]); x.fillRect(-pad, base - 60 * S, wf, 60 * S); // horizon haze
    drawCity(x, wv, S, base, blocks.map((b) => [b[0] - pad, b[1], b[2], b[3]]), true);
    drawReflection(x, wv, S, base, wb, blocks.map((b) => [b[0] - pad, b[1], b[2], b[3]]), rand, -pad, wf);
    x.restore();
    bulbs = garlands(x, wf, H, S);   // bulb x in far-canvas coordinates
    // ---- near layer (static): hills, pines, snow, paths, brazier, torch poles
    near = mk(W, H); const n = g2(near), gy = H * 0.7;
    const layers = [[0.725, bt(C.mid, 0.6), bt(C.mid, 0.72), 0.022, 0.9], [0.755, bt(C.blue, 0.83), bt(C.blue, 0.93), 0.02, 2.6]];
    for (let li = 0; li < 2; li++) {
      const [yb, c1, c2, amp, ph] = layers[li];
      n.fillStyle = vgrad(n, H * (yb - amp), H, [0, c2, 1, c1]);
      n.beginPath(); n.moveTo(0, H);
      for (let px = 0; px <= W; px += 12) n.lineTo(px, H * yb - Math.sin(px / W * 5 + ph) * H * amp - Math.sin(px / W * 11 + ph * 2) * H * amp * 0.35);
      n.lineTo(W, H); n.closePath(); n.fill();
      const cnt = 16 + li * 6;
      for (let k = 0; k < cnt; k++) {
        const px = rand() * W, py = H * yb - Math.sin(px / W * 5 + ph) * H * amp - Math.sin(px / W * 11 + ph * 2) * H * amp * 0.35 + 8 * S;
        if (Math.abs(px - W * 0.5) < W * 0.2 && li === 1) continue;
        pine(n, px, py, (50 + rand() * 60) * S * (0.75 + li * 0.35), li === 0 ? bt(C.primary, 0.21) : bt(C.primary, 0.16), bta(C.mid, 0.93, 0.9));
      }
    }
    n.fillStyle = vgrad(n, H * 0.76, H, [0, bt(C.mid, 0.96), 0.5, bt(C.blue, 0.9), 1, bt(C.blue, 0.77)]); n.beginPath(); n.moveTo(0, H);
    for (let px = 0; px <= W; px += 12) n.lineTo(px, H * 0.79 + Math.sin(px / W * 3 + 0.5) * H * 0.012);
    n.lineTo(W, H); n.closePath(); n.fill();
    // trodden paths
    const q = [0, 0];
    n.fillStyle = bta(C.white, 0.95, 0.5);
    for (const p of paths) for (let i = 0; i <= 30; i++) { const u = i / 30; pt(p, u, q); const rx = (12 + 70 * u) * S; n.beginPath(); n.ellipse(q[0], q[1] + 4 * S, rx, rx * 0.26, 0, 0, TAU); n.fill(); }
    n.fillStyle = C.white;
    for (let i = 0; i < 160; i++) { n.globalAlpha = 0.3 + rand() * 0.7; n.fillRect(rand() * W, H * 0.8 + rand() * H * 0.2, 1.5 * S, 1.5 * S); }
    n.globalAlpha = 1;
    fx[0] = W * 0.5; fy[0] = H * 0.86; fsc[0] = 1;
    fx[1] = W * 0.06; fy[1] = H * 0.78; fsc[1] = 0.42;
    fx[2] = W * 0.94; fy[2] = H * 0.78; fsc[2] = 0.42;
    fx[3] = W * 0.26; fy[3] = H * 0.79; fsc[3] = 0.36;
    fx[4] = W * 0.74; fy[4] = H * 0.79; fsc[4] = 0.36;
    n.lineCap = 'round';
    for (let k = 1; k < NF; k++) {
      n.lineWidth = 11 * S; n.strokeStyle = bt(C.primary, 0.2); n.beginPath(); n.moveTo(fx[k], fy[k] + 150 * S); n.lineTo(fx[k], fy[k] - 8 * S); n.stroke();
      n.fillStyle = bt(C.primary, 0.12); n.beginPath(); n.moveTo(fx[k] - 20 * S, fy[k] - 28 * S); n.lineTo(fx[k] + 20 * S, fy[k] - 28 * S); n.lineTo(fx[k] + 11 * S, fy[k] + 6 * S); n.lineTo(fx[k] - 11 * S, fy[k] + 6 * S); n.closePath(); n.fill();
    }
    const bx = fx[0], by = fy[0];
    n.strokeStyle = bt(C.primary, 0.12); n.lineWidth = 12 * S;
    n.beginPath(); n.moveTo(bx - 60 * S, by + 110 * S); n.lineTo(bx - 14 * S, by + 4 * S); n.moveTo(bx + 60 * S, by + 110 * S); n.lineTo(bx + 14 * S, by + 4 * S); n.moveTo(bx, by + 118 * S); n.lineTo(bx, by + 4 * S); n.stroke();
    n.fillStyle = bt(C.primary, 0.15); n.beginPath(); n.moveTo(bx - 84 * S, by - 30 * S); n.lineTo(bx + 84 * S, by - 30 * S); n.quadraticCurveTo(bx + 70 * S, by + 24 * S, bx, by + 34 * S); n.quadraticCurveTo(bx - 70 * S, by + 24 * S, bx - 84 * S, by - 30 * S); n.fill();
    n.fillStyle = bt(C.hlYellow, 0.66); n.fillRect(bx - 84 * S, by - 33 * S, 168 * S, 5 * S);
    n.strokeStyle = bt(C.hlOrange, 0.23); n.lineWidth = 14 * S;
    n.beginPath(); n.moveTo(bx - 56 * S, by - 28 * S); n.lineTo(bx + 52 * S, by - 40 * S); n.moveTo(bx - 50 * S, by - 40 * S); n.lineTo(bx + 56 * S, by - 28 * S); n.stroke();
    // sprites
    sprF = [glowSprite(96, ...btr(C.hlYellow, 0.82), 0.9), glowSprite(96, ...btr(C.hlOrange, 0.55), 0.85), glowSprite(96, ...btr(C.hlOrange, 0.31), 0.7)];
    sprW = glowSprite(256, ...btr(C.hlOrange, 0.56), 0.9); sprE = glowSprite(24, ...btr(C.hlYellow, 0.8), 1); sprS = dotSprite(32);
    sprB = [C.blue, C.mid, C.white, C.hlYellow, C.blue, C.silver].map((c, i) => glowSprite(32, ...btr(c, i === 1 ? 0.7 : 0.82), 0.95));
    for (let i = 0; i < 30; i++) { twk[i * 3] = rand() * W; twk[i * 3 + 1] = rand() * H * 0.4; twk[i * 3 + 2] = rand() * 6.28; }
    built = true; void gy;
  }
  function free() {
    freeCanvas(far); freeCanvas(near); far = near = null;
    if (sprF) sprF.forEach(freeCanvas); if (sprB) sprB.forEach(freeCanvas);
    freeCanvas(sprW); freeCanvas(sprE); freeCanvas(sprS); sprF = sprW = sprE = sprS = sprB = null; built = false;
  }

  function emit(k, dt) {
    const rate = k === 0 ? 150 * (1 + bump * 0.5) : 38, nn = Math.round(rate * dt) + (rand() < (rate * dt) % 1 ? 1 : 0);
    for (let q = 0; q < nn; q++) {
      const i = L.spawn(); if (i < 0) return;
      const w = (k === 0 ? 70 : 18) * S;
      P.x[i] = fx[k] + (rand() - 0.5) * w; P.y[i] = fy[k] - 28 * S * fsc[k];
      P.vx[i] = (rand() - 0.5) * 30 * S; P.vy[i] = -(110 + rand() * 120) * S * (0.5 + fsc[k] * 0.5);
      P.life[i] = P.ttl[i] = 0.8 + rand() * 0.55; P.size[i] = (40 + rand() * 30) * S * fsc[k] ** 0.85; P.kind[i] = 0; P.a[i] = fx[k]; P.b[i] = rand() * 6.28;
    }
  }
  function spark(x, y, vy, size, ttl) {
    const i = L.spawn(); if (i < 0) return;
    P.x[i] = x; P.y[i] = y; P.vx[i] = (rand() - 0.3) * 50 * S; P.vy[i] = -vy * S;
    P.life[i] = P.ttl[i] = ttl; P.size[i] = size * S; P.kind[i] = 1; P.b[i] = rand() * 6.28;
  }
  function ember(dt) {
    acc += dt * 26;
    while (acc >= 1) {
      acc -= 1; const k = rand() < 0.7 ? 0 : 1 + ((rand() * 4) | 0);
      spark(fx[k] + (rand() - 0.5) * 60 * S * fsc[k], fy[k] - 40 * S * fsc[k], 60 + rand() * 140, 3 + rand() * 4, 2 + rand() * 2.4);
    }
  }
  function snowSpawn(top) {
    const i = L.spawn(); if (i < 0) return;
    P.x[i] = rand() * W; P.y[i] = top ? rand() * H : -10 * S; P.size[i] = (1.4 + rand() * 3.2) * S;
    P.vy[i] = (22 + P.size[i] / S * 12) * S; P.vx[i] = (rand() - 0.5) * 14 * S; P.life[i] = P.ttl[i] = 1e9; P.kind[i] = 2; P.b[i] = rand() * 6.28;
  }
  const prog = (k, t) => { const q = t / T + k / NW + (k >= NW ? 0.5 / NW : 0); return q - Math.floor(q); };

  return {
    name: 'torch', warm: 4,
    init(ctx, w, h) { build(w, h); L.clear(); for (let i = 0; i < 130; i++) snowSpawn(true); last.fill(0); },
    resize(w, h) { build(w, h); L.clear(); for (let i = 0; i < 130; i++) snowSpawn(true); },
    update(dt) {
      const t = shared.time.t;
      // arrivals: a walker wrapping to p ~ 0 means it just reached the brazier
      bump = 0;
      for (let k = 0; k < 2 * NW; k++) {
        const p = prog(k, t), tsa = p * T;
        if (p < last[k] - 0.5) for (let s = 0; s < 8; s++) spark(fx[0] + (rand() - 0.5) * 90 * S, fy[0] - 40 * S, 120 + rand() * 160, 3 + rand() * 4, 2 + rand() * 2);
        last[k] = p;
        if (tsa < 3) bump += (1 - Math.exp(-tsa * 8)) * Math.exp(-tsa * 1.6);
      }
      flick = 0.82 + 0.18 * wave(t * 9) + 0.07 * wave(t * 23 + 3);
      for (let k = 0; k < NF; k++) emit(k, dt);
      ember(dt);
      wacc += dt * 14;
      while (wacc >= 1) {   // sparks off the walkers' torches
        wacc -= 1; const k = (rand() * 2 * NW) | 0, p = prog(k, t);
        if (p < 0.05 || p > 0.93) continue;
        const pa = paths[k < NW ? 0 : 1], u = p, v = 1 - u, sc = 0.35 + 0.65 * u, h = 150 * ws * sc;
        spark((v * v * pa[0] + 2 * u * v * pa[2] + u * u * pa[4]) * W + pa[6] * 0.21 * h, (v * v * pa[1] + 2 * u * v * pa[3] + u * u * pa[5]) * H - 1.03 * h, 30 + rand() * 60, 2 + rand() * 2, 0.8 + rand() * 1.2);
      }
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
      const t = shared.time.t, sway = Math.sin(t * 0.105) * pad * 0.8, ox = Math.round(-pad + sway);   // whole pixels: a 1:1 copy, no per-frame resampling of the big far layer
      ctx.drawImage(far, 0, 0, far.width, H * 0.72, ox, 0, far.width, H * 0.72);
      ctx.fillStyle = C.white;
      for (let i = 0; i < 30; i++) { ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.6 + twk[i * 3 + 2])); ctx.fillRect(twk[i * 3], twk[i * 3 + 1], 2.2 * S, 2.2 * S); }
      ctx.globalAlpha = 1;
      ctx.drawImage(near, 0, H * 0.6, W, H * 0.4, 0, H * 0.6, W, H * 0.4);
      ctx.globalAlpha = 0.9;
      for (let i = L.s; i < L.e; i++) if (P.life[i] > 0 && P.kind[i] === 2) { const d = P.size[i] * 2; ctx.drawImage(sprS, P.x[i] - d / 2, P.y[i] - d / 2, d, d); }
      // walkers, far to near
      const wpos = [];
      for (let k = 0; k < 2 * NW; k++) {
        const p = prog(k, t), a = Math.min(1, p / 0.05, (1 - p) / 0.08);
        if (a <= 0) continue;
        const pa = paths[k < NW ? 0 : 1], u = p, v = 1 - u, sc = 0.35 + 0.65 * u, h = 150 * ws * sc;
        const px = (v * v * pa[0] + 2 * u * v * pa[2] + u * u * pa[4]) * W, py = (v * v * pa[1] + 2 * u * v * pa[3] + u * u * pa[5]) * H;
        drawWalker(ctx, px, py, h, pa[6], t * 6 + k * 1.7, a * 0.95, fo);
        wpos.push(fo[0], fo[1], sc, a, k);
      }
      // ridge procession: small bearers spread over the whole width (loop = T, seamless), fading at the edges
      for (let i = 0; i < NR; i++) {
        const q = (i / NR + t / T) % 1, a = Math.min(1, q / 0.06, (1 - q) / 0.06) * 0.8, sc = 0.3 + 0.06 * (i % 3), h = 150 * ws * sc;
        const px = q * W, py = H * 0.722 + (i % 3) * 0.006 * H;
        drawWalker(ctx, px, py, h, 1, t * 7 + i * 2.1, a, fo);
        wpos.push(fo[0], fo[1], sc, a, 20 + i);
      }
      ctx.globalAlpha = 1;
      const fl = flick * (1 + bump * 0.3);
      ctx.globalAlpha = Math.min(1, 0.42 * fl); ctx.drawImage(sprW, fx[0] - H * 0.7, fy[0] - H * 0.5, H * 1.4, H * 1.0);
      ctx.globalAlpha = Math.min(1, 0.3 * fl); ctx.drawImage(sprW, fx[0] - H * 0.6, fy[0] - 0.06 * H, H * 1.2, H * 0.26);
      for (let k = 1; k < NF; k++) { ctx.globalAlpha = 0.34 * flick; ctx.drawImage(sprW, fx[k] - H * 0.28, fy[k] - H * 0.26, H * 0.56, H * 0.52); }
      ctx.globalCompositeOperation = 'lighter';
      // Flame Towers LED glow, garland bulbs
      ctx.globalAlpha = 0.16 + 0.07 * Math.sin(t * 0.8);
      const tx = W * 0.77 + ox + pad, bw = H * 0.34;
      ctx.drawImage(sprB[0], tx - bw / 2, H * 0.62 - H * 0.28, bw, H * 0.3);
      for (let i = 0, n = bulbs.length; i < n; i += 3) {
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 1.3 + i * 0.9);
        const d = 26 * S; ctx.drawImage(sprB[bulbs[i + 2] | 0], bulbs[i] + ox - d / 2, bulbs[i + 1] - d / 2, d, d);
      }
      // brazier shimmer on the bay (centre) and slow sky lanterns across the full width
      for (let i = 0; i < 12; i++) {
        const y = H * (0.63 + 0.065 * ((i * 0.37) % 1)), sp = (i % 5 - 2) * 0.012 * H, wd = (60 + 40 * ((i * 0.61) % 1)) * S;
        ctx.globalAlpha = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9)); ctx.fillStyle = C.hlYellow;
        ctx.fillRect(W * 0.5 + sp * 5 - wd / 2 + Math.sin(t * 0.9 + i) * 8 * S, y, wd, 1.6 * S);
      }
      drawHero(ctx, t, W, H, S, flick, { w: sprW, f: sprF, b: sprB });
      for (let i = 0; i < NL; i++) {
        const q = (i * 0.37 + t / T) % 1, a = Math.min(1, q / 0.12, (1 - q) / 0.2) * 0.5;
        const lx = W * (i + 0.5) / NL + Math.sin(t * 0.5 + i * 2) * 14 * S, ly = H * (0.56 - 0.46 * q), d = (16 + 6 * (i % 3)) * S;
        ctx.globalAlpha = a; ctx.drawImage(sprF[1], lx - d, ly - d, d * 2, d * 2);
        ctx.globalAlpha = a * 1.2 > 1 ? 1 : a * 1.2; ctx.drawImage(sprF[0], lx - d * 0.4, ly - d * 0.5, d * 0.8, d);
      }
      // walker torch flames and warm pools
      for (let i = 0; i < wpos.length; i += 5) {
        const sc = wpos[i + 2], a = wpos[i + 3], fk = 0.85 + 0.25 * wave(t * 8 + wpos[i + 4] * 2.3), d = 46 * ws * sc * fk + 8 * ws;
        ctx.globalAlpha = a * 0.35; ctx.drawImage(sprW, wpos[i] - d * 2.6, wpos[i + 1] - d * 2.6, d * 5.2, d * 5.2);
        ctx.globalAlpha = a; ctx.drawImage(sprF[0], wpos[i] - d / 2, wpos[i + 1] - d * 0.7, d, d * 1.3);
        ctx.globalAlpha = a * 0.6; ctx.drawImage(sprF[1], wpos[i] - d * 0.8, wpos[i + 1] - d * 0.9, d * 1.6, d * 1.6);
      }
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

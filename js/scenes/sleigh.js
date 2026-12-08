// Scene 6: Santa's sleigh crossing a full moon above the clouds, with a sparkle trail.
// fix2 N2 (owner wish, DESIGN_REVIEW_v3_rc1): no reindeer. The sleigh is the plazaFull one (one sleigh everywhere): purple Santa with
// white/silver trim, BIQ white logo on the purple hull, pulled by the 8-drone V (plaza_parts.drawSleighGroup). Moon in palette.
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, glowSprite, wave } from './util.js';
import { C, bt, bta, btr } from './brand.js';
import { drawSleighGroup, bakeBiq, SLEIGH } from './plaza_parts.js';
const ASSET = (p) => new URL('../../assets/' + p, import.meta.url).href;

const CYCLE = 22, OFFSET = 4.8;

export default function create(shared) {
  const L = shared.pool.lease('sleigh', 300);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, sky = null, cl = null, sprs = null, built = false, glowW = null, acc = 0, biq = null, biqImg = null, gen = 0;
  let sx = -1e4, sy = 0, sa = 0, ku = 1, mX = 0, mY = 0;

  function clouds(w, h, yb, sc, c1, c2, n, seedPh) {
    const c = mk(w, h), x = g2(c);
    x.fillStyle = vgrad(x, yb - 90 * sc * S, yb + 120 * sc * S, [0, c1, 1, c2]);
    for (let i = 0; i < n; i++) {
      const bx = (i + rand() * 0.8) / n * w, br = (50 + rand() * 90) * sc * S;
      for (let k = 0; k < 7; k++) {
        const px = bx + (k - 3) * br * 0.55, py = yb - Math.sin(k / 6 * Math.PI) * br * 0.5 + rand() * br * 0.2, pr = br * (0.45 + 0.35 * Math.sin(k / 6 * Math.PI + 0.3));
        for (let o = -1; o <= 1; o++) { x.beginPath(); x.arc(px + o * w, py, pr, 0, TAU); x.fill(); }
      }
    }
    x.fillRect(0, yb + 70 * sc * S, w, h);
    return c;
  }
  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    mX = W * 0.62; mY = H * 0.36; const mr = H * 0.17;
    sky = mk(W, H); const x = g2(sky);
    x.fillStyle = vgrad(x, 0, H, [0, bt(C.primary, 0.09), 0.5, bt(C.primary, 0.21), 1, bt(C.mid, 0.41)]); x.fillRect(0, 0, W, H);
    paintStars(x, rand, W, H, H * 0.7, Math.round(220 * W * H / 2073600), S);
    const halo = glowSprite(512, ...btr(C.mid, 0.82), 0.9);
    x.globalAlpha = 0.9; x.drawImage(halo, mX - mr * 4, mY - mr * 4, mr * 8, mr * 8);
    x.globalAlpha = 0.6; x.drawImage(halo, mX - mr * 2, mY - mr * 2, mr * 4, mr * 4); x.globalAlpha = 1; freeCanvas(halo);
    const mg = x.createRadialGradient(mX - mr * 0.3, mY - mr * 0.3, mr * 0.1, mX, mY, mr);
    mg.addColorStop(0, C.white); mg.addColorStop(0.7, C.silver); mg.addColorStop(1, bt(C.mid, 0.88));
    x.fillStyle = mg; x.beginPath(); x.arc(mX, mY, mr, 0, TAU); x.fill();
    x.fillStyle = bta(C.mid, 0.55, 0.18);
    for (let i = 0; i < 9; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * mr * 0.8; x.beginPath(); x.arc(mX + Math.cos(a) * d, mY + Math.sin(a) * d, (8 + rand() * 24) * S, 0, TAU); x.fill(); }
    cl = [
      clouds(W * 2, H, H * 0.7, 0.8, bt(C.mid, 0.81), bt(C.mid, 0.47), 16, 0),
      clouds(W * 2, H, H * 0.82, 1.15, bt(C.mid, 0.6), bt(C.primary, 0.29), 12, 1),
      clouds(W * 2, H, H * 0.95, 1.6, bt(C.mid, 0.39), bt(C.primary, 0.18), 9, 2),
    ];
    const my = ++gen;
    biqImg = new Image(); biqImg.onload = () => { if (my !== gen) return; biq = bakeBiq(biqImg, SLEIGH.logoW * K() * 1.5); };
    biqImg.src = ASSET('plaza/biq_white.svg');
    glowW = glowSprite(128, ...btr(C.mid, 0.81), 0.9);
    sprs = [glowSprite(32, ...btr(C.blue, 0.86), 1), glowSprite(32, ...btr(C.mid, 0.7), 1), glowSprite(32, ...btr(C.white, 1.0), 1)];
    built = true;
  }
  function free() { freeCanvas(sky); if (cl) cl.forEach(freeCanvas); freeCanvas(glowW); freeCanvas(biq); if (sprs) sprs.forEach(freeCanvas); if (biqImg) biqImg.onload = null; sky = cl = glowW = sprs = biq = biqImg = null; built = false; }
  const K = () => 1.25 * H / 1080;     // sleigh group scale (plazaFull world units -> canvas px)
  function pose(t) {
    const u = ((t + OFFSET) % CYCLE) / CYCLE;
    sx = -560 * K() + u * (W + 760 * K());
    sy = H * 0.5 - Math.sin(u * Math.PI) * H * 0.2 + Math.sin(t * 1.1) * H * 0.008;
    sa = -Math.cos(u * Math.PI) * 0.06;   // slight pitch following the arc (nose up while climbing)
    ku = H / 1080;
  }

  return {
    name: 'sleigh', warm: 0,
    init(ctx, w, h) { build(w, h); L.clear(); pose(0); },
    resize(w, h) { build(w, h); L.clear(); },
    update(dt) {
      const t = shared.time.t; pose(t);
      acc += dt * 70;
      while (acc >= 1) {
        acc -= 1; const i = L.spawn(); if (i < 0) break;
        P.x[i] = sx - 150 * K() + (rand() - 0.5) * 40 * S; P.y[i] = sy + (rand() - 0.2) * 70 * S; P.vx[i] = -(30 + rand() * 70) * S; P.vy[i] = (10 + rand() * 40) * S;
        P.life[i] = P.ttl[i] = 1.2 + rand() * 1.4; P.size[i] = (6 + rand() * 12) * S; P.hue[i] = (rand() * 3) | 0; P.a[i] = rand() * 6.28;
      }
      for (let i = L.s; i < L.e; i++) { if (P.life[i] <= 0) continue; P.life[i] -= dt; P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.vy[i] += 22 * S * dt; }
    },
    draw(ctx) {
      if (!built) return;
      const t = shared.time.t;
      ctx.drawImage(sky, 0, 0);
      let o = (t * 5 * S) % (W * 2); ctx.drawImage(cl[0], -o, 0); ctx.drawImage(cl[0], W * 2 - o, 0);
      // sleigh + drone V (same drawing as plazaFull)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18; ctx.drawImage(glowW, sx - 220 * K(), sy - 120 * K(), 420 * K(), 260 * K()); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      drawSleighGroup(ctx, sx, sy, K(), sa, t, biq);
      ctx.restore();
      // sparkle trail
      ctx.globalCompositeOperation = 'lighter';
      for (let i = L.s; i < L.e; i++) {
        const life = P.life[i]; if (life <= 0) continue;
        const fr = life / P.ttl[i], d = P.size[i] * (0.5 + fr);
        ctx.globalAlpha = Math.min(1, fr * 1.6) * (0.55 + 0.45 * Math.sin(t * 14 + P.a[i]));
        ctx.drawImage(sprs[P.hue[i] | 0], P.x[i] - d / 2, P.y[i] - d / 2, d, d);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      o = (t * 12 * S) % (W * 2); ctx.drawImage(cl[1], -o, 0); ctx.drawImage(cl[1], W * 2 - o, 0);
      o = (t * 26 * S) % (W * 2); ctx.drawImage(cl[2], -o, 0); ctx.drawImage(cl[2], W * 2 - o, 0);
    },
    dispose() { free(); L.clear(); },
  };
}

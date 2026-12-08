// Special scene 9: celebration from 00:01 to 06:00 +04:00. "Yeni iliniz mübarək 2027" and the Azercell greeting.
import { TAU, FONT, mk, g2, freeCanvas, vgrad, glowSprite, smooth } from './util.js';
import { createFW, T_PEONY, T_WILLOW, T_CRACKLE, T_RING } from './fw.js';
import { C, bt, bta, btr } from './brand.js';

const COLS = [bt(C.mid, 0.6), C.hlYellow, C.blue, bt(C.primary, 0.42), C.white, C.silver];   // one highlight in six

export default function create(shared) {
  const L = shared.pool.lease('celebration', 300), LC = shared.pool.lease('celebrationConfetti', 160);
  const P = shared.pool, rand = shared.rand;
  let W = 0, H = 0, S = 1, bg = null, rays = null, glow = null, gradT = null, gradY = null, fw = null, built = false, ov = false, next = 1;
  let txtA = null, txtB = null, baked = false;
  let f1 = '', f2 = '', f3 = '', fOv = '', cyc = 0, acc = 0;
  let scrim = null, scrimW = 0;
  const types = [T_PEONY, T_WILLOW, T_RING, T_CRACKLE];
  const hues = [0, 4, 2, 1, 10, 6];

  function build(w, h) {
    free(); W = w; H = h; S = h / 1080;
    bg = mk(W, H); const x = g2(bg);
    x.fillStyle = vgrad(x, 0, H, [0, bt(C.primary, 0.14), 0.45, bt(C.primary, 0.27), 0.8, C.mid, 1, bt(C.mid, 0.74)]); x.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) {
      const bx = rand() * W, by = rand() * H, br = (20 + rand() * 70) * S, c = (rand() < 0.5 ? btr(C.white, 1) : btr(C.mid, 0.75)).join(',');
      const g = x.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, `rgba(${c},0.28)`); g.addColorStop(0.8, `rgba(${c},0.14)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    // light rays (a fan of soft wedges, rotated slowly at draw time)
    const D = Math.ceil(H * 1.1); rays = mk(D, D); const r = g2(rays);
    const rg = r.createRadialGradient(D / 2, D / 2, 0, D / 2, D / 2, D / 2); rg.addColorStop(0, bta(C.hlYellow, 0.94, 0.55)); rg.addColorStop(1, bta(C.hlYellow, 0.94, 0));
    r.fillStyle = rg; for (let k = 0; k < 14; k++) { const a0 = k / 14 * TAU, a1 = a0 + TAU / 28; r.beginPath(); r.moveTo(D / 2, D / 2); r.arc(D / 2, D / 2, D / 2, a0, a1); r.closePath(); r.fill(); }
    glow = glowSprite(256, ...btr(C.mid, 0.82), 0.9);
    f1 = '800 ' + Math.round(104 * S) + 'px ' + FONT; f2 = '900 ' + Math.round(420 * S) + 'px ' + FONT; f3 = '600 ' + Math.round(46 * S) + 'px ' + FONT; fOv = '800 ' + Math.round(70 * S) + 'px ' + FONT;
    const c = mk(4, 4), cx = g2(c);
    gradT = cx.createLinearGradient(0, -H * 0.06, 0, H * 0.06); gradT.addColorStop(0, C.white); gradT.addColorStop(1, bt(C.mid, 0.91));
    gradY = cx.createLinearGradient(0, -H * 0.22, 0, H * 0.22); gradY.addColorStop(0, C.white); gradY.addColorStop(0.55, bt(C.mid, 0.89)); gradY.addColorStop(1, bt(C.mid, 0.69));
    fw = createFW(L, S, rand);
    built = true;
  }
  function bake(cv, str, font, lw, c0, c1) {
    const x = g2(cv), w = cv.width, h = cv.height;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font; x.lineJoin = 'round';
    x.lineWidth = lw * S; x.strokeStyle = bta(C.primary, 0.16, 0.55); x.strokeText(str, w / 2, h / 2);
    const g = x.createLinearGradient(0, h * 0.2, 0, h * 0.8); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillText(str, w / 2, h / 2);
  }
  function free() { freeCanvas(txtA); freeCanvas(txtB); txtA = txtB = null; baked = false; freeCanvas(bg); freeCanvas(rays); freeCanvas(glow); if (fw) fw.dispose(); bg = rays = glow = gradT = gradY = fw = null; built = false; }

  return {
    name: 'celebration', warm: 4,
    init(ctx, w, h) { build(w, h); L.clear(); LC.clear(); },
    resize(w, h) { build(w, h); L.clear(); LC.clear(); },
    setOverlay(v) { ov = !!v; },
    update(dt) {
      acc += dt * 28;
      while (acc >= 1) {
        acc -= 1; const i = LC.spawn(); if (i < 0) break;
        P.x[i] = rand() * W; P.y[i] = -12 * S; P.vx[i] = (rand() - 0.5) * 60 * S; P.vy[i] = (70 + rand() * 120) * S; P.size[i] = (5 + rand() * 6) * S;
        P.hue[i] = (rand() * 6) | 0; P.a[i] = rand() * 6.28; P.b[i] = rand() * 6.28; P.life[i] = 1;
      }
      for (let i = LC.s; i < LC.e; i++) {
        if (P.life[i] <= 0) continue;
        P.x[i] += (P.vx[i] + Math.sin(P.b[i] + shared.time.t) * 30 * S) * dt; P.y[i] += P.vy[i] * dt; P.a[i] += dt * (1 + P.size[i] / S * 0.1);
        if (P.y[i] > H + 16 * S) P.life[i] = 0;
      }
      next -= dt;
      if (next <= 0) {
        const type = types[cyc % types.length], hue = hues[(cyc * 5 + (rand() * 3 | 0)) % hues.length]; cyc++;
        fw.launch(W * (0.1 + rand() * 0.8), type, hue, H * (ov ? 0.15 + rand() * 0.4 : 0.32 + rand() * 0.25), H * 0.99, 1);   // fix2 N7: y > 340 @1080
        next = 1.4 + rand() * 1.4;
      }
      fw.update(dt);
    },
    draw(ctx) {
      if (!built) return;
      const t = shared.time.t;
      ctx.drawImage(bg, 0, 0);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35;   // fix2 N7: rays .35 (was .5)
      ctx.translate(W / 2, H * 0.46); ctx.rotate(t * 0.04); ctx.drawImage(rays, -rays.width, -rays.height, rays.width * 2, rays.height * 2); ctx.restore(); // half-res source, soft anyway
      const g = H * 1.2; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + 0.1 * Math.sin(t * 1.2); ctx.drawImage(glow, W / 2 - g / 2, H * 0.46 - g / 2, g, g); ctx.restore();
      fw.draw(ctx, 0, 0.9);
      // confetti (pooled)
      ctx.save();
      for (let c = 0; c < COLS.length; c++) {
        ctx.fillStyle = COLS[c];
        for (let i = LC.s; i < LC.e; i++) {
          if (P.life[i] <= 0 || (P.hue[i] | 0) !== c) continue;
          const cs = Math.cos(P.a[i]), sn = Math.sin(P.a[i]), fl = Math.cos(t * 4 + P.b[i]);
          ctx.setTransform(cs, sn, -sn * fl, cs * fl, P.x[i], P.y[i]); ctx.fillRect(-P.size[i], -P.size[i] * 0.5, P.size[i] * 2, P.size[i]);
        }
      }
      ctx.restore();
      if (!shared.fontsReady()) return;
      if (!baked) {
        baked = true; txtA = mk(Math.round(H * 1.5), Math.round(H * 0.24)); txtB = mk(Math.round(H * 1.3), Math.round(H * 0.66));
        bake(txtA, 'Yeni iliniz mübarək', f1, 12, C.white, bt(C.mid, 0.91)); bake(txtB, '2027', f2, 22, C.white, bt(C.mid, 0.69));
      }
      // fix2 N7: a 40 % Purple scrim under the text block, so no ray, burst or confetti edge runs through a letter
      // re-review R1: feathered radial scrim over the full frame (no visible edge), not a rounded rectangle
      { if (!scrim || scrimW !== W) { scrimW = W; scrim = ctx.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, W * 0.42);
          scrim.addColorStop(0, 'rgba(92,36,131,.35)'); scrim.addColorStop(0.7, 'rgba(92,36,131,.15)'); scrim.addColorStop(1, 'rgba(92,36,131,0)'); }
        ctx.save(); ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const cx = W / 2, pop = 1 + 0.02 * Math.sin(t * 2);
      ctx.translate(cx, H * 0.26); ctx.scale(pop, pop); ctx.drawImage(txtA, -txtA.width / 2, -txtA.height / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.translate(cx, H * 0.53); ctx.scale(pop, pop); ctx.drawImage(txtB, -txtB.width / 2, -txtB.height / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = f3; ctx.fillStyle = bta(C.white, 1.0, 0.95); ctx.fillText('Azercell ailəsi sizi təbrik edir', cx, H * 0.83);
      ctx.restore();
    },
    drawOverlay(ctx, a, safeTop = 0) {
      if (!built || !shared.fontsReady()) return;
      fw.draw(ctx, 0, 0.6 * a);
      // fix2 N16: the line sits below the HUD pills (chip / greeting) over live video, never under them
      const ty = Math.max(H * 0.08, safeTop + H / 48 + H * 0.045);
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.font = fOv;
      ctx.lineWidth = 12 * S; ctx.strokeStyle = bta(C.primary, 0.14, 0.65); ctx.strokeText('Yeni iliniz mübarək 2027', W / 2, ty);
      ctx.fillStyle = C.white; ctx.fillText('Yeni iliniz mübarək 2027', W / 2, ty); ctx.restore();
    },
    dispose() { free(); L.clear(); LC.clear(); },
  };
}

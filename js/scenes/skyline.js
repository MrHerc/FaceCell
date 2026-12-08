// Baku skyline (Flame Towers, Maiden Tower, old city wall) over the bay. Used by fireworks and finalMinute.
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, glowSprite } from './util.js';
import { C, bt, bta, btr } from './brand.js';

export function createCity(W, H, S, rand, opt = {}) {
  const wy = Math.round(H * 0.72);
  const bg = mk(W, H), x = g2(bg);
  const SIL = bt(C.primary, 0.09), SIL2 = bt(C.primary, 0.13);

  // sky: deep violet to hot pink horizon (light, glowing, not black)
  const top = opt.top || bt(C.primary, 0.09);
  x.fillStyle = vgrad(x, 0, wy, [0, top, 0.38, bt(C.primary, 0.21), 0.72, bt(C.primary, 0.42), 1, bt(C.mid, 0.64)]);
  x.fillRect(0, 0, W, wy + 2);
  paintStars(x, rand, W, H, wy * 0.6, Math.round(110 * (W * H) / (1920 * 1080)), S);
  // horizon haze
  const hz = glowSprite(256, ...btr(C.mid, 0.69), 0.9);
  x.globalAlpha = 0.55; x.drawImage(hz, -W * 0.1, wy - H * 0.2, W * 1.2, H * 0.4); x.globalAlpha = 1;

  // water base
  const water = vgrad(x, wy, H, [0, bt(C.primary, 0.46), 0.15, bt(C.primary, 0.28), 0.6, bt(C.primary, 0.15), 1, bt(C.primary, 0.11)]);
  x.fillStyle = water; x.fillRect(0, wy, W, H - wy);

  // far hill on the right (Highland Park) and shore
  const hill = new Path2D();
  hill.moveTo(W * 0.5, wy + 2);
  hill.bezierCurveTo(W * 0.62, wy - H * 0.02, W * 0.7, wy - H * 0.13, W * 0.8, wy - H * 0.13);
  hill.bezierCurveTo(W * 0.9, wy - H * 0.13, W * 0.95, wy - H * 0.06, W + 2, wy - H * 0.05);
  hill.lineTo(W + 2, wy + 2); hill.closePath();
  const sil = mk(W, wy + 2), sx = g2(sil);
  sx.fillStyle = SIL2; sx.fill(hill);

  // city blocks
  sx.fillStyle = SIL;
  const bld = [];
  for (let px = 0; px < W; ) {
    const bw = (22 + rand() * 46) * S;
    const onHill = px > W * 0.62 && px < W * 0.95;
    const bh = (onHill ? 6 + rand() * 18 : 18 + rand() * 70) * S * (0.8 + 0.6 * Math.abs(Math.sin(px / W * 6)));
    const byTop = wy - bh;
    sx.fillRect(px, byTop, bw, bh + 2);
    if (rand() < 0.25) sx.fillRect(px + bw * 0.35, byTop - 14 * S, 3 * S, 14 * S);
    bld.push(px, byTop, bw, bh);
    px += bw + rand() * 6 * S;
  }
  // old city wall with crenellations (left) and the Maiden Tower
  const wallY = wy - 34 * S;
  sx.fillStyle = bt(C.primary, 0.12);
  sx.fillRect(W * 0.04, wallY, W * 0.30, 36 * S);
  for (let px = W * 0.04; px < W * 0.34; px += 14 * S) sx.fillRect(px, wallY - 7 * S, 8 * S, 8 * S);
  const mx = W * 0.2, mw = 0.058 * H, mh = 0.2 * H, my = wy - 6 * S;
  const maiden = new Path2D();
  maiden.moveTo(mx - mw * 0.5, my);
  maiden.lineTo(mx - mw * 0.42, my - mh * 0.78);
  maiden.lineTo(mx - mw * 0.3, my - mh * 0.78);
  maiden.lineTo(mx - mw * 0.3, my - mh * 0.92);
  maiden.lineTo(mx - mw * 0.36, my - mh * 0.95);
  maiden.lineTo(mx - mw * 0.1, my - mh * 1.02);
  maiden.lineTo(mx + mw * 0.1, my - mh * 1.02);
  maiden.lineTo(mx + mw * 0.36, my - mh * 0.95);
  maiden.lineTo(mx + mw * 0.3, my - mh * 0.92);
  maiden.lineTo(mx + mw * 0.3, my - mh * 0.78);
  maiden.lineTo(mx + mw * 0.42, my - mh * 0.78);
  maiden.lineTo(mx + mw * 0.5, my);
  maiden.closePath();
  sx.fillStyle = bt(C.primary, 0.1); sx.fill(maiden);
  // buttress on the right side of the tower
  sx.fillRect(mx + mw * 0.38, my - mh * 0.72, mw * 0.16, mh * 0.72);
  // small lit slits
  sx.fillStyle = bt(C.hlYellow, 0.86);
  for (let i = 0; i < 4; i++) sx.fillRect(mx - mw * 0.05 + (i & 1) * mw * 0.18 - mw * 0.1, my - mh * (0.2 + i * 0.16), 3 * S, 9 * S);

  // Flame Towers (3), on the hill
  const tw = 0.07 * H, tb = wy - H * 0.1, tx = W * 0.8;
  const spec = [[-0.95, 0.72], [0.0, 0.95], [0.95, 0.6]];
  const towers = [];
  const all = new Path2D();
  for (let i = 0; i < 3; i++) {
    const cx = tx + spec[i][0] * tw * 0.95, h = spec[i][1] * 0.42 * H, p = new Path2D();
    p.moveTo(cx - tw * 0.5, tb);
    p.bezierCurveTo(cx - tw * 0.58, tb - h * 0.45, cx - tw * 0.22, tb - h * 0.8, cx + tw * 0.2, tb - h);
    p.bezierCurveTo(cx + tw * 0.32, tb - h * 0.68, cx + tw * 0.58, tb - h * 0.38, cx + tw * 0.5, tb);
    p.closePath(); towers.push(p); all.addPath(p);
  }
  sx.fillStyle = bt(C.primary, 0.13);
  for (let i = 0; i < 3; i++) sx.fill(towers[i]);

  // lit windows
  for (let i = 0; i < bld.length; i += 4) {
    const bx = bld[i], by = bld[i + 1], bw = bld[i + 2], bh = bld[i + 3];
    for (let wx = bx + 4 * S; wx < bx + bw - 4 * S; wx += 7 * S) for (let wyy = by + 6 * S; wyy < by + bh - 4 * S; wyy += 9 * S) {
      if (rand() < 0.22) { sx.globalAlpha = 0.5 + rand() * 0.5; sx.fillStyle = rand() < 0.8 ? bt(C.hlYellow, 0.86) : bt(C.mid, 0.74); sx.fillRect(wx, wyy, 3 * S, 4 * S); }
    }
  }
  sx.globalAlpha = 1;
  x.drawImage(sil, 0, 0);

  // reflection of the skyline in the bay (flipped, faded)
  x.save();
  x.beginPath(); x.rect(0, wy, W, H - wy); x.clip();
  x.globalAlpha = 0.34; x.translate(0, wy * 2); x.scale(1, -1); x.drawImage(sil, 0, 0); x.restore();
  // ripples
  x.fillStyle = C.white;
  for (let i = 0; i < 70; i++) {
    const ry = wy + Math.pow(rand(), 1.6) * (H - wy), rw = (20 + rand() * 120) * S;
    x.globalAlpha = 0.04 + rand() * 0.08; x.fillRect(rand() * W, ry, rw, (1 + rand() * 1.5) * S);
  }
  x.globalAlpha = 1;
  // shoreline glow
  x.fillStyle = vgrad(x, wy - 2, wy + 8 * S, [0, bta(C.mid, 0.75, 0.55), 1, bta(C.mid, 0.75, 0)]); x.fillRect(0, wy - 2, W, 10 * S);
  freeCanvas(sil);

  // LED texture for the Flame Towers
  const led = mk(Math.ceil(tw * 3), Math.ceil(H * 0.8)), lx = g2(led);
  // tower composite: LED texture is drawn into a small canvas, cut with a pre-rendered tower mask (no per-frame clip on the big canvas)
  const bx0 = Math.floor(tx - tw * 2.2), by0 = Math.floor(tb - 0.42 * H), bw0 = Math.ceil(tw * 4.4), bh0 = Math.ceil(0.42 * H + 4);
  const comp = mk(bw0, bh0), cx2 = g2(comp), maskC = mk(bw0, bh0), mx2 = g2(maskC), outC = mk(bw0, bh0), ox2 = g2(outC);
  mx2.translate(-bx0, -by0); ox2.translate(-bx0, -by0);
  mx2.fillStyle = C.white; ox2.strokeStyle = bt(C.primary, 0.11); ox2.lineWidth = 2.5 * S;
  for (let i = 0; i < 3; i++) { mx2.fill(towers[i]); ox2.stroke(towers[i]); }
  const lg = lx.createLinearGradient(0, 0, 0, led.height);
  lg.addColorStop(0, bt(C.hlYellow, 0.94)); lg.addColorStop(0.15, bt(C.hlYellow, 0.73)); lg.addColorStop(0.35, bt(C.hlOrange, 0.49));
  lg.addColorStop(0.55, bt(C.primary, 0.43)); lg.addColorStop(0.75, bt(C.primary, 0.42)); lg.addColorStop(1, bt(C.hlYellow, 0.94));
  lx.fillStyle = lg; lx.fillRect(0, 0, led.width, led.height);
  // fix2 N12: only one tower (the right one) keeps the warm flame LED; the other two run a Mid Purple #7C6EB0 lit texture
  const ledM = mk(led.width, led.height), lmx = g2(ledM), lgm = lmx.createLinearGradient(0, 0, 0, ledM.height);
  lgm.addColorStop(0, bt(C.mid, 0.92)); lgm.addColorStop(0.2, C.mid); lgm.addColorStop(0.45, bt(C.primary, 0.43)); lgm.addColorStop(0.7, C.mid); lgm.addColorStop(1, bt(C.mid, 0.92));
  lmx.fillStyle = lgm; lmx.fillRect(0, 0, ledM.width, ledM.height);
  const halo = glowSprite(256, ...btr(C.hlOrange, 0.57), 0.9), haloB = glowSprite(256, ...btr(C.mid, 0.45), 0.9);
  const lightY = tb - 0.3 * H;

  return {
    waterY: wy, bg, towerX: tx, towerTop: tb - 0.42 * H * 0.92, maidenX: mx,
    drawBg(ctx) { ctx.drawImage(bg, 0, 0); },
    /** animated Flame Towers + reflection shimmer */
    drawLive(ctx, t) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.75 + 0.25 * Math.sin(t * 1.3);
      ctx.globalAlpha = 0.5 * pulse; ctx.drawImage(halo, tx - H * 0.38, lightY - H * 0.3, H * 0.76, H * 0.62);
      ctx.globalAlpha = 0.22 * (1.2 - pulse * 0.5); ctx.drawImage(haloB, tx - H * 0.5, lightY - H * 0.1, H * 1.0, H * 0.6);
      ctx.restore();
      cx2.globalCompositeOperation = 'source-over';
      const colw = bw0 / 3;
      for (let i = 0; i < 3; i++) { // one LED column per tower, each with its own phase (source-rect crop, no clip)
        const off = (t * 38 * S + i * H * 0.23) % led.height, sw = Math.min(led.width, colw);
        const L = i === 2 ? led : ledM;
        cx2.drawImage(L, 0, 0, sw, led.height, i * colw, off - led.height, colw, led.height);
        cx2.drawImage(L, 0, 0, sw, led.height, i * colw, off, colw, led.height);
      }
      cx2.globalCompositeOperation = 'destination-in'; cx2.drawImage(maskC, 0, 0);
      ctx.drawImage(comp, bx0, by0); ctx.drawImage(outC, bx0, by0);
      // reflection of the towers in water
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.16 * pulse;
      for (let i = 0; i < 6; i++) {
        const yy = wy + (i * 0.035 + 0.01) * H, sh = Math.sin(t * 2 + i * 1.7) * 6 * S;
        ctx.drawImage(halo, tx - tw * 1.3 + sh, yy, tw * 2.6, 14 * S);
      }
      ctx.restore();
    },
    dispose() { freeCanvas(comp); freeCanvas(maskC); freeCanvas(outC); freeCanvas(bg); freeCanvas(led); freeCanvas(ledM); freeCanvas(halo); freeCanvas(haloB); freeCanvas(hz); },
  };
}

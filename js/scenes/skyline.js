// Baku skyline (Flame Towers, Maiden Tower, old city wall) over the bay. Used by fireworks and finalMinute.
// v3.2 C: Flame Towers redrawn (three asymmetric flame blades, glass facade with mullions, slow LED flame flow, twinkling
// windows, bloom, water reflection with shimmer, light snow, distant skyline). Static art is baked once into `bg`/`rim`;
// per frame: ~6 comp draws + ~24 reflection strips + <= 70 snow dots + <= 130 window dots (see tools in HANDOVER_V32_FLAME.md).
import { TAU, mk, g2, freeCanvas, vgrad, paintStars, glowSprite, dotSprite } from './util.js';
import { C, bt, bta, btr } from './brand.js';
import { isCalm } from '../motion.js';

const STATIC_T = 7.3;                 // frozen scene time under reduced motion (a pleasant LED phase)

export function createCity(W, H, S, rand, opt = {}) {
  const wy = Math.round(H * 0.72);
  const bg = mk(W, H), x = g2(bg);
  const SIL = bt(C.primary, 0.09), SIL2 = bt(C.primary, 0.13);
  const big = S > 1.5;                // 4K: lighter LED resolution, fewer snow flakes / windows (graceful degradation)

  // sky: deep violet night to a luminous horizon (brand purple -> mid purple, a touch of electric blue low down)
  const top = opt.top || bt(C.primary, 0.07);
  x.fillStyle = vgrad(x, 0, wy, [0, top, 0.34, bt(C.primary, 0.17), 0.7, bt(C.primary, 0.38), 1, bt(C.mid, 0.62)]);
  x.fillRect(0, 0, W, wy + 2);
  paintStars(x, rand, W, H, wy * 0.6, Math.round(110 * (W * H) / (1920 * 1080)), S);
  // horizon haze + a cool blue breath on the left so the sky is not one flat violet
  const hz = glowSprite(256, ...btr(C.mid, 0.69), 0.9);
  x.globalAlpha = 0.55; x.drawImage(hz, -W * 0.1, wy - H * 0.2, W * 1.2, H * 0.4); x.globalAlpha = 1;
  const hzB = glowSprite(256, ...btr(C.blue, 0.5), 0.9);
  x.globalAlpha = 0.16; x.drawImage(hzB, W * 0.05, wy - H * 0.34, W * 0.6, H * 0.5); x.globalAlpha = 1;

  // water base
  const water = vgrad(x, wy, H, [0, bt(C.primary, 0.46), 0.15, bt(C.primary, 0.28), 0.6, bt(C.primary, 0.15), 1, bt(C.primary, 0.11)]);
  x.fillStyle = water; x.fillRect(0, wy, W, H - wy);

  const sil = mk(W, wy + 2), sx = g2(sil);

  // distant Baku skyline: pale, low contrast, behind everything (a few spires, mostly blocks)
  sx.fillStyle = bta(C.mid, 0.4, 0.3);
  for (let px = -10 * S; px < W; ) {
    const bw = (16 + rand() * 30) * S, bh = (28 + rand() * 62) * S * (0.7 + 0.5 * Math.abs(Math.sin(px / W * 9 + 1)));
    sx.fillRect(px, wy - bh, bw, bh + 2);
    px += bw + rand() * 4 * S;
  }
  for (const f of [0.1, 0.43, 0.56, 0.68]) {                       // spires / tall slim towers
    const sxp = W * f, sw = 14 * S, sh = (70 + rand() * 40) * S;
    sx.beginPath(); sx.moveTo(sxp - sw * 0.5, wy); sx.lineTo(sxp - sw * 0.5, wy - sh); sx.lineTo(sxp, wy - sh - 30 * S); sx.lineTo(sxp + sw * 0.5, wy - sh); sx.lineTo(sxp + sw * 0.5, wy); sx.fill();
  }

  // far hill on the right (Highland Park) and shore
  const hill = new Path2D();
  hill.moveTo(W * 0.5, wy + 2);
  hill.bezierCurveTo(W * 0.62, wy - H * 0.02, W * 0.7, wy - H * 0.13, W * 0.8, wy - H * 0.13);
  hill.bezierCurveTo(W * 0.9, wy - H * 0.13, W * 0.95, wy - H * 0.06, W + 2, wy - H * 0.05);
  hill.lineTo(W + 2, wy + 2); hill.closePath();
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
  sx.fillRect(mx + mw * 0.38, my - mh * 0.72, mw * 0.16, mh * 0.72);
  sx.fillStyle = bt(C.hlYellow, 0.86);
  for (let i = 0; i < 4; i++) sx.fillRect(mx - mw * 0.05 + (i & 1) * mw * 0.18 - mw * 0.1, my - mh * (0.2 + i * 0.16), 3 * S, 9 * S);

  // lit windows of the city blocks
  for (let i = 0; i < bld.length; i += 4) {
    const bx = bld[i], by = bld[i + 1], bw = bld[i + 2], bh = bld[i + 3];
    for (let wx = bx + 4 * S; wx < bx + bw - 4 * S; wx += 7 * S) for (let wyy = by + 6 * S; wyy < by + bh - 4 * S; wyy += 9 * S) {
      if (rand() < 0.22) { sx.globalAlpha = 0.5 + rand() * 0.5; sx.fillStyle = rand() < 0.8 ? bt(C.hlYellow, 0.86) : bt(C.mid, 0.74); sx.fillRect(wx, wyy, 3 * S, 4 * S); }
    }
  }
  sx.globalAlpha = 1;

  /* ------------------------------------------------------------------ Flame Towers geometry (authored at H = 1080, u = S) */
  const u = S, tx = W * 0.8, tb = wy - H * 0.1;
  // draw order back -> front: left, right, centre. m = +1 leans/curves like a flame facing right, -1 mirrored.
  // [centre x offset, half base, height, tip x offset (toward the cluster centre), mirror]
  const spec = [[-90, 47, 408, 30, 1], [90, 44, 352, 30, -1], [0, 53, 478, -6, 1]];
  const towers = spec.map(([ox, bw, h, tip, m]) => {
    const cx = tx + ox * u, p = new Path2D(), B = bw * u, Hh = h * u, T = tip * u;
    const X = (v) => cx + m * v;                                    // mirror about the tower axis
    p.moveTo(X(-B), tb);
    p.bezierCurveTo(X(-B * 1.1), tb - Hh * 0.42, X(T - B * 0.62), tb - Hh * 0.78, X(T), tb - Hh);          // outer, bulging edge
    p.bezierCurveTo(X(T + B * 0.08), tb - Hh * 0.66, X(B * 1.02), tb - Hh * 0.3, X(B), tb);               // inner, hollow edge
    p.closePath();
    return { p, cx, h: Hh, bw: B, m };
  });
  const order = [0, 1, 2];
  const centre = towers[2];

  // podium under the blades
  sx.fillStyle = bt(C.primary, 0.1);
  sx.beginPath(); sx.roundRect ? sx.roundRect(tx - 170 * u, tb - 6 * u, 340 * u, 26 * u, 6 * u) : sx.rect(tx - 170 * u, tb - 6 * u, 340 * u, 26 * u); sx.fill();

  // glass facade (static): vertical sky reflection, side shading for volume, a diagonal sheen
  const bx0 = Math.floor(tx - 215 * u), by0 = Math.floor(tb - 478 * u - 12 * u), bw0 = Math.ceil(430 * u), bh0 = Math.ceil(478 * u + 24 * u);
  sx.save();
  for (const k of order) {
    const t = towers[k], gx0 = t.cx - t.bw, gx1 = t.cx + t.bw, ytop = tb - t.h;
    sx.save(); sx.clip(t.p);
    const vg = sx.createLinearGradient(0, ytop, 0, tb);
    vg.addColorStop(0, bt(C.mid, 0.52 - 0.04 * k)); vg.addColorStop(0.45, bt(C.primary, 0.3)); vg.addColorStop(1, bt(C.primary, 0.12));
    sx.fillStyle = vg; sx.fillRect(gx0 - 4 * u, ytop - 2, gx1 - gx0 + 8 * u, tb - ytop + 4);
    const hg = sx.createLinearGradient(gx0, 0, gx1, 0);
    hg.addColorStop(0, 'rgba(8,2,20,0.50)'); hg.addColorStop(0.45, 'rgba(8,2,20,0.06)'); hg.addColorStop(0.8, 'rgba(255,255,255,0.10)'); hg.addColorStop(1, 'rgba(8,2,20,0.22)');
    sx.fillStyle = hg; sx.fillRect(gx0 - 4 * u, ytop - 2, gx1 - gx0 + 8 * u, tb - ytop + 4);
    sx.restore();
  }
  sx.restore();

  // window lights of the towers: pick glass cells that are really visible (not covered by a tower drawn later)
  const nW = big ? 80 : 130;
  const wX = new Float32Array(nW), wY = new Float32Array(nW), wP = new Float32Array(nW), wS = new Float32Array(nW), wK = new Uint8Array(nW);
  let nw = 0;
  for (let tries = 0; tries < 6000 && nw < nW; tries++) {
    const oi = (rand() * 3) | 0, t = towers[order[oi]];
    const px = t.cx + (rand() - 0.5) * 2 * t.bw, py = tb - 8 * u - rand() * t.h * 0.86;
    const gx = Math.round((px - tx) / (7 * u)) * 7 * u + tx, gy = Math.round((py - tb) / (11 * u)) * 11 * u + tb;   // snap to the facade grid
    if (!x.isPointInPath(t.p, gx, gy) || !x.isPointInPath(t.p, gx + 3 * u, gy + 5 * u)) continue;
    let hidden = false; for (let j = oi + 1; j < 3 && !hidden; j++) if (x.isPointInPath(towers[order[j]].p, gx, gy)) hidden = true;
    if (hidden) continue;
    wX[nw] = gx; wY[nw] = gy; wP[nw] = rand() * TAU; wS[nw] = 0.5 + rand() * 1.6; wK[nw] = rand() < 0.14 ? 1 : 0; nw++;
  }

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

  /* ------------------------------------------------------------------ live layers */
  // rim / mullion overlay (static, full resolution, painter's order so a front blade hides the lines of the one behind)
  const rim = mk(bw0, bh0), rx = g2(rim);
  rx.translate(-bx0, -by0);
  for (const k of order) {
    const t = towers[k], gx0 = t.cx - t.bw, gx1 = t.cx + t.bw;
    rx.save(); rx.globalCompositeOperation = 'destination-out'; rx.fill(t.p); rx.restore();
    rx.save(); rx.clip(t.p);
    for (let gxp = gx0, i = 0; gxp < gx1; gxp += 6.5 * u, i++) {                                   // vertical mullions
      rx.fillStyle = (i & 3) === 0 ? 'rgba(235,228,255,0.17)' : 'rgba(235,228,255,0.085)'; rx.fillRect(gxp, tb - t.h - 2, Math.max(1, 0.9 * u), t.h + 4);
    }
    rx.fillStyle = 'rgba(235,228,255,0.05)';
    for (let gy = tb - 11 * u; gy > tb - t.h; gy -= 22 * u) rx.fillRect(gx0, gy, gx1 - gx0, Math.max(1, 0.8 * u));   // floor lines
    rx.lineJoin = 'round'; rx.strokeStyle = 'rgba(170,150,230,0.30)'; rx.lineWidth = 5 * u; rx.stroke(t.p);   // inner edge glow
    rx.restore();
    rx.lineJoin = 'round'; rx.strokeStyle = bt(C.primary, 0.1); rx.lineWidth = 2.2 * u; rx.stroke(t.p);       // dark rim
  }
  // LED flame texture: a tileable vertical strip of soft flame tongues (blue / mid purple, a few warm tips)
  const cs = big ? 0.7 : 1, cw = Math.ceil(bw0 * cs), ch = Math.ceil(bh0 * cs);
  const comp = mk(cw, ch), cx2 = g2(comp), maskC = mk(cw, ch), mx2 = g2(maskC);
  mx2.setTransform(cs, 0, 0, cs, -bx0 * cs, -by0 * cs);
  mx2.fillStyle = 'rgba(255,255,255,0.80)'; mx2.fill(towers[0].p); mx2.fill(towers[1].p);
  mx2.fillStyle = '#ffffff'; mx2.fill(towers[2].p);
  const TW = cw + Math.ceil(44 * u * cs), TH = ch + Math.ceil(30 * u * cs);
  function flameTex(n, wMin, wMax, hMin, hMax, warm) {
    const c = mk(TW, TH), g = g2(c);
    const bgG = g.createLinearGradient(0, TH, 0, 0);
    bgG.addColorStop(0, bta(C.primary, 0.3, 0.9)); bgG.addColorStop(0.5, bta(C.mid, 0.38, 0.8)); bgG.addColorStop(1, bta(C.primary, 0.34, 0.9));
    g.fillStyle = bgG; g.fillRect(0, 0, TW, TH);
    for (let i = 0; i < n; i++) {
      const fx = rand() * TW, fy = rand() * TH, fw = (wMin + rand() * (wMax - wMin)) * u * cs, fh = (hMin + rand() * (hMax - hMin)) * u * cs;
      const lean = (rand() - 0.5) * fw * 1.6, isW = rand() < warm, blue = rand() < 0.62;
      for (let dy = -TH; dy <= TH; dy += TH) {                                               // wrap vertically so the strip tiles
        const y0 = fy + dy; if (y0 - fh > TH || y0 < 0) continue;
        const gr = g.createLinearGradient(0, y0, 0, y0 - fh);
        gr.addColorStop(0, bta(isW ? C.hlOrange : C.primary, isW ? 0.5 : 0.3, 0)); gr.addColorStop(0.25, isW ? bta(C.hlYellow, 0.7, 0.5) : bta(blue ? C.blue : C.mid, blue ? 0.38 : 0.46, 0.7));
        gr.addColorStop(0.75, isW ? bta(C.hlOrange, 0.6, 0.45) : bta(blue ? C.blue : C.mid, 0.5, 0.5)); gr.addColorStop(1, bta(blue ? C.blue : C.mid, 0.8, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(fx - fw * 0.5, y0);
        g.bezierCurveTo(fx - fw * 0.62, y0 - fh * 0.4, fx + lean * 0.4 - fw * 0.12, y0 - fh * 0.72, fx + lean, y0 - fh);
        g.bezierCurveTo(fx + lean * 0.5 + fw * 0.28, y0 - fh * 0.62, fx + fw * 0.64, y0 - fh * 0.3, fx + fw * 0.5, y0); g.closePath(); g.fill();
      }
    }
    return c;
  }
  const texA = flameTex(20, 36, 70, 150, 270, 0.1), texB = flameTex(26, 18, 36, 90, 190, 0.14);
  const halo = glowSprite(256, ...btr(C.primary, 0.5), 0.9), haloB = glowSprite(256, ...btr(C.blue, 0.5), 0.9), haloW = glowSprite(128, ...btr(C.hlOrange, 0.57), 0.9);
  const band = glowSprite(128, ...btr(C.hlOrange, 0.6), 0.9);

  // snow: analytic positions (no per-frame state), light and slow
  const nS = big ? 42 : 70, sX = new Float32Array(nS), sY = new Float32Array(nS), sV = new Float32Array(nS), sA = new Float32Array(nS), sD = new Float32Array(nS), sP = new Float32Array(nS), sR = new Float32Array(nS);
  for (let i = 0; i < nS; i++) { sX[i] = rand() * W; sY[i] = rand() * wy; sV[i] = (14 + rand() * 18) * S; sA[i] = (6 + rand() * 12) * S; sD[i] = 0.25 + rand() * 0.35; sP[i] = rand() * TAU; sR[i] = (1.6 + rand() * 2.4) * S; }
  const flake = dotSprite(16);

  const lightY = tb - 0.24 * H;
  const nStrips = 48, stripH = Math.ceil(bh0 / nStrips);
  const sm = (v) => v * v * (3 - 2 * v);

  return {
    waterY: wy, bg, towerX: tx, towerTop: tb - centre.h, maidenX: mx,
    drawBg(ctx) { ctx.drawImage(bg, 0, 0); },
    /** animated Flame Towers + water reflection + snow. t = scene seconds (frozen under reduced motion) */
    drawLive(ctx, tIn) {
      const calm = isCalm(), t = calm ? STATIC_T : tIn;
      const breath = 0.88 + 0.12 * Math.sin(t * 0.42);                                  // 0.07 Hz, slow
      // bloom behind the blades
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.42 * breath; ctx.drawImage(halo, tx - H * 0.42, lightY - H * 0.34, H * 0.84, H * 0.7);
      ctx.globalAlpha = 0.16 * breath; ctx.drawImage(haloB, tx - H * 0.3, lightY - H * 0.26, H * 0.6, H * 0.5);
      ctx.globalAlpha = 0.1 * breath; ctx.drawImage(haloW, tx - H * 0.2, tb - H * 0.12, H * 0.4, H * 0.2);
      ctx.restore();
      // LED flames: two scrolling strips (rise at different speeds, sway sideways), a slow warm wave, cut by the blade mask
      cx2.globalCompositeOperation = 'source-over'; cx2.globalAlpha = 1;
      const spA = 20 * u * cs, spB = 33 * u * cs;
      const oA = (t * spA) % TH, oB = (t * spB + TH * 0.37) % TH, swA = Math.sin(t * 0.3) * 18 * u * cs, swB = Math.sin(t * 0.43 + 1.7) * 14 * u * cs;
      const ax = -(TW - cw) * 0.5 + swA, bxs = -(TW - cw) * 0.5 + swB;
      cx2.drawImage(texA, ax, -oA, TW, TH); cx2.drawImage(texA, ax, TH - oA, TW, TH);              // content moves up; TH >= ch so two tiles cover
      cx2.globalCompositeOperation = 'lighter'; cx2.globalAlpha = 0.55;
      cx2.drawImage(texB, bxs, -oB, TW, TH); cx2.drawImage(texB, bxs, TH - oB, TW, TH);
      const wv = ((t % 18) / 18);                                                           // warm wave climbs once per 18 s
      cx2.globalAlpha = 0.22 * Math.sin(wv * Math.PI); cx2.drawImage(band, 0, ch * (1 - wv) - 38 * u * cs, cw, 76 * u * cs);
      cx2.globalAlpha = 1; cx2.globalCompositeOperation = 'destination-in'; cx2.drawImage(maskC, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.74 * breath; ctx.drawImage(comp, bx0, by0, bw0, bh0);
      ctx.restore();
      // window lights twinkle (<= 0.4 Hz); static half-bright under reduced motion
      for (let i = 0; i < nw; i++) {
        const a = calm ? 0.55 : 0.2 + 0.8 * sm(0.5 + 0.5 * Math.sin(t * wS[i] * 0.8 + wP[i]));
        ctx.globalAlpha = a * 0.9; ctx.fillStyle = wK[i] ? bt(C.hlYellow, 0.86) : bt(C.mid, 0.9);
        ctx.fillRect(wX[i], wY[i], 3 * u, 4.5 * u);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(rim, bx0, by0);                                                         // mullions + rim over the LED
      // reflection of the blades in the bay: horizontal strips with a slow shimmer, fading with depth
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const sh = stripH * cs;
      ctx.transform(1, 0, 0, -1, 0, 2 * wy);                                                // mirror about the waterline
      for (let i = 0; i < nStrips; i++) {
        const sy = i * sh; if (sy >= ch) break;
        const d = (nStrips - 1 - i) / nStrips;                                              // 0 at the blade base, 1 at the tip
        const a = 0.34 * Math.pow(1 - d, 1.4) * breath; if (a < 0.01) continue;
        ctx.globalAlpha = calm ? a * 0.8 : a * (0.8 + 0.2 * Math.sin(t * 0.9 + i * 1.3));
        const off = calm ? 0 : Math.sin(t * 0.6 + i * 0.8) * 2.6 * u * (0.4 + d * 1.4);
        ctx.drawImage(comp, 0, sy, cw, Math.min(sh, ch - sy), bx0 + off, by0 + i * stripH, bw0, stripH);
      }
      ctx.restore();
      // light snow (none in reduced motion), kept thin so it never muddies the countdown
      if (!calm) {
        ctx.save(); ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < nS; i++) {
          const yy = (sY[i] + t * sV[i]) % (wy + 20 * S), xx = ((sX[i] + Math.sin(t * sD[i] + sP[i]) * sA[i] + t * 4 * S) % W + W) % W, r = sR[i];
          ctx.globalAlpha = 0.28 + 0.3 * (r / (4 * S)); ctx.drawImage(flake, xx, yy, r, r);
        }
        ctx.restore();
      }
    },
    dispose() { freeCanvas(comp); freeCanvas(maskC); freeCanvas(rim); freeCanvas(bg); freeCanvas(texA); freeCanvas(texB); freeCanvas(halo); freeCanvas(haloB); freeCanvas(haloW); freeCanvas(band); freeCanvas(flake); freeCanvas(hz); freeCanvas(hzB); },
  };
}

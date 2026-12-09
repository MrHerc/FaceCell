// Side-stage vignette "Yolka lights": three elves dress a yolka. One climbs the ladder with the star, one steadies it,
// one pulls the switch; the garland bulbs then light up one after another. 30 s loop, pure canvas (no assets), flat brand palette.
import { TAU, C, clamp, lerp, seg, ease, bump, rnd, mkView, enter, makeLayer, snow, drifts, rr, disc, poly, star, limb, elf } from '../../assets/aon/extra_kit/kit.js';

const P = 30;
const TIERS = [[188, 306, 60], [246, 376, 84], [312, 446, 104]];            // apex y, base y, half width
const hwAt = (y) => { let w = 0; for (const [a, b, h] of TIERS) if (y >= a && y <= b) w = Math.max(w, (h * (y - a)) / (b - a)); return w; };
const STAR = { x: 240, y: 181 };

// garland: 9 anchors zig-zag down the tree, each pair joined by a sagging curve; every 4th sample carries a bulb
const GARLAND = (() => {
  const A = []; for (let k = 0; k < 9; k++) { const y = 212 + k * 25.5; A.push([240 + (k % 2 ? 1 : -1) * hwAt(y) * 0.9, y]); }
  const pts = [], bulbs = [];
  for (let k = 0; k < 8; k++) {
    const [x0, y0] = A[k], [x1, y1] = A[k + 1], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + 17;
    for (let i = 0; i < 8; i++) {
      const u = i / 8, x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * cx + u * u * x1, y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * cy + u * u * y1;
      pts.push([x, y]); if (i % 3 === 1) bulbs.push([x, y + 3]);
    }
  }
  pts.push(A[8]);
  return { pts, bulbs };
})();
const BULB_COL = [C.yellow, C.white, C.orange, C.haze];
const BAUBLES = [[196, 292, C.orange], [284, 280, C.yellow], [168, 366, C.white], [312, 358, C.orange], [222, 420, C.yellow], [262, 428, C.white], [150, 436, C.mid], [336, 438, C.mid]];
const rs = rnd(11), STARS = Array.from({ length: 46 }, () => ({ u: rs(), w: rs() * 0.8, r: 0.8 + rs() * 1.2, p: rs() * TAU }));
const HOUSES = [[24, 28, 20], [62, 36, 24], [104, 26, 18], [352, 30, 22], [392, 38, 26], [436, 26, 20], [-34, 30, 20], [-80, 34, 24], [478, 28, 20], [520, 36, 24]];

const layer = makeLayer();
const bgPaint = (q, v) => {
  q.fillStyle = C.deep; q.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, v.y1 - v.y0 + 4);
  q.fillStyle = C.soft; q.globalAlpha = 0.55;
  for (const s of STARS) disc(q, v.x0 + s.u * (v.x1 - v.x0), v.y0 + s.w * (420 - v.y0), s.r, C.white);
  q.globalAlpha = 1;
  // hills + village silhouettes
  q.fillStyle = C.primary; q.beginPath(); q.moveTo(v.x0 - 2, v.y1 + 2); q.lineTo(v.x0 - 2, 410);
  for (let x = v.x0 - 2; x <= v.x1 + 2; x += 10) q.lineTo(x, 410 + Math.sin(x * 0.021) * 14 + Math.sin(x * 0.007 + 1) * 12);
  q.lineTo(v.x1 + 2, v.y1 + 2); q.closePath(); q.fill();
  for (const [hx, hw, hh] of HOUSES) {
    const by = 424 + Math.sin(hx * 0.021) * 6, top = by - hh;
    q.fillStyle = C.night; q.fillRect(hx, top, hw, hh); poly(q, [hx - 3, top, hx + hw + 3, top, hx + hw / 2, top - hw * 0.45], C.night);
    poly(q, [hx - 3, top, hx + hw + 3, top, hx + hw / 2, top - hw * 0.45], C.night); q.fillStyle = C.white; q.globalAlpha = 0.85; poly(q, [hx - 3, top, hx + hw + 3, top, hx + hw * 0.84, top - hw * 0.31, hx + hw * 0.16, top - hw * 0.31], C.silver); q.globalAlpha = 1;
    q.fillStyle = C.yellow; q.fillRect(hx + hw * 0.22, top + hh * 0.3, hw * 0.22, hh * 0.28); q.fillRect(hx + hw * 0.58, top + hh * 0.3, hw * 0.22, hh * 0.28);
  }
  // snow ground
  q.fillStyle = C.silver; q.fillRect(v.x0 - 2, 440, v.x1 - v.x0 + 4, v.y1 - 436);
  q.fillStyle = C.white; q.fillRect(v.x0 - 2, 440, v.x1 - v.x0 + 4, 3);
  drifts(q, v, 520, C.silver, C.haze);
  q.fillStyle = C.haze; q.globalAlpha = 0.7; q.beginPath(); q.ellipse(240, 462, 128, 15, 0, 0, TAU); q.fill(); q.globalAlpha = 1;
  // tree
  rr(q, 227, 436, 26, 30, 3); q.fillStyle = C.night; q.fill();
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const [a, b, h] = TIERS[i];
    q.beginPath(); q.moveTo(240, a); q.lineTo(240 - h, b); q.quadraticCurveTo(240 - h * 0.5, b + 11, 240, b - 2); q.quadraticCurveTo(240 + h * 0.5, b + 11, 240 + h, b); q.closePath(); q.fillStyle = C.blueDk; q.fill();
    q.beginPath(); q.moveTo(240, a); q.lineTo(240 - h, b); q.quadraticCurveTo(240 - h * 0.5, b + 11, 240, b - 2); q.closePath(); q.fillStyle = C.blue; q.fill();
    // snow tips
    q.fillStyle = C.white; q.beginPath(); q.moveTo(240 - h * 0.25, a + (b - a) * 0.25); q.lineTo(240, a); q.lineTo(240 + h * 0.25, a + (b - a) * 0.25); q.quadraticCurveTo(240 + h * 0.1, a + (b - a) * 0.2, 240, a + (b - a) * 0.28); q.quadraticCurveTo(240 - h * 0.12, a + (b - a) * 0.2, 240 - h * 0.25, a + (b - a) * 0.25); q.fill();
  }
  // garland string
  q.strokeStyle = C.ink; q.lineWidth = 1.8; q.lineJoin = 'round'; q.beginPath(); GARLAND.pts.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.stroke();
  // ladder (back rails)
  limb(q, 190, 262, 172, 486, 4, C.primary); limb(q, 222, 262, 240, 486, 4, C.primary);
  for (let i = 0; i < 8; i++) { const y = 290 + i * 28, l = 190 - (y - 262) * 0.08, r = 222 + (y - 262) * 0.08; limb(q, l, y, r, y, 3.2, C.mid); }
  rr(q, 184, 258, 44, 6, 2); q.fillStyle = C.yellow; q.fill();
  // switch box
  rr(q, 386, 446, 26, 36, 4); q.fillStyle = C.primary; q.fill(); rr(q, 391, 452, 16, 9, 2); q.fillStyle = C.night; q.fill();
  disc(q, 399, 472, 3, C.yellow);
};

let T0 = 0;
export default {
  id: 'extra_a', title: 'Yolka lights', aspect: 0.8,
  start() { T0 = 0; },
  draw(g, t, dt, rect, env) {
    const calm = env.reducedMotion, tt = calm ? 21 : t % P, v = mkView(rect);
    layer(g, rect, env.dpr, bgPaint);
    g.save(); enter(g, v);
    // twinkling stars (slow, < 0.4 Hz)
    g.fillStyle = C.white;
    for (let i = 0; i < 12; i++) { const s = STARS[i]; g.globalAlpha = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(tt * 0.9 + s.p)); disc(g, v.x0 + s.u * (v.x1 - v.x0), v.y0 + ((s.w + 0.1) % 0.8) * (400 - v.y0), s.r + 0.5, C.white); }
    g.globalAlpha = 1;

    // ---- timeline ----
    const walk1 = ease.io(seg(tt, 0.3, 2.4)), climb = seg(tt, 2.6, 5.4), antic = bump(tt, 5.4, 6.0, 6.5, 6.9), hop = seg(tt, 6.9, 7.5), place = ease.back(seg(tt, 7.3, 8.1));
    const pull = bump(tt, 8.3, 8.7, 8.9, 9.3), lightT0 = 9.6, off0 = 26.2, cheerOn = seg(tt, 10, 10.6) * (1 - seg(tt, 24.5, 25.5));
    const N = GARLAND.bulbs.length;
    const starOn = tt >= 8.0 && tt < 28.3, starK = tt > 27.6 ? 1 - seg(tt, 27.6, 28.4) : 1;

    // cable + power pulse
    g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(386, 478); g.quadraticCurveTo(340, 500, 270, 466); g.stroke();
    if (tt > 8.8 && tt < 9.7) { const u = ease.io(seg(tt, 8.8, 9.6)), x = (1 - u) * (1 - u) * 386 + 2 * u * (1 - u) * 340 + u * u * 270, y = (1 - u) * (1 - u) * 478 + 2 * u * (1 - u) * 500 + u * u * 466; disc(g, x, y, 3.4, C.yellow); }

    // baubles swing slowly (secondary motion)
    BAUBLES.forEach(([x, y, col], i) => {
      const a = Math.sin(tt * 1.3 + i * 1.7) * 0.07, sx = x, sy = y - 12;
      g.save(); g.translate(sx, sy); g.rotate(a); limb(g, 0, 0, 0, 10, 1.2, C.ink); disc(g, 0, 17, 7, col); disc(g, -2.2, 14.5, 1.8, C.white); rr(g, -2.5, 9, 5, 3, 1); g.fillStyle = C.yellow; g.fill(); g.restore();
    });

    // bulbs
    GARLAND.bulbs.forEach(([x, y], i) => {
      const onK = ease.back(seg(tt, lightT0 + i * 0.11, lightT0 + i * 0.11 + 0.3)) * (1 - seg(tt, off0 + (N - 1 - i) * 0.07, off0 + (N - 1 - i) * 0.07 + 0.2));
      const col = BULB_COL[i % 4];
      if (onK > 0.02) {
        const wave = calm ? 1 : 0.8 + 0.2 * Math.sin(tt * TAU * 0.4 - i * 0.5);
        g.globalAlpha = 0.28 * clamp(onK, 0, 1) * wave; disc(g, x, y, 9.5 * onK, col); g.globalAlpha = 1;
        disc(g, x, y, 3.6 * (0.55 + 0.45 * onK), col); disc(g, x - 1, y - 1, 1.1, C.white);
      } else disc(g, x, y, 3, '#33708A');
    });

    // star: carried, tossed to the peg, then shining
    const hand = (e) => ({ x: e.x + 4, y: e.y - 38 * 1.15 - 22 * 1.15 });
    const e1x = lerp(-34, 206, walk1), e1y = lerp(486, 262, ease.io(climb));
    const carry = { x: e1x + 8, y: e1y - 108 };
    if (!starOn) { /* not yet placed: drawn with the elf below */ }
    if (starOn && tt >= 8.0) {
      const k = place, sx = lerp(carry.x, STAR.x, k), sy = lerp(carry.y, STAR.y, k) - Math.sin(Math.min(1, seg(tt, 7.3, 8.1)) * Math.PI) * 14, R = lerp(13, 17, k) * (starK);
      const shine = seg(tt, 8.1, 9.0) * starK;
      if (shine > 0) { g.save(); g.translate(STAR.x, STAR.y); g.rotate(calm ? 0 : tt * 0.12); g.fillStyle = C.yellow; g.globalAlpha = 0.9 * shine; for (let r = 0; r < 8; r++) { g.rotate(TAU / 8); poly(g, [-3, -R - 4, 3, -R - 4, 0, -R - 17 * shine], C.yellow); } g.restore(); g.globalAlpha = 1; }
      star(g, sx, sy, R, R * 0.46, 5, 0, C.yellow); star(g, sx, sy, R * 0.55, R * 0.25, 5, 0, C.white);
      // burst of little sparks when it lands
      if (tt > 8.0 && tt < 9.3) { const b = seg(tt, 8.0, 9.3); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, d = 10 + ease.out(b) * 30; g.globalAlpha = 1 - b; star(g, STAR.x + Math.cos(a) * d, STAR.y + Math.sin(a) * d, 3.2, 1.4, 4, a, i % 2 ? C.white : C.orange); } g.globalAlpha = 1; }
    }

    // ---- figures ----
    const cheer = (j, base) => { const ph = ((tt - 10.2 - j * 0.28) * TAU) / 1.05, h = cheerOn * Math.max(0, Math.sin(ph)); return { up: h * 14, sq: 1 + cheerOn * (Math.max(0, -Math.sin(ph)) * 0.07 - h * 0.02) }; };
    // elf 2 steadies the ladder
    const w2 = ease.io(seg(tt, 0.2, 2.2)), c2 = cheer(1);
    elf(g, lerp(-30, 152, w2), 492 - c2.up, { dir: 1, walk: w2 < 1 && w2 > 0 ? tt * 9 : 0, aL: w2 < 1 ? undefined : (cheerOn > 0.2 ? 2.9 : 1.75), aR: w2 < 1 ? undefined : (cheerOn > 0.2 ? 2.7 : 1.7), sq: w2 < 1 ? 1 : c2.sq, look: 1, tunic: C.white, trim: C.blue, hat: C.orange, pom: C.white, mouth: cheerOn > 0.2 ? 'big' : 'smile' });
    // ladder front rails + elf 1
    limb(g, 190, 262, 172, 486, 0.01, C.primary);
    const cl = seg(tt, 2.6, 5.4), climbing = tt >= 2.6 && tt < 5.4, c1 = cheer(0);
    const sq1 = 1 - antic * 0.1 + (tt > 6.9 && tt < 7.5 ? Math.sin(hop * Math.PI) * 0.1 : 0);
    let a1L, a1R, w1 = 0;
    if (tt < 2.6) { w1 = tt * 9; a1L = undefined; a1R = 2.7; }
    else if (climbing) { w1 = cl * 26; a1L = 2.6 + Math.sin(w1) * 0.35; a1R = 2.9; }
    else if (tt < 8.1) { a1L = 0.4; a1R = 2.6 + hop * 0.5; }
    else { a1L = cheerOn > 0.2 ? 2.4 + Math.sin(tt * 5) * 0.4 : 0.5; a1R = 2.8; }
    elf(g, e1x, e1y - (tt > 10 ? c1.up * 0.35 : 0) - (tt > 6.9 && tt < 7.5 ? Math.sin(hop * Math.PI) * 9 : 0), { s: 1.15, dir: 1, walk: w1, aL: a1L, aR: a1R, sq: sq1, look: 1, tunic: C.mid, trim: C.white, hat: C.blueDk, pom: C.yellow, mouth: tt > 8.3 ? 'big' : (antic > 0.3 ? 'o' : 'smile') });
    if (tt < 8.0) { star(g, carry.x, carry.y, 13, 6, 5, 0, C.yellow); star(g, carry.x, carry.y, 7, 3, 5, 0, C.white); }
    // elf 3 pulls the switch
    const w3 = ease.io(seg(tt, 0.4, 2.6)), turn = ease.io(seg(tt, 2.6, 3.0)), c3 = cheer(2);
    const leverA = -0.6 + 1.7 * ease.out(seg(tt, 8.6, 8.9)) * (1 - seg(tt, 20, 20.1));
    g.save(); g.translate(399, 456); g.rotate(leverA); limb(g, 0, 0, 0, -17, 3, C.yellow); disc(g, 0, -18, 4, C.orange); g.restore(); disc(g, 399, 456, 3.5, C.night);
    elf(g, lerp(520, 372, w3), 494 - c3.up, { dir: lerp(-1, 1, turn), walk: w3 < 1 ? tt * 9 : 0, aL: w3 < 1 ? undefined : (cheerOn > 0.2 ? 2.9 : 0.2), aR: w3 < 1 ? undefined : (cheerOn > 0.2 ? 2.8 : lerp(1.2, 1.5, pull) + (tt > 7.8 ? 0.2 : 0)), tilt: -0.14 * bump(tt, 7.8, 8.3, 8.4, 8.6) + 0.1 * pull, sq: c3.sq * (1 - 0.06 * bump(tt, 7.9, 8.3, 8.4, 8.6)), look: 1, tunic: C.blueDk, trim: C.white, hat: C.primary, pom: C.orange, mouth: tt > 8.8 ? 'big' : 'smile' });
    g.restore();

    snow(g, v, tt, calm);
    // veil hides the loop seam
    const veil = calm ? 0 : Math.max(seg(tt, P - 1.0, P - 0.2), 1 - seg(tt, 0.1, 0.7));
    if (veil > 0.001) { g.globalAlpha = veil; g.fillStyle = C.deep; g.fillRect(0, 0, rect.w, rect.h); g.globalAlpha = 1; }
  },
  stop() {},
};

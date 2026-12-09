// Side-stage vignette "Frozen pond": a snowman and a penguin skate under the aurora. Solo pirouette, pair spin, belly slide. 30 s loop (seamless), pure canvas.
import { TAU, C, clamp, lerp, seg, ease, bump, rnd, mkView, enter, makeLayer, snow, drifts, rr, disc, poly, star, limb } from '../../assets/aon/extra_kit/kit.js';

const P = 30, OM = TAU / 15, CY = 458;
const rs = rnd(21), STARS = Array.from({ length: 50 }, () => ({ u: rs(), w: rs(), r: 0.8 + rs() * 1.1, p: rs() * TAU }));
const layer = makeLayer();

function bgPaint(q, v) {
  q.fillStyle = C.deep; q.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, v.y1 - v.y0 + 4);
  for (const s of STARS) { q.globalAlpha = 0.6; disc(q, v.x0 + s.u * (v.x1 - v.x0), v.y0 + s.w * (350 - v.y0), s.r, C.white); }
  q.globalAlpha = 1;
  disc(q, 96, 214, 15, C.yellow); disc(q, 103, 210, 13, C.deep);                             // crescent moon (accent)
  // mountains
  const ridge = (base, amp, k, col, cap) => {
    q.fillStyle = col; q.beginPath(); q.moveTo(v.x0 - 2, v.y1 + 2); q.lineTo(v.x0 - 2, base);
    for (let x = v.x0 - 2; x <= v.x1 + 2; x += 6) q.lineTo(x, base - Math.abs(Math.sin(x * k)) * amp - Math.sin(x * k * 2.7) * amp * 0.2);
    q.lineTo(v.x1 + 2, v.y1 + 2); q.closePath(); q.fill();
  };
  ridge(392, 62, 0.011, C.mid, 1); ridge(396, 40, 0.017, C.primary, 0);
  // pines
  const pine = (x, y, h, col) => { for (let i = 0; i < 3; i++) poly(q, [x, y - h + i * h * 0.26, x - h * 0.26 + i * 0, y - h * 0.46 + i * h * 0.3, x + h * 0.26, y - h * 0.46 + i * h * 0.3], col); q.fillStyle = C.night; q.fillRect(x - 2, y - h * 0.1, 4, h * 0.1); };
  [[22, 412, 54], [52, 418, 42], [84, 412, 60], [396, 414, 58], [432, 418, 44], [466, 412, 56], [-30, 414, 52], [510, 414, 50], [-70, 416, 44], [548, 416, 46]].forEach(([x, y, h]) => pine(x, y, h, C.night));
  // snow bank, pond
  q.fillStyle = C.silver; q.fillRect(v.x0 - 2, 396, v.x1 - v.x0 + 4, v.y1 - 392);
  q.fillStyle = C.white; q.fillRect(v.x0 - 2, 396, v.x1 - v.x0 + 4, 3);
  drifts(q, v, 524, C.silver, C.haze);
  q.fillStyle = C.white; q.beginPath(); q.ellipse(240, CY + 3, 222, 68, 0, 0, TAU); q.fill();
  q.fillStyle = C.haze; q.beginPath(); q.ellipse(240, CY + 6, 212, 60, 0, 0, TAU); q.fill();
  q.fillStyle = C.ice; q.beginPath(); q.ellipse(240, CY, 208, 58, 0, 0, TAU); q.fill();
  q.strokeStyle = C.white; q.lineWidth = 2.5; q.lineCap = 'round';
  [[120, 438, 60], [330, 480, 70], [180, 490, 40], [300, 430, 36]].forEach(([x, y, w]) => { q.beginPath(); q.moveTo(x, y); q.lineTo(x + w, y - 3); q.stroke(); });
  // lamp posts with warm lights
  [[34, 440], [446, 440]].forEach(([x, y]) => { limb(q, x, y + 40, x, y, 4, C.primary); rr(q, x - 7, y - 14, 14, 16, 3); q.fillStyle = C.primary; q.fill(); rr(q, x - 4, y - 11, 8, 10, 2); q.fillStyle = C.yellow; q.fill(); q.globalAlpha = 0.2; disc(q, x, y - 6, 20, C.yellow); q.globalAlpha = 1; });
}

function aurora(g, v, t, calm) {
  const bands = [[238, 30, C.blue, 0.30, 0.012, 0.22, 0], [268, 24, C.hlG, 0.24, 0.017, 0.17, 2], [212, 20, C.blueLt, 0.22, 0.009, 0.13, 4]];
  for (const [base, h, col, a, k, w, ph] of bands) {
    g.fillStyle = col; g.globalAlpha = a; g.beginPath();
    const top = (x) => base + Math.sin(x * k + (calm ? 1 : t * w) + ph) * 18 + Math.sin(x * k * 2.3 - (calm ? 0 : t * w * 1.4)) * 9;
    for (let x = v.x0 - 4; x <= v.x1 + 4; x += 12) g.lineTo(x, top(x));
    for (let x = v.x1 + 4; x >= v.x0 - 4; x -= 12) g.lineTo(x, top(x) + h + Math.sin(x * 0.04 + ph) * 9 + 18);
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}
C.hlG = '#6FD3B0';                                                                                // aurora green (tint of Electric Blue + hlGreen, accent only)

// positions on the pond, pure functions of t (so the trails are exact and the loop is seamless)
function place(who, t) {
  const sn = who === 0, th = sn ? OM * t + 0.6 : -OM * t + 3.2, rx = sn ? 150 : 114, ry = sn ? 34 : 25;
  let x = 240 + rx * Math.cos(th), y = CY + ry * Math.sin(th);
  const w = bump(t, 11, 13.5, 16.5, 19), ph = ease.io(seg(t, 13.5, 16.5)) * TAU * 3, sg = sn ? 1 : -1;
  x = lerp(x, 240 + sg * 25 * Math.cos(ph), w); y = lerp(y, CY + 2 + sg * 7 * Math.sin(ph), w);
  return { x, y, ph };
}

function drawSnowman(g, x, y, sc, az, lean, t, arm, ptail) {
  g.save(); g.translate(x, y); g.scale(sc, sc); g.rotate(lean);
  const fr = Math.cos(az), sx = Math.sin(az);
  g.fillStyle = C.haze; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(0, 1, 22, 5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  limb(g, -7, -3, -7, 2, 3, C.blueDk); limb(g, 7, -3, 7, 2, 3, C.blueDk); limb(g, -12, 3.5, 12, 3.5, 1.6, C.silver);                        // skates
  disc(g, 0, -20, 17, C.white); disc(g, 0, -47, 13, C.white); disc(g, -3, -22, 17, '#00000000');
  g.fillStyle = C.ice; g.beginPath(); g.ellipse(6, -14, 8, 11, 0, -1.2, 1.2); g.fill();                                                     // shade on the ball
  // arms (twigs)
  limb(g, -11, -50, -11 - 20, -50 + Math.sin(arm) * 12 - 4, 2.4, '#6B3E26'); limb(g, 11, -50, 11 + 20, -50 - Math.sin(arm) * 12 - 4, 2.4, '#6B3E26');
  // scarf
  rr(g, -13, -39, 26, 7, 3.5); g.fillStyle = C.blue; g.fill(); rr(g, -13, -37, 26, 2, 1); g.fillStyle = C.white; g.fill();
  const tail = Math.sign(sx || 1) * -1;
  g.fillStyle = C.blue; g.beginPath(); g.moveTo(tail * 9, -37); for (let i = 0; i <= 8; i++) g.lineTo(tail * (9 + i * 3.6), -37 + 3 + i * 0.6 + Math.sin(ptail * 4 - i * 0.7) * (1 + i * 0.55) * 1.4);
  for (let i = 8; i >= 0; i--) g.lineTo(tail * (9 + i * 3.6), -37 + 10 + i * 0.6 + Math.sin(ptail * 4 - i * 0.7) * (1 + i * 0.55) * 1.4); g.closePath(); g.fill();
  // head + face by azimuth
  disc(g, 0, -67, 10.5, C.white);
  if (fr > -0.1) {
    const ex = sx * 7, k = Math.max(0.25, fr);
    disc(g, ex - 3.4 * k, -69, 1.5, C.ink); disc(g, ex + 3.4 * k, -69, 1.5, C.ink);
    poly(g, [ex - 2, -66, ex + 2, -66, ex + sx * 12 + (sx > 0 ? 1 : -1), -64], C.orange);
    disc(g, ex - 5.5 * k, -64.5, 1.8, C.cheek); disc(g, ex + 5.5 * k, -64.5, 1.8, C.cheek);
    for (let i = 0; i < 3; i++) disc(g, sx * 10, -34 + i * 0, 0, C.ink);
    for (let i = 0; i < 3; i++) disc(g, sx * 9.5, -30 + i * 8 - 4, 1.5, C.ink);
  }
  // top hat
  g.save(); g.translate(0, -77); g.rotate(sx * 0.1); g.fillStyle = C.primary; g.beginPath(); g.ellipse(0, 0, 13, 3.4, 0, 0, TAU); g.fill();
  rr(g, -8, -16, 16, 16, 2); g.fillStyle = C.primary; g.fill(); g.fillStyle = C.yellow; g.fillRect(-8, -5, 16, 4); g.restore();
  g.restore();
}

function drawPenguin(g, x, y, sc, az, lean, t, kick, slide) {
  g.save(); g.translate(x, y); g.scale(sc, sc); g.rotate(lean);
  const dir = Math.sin(az) >= 0 ? 1 : -1, fr = lerp(Math.cos(az), 0.9, slide), sx = lerp(Math.sin(az), dir * 0.9, slide);
  g.fillStyle = C.haze; g.globalAlpha = 0.6; g.beginPath(); g.ellipse(0, 1, 20, 4.5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  g.save(); g.translate(0, -slide * 12); g.rotate(slide * dir * 1.45);
  // feet with skates
  const k1 = Math.sin(kick) * 5; limb(g, -6 + k1, -2, -6 + k1 + 1, 2, 4, C.orange); limb(g, 6 - k1, -2, 6 - k1 + 1, 2, 4, C.orange);
  limb(g, -12 + k1, 4.5, 3 + k1, 4.5, 1.6, C.silver); limb(g, -3 - k1, 4.5, 12 - k1, 4.5, 1.6, C.silver);
  // flippers out for balance (behind)
  g.fillStyle = C.ink; const fl = 0.9 - slide * 1.2 + Math.sin(kick * 0.5) * 0.12;
  g.save(); g.translate(-14, -30); g.rotate(fl); g.beginPath(); g.ellipse(-4, 6, 4.5, 12, 0.2, 0, TAU); g.fill(); g.restore();
  g.save(); g.translate(14, -30); g.rotate(-fl); g.beginPath(); g.ellipse(4, 6, 4.5, 12, -0.2, 0, TAU); g.fill(); g.restore();
  g.fillStyle = C.ink; g.beginPath(); g.ellipse(0, -28, 17, 27, 0, 0, TAU); g.fill();
  if (fr > 0) { g.fillStyle = C.white; g.beginPath(); g.ellipse(sx * 8, -24, 12 * fr, 20, 0, 0, TAU); g.fill(); }
  // face
  if (fr * (1 - slide) > -0.05 && slide < 0.4) {
    const ex = sx * 9, k = Math.max(0.3, fr);
    g.fillStyle = C.white; g.beginPath(); g.ellipse(ex, -44, 10 * k + 1, 8, 0, 0, TAU); g.fill();
    disc(g, ex - 3.6 * k, -45, 1.7, C.ink); disc(g, ex + 3.6 * k, -45, 1.7, C.ink);
    poly(g, [ex - 3, -41, ex + 3, -41, ex + sx * 6, -37], C.orange);
    disc(g, ex - 6 * k, -41, 1.6, C.cheek); disc(g, ex + 6 * k, -41, 1.6, C.cheek);
  }
  // beanie
  g.fillStyle = C.blue; g.beginPath(); g.ellipse(0, -52, 12, 8.5, 0, Math.PI, TAU); g.fill(); rr(g, -13, -53, 26, 5, 2.5); g.fillStyle = C.white; g.fill(); disc(g, sx * 2, -62, 3.6, C.white);
  g.restore(); g.restore();
}

export default {
  id: 'extra_b', title: 'Frozen pond', aspect: 0.8,
  draw(g, t, dt, rect, env) {
    const calm = env.reducedMotion, tt = calm ? 14.6 : t % P, v = mkView(rect);
    layer(g, rect, env.dpr, bgPaint);
    g.save(); enter(g, v);
    aurora(g, v, tt, calm);
    // trails first (on the ice)
    for (let who = 0; who < 2; who++) {
      if (calm) break;
      for (let i = 0; i < 18; i++) {
        const a = place(who, tt - i * 0.1), b = place(who, tt - i * 0.1 - 0.1);
        g.strokeStyle = C.blueLt; g.globalAlpha = 0.7 * (1 - i / 18); g.lineWidth = 1.5; g.beginPath(); g.moveTo(a.x, a.y + 2); g.lineTo(b.x, b.y + 2); g.stroke();
      }
    }
    g.globalAlpha = 1;
    const sA = place(0, tt), pA = place(1, tt), sB = place(0, tt + 0.05), pB = place(1, tt + 0.05);
    const w = bump(tt, 11, 13.5, 16.5, 19), hold = bump(tt, 12.6, 13.5, 16.5, 17.4);
    const sdir = hold > 0.5 ? 1 : Math.sign(sB.x - sA.x) || 1, pdir = hold > 0.5 ? -1 : Math.sign(pB.x - pA.x) || 1;
    // solo pirouette (snowman) and belly slide (penguin)
    const spinS = ease.io(seg(tt, 3.2, 5.6)) * TAU * 2, sp = ease.io(seg(tt, 13.5, 16.5)) * TAU * 3;
    const slide = bump(tt, 21, 21.7, 23.0, 23.8);
    const sspd = Math.hypot(sB.x - sA.x, sB.y - sA.y) / 0.05 / 100, pspd = Math.hypot(pB.x - pA.x, pB.y - pA.y) / 0.05 / 100;
    const depth = (y) => 1.22 + 0.4 * clamp((y - 425) / 62);
    const anticS = bump(tt, 2.7, 3.2, 3.2, 3.3);
    const items = [
      { y: sA.y, f: () => drawSnowman(g, sA.x, sA.y, depth(sA.y) * (1 - 0.0), sdir * 1.35 + spinS + sp, sdir * 0.07 * clamp(sspd) - anticS * sdir * 0.1, tt, tt * 1.7 + (calm ? 0 : 0), tt) },
      { y: pA.y, f: () => drawPenguin(g, pA.x, pA.y, depth(pA.y) * 0.95, pdir * 1.35 + sp * 0.7, pdir * 0.05 * clamp(pspd) + Math.sin(tt * 5.2) * 0.07 * (1 - w) * (1 - slide), tt, tt * 4.5, slide) },
    ].sort((a, b) => a.y - b.y);
    items.forEach((it) => it.f());
    // ice sparkles around the pair spin, spray behind the sliding penguin
    if (!calm && sp > 0 && sp < TAU * 3 - 0.05) for (let i = 0; i < 7; i++) { const a = sp * 0.5 + (i / 7) * TAU, r = 40 + (i % 3) * 8; const al = 0.5 + 0.5 * Math.sin(tt * 3 + i * 2); g.globalAlpha = 0.75 * al * w; star(g, 240 + Math.cos(a) * r, CY - 22 + Math.sin(a) * r * 0.45, 4, 1.6, 4, a, C.white); }
    if (slide > 0.05) for (let i = 0; i < 5; i++) { g.globalAlpha = 0.6 * slide * (1 - i / 5); disc(g, pA.x - pdir * (12 + i * 9), pA.y - 3 - (i % 2) * 4, 3.4 - i * 0.4, C.white); }
    g.globalAlpha = 1;
    g.restore();
    snow(g, v, tt, calm);
  },
};

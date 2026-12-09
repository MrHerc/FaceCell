// Side-stage vignette "Baku postcard": a cat in a Santa hat on a windowsill watches fireworks over the bay, Maiden Tower and the Flame Towers;
// a glass of armudu tea steams next to it. 30 s loop (seamless), pure canvas. Landmarks are simplified flat silhouettes.
import { TAU, C, clamp, lerp, seg, ease, bump, rnd, mkView, enter, makeLayer, snow, drifts, rr, disc, poly, star, limb } from '../../assets/aon/extra_kit/kit.js';

const P = 30, HOR = 424, SILL = 480;
const FW = [
  { t: 1.5, x: 170, y: 236, k: 0, s: 1 }, { t: 5.5, x: 318, y: 206, k: 1, s: 1.1 }, { t: 9.5, x: 92, y: 268, k: 2, s: 0.85 }, { t: 13.2, x: 392, y: 252, k: 3, s: 0.9 },
  { t: 17, x: 238, y: 190, k: 1, s: 1.25 }, { t: 21, x: 146, y: 216, k: 0, s: 1 }, { t: 21.7, x: 350, y: 238, k: 2, s: 1 }, { t: 25.5, x: 240, y: 226, k: 3, s: 1.45 }, { t: 3.5, x: 400, y: 120, k: 2, s: 0.9 }, { t: 11.5, x: 130, y: 118, k: 3, s: 1 }, { t: 19.2, x: 330, y: 112, k: 0, s: 1.1 },
];
const SETS = [[C.white, C.blueLt, C.blue], [C.yellow, C.orange, C.white], [C.soft, C.white, C.blueLt], [C.yellow, C.white, C.blue]];
const RISE = 0.9, LIFE = 2.6;
const rs = rnd(33), STARS = Array.from({ length: 50 }, () => ({ u: rs(), w: rs(), r: 0.8 + rs() * 1.1 }));
const BUILD = (() => { const r = rnd(8), a = []; for (let x = -200; x < 700; x += 14 + r() * 12) a.push([x, 14 + r() * 26, 12 + r() * 14]); return a; })();
const layer = makeLayer();

const flame = (q, x, b, h, w) => { q.beginPath(); q.moveTo(x - w / 2, b); q.bezierCurveTo(x - w / 2, b - h * 0.5, x - w * 0.15, b - h * 0.78, x + w * 0.12, b - h); q.bezierCurveTo(x + w * 0.5, b - h * 0.6, x + w / 2, b - h * 0.4, x + w / 2, b); q.closePath(); };
const TOWERS = [[44, 96, 30], [76, 112, 36], [110, 80, 28]];

function bgPaint(q, v) {
  q.fillStyle = C.deep; q.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, v.y1 - v.y0 + 4);
  for (const s of STARS) { q.globalAlpha = 0.65; disc(q, v.x0 + s.u * (v.x1 - v.x0), v.y0 + s.w * (HOR - 40 - v.y0), s.r, C.white); }
  q.globalAlpha = 1;
  // far city: lit windows
  for (const [x, h, w] of BUILD) { q.fillStyle = C.primary; q.fillRect(x, HOR - h, w, h + 4); q.fillStyle = C.yellow; q.globalAlpha = 0.8; for (let i = 0; i < 3; i++) q.fillRect(x + 3 + (i % 2) * 5, HOR - h + 5 + i * 8, 2, 2.4); q.globalAlpha = 1; }
  // Flame Towers
  for (const [x, h, w] of TOWERS) { flame(q, x, HOR + 2, h, w); q.fillStyle = C.mid; q.fill(); }
  // old city wall + Maiden Tower
  q.fillStyle = C.mid; q.fillRect(250, HOR - 16, 260, 20); for (let x = 250; x < 510; x += 11) q.fillRect(x, HOR - 21, 6, 6);
  q.fillStyle = C.soft; q.fillRect(250, HOR - 16, 260, 3);
  const tx = 338;
  poly(q, [tx + 22, HOR - 2, tx + 36, HOR - 2, tx + 32, HOR - 52, tx + 22, HOR - 58], C.soft);                                    // buttress
  poly(q, [tx - 27, HOR - 1, tx + 27, HOR - 1, tx + 22, HOR - 56, tx - 22, HOR - 56], C.mid);                                    // body
  poly(q, [tx + 4, HOR - 1, tx + 27, HOR - 1, tx + 22, HOR - 56, tx + 4, HOR - 56], C.soft);                                       // lit side
  rr(q, tx - 17, HOR - 76, 34, 22, 2); q.fillStyle = C.mid; q.fill(); q.fillStyle = C.soft; q.fillRect(tx + 3, HOR - 76, 14, 22);
  q.fillStyle = C.mid; q.fillRect(tx - 20, HOR - 82, 40, 7); for (let i = 0; i < 5; i++) q.fillRect(tx - 20 + i * 9, HOR - 87, 5, 6);
  q.fillStyle = C.yellow; for (const [dx, dy] of [[-6, -64], [-6, -38], [-8, -20], [10, -30]]) q.fillRect(tx + dx, HOR + dy, 3, 8);
  // bay
  q.fillStyle = C.night; q.fillRect(v.x0 - 2, HOR, v.x1 - v.x0 + 4, SILL - HOR + 6);
  q.fillStyle = C.primary; q.globalAlpha = 0.6; for (let i = 0; i < 16; i++) q.fillRect(v.x0 + ((i * 97) % Math.max(60, v.x1 - v.x0)), HOR + 10 + (i % 5) * 9, 24 + (i % 3) * 12, 1.6); q.globalAlpha = 1;
  // sill: top face, front face, snow along the edge
  q.fillStyle = C.mid; q.fillRect(v.x0 - 2, SILL, v.x1 - v.x0 + 4, 14);
  q.fillStyle = C.primary; q.fillRect(v.x0 - 2, SILL + 14, v.x1 - v.x0 + 4, v.y1 - SILL);
  q.fillStyle = C.white; q.fillRect(v.x0 - 2, SILL - 1, v.x1 - v.x0 + 4, 3);
  q.fillStyle = C.night; q.globalAlpha = 0.3; for (let x = v.x0; x < v.x1; x += 60) q.fillRect(x, SILL + 22, 1.5, v.y1);
  q.globalAlpha = 1;
}

function fireworks(g, t, v) {
  for (const f of FW) {
    const tt = t - f.t; if (tt < 0 || tt > RISE + LIFE) continue;
    const set = SETS[f.k];
    if (tt < RISE) {
      const u = ease.out(tt / RISE), y = lerp(HOR - 8, f.y, u), x = f.x + Math.sin(u * 5) * 3;
      for (let i = 0; i < 7; i++) { const uu = ease.out(Math.max(0, tt - i * 0.03) / RISE); g.globalAlpha = 0.9 - i * 0.12; disc(g, f.x + Math.sin(uu * 5) * 3, lerp(HOR - 8, f.y, uu), 2.2 - i * 0.18, i < 2 ? C.white : C.yellow); }
      g.globalAlpha = 1; disc(g, x, y, 2.6, C.white);
    } else {
      const tau = tt - RISE, life = tau / LIFE, N = 46;
      // wash on the bay (smooth swell, no flash)
      g.globalAlpha = 0.14 * bump(tau, 0, 0.35, 0.7, 1.6); g.fillStyle = set[0]; g.beginPath(); g.ellipse(f.x, HOR + 26, 70 * f.s, 12, 0, 0, TAU); g.fill();
      const ring = seg(tau, 0, 0.5); if (ring < 1) { g.globalAlpha = 0.5 * (1 - ring); g.strokeStyle = C.white; g.lineWidth = 2; g.beginPath(); g.arc(f.x, f.y, 6 + ring * 30 * f.s, 0, TAU); g.stroke(); }
      for (let i = 0; i < N; i++) {
        const h = Math.abs((Math.sin(i * 12.9898 + f.x * 0.07) * 43758.5453) % 1), a = (i / N) * TAU + (h - 0.5) * 0.12, V = (62 + (i % 2) * 22 + h * 10) * f.s;
        const d = V * (1 - Math.exp(-tau * 2.7)), x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d + 30 * tau * tau;
        g.globalAlpha = clamp(1 - life * life * life) * (0.85 + 0.15 * h); disc(g, x, y, 3.3 * (1 - life * 0.5), set[i % set.length]);
        if (tau > 0.25) { const d2 = V * (1 - Math.exp(-(tau - 0.12) * 2.7)); g.globalAlpha *= 0.4; disc(g, f.x + Math.cos(a) * d2, f.y + Math.sin(a) * d2 + 30 * (tau - 0.12) ** 2, 1.5, set[i % set.length]); }
      }
      g.globalAlpha = 1;
    }
  }
}

// what the cat looks at: weighted over the active fireworks -> { w: 0..1, x, y }
function gaze(t) {
  let w = 0, sx = 0, sy = 0;
  for (const f of FW) { const k = bump(t, f.t - 0.15, f.t + 0.4, f.t + RISE + 1.6, f.t + RISE + 2.4); w += k; sx += k * f.x; sy += k * f.y; }
  return w > 0.001 ? { w: Math.min(1, w), x: sx / w, y: sy / w } : { w: 0, x: 240, y: 240 };
}
function bang(t) { let b = 0; for (const f of FW) { const q = t - (f.t + RISE); if (q > 0 && q < 0.7) b = Math.max(b, q < 0.08 ? q / 0.08 : 1 - (q - 0.08) / 0.62); } return b; }

function cat(g, x, y, t, calm) {
  const gz = gaze(t), bg = bang(t), look = ease.sm(gz.w);
  const hx = 10, hy = -54, rot = -look * 0.5 + Math.sin(t * 0.7) * 0.02, sq = 1 - bg * 0.06, ear = bg * 0.5;
  g.save(); g.translate(x, y); g.scale(1.3, 1.3);
  g.fillStyle = C.night; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(2, 1, 26, 4, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  g.scale(1 / Math.sqrt(sq), sq);
  // tail: swishes slowly along the sill, tip curls up (follow-through)
  const sw = calm ? 0 : Math.sin(t * 1.6), sw2 = calm ? 0 : Math.sin(t * 1.6 - 0.9);
  g.strokeStyle = C.silver; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-14, -6); g.bezierCurveTo(-34, 2, -44 + sw * 3, -4, -50 + sw * 4, -20 + sw2 * 5); g.stroke();
  g.strokeStyle = C.mid; g.lineWidth = 7; g.setLineDash([3, 6]); g.stroke(); g.setLineDash([]);
  // body, haunch, paws
  g.fillStyle = C.silver; g.beginPath(); g.ellipse(-2, -22, 16, 22, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(-8, -12, 17, 13, 0, 0, TAU); g.fill();
  g.fillStyle = C.white; g.beginPath(); g.ellipse(7, -20, 7, 17, 0, 0, TAU); g.fill();
  rr(g, 3, -10, 8, 11, 4); g.fillStyle = C.white; g.fill(); rr(g, -6, -4, 18, 5, 2.5); g.fillStyle = C.silver; g.fill();
  g.strokeStyle = C.mid; g.lineWidth = 2.2; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-16 + i * 0, -30 + i * 8); g.lineTo(-8, -33 + i * 8); g.stroke(); }
  // head
  g.save(); g.translate(hx - 2, hy + 8); g.rotate(rot); g.translate(0, -8);
  poly(g, [-11, -4, -8, -20 - ear * 0, -1, -10], C.silver); poly(g, [11, -4, 8, -20, 1, -10], C.silver);
  poly(g, [-9.5, -6, -8, -16, -3.5, -10], C.cheek); poly(g, [9.5, -6, 8, -16, 3.5, -10], C.cheek);
  disc(g, 0, 0, 13, C.silver);
  const ex = clamp((gz.x - x) / 200, -1, 1) * 1.6 * look, ey = -look * 1.6;
  for (const sx of [-5.2, 5.2]) { disc(g, sx, -1, 3.5 + bg * 0.6, C.white); disc(g, sx + ex, -1 + ey, 2 + bg * 0.5, C.ink); disc(g, sx + ex + 0.7, -2 + ey, 0.7, C.white); }
  poly(g, [-1.8, 3.6, 1.8, 3.6, 0, 5.4], C.cheek);
  g.strokeStyle = C.ink; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, 5.4); g.lineTo(0, 7); g.moveTo(-3, 8.2); g.quadraticCurveTo(0, 6.4, 3, 8.2); g.stroke();
  g.strokeStyle = C.white; g.lineWidth = 0.8; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(s * 7, 5 + i * 1.2); g.lineTo(s * 17, 3 + i * 3); g.stroke(); }
  // Santa hat: tip lags behind the head (secondary motion)
  const lag = (calm ? 0 : Math.sin(t * 1.9) * 0.08) - look * 0.25;
  g.fillStyle = C.orange; g.beginPath(); g.moveTo(-12, -7); g.quadraticCurveTo(-8, -26, 6 + lag * 20, -29 + lag * 6); g.quadraticCurveTo(14, -18, 12, -7); g.closePath(); g.fill();
  rr(g, -13.5, -10, 27, 6, 3); g.fillStyle = C.white; g.fill(); disc(g, 7 + lag * 24, -28 + lag * 14, 4.4, C.white);
  g.restore(); g.restore();
}

function tea(g, x, y, t, calm) {
  g.save(); g.translate(x, y); g.scale(1.7, 1.7);
  g.fillStyle = C.night; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(0, 1, 20, 3.6, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  g.fillStyle = C.white; g.beginPath(); g.ellipse(0, -1.5, 17, 3.8, 0, 0, TAU); g.fill(); g.fillStyle = C.haze; g.beginPath(); g.ellipse(0, -2, 10, 2, 0, 0, TAU); g.fill();
  const glass = () => { g.beginPath(); g.moveTo(-9.5, -36); g.bezierCurveTo(-8, -28, -5.6, -24, -5.6, -19); g.bezierCurveTo(-5.6, -14, -10, -12, -10, -6); g.quadraticCurveTo(-10, -2, 0, -2); g.quadraticCurveTo(10, -2, 10, -6); g.bezierCurveTo(10, -12, 5.6, -14, 5.6, -19); g.bezierCurveTo(5.6, -24, 8, -28, 9.5, -36); g.closePath(); };
  glass(); g.fillStyle = C.ice; g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1;
  g.save(); glass(); g.clip(); g.fillStyle = '#C4531A'; g.fillRect(-12, -30, 24, 30); g.fillStyle = C.orange; g.fillRect(-12, -30, 24, 2); g.restore();
  glass(); g.strokeStyle = C.white; g.lineWidth = 1.2; g.stroke(); limb(g, -6, -33, -5, -20, 1, C.white);
  limb(g, 2, -30, 12, -41, 1.3, C.silver);
  rr(g, 14, -8, 6, 6, 1); g.fillStyle = C.white; g.fill(); rr(g, 19, -6, 5.5, 5.5, 1); g.fill();
  for (let i = 0; i < 3; i++) {
    const ph = calm ? (0.2 + i * 0.3) : (t * 0.3 + i / 3) % 1, a = Math.sin(ph * Math.PI) * 0.5;
    g.strokeStyle = C.white; g.globalAlpha = a; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath();
    for (let k = 0; k <= 8; k++) { const yy = -38 - k * 4.2 - ph * 6, xx = (i - 1) * 5 + Math.sin(k * 0.8 + ph * 5 + i * 2) * 3 * (k / 8 + 0.3); if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
    g.stroke();
  }
  g.restore(); g.globalAlpha = 1;
}

export default {
  id: 'extra_c', title: 'Baku postcard', aspect: 0.8,
  draw(g, t, dt, rect, env) {
    const calm = env.reducedMotion, tt = calm ? 6.6 : t % P, v = mkView(rect);
    layer(g, rect, env.dpr, bgPaint);
    g.save(); enter(g, v);
    // Flame Towers: slow LED colour drift (period 12 s), bottom to top
    const cols = [C.orange, C.yellow, C.blue, C.white];
    TOWERS.forEach(([x, h, w], i) => {
      const k = ((calm ? 2 : tt) / 12 + i * 0.12) % 1, a = Math.floor(k * 4), m = ease.sm((k * 4) % 1);
      g.save(); flame(g, x, HOR + 2, h, w); g.clip(); g.fillStyle = cols[a]; g.globalAlpha = 0.9; g.fillRect(x - w, HOR - h * (0.25 + 0.75 * ((tt * 0.12 + i * 0.3) % 1 > 0.5 ? 1 : 1)), 2 * w, h);
      g.fillStyle = cols[(a + 1) % 4]; g.globalAlpha = m; g.fillRect(x - w, HOR - h, 2 * w, h + 4); g.restore();
      g.globalAlpha = 1; g.fillStyle = C.mid; g.globalAlpha = 0.45; flame(g, x + w * 0.3, HOR + 2, h * 0.96, w * 0.35); g.fill(); g.globalAlpha = 1;
    });
    // slow shimmer on the bay
    g.fillStyle = C.yellow; for (let i = 0; i < 9; i++) { g.globalAlpha = 0.2 + 0.2 * Math.sin(tt * 1.4 + i * 1.3); g.fillRect(250 + i * 20 + (i % 2) * 6, HOR + 8 + (i % 4) * 11, 10, 1.6); }
    g.fillStyle = C.orange; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.25 + 0.2 * Math.sin(tt * 1.1 + i * 2); g.fillRect(40 + i * 17, HOR + 9 + (i % 3) * 12, 9, 1.6); }
    g.globalAlpha = 1;
    if (!calm) fireworks(g, tt, v); else { /* calm: one burst frozen */ const f = FW[1]; const save = f.t; fireworks(g, f.t + RISE + 0.9, v); }
    // sill: string lights chase slowly along the edge
    const colsL = [C.yellow, C.white, C.orange, C.blueLt];
    for (let x = Math.ceil(v.x0 / 24) * 24; x < v.x1; x += 24) {
      const i = Math.round(x / 24), on = 0.55 + 0.45 * Math.sin((calm ? 0 : tt) * 2.2 - i * 0.7);
      g.globalAlpha = 0.22 * on; disc(g, x, SILL + 20, 8, colsL[((i % 4) + 4) % 4]); g.globalAlpha = 1; disc(g, x, SILL + 20, 3, colsL[((i % 4) + 4) % 4]);
    }
    g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(v.x0, SILL + 17); g.lineTo(v.x1, SILL + 17); g.stroke();
    cat(g, 108, SILL + 1, tt, calm);
    tea(g, 372, SILL + 1, tt, calm);
    g.restore();
    snow(g, v, tt, calm);
  },
};

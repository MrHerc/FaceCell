// Side-stage vignette "Gift workshop": a conveyor carries boxes past two elves (stamp press, bow tying); a little delivery drone lifts each gift out of the
// window into the night. Tech wink: dashboard screen, signal arcs on the drone. 28 s loop (seamless), pure canvas.
import { TAU, C, clamp, lerp, seg, ease, bump, rnd, mkView, enter, makeLayer, snow, drifts, rr, disc, poly, star, limb, elf } from '../../assets/aon/extra_kit/kit.js';

const P = 28, GAP = 7, V0 = -200, SPD = 45, TOP = 420, X_WRAP = 150, X_BOW = 285, X_PAD = 410;
const U_WRAP = (X_WRAP - V0) / SPD, U_BOW = (X_BOW - V0) / SPD, U_PAD = (X_PAD - V0) / SPD;     // 7.78, 10.78, 13.56
const U_ARR = 10.4, U_GRAB = 14.0, U_UP = 14.5, U_GONE = 16.5;
const PAPER = [C.blue, C.white, C.mid, C.orange], RIBBON = [C.yellow, C.blue, C.white, C.white];
const WIN = { x: 336, y: 196, w: 116, h: 100 };
const layer = makeLayer();
const rs = rnd(5), STARS = Array.from({ length: 14 }, () => ({ x: WIN.x + 8 + rs() * (WIN.w - 16), y: WIN.y + 8 + rs() * (WIN.h - 40), r: 0.8 + rs() })) ;

function bgPaint(q, v) {
  const W = v.x1 - v.x0 + 4;
  q.fillStyle = C.primary; q.fillRect(v.x0 - 2, v.y0 - 2, W, v.y1 - v.y0 + 4);
  // wall panels + wainscot
  q.fillStyle = C.deep; for (let x = Math.floor(v.x0 / 60) * 60; x < v.x1; x += 60) q.fillRect(x, v.y0 - 2, 2, 470 - v.y0);
  q.fillStyle = C.mid; q.fillRect(v.x0 - 2, 340, W, 3); q.fillStyle = C.deep; q.fillRect(v.x0 - 2, 343, W, 150);
  q.fillStyle = C.night; for (let x = Math.floor(v.x0 / 40) * 40; x < v.x1; x += 40) q.fillRect(x, 343, 1.5, 150);
  // floor
  q.fillStyle = C.night; q.fillRect(v.x0 - 2, 488, W, v.y1 - 486); q.fillStyle = C.deep; q.fillRect(v.x0 - 2, 488, W, 3);
  q.fillStyle = C.primary; for (let y = 508; y < v.y1; y += 22) q.fillRect(v.x0 - 2, y, W, 1.5);
  // shelf with gifts
  q.fillStyle = C.mid; q.fillRect(14, 306, 118, 6); q.fillRect(14, 258, 118, 6);
  [[22, 306, 26, 24, C.blue, C.yellow], [52, 306, 20, 18, C.white, C.blue], [76, 306, 30, 30, C.orange, C.white], [110, 306, 18, 20, C.mid, C.yellow], [24, 258, 22, 20, C.yellow, C.blue], [52, 258, 28, 26, C.white, C.orange], [88, 258, 34, 18, C.blue, C.white]].forEach(([x, y, w, h, a, b]) => { q.fillStyle = a; q.fillRect(x, y - h, w, h); q.fillStyle = b; q.fillRect(x + w / 2 - 2, y - h, 4, h); q.fillRect(x, y - h / 2 - 1.5, w, 3); });
  // window (open, night sky)
  q.fillStyle = C.night; q.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
  for (const s of STARS) { q.globalAlpha = 0.8; disc(q, s.x, s.y, s.r, C.white); }
  q.globalAlpha = 1; q.fillStyle = C.deep; q.beginPath(); q.moveTo(WIN.x, WIN.y + WIN.h); for (let x = 0; x <= WIN.w; x += 8) q.lineTo(WIN.x + x, WIN.y + WIN.h - 10 - Math.abs(Math.sin(x * 0.07)) * 12); q.lineTo(WIN.x + WIN.w, WIN.y + WIN.h); q.fill();
  q.strokeStyle = C.silver; q.lineWidth = 6; q.strokeRect(WIN.x - 3, WIN.y - 3, WIN.w + 6, WIN.h + 6); rr(q, WIN.x - 10, WIN.y + WIN.h + 3, WIN.w + 20, 7, 2); q.fillStyle = C.silver; q.fill();
  poly(q, [WIN.x - 3, WIN.y + WIN.h, WIN.x - 22, WIN.y + WIN.h + 4, WIN.x - 22, WIN.y - 4, WIN.x - 3, WIN.y], C.mid);                       // curtains
  poly(q, [WIN.x + WIN.w + 3, WIN.y + WIN.h, WIN.x + WIN.w + 22, WIN.y + WIN.h + 4, WIN.x + WIN.w + 22, WIN.y - 4, WIN.x + WIN.w + 3, WIN.y], C.mid);
  // monitor
  rr(q, 168, 206, 104, 70, 6); q.fillStyle = C.night; q.fill(); rr(q, 174, 212, 92, 58, 3); q.fillStyle = C.deep; q.fill(); q.fillStyle = C.mid; q.fillRect(214, 276, 12, 10); q.fillRect(200, 284, 40, 4);
  // belt legs + pad
  q.fillStyle = C.night; for (let x = Math.floor(v.x0 / 90) * 90 + 30; x < 430; x += 90) q.fillRect(x, 458, 8, 34);
  rr(q, 388, 412, 54, 8, 2); q.fillStyle = C.blueDk; q.fill();
}

function box(g, x, y, k, wrapK, bowK, sq, rot, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(rot); g.scale(1 / Math.sqrt(sq), sq);
  rr(g, -22, -38, 44, 38, 3); g.fillStyle = wrapK > 0.5 ? PAPER[k % 4] : C.soft; g.fill();
  if (wrapK <= 0.5) { g.fillStyle = C.haze; g.fillRect(-22, -38, 44, 5); g.fillStyle = C.mid; g.fillRect(-5, -38, 10, 38); }
  else { g.fillStyle = PAPER[k % 4] === C.white ? C.haze : 'rgba(255,255,255,0.22)'; g.fillRect(-22, -38, 6, 38); g.fillStyle = RIBBON[k % 4]; g.fillRect(-4, -38, 8, 38); g.fillRect(-22, -22, 44, 7); }
  if (bowK > 0) { const b = bowK; g.save(); g.translate(0, -39); g.scale(b, b); g.fillStyle = RIBBON[k % 4]; g.beginPath(); g.ellipse(-8, -5, 9, 6, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(8, -5, 9, 6, 0.5, 0, TAU); g.fill(); g.fillStyle = C.primary; g.globalAlpha = 0.18; g.beginPath(); g.ellipse(-8, -5, 4.5, 2.6, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(8, -5, 4.5, 2.6, 0.5, 0, TAU); g.fill(); g.globalAlpha = 1; disc(g, 0, -2, 4, RIBBON[k % 4]); g.restore(); }
  g.restore();
}

// drone path relative to its box clock u: { x, y (body centre), s, grab }
function dronePos(u) {
  if (u < U_ARR || u > U_GONE) return null;
  const sx = 394, sy = 246;
  if (u < 11.7) { const p = ease.out(seg(u, U_ARR, 11.7)); return { x: lerp(sx, X_PAD, p), y: lerp(sy, 318, p), s: lerp(0.3, 1, p), g: 0 }; }
  if (u < 13.0) return { x: X_PAD + Math.sin(u * 2.2) * 3, y: 318 + Math.sin(u * 3) * 4, s: 1, g: 0 };
  if (u < U_GRAB) { const p = ease.io(seg(u, 13.0, U_GRAB)); return { x: X_PAD, y: lerp(318, 349, p), s: 1, g: 0 }; }
  if (u < U_UP) { const p = seg(u, U_GRAB, U_UP); return { x: X_PAD, y: 349 + 4 * Math.sin(p * Math.PI), s: 1, g: ease.sm(clamp(p * 2)) }; }   // grip, small dip (anticipation)
  const p = ease.io(seg(u, U_UP, U_GONE)); return { x: lerp(X_PAD, sx, p), y: lerp(349, sy, p), s: lerp(1, 0.3, p), g: 1 };
}

function drone(g, d, t, boxK) {
  g.save(); g.translate(d.x, d.y); g.scale(d.s, d.s);
  const lean = (d.lean || 0);
  g.rotate(lean);
  // cable + gripper
  limb(g, -6, 6, -9, 26, 1.8, C.silver); limb(g, 6, 6, 9, 26, 1.8, C.silver);
  const jaw = 8 - d.g * 4; limb(g, -9, 26, -jaw - 6, 31, 2.4, C.yellow); limb(g, 9, 26, jaw + 6, 31, 2.4, C.yellow);
  // arms + rotors (translucent discs: no strobing)
  limb(g, -8, -4, -28, -12, 3, C.silver); limb(g, 8, -4, 28, -12, 3, C.silver);
  for (const sx of [-28, 28]) { g.fillStyle = C.white; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(sx, -14, 16, 3.2, 0, 0, TAU); g.fill(); g.globalAlpha = 1; limb(g, sx, -13, sx, -9, 2.4, C.night); const bl = Math.sin(t * 2.3 + sx) * 14; g.fillStyle = C.white; g.globalAlpha = 0.8; g.fillRect(sx - Math.abs(bl) - 2, -15, Math.abs(bl) * 2 + 4, 1.6); g.globalAlpha = 1; }
  // body
  rr(g, -14, -8, 28, 16, 7); g.fillStyle = C.white; g.fill(); rr(g, -14, 1, 28, 4, 2); g.fillStyle = C.blue; g.fill();
  g.fillStyle = C.blue; g.beginPath(); g.arc(0, -5, 6, Math.PI, TAU); g.fill(); disc(g, -2, -7, 1.5, C.white);
  disc(g, 10, 2, 1.8, C.yellow);
  // signal arcs (wink at 5G): two arcs pulsing at 0.8 Hz
  limb(g, 0, -12, 0, -20, 1.6, C.silver); disc(g, 0, -21, 2, C.orange);
  g.strokeStyle = C.blue; g.lineWidth = 1.6; for (let i = 0; i < 2; i++) { const ph = (t * 0.8 + i * 0.5) % 1; g.globalAlpha = (1 - ph) * 0.9; g.beginPath(); g.arc(0, -21, 5 + ph * 12, -2.3, -0.84); g.stroke(); }
  g.globalAlpha = 1; g.restore();
}

export default {
  id: 'extra_d', title: 'Gift workshop', aspect: 0.8,
  draw(g, t, dt, rect, env) {
    const calm = env.reducedMotion, tt = calm ? 12.3 : t % P, v = mkView(rect);
    layer(g, rect, env.dpr, bgPaint);
    g.save(); enter(g, v);
    // wall string lights: warm chase along a swag
    const lc = [C.yellow, C.white, C.orange, C.blueLt];
    g.strokeStyle = C.ink; g.lineWidth = 1.2; g.beginPath();
    for (let x = Math.floor(v.x0 / 5) * 5; x <= v.x1 + 5; x += 5) { const y = 168 + 11 * Math.sin(Math.PI * (((x % 120) + 120) % 120) / 120); x === Math.floor(v.x0 / 5) * 5 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
    for (let x = Math.ceil(v.x0 / 24) * 24; x < v.x1; x += 24) { const i = Math.round(x / 24), y = 168 + 11 * Math.sin(Math.PI * (((x % 120) + 120) % 120) / 120) + 4, on = 0.6 + 0.4 * Math.sin((calm ? 0 : tt) * 2 - i * 0.8); g.globalAlpha = 0.25 * on; disc(g, x, y, 7, lc[((i % 4) + 4) % 4]); g.globalAlpha = 1; disc(g, x, y, 2.8, lc[((i % 4) + 4) % 4]); }
    // dashboard: bars breathe slowly, a tiny drone dot slides along the route
    const bc = [C.blue, C.mid, C.blue, C.yellow, C.blueLt];
    for (let i = 0; i < 5; i++) { const h = 12 + 20 * (0.5 + 0.5 * Math.sin((calm ? 1 : tt) * 0.5 + i * 1.1)); g.fillStyle = bc[i]; g.fillRect(182 + i * 15, 262 - h, 10, h); }
    g.fillStyle = C.silver; g.fillRect(180, 222, 40, 3); g.fillStyle = C.blue; g.fillRect(180, 222, 40 * (((calm ? 3 : tt) % 7) / 7), 3);

    // per-box clocks
    const boxes = [];
    for (let k = 0; k < 4; k++) { const u = (((tt - GAP * k) % P) + P) % P; if (u <= U_GONE) boxes.push({ k, u }); }
    // station phase: nearest box to each station event
    const near = (U) => { let b = 9; for (const o of boxes) { const d = o.u - U; if (Math.abs(d) < Math.abs(b)) b = d; } return b; };
    const d1 = near(U_WRAP), d2 = near(U_BOW);
    // stamp press (behind the box, above the belt)
    const platenY = 336 + 46 * (d1 > -0.45 && d1 < -0.05 ? ease.in(seg(d1, -0.45, -0.05)) : d1 >= -0.05 && d1 < 0.5 ? 1 - ease.out(seg(d1, -0.05, 0.5)) : 0);
    rr(g, 140, 240, 20, 96, 3); g.fillStyle = C.mid; g.fill(); rr(g, 134, 232, 32, 12, 3); g.fillStyle = C.soft; g.fill();
    limb(g, 150, 244, 150, platenY, 5, C.silver); rr(g, 134, platenY, 32, 8, 2); g.fillStyle = C.orange; g.fill();

    // elves behind the belt
    const a1 = d1 < -0.25 && d1 > -0.95 ? lerp(1.0, 2.7, ease.out(seg(d1, -0.95, -0.35))) : d1 >= -0.3 && d1 < 0.7 ? lerp(0.5, 1.0, ease.out(seg(d1, 0, 0.7))) : 1.0;
    const hit1 = bump(d1, -0.4, -0.05, 0.05, 0.4);
    elf(g, 118, 434 + Math.sin(tt * 2.1) * 0.5, { s: 1.15, dir: 1, aL: a1, aR: a1 - 0.1, look: 1, tilt: -0.1 * bump(d1, -0.95, -0.4, -0.3, -0.05) + 0.07 * hit1, sq: 1 - 0.06 * hit1 + Math.sin(tt * 2.1) * 0.006, tunic: C.blue, trim: C.white, hat: C.primary, pom: C.yellow, mouth: d1 > -0.05 && d1 < 0.8 ? 'big' : 'smile' });
    const fl = d2 > -0.5 && d2 < 0.8 ? Math.sin(d2 * 11) * 0.28 : 0, ta = d2 > 0.8 && d2 < 1.6 ? bump(d2, 0.8, 1.0, 1.3, 1.6) : 0;
    elf(g, 262, 434 + Math.sin(tt * 2.1 + 1) * 0.5, { s: 1.15, dir: -1, aL: 1.25 + fl + ta * 1.6, aR: 1.15 - fl + ta * 1.7, look: 1, sq: 1 + Math.sin(tt * 2.1 + 1) * 0.006, tunic: C.white, trim: C.orange, hat: C.blueDk, pom: C.white, belt: C.blue, mouth: ta > 0.2 ? 'big' : 'smile' });

    // belt (front)
    g.fillStyle = C.night; g.fillRect(v.x0 - 2, TOP - 2, 442 - v.x0, 10);
    g.fillStyle = C.mid; const off = ((calm ? 0 : tt) * SPD) % 24; for (let x = Math.floor(v.x0 / 24) * 24 - 24; x < 440; x += 24) { const xx = x + off; if (xx > v.x0 - 12 && xx < 436) g.fillRect(xx, TOP - 2, 10, 3); }
    rr(g, v.x0 - 4, TOP + 8, 446 - v.x0 + 4, 34, 4); g.fillStyle = C.mid; g.fill(); g.fillStyle = C.soft; g.fillRect(v.x0 - 2, TOP + 8, 444 - v.x0, 3);
    g.fillStyle = C.primary; for (let x = Math.floor(v.x0 / 36) * 36 + 10; x < 436; x += 36) disc(g, x, TOP + 26, 3, C.primary);
    disc(g, 440, TOP + 25, 17, C.night); disc(g, 440, TOP + 25, 11, C.mid); disc(g, 440, TOP + 25, 3, C.night);

    // boxes + drones
    for (const { k, u } of boxes) {
      const bx = Math.min(V0 + SPD * u, X_PAD), wrapK = bx >= X_WRAP ? 1 : 0, bowK = bx >= X_BOW ? ease.back(seg(u, U_BOW, U_BOW + 0.5)) : 0;
      const sq = 1 + 0.12 * (u >= U_WRAP && u < U_WRAP + 0.5 ? Math.sin(seg(u, U_WRAP, U_WRAP + 0.5) * Math.PI) * (u < U_WRAP + 0.12 ? -1 : 1) : 0) + (u > U_WRAP - 0.45 && u < U_WRAP ? -0.1 * seg(u, U_WRAP - 0.45, U_WRAP) : 0);
      const d = dronePos(u);
      if (d && d.g >= 1) { const a = dronePos(u - 0.05); d.lean = clamp((d.x - a.x) * 0.06, -0.2, 0.2); drone(g, d, tt, k); box(g, d.x - 0 + Math.sin(tt * 3) * 1.2 * d.s, d.y + 26 * d.s + 38 * d.s, k, 1, bowK || 1, 1, Math.sin(tt * 3 + 1) * 0.04, d.s); }
      else { box(g, bx, TOP - 2 - (d && d.g > 0 ? 3 * d.g : 0), k, wrapK, bowK, sq, 0, 1); if (d) { d.lean = 0; drone(g, d, tt, k); } }
    }
    // snow falls only outside, behind the window glass
    g.save(); g.beginPath(); g.rect(WIN.x, WIN.y, WIN.w, WIN.h); g.clip(); g.fillStyle = C.white;
    for (let i = 0; i < 16; i++) { const sp = 10 + (i % 3) * 6, x = WIN.x + (((i * 37 + Math.sin(tt * 0.6 + i) * 4) % WIN.w) + WIN.w) % WIN.w, y = WIN.y + (((i * 53) % WIN.h) + (calm ? 20 : tt) * sp) % WIN.h; g.globalAlpha = 0.8; disc(g, x, y, 1 + (i % 3) * 0.5, C.white); }
    g.restore(); g.globalAlpha = 1;
    g.restore();
  },
};

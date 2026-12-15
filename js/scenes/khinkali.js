// Scene `khinkali` (v3.3 S1, 36 s loop; in ROTATION since v3.3.2, also ?scene=khinkali). v3.3.2: head man is young, black hair and full black beard.
// "Cyber Security Section" at the top; a long festive table, eight men eating khinkali (leader at the head of the table, left end).
// Story: 0-6 s dinner and passing the platter, 6-10 s the leader raises a khinkali and everyone raises a glass, 10-15 s cheers, confetti, laughter,
// 16-32 s knob competition (counter under each plate), 31-34 s the winner celebrates, 34-36 s plates cleared and the platter goes back.
// Everything is a pure function of the loop time t (no state), so the loop is seamless by construction: every periodic motion uses an
// integer number of cycles per 36 s. Reduced motion: frozen pose at CALM_T, no snow, no confetti.
import { THEME } from '../theme.js';
import { mix, shade, rgba } from './brand.js';
import { clampDt, isCalm, smooth as sm } from '../motion.js';
import { mk, g2, freeCanvas, mulberry32, safeBox } from './util.js';

const C = THEME.color, TAU = Math.PI * 2, L = 36, CALM_T = 12.4;
const CW = 1560, CHU = 830, FLOOR = 800, SEAT = 640;               // design space: width, used height, floor line, seat/table-edge y
const per = (n, t, ph = 0) => Math.sin(TAU * n * t / L + ph);       // n whole cycles per loop
const bump = (a, b, c, d, t) => sm(a, b, t) * (1 - sm(c, d, t));
const lerp = (a, b, k) => a + (b - a) * k;
const DOUGH = '#F4E4C1', DOUGH_E = '#C9A66B', BROTH = '#E9C46A', INK = '#2A1838', WOOD = '#6B4A3A';
const FONT = THEME.font.family;
const AL1 = 72, AL2 = 70;                                           // arm segments (cartoon long, so hands reach the table lane)

// Eight different men. hs hair: 0 short, 1 bald, 2 curly, 3 side part, 4 buzz, 5 quiff. beard: 0 none, 1 stubble, 2 full, 3 moustache. hat: 0 none, 1 Santa, 2 paper crown.
const PEOPLE = [
  { x: 140, sc: 1.18, bw: 54, hr: 1.0, skin: '#E8B994', hair: '#0F0C12', hs: 3, beard: 2, gl: 0, shirt: C.primary, tie: C.blue, hat: 2 },
  { x: 330, sc: 1, bw: 50, hr: 1.0, skin: '#E2B68E', hair: '#14101A', hs: 0, beard: 1, gl: 0, shirt: C.blue, tie: null, hat: 1 },
  { x: 480, sc: 1, bw: 48, hr: 0.96, skin: '#DCAA80', hair: '#0F0C12', hs: 2, beard: 0, gl: 1, shirt: C.silver, tie: C.primary, hat: 0 },
  { x: 630, sc: 1, bw: 52, hr: 1.02, skin: '#E6B88F', hair: '#0F0C12', hs: 1, beard: 1, ba: 0.95, bc: '#F4F4F6', gl: 0, shirt: C.mid, tie: null, hat: 0 },       // bald, short white beard (v3.3.10)
  { x: 780, sc: 1, bw: 48, hr: 0.98, skin: '#EBC29B', hair: '#14101A', hs: 5, beard: 0, gl: 0, shirt: mix(C.blue, C.white, 0.45), tie: null, hat: 1 },
  { x: 930, sc: 1, bw: 62, hr: 1.08, skin: '#DDAE82', hair: '#0F0C12', hs: 1, beard: 2, gl: 0, shirt: shade(C.primary, 0.8), tie: null, hat: 0 },   // bald, full thick black beard
  { x: 1080, sc: 1, bw: 50, hr: 1.0, skin: '#D8A57B', hair: '#18141A', hs: 4, beard: 3, gl: 1, shirt: C.white, tie: C.mid, hat: 0 },
  { x: 1230, sc: 1, bw: 47, hr: 0.97, skin: '#E4B78F', hair: '#0F0C12', hs: 3, beard: 0, gl: 0, shirt: mix(C.mid, C.white, 0.3), tie: null, hat: 0 },
];
const N = PEOPLE.length, WINNER = 5, X3 = PEOPLE[3].x, X4 = PEOPLE[4].x;
const PILE = [[-31, 19], [-24.5, 19], [-18, 19], [-11.5, 19], [-5, 19], [-27.75, 12.5], [-21.25, 12.5], [-14.75, 12.5], [-8.25, 12.5], [-24.5, 6], [-18, 6], [-11.5, 6], [-21.25, -0.5], [-14.75, -0.5]];

// Bite schedule: [{s, d}] per person. Act 1: one bite each (2.4 s). Act 3: the competition (1.5 s bites), winner never rests.
const N3 = [6, 6, 5, 6, 5, 10, 6, 5];
const BITES = PEOPLE.map((p, i) => {
  const a = [{ s: i === 3 ? 3.5 : i === 4 ? 4.0 : 0.6 + i * 0.4, d: 2.4 }];
  const s0 = i === WINNER ? 16.2 : 16.5 + 0.2 * i, step = i === WINNER ? 1.5 : 2.5;
  for (let k = 0; k < N3[i]; k++) a.push({ s: s0 + k * step, d: 1.5 });
  return a;
});
const cnt = (i, t) => { if (t >= 34.8) return 0; let c = 0; const b = BITES[i]; for (let k = 0; k < b.length; k++) if (b[k].s + b[k].d <= t) c++; return c; };
function biteAt(i, t) { const b = BITES[i]; for (let k = 0; k < b.length; k++) if (t >= b[k].s && t < b[k].s + b[k].d) return (t - b[k].s) / b[k].d; return -1; }

/* ------------------------------------------------------------------ pose (pure function of t) */
const mkPose = () => ({ rx: 34, ry: 6, lx: -64, ly: 6, item: 0, itemS: 1, itemRot: 0, gAway: 0, gTilt: 0, bodyY: 0, headRot: 0, look: 0, mouth: 0, eyes: 0, brow: 0,
  juice: -1, fall: -1, fallN: 0, knobs: 0, raised: 0, u: -1, sipW: 0, toastW: 0 });
const POSE = PEOPLE.map(mkPose);
const BLINK = [7, 9, 8, 10, 6, 9, 8, 7];
function pose(i, t, o) {
  const p = PEOPLE[i];
  const lg1 = bump(11.0 + 0.1 * i, 11.5 + 0.1 * i, 14.4, 15.0, t);
  const cW = i === WINNER ? 0 : bump(32.2, 32.7, 33.8, 34.4, t), wW = i === WINNER ? bump(31.4, 31.9, 33.9, 34.6, t) : 0;
  const lg = Math.max(lg1, cW * 0.9, wW);
  let rx = 34, ry = 6, lx = -64, ly = 6, item = 0, itemS = 1, itemRot = 0, gAway = 0, gTilt = 0;
  o.knobs = 0; o.raised = 0; o.juice = -1; o.fall = -1; o.sipW = 0;
  // toast: left hand lifts the glass
  const g = bump(7.6 + 0.12 * i, 8.6 + 0.12 * i, 14.4 + 0.1 * i, 15.4 + 0.1 * i, t);
  o.toastW = g;
  if (g > 0) { lx = lerp(lx, -72 + 2 * per(54, t, i), g); ly = lerp(ly, -118 + 2 * per(72, t, i * 2), g); gTilt = 0.12 * per(36, t, i) * g; }
  // sip (two men, early)
  if (i === 2 || i === 5) { const s = bump(3.2, 3.8, 4.2, 4.8, t); if (s > 0) { lx = lerp(lx, -30, s); ly = lerp(ly, -148, s); gTilt = 0.7 * s; o.sipW = s; } }
  // passing the platter between 3 and 4
  const plx = X3 + (X4 - X3) * (sm(1.5, 3.2, t) - sm(33.4, 35.1, t));
  if (i === 3) { const w = Math.min(1, bump(1.3, 1.8, 2.7, 3.2, t) + bump(34.0, 34.5, 35.2, 35.7, t)); if (w > 0) { rx = lerp(rx, plx - X3 - 26, w); ry = lerp(ry, 44, w); } }
  if (i === 4) { const w = Math.min(1, bump(2.2, 2.7, 3.3, 3.8, t) + bump(33.2, 33.7, 34.5, 35.0, t)); if (w > 0) { lx = lerp(lx, plx - X4 + 26, w); ly = lerp(ly, 44, w); gAway = Math.max(gAway, w); } }
  // leader raises a khinkali (held by the knob) for the toast
  if (i === 0) {
    const r = bump(5.8, 7.0, 14.2, 15.4, t);
    if (r > 0) { rx = lerp(rx, 80, r); ry = lerp(ry, -205, r); item = 1; o.raised = r; itemS = t < 14.2 ? sm(5.8, 6.4, t) : 1 - sm(14.6, 15.6, t); }
  }
  // applause (everyone but the winner)
  if (cW > 0) {
    const cl = 0.5 + 0.5 * per(108, t, 0);
    rx = lerp(rx, 6 + 16 * cl, cW); ry = lerp(ry, -84, cW); lx = lerp(lx, -6 - 16 * cl, cW); ly = lerp(ly, -84, cW); gAway = Math.max(gAway, cW);
  }
  // winner: both arms up, a knob in each hand
  if (wW > 0) {
    rx = lerp(rx, 66, wW); ry = lerp(ry, -212 + 4 * per(108, t, 1), wW); lx = lerp(lx, -66, wW); ly = lerp(ly, -212 + 4 * per(108, t, 2.4), wW); gAway = Math.max(gAway, wW); o.knobs = wW;
  }
  // bite cycle (right hand, whole khinkali by the knob)
  const u = biteAt(i, t); o.u = u;
  let mouth = 0;
  if (u >= 0) {
    const k = sm(0, 0.28, u) * (1 - sm(0.6, 0.85, u));
    rx = lerp(34, 24, k) + 12 * Math.sin(Math.PI * k); ry = lerp(6, -166, k);
    item = u < 0.32 ? 1 : u < 0.62 ? 2 : u < 0.85 ? 3 : 0; itemS = sm(0, 0.12, u); itemRot = 0.8 * k;
    if (u < 0.3 && u > 0.18) mouth = 3; else if (u >= 0.3 && u < 0.62) mouth = per(108, t, i) > 0 ? 1 : 0;
    if (u >= 0.32 && u < 0.62) o.juice = (u - 0.32) / 0.3;
    if (u >= 0.85) { o.fall = (u - 0.85) / 0.15; o.fallN = Math.min(PILE.length - 1, cnt(i, t)); }
    if (u >= 0.62 && u < 0.85) itemS = 1;
  }
  if (i === 0 && o.raised > 0 && u < 0) { /* leader keeps the raised khinkali */ }
  if (lg > 0.5) mouth = 2; else if (i === 0 && mouth === 0 && bump(6.6, 6.9, 10.0, 10.3, t) > 0.5) mouth = per(108, t, 0.3) > 0 ? 4 : 0;
  const bl = ((t * BLINK[i] / L + i * 0.13) % 1) < 0.07;
  o.rx = rx; o.ry = ry; o.lx = lx; o.ly = ly; o.item = item; o.itemS = itemS; o.itemRot = itemRot; o.gTilt = gTilt;
  o.gAway = sm(0, 0.4, gAway); o.mouth = mouth; o.eyes = lg > 0.5 ? 2 : bl ? 1 : 0; o.brow = lg * 2;
  const lk = i > 0 ? bump(6.4, 7.3, 14.6, 15.5, t) : 0; o.look = -lk;
  o.headRot = 0.025 * per(3 + (i % 3), t, i) - 0.12 * lk + 0.06 * lg * per(72, t, i);
  o.bodyY = -3 * lg * (0.5 + 0.5 * per(144, t, i));
  return o;
}

/* ------------------------------------------------------------------ painters */
function knob(c, x, y, k = 1) {
  c.fillStyle = DOUGH; c.strokeStyle = DOUGH_E; c.lineWidth = 1;
  c.beginPath(); c.ellipse(x, y, 3.6 * k, 4.4 * k, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - 2 * k, y - 1.5 * k); c.lineTo(x + 2 * k, y + 0.5 * k); c.moveTo(x - 1.5 * k, y + 1.5 * k); c.lineTo(x + 1.5 * k, y - 2.2 * k); c.stroke();
}
/** Khinkali held by the knob at (x,y) (body hangs below). bit: 0 whole, 1 bitten. rot swings the body about the knob. */
function kh(c, x, y, r, bit, rot) {
  c.save(); c.translate(x, y); if (rot) c.rotate(rot);
  c.fillStyle = DOUGH; c.strokeStyle = DOUGH_E; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(0, 0.2 * r); c.bezierCurveTo(r * 0.95, 0.4 * r, r * 1.25, 1.5 * r, 0, 2.05 * r); c.bezierCurveTo(-r * 1.25, 1.5 * r, -r * 0.95, 0.4 * r, 0, 0.2 * r); c.closePath(); c.fill(); c.stroke();
  c.lineWidth = 1; c.globalAlpha = 0.75; c.beginPath();
  for (let k = -2; k <= 2; k++) { c.moveTo(0, 0.28 * r); c.quadraticCurveTo(k * r * 0.42, 0.7 * r, k * r * 0.5, 1.15 * r); }
  c.stroke(); c.globalAlpha = 1;
  c.beginPath(); c.ellipse(0, -0.05 * r, 0.3 * r, 0.4 * r, 0, 0, TAU); c.fill(); c.stroke();
  if (bit) { c.fillStyle = BROTH; c.beginPath(); c.arc(-0.78 * r, 1.15 * r, 0.5 * r, 0, TAU); c.fill(); c.stroke(); }
  c.restore();
}
function glass(c, x, y, tilt, lemon) {            // (x,y) = centre of the glass; tea or lemonade in an istikan
  c.save(); c.translate(x, y); c.rotate(tilt);
  c.beginPath(); c.moveTo(-9, -16); c.quadraticCurveTo(-10, 0, -6.5, 14); c.lineTo(6.5, 14); c.quadraticCurveTo(10, 0, 9, -16); c.closePath();
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
  c.beginPath(); c.moveTo(-8.4, -8); c.quadraticCurveTo(-9, 2, -6, 13); c.lineTo(6, 13); c.quadraticCurveTo(9, 2, 8.4, -8); c.closePath();
  c.fillStyle = lemon ? '#F1E27A' : '#B5651F'; c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1;
  c.strokeStyle = C.primary; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-9, -16); c.quadraticCurveTo(-10, 0, -6.5, 14); c.lineTo(6.5, 14); c.quadraticCurveTo(10, 0, 9, -16); c.stroke();
  c.restore();
}
function star4(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r, y); c.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r);
  c.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r, y); c.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r); c.fill();
}
function steam(c, x, y, t, seed, a, h) {
  c.strokeStyle = C.white; c.lineWidth = 3; c.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const dx = (k - 1) * 9, w = per(4 + k, t, seed + k * 2), w2 = per(6 + k, t, seed + k);
    c.globalAlpha = a * (0.55 - k * 0.1);
    c.beginPath(); c.moveTo(x + dx, y); c.bezierCurveTo(x + dx + 8 * w, y - h * 0.35, x + dx - 8 * w2, y - h * 0.7, x + dx + 5 * w, y - h); c.stroke();
  }
  c.globalAlpha = 1;
}
// IK for a two-segment arm; elbow is the lower of the two solutions. Result in IKR.
const IKR = { ex: 0, ey: 0, hx: 0, hy: 0 };
function ik(sx, sy, hx, hy) {
  let dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy); const R = AL1 + AL2 - 1;
  if (d > R) { hx = sx + dx * R / d; hy = sy + dy * R / d; dx = hx - sx; dy = hy - sy; d = R; }
  if (d < 30) { const k = 30 / Math.max(d, 1); hx = sx + dx * k; hy = sy + dy * k; dx = hx - sx; dy = hy - sy; d = 30; }
  const a = (AL1 * AL1 - AL2 * AL2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, AL1 * AL1 - a * a)), ux = dx / d, uy = dy / d;
  let ex = sx + ux * a - uy * h, ey = sy + uy * a + ux * h; const ex2 = sx + ux * a + uy * h, ey2 = sy + uy * a - ux * h;
  if (ey2 > ey) { ex = ex2; ey = ey2; }
  IKR.ex = ex; IKR.ey = ey; IKR.hx = hx; IKR.hy = hy;
}
function sleeve(c, sx, sy, col) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = shade(col, 0.7); c.lineWidth = 17; c.beginPath(); c.moveTo(sx, sy); c.lineTo(IKR.ex, IKR.ey); c.lineTo(IKR.hx, IKR.hy); c.stroke();
  c.strokeStyle = col; c.lineWidth = 13.5; c.stroke();
}
function hand(c, p) { c.fillStyle = p.skin; c.beginPath(); c.arc(IKR.hx, IKR.hy, 8.5, 0, TAU); c.fill(); c.strokeStyle = 'rgba(42,24,56,0.35)'; c.lineWidth = 1; c.stroke(); }

function headDraw(c, p, o) {
  const R = 31 * p.hr, S = INK;
  c.fillStyle = p.skin; c.strokeStyle = 'rgba(42,24,56,0.35)'; c.lineWidth = 1.4;
  c.beginPath(); c.arc(-R, 2, 6, 0, TAU); c.arc(R, 2, 6, 0, TAU); c.fill();
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.stroke();
  // hair
  c.fillStyle = p.hair;
  const cap = (k) => { c.beginPath(); c.arc(0, 0, R * 1.04, Math.PI * 1.07, Math.PI * 1.93); c.quadraticCurveTo(0, -R * k, -R * 0.98, -R * 0.3); c.fill(); };
  if (p.hs === 0) cap(0.5); else if (p.hs === 3) { cap(0.42); c.beginPath(); c.moveTo(-R * 0.1, -R * 0.98); c.quadraticCurveTo(R * 0.7, -R * 0.8, R * 0.98, -R * 0.2); c.quadraticCurveTo(R * 0.3, -R * 0.6, -R * 0.1, -R * 0.98); c.fill(); }
  else if (p.hs === 4) { c.globalAlpha = 0.6; cap(0.58); c.globalAlpha = 1; }
  else if (p.hs === 5) { cap(0.5); c.beginPath(); c.ellipse(R * 0.25, -R * 1.02, R * 0.62, R * 0.28, -0.15, 0, TAU); c.fill(); }
  else if (p.hs === 2) { for (let k = 0; k < 9; k++) { const a = Math.PI * (1.05 + 0.1 * k); c.beginPath(); c.arc(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, R * 0.26, 0, TAU); c.fill(); } cap(0.5); }
  else if (p.hs === 1) { c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(-R * 0.28, -R * 0.62, R * 0.2, R * 0.1, -0.5, 0, TAU); c.fill(); }   // bald: scalp shine only
  // beard behind the mouth
  if (p.beard === 2 || p.beard === 1) {
    c.globalAlpha = p.beard === 1 ? (p.ba || 0.28) : 1; c.fillStyle = p.bc || p.hair;
    c.beginPath(); c.arc(0, 0, R * 1.02, Math.PI * 0.1, Math.PI * 0.9); c.quadraticCurveTo(0, p.beard === 2 ? R * 0.05 : R * 0.2, R * 0.97 * Math.cos(Math.PI * 0.1), R * 1.02 * Math.sin(Math.PI * 0.1)); c.fill();
    if (p.bc) { c.strokeStyle = 'rgba(120,110,120,0.6)'; c.lineWidth = 1.2; c.stroke(); }   // white beard needs a thin outline against skin
    c.globalAlpha = 1;
  }
  // eyes and brows
  const ex = 11 * p.hr, ey = -3, sh = o.look * 2.2;
  c.strokeStyle = S; c.fillStyle = S; c.lineWidth = 2.2; c.lineCap = 'round';
  if (o.eyes === 0) { c.beginPath(); c.arc(-ex + sh, ey, 2.7, 0, TAU); c.arc(ex + sh, ey, 2.7, 0, TAU); c.fill(); c.fillStyle = C.white; c.beginPath(); c.arc(-ex + sh + 0.9, ey - 0.9, 0.9, 0, TAU); c.arc(ex + sh + 0.9, ey - 0.9, 0.9, 0, TAU); c.fill(); }
  else if (o.eyes === 1) { c.beginPath(); c.moveTo(-ex - 3, ey); c.lineTo(-ex + 3, ey); c.moveTo(ex - 3, ey); c.lineTo(ex + 3, ey); c.stroke(); }
  else { c.beginPath(); c.arc(-ex, ey + 2, 4, Math.PI * 1.1, Math.PI * 1.9); c.moveTo(ex + 4 * Math.cos(Math.PI * 1.1), ey + 2 + 4 * Math.sin(Math.PI * 1.1)); c.arc(ex, ey + 2, 4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  c.strokeStyle = p.hs === 1 ? p.hair : (p.hair === '#B9B4C0' ? '#8B8795' : p.hair); c.lineWidth = 2.6;
  const bu = o.brow;
  c.beginPath(); c.moveTo(-ex - 5, ey - 8 - bu); c.lineTo(-ex + 5, ey - 9 - bu); c.moveTo(ex - 5, ey - 9 - bu); c.lineTo(ex + 5, ey - 8 - bu); c.stroke();
  if (p.gl) { c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(-ex + sh * 0.5, ey, 8.6, 0, TAU); c.moveTo(ex + 8.6 + sh * 0.5, ey); c.arc(ex + sh * 0.5, ey, 8.6, 0, TAU); c.moveTo(-ex + 8.6, ey); c.lineTo(ex - 8.6, ey); c.stroke(); }
  // nose
  c.strokeStyle = 'rgba(42,24,56,0.45)'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-2, 3); c.quadraticCurveTo(0, 8, 3, 6.5); c.stroke();
  // moustache
  if (p.beard === 3) { c.fillStyle = p.hair; c.beginPath(); c.ellipse(-6.5, 9.5, 7.5, 3.2, 0.3, 0, TAU); c.ellipse(6.5, 9.5, 7.5, 3.2, -0.3, 0, TAU); c.fill(); }
  // mouth
  c.strokeStyle = S; c.fillStyle = INK; c.lineWidth = 2.2;
  const m = o.mouth;
  if (m === 0) { c.beginPath(); c.arc(0, 8.5, 8, 0.25, Math.PI - 0.25); c.stroke(); }
  else if (m === 1) { c.beginPath(); c.ellipse(0, 14.5, 5, 3, 0, 0, TAU); c.fill(); }
  else if (m === 2) { c.beginPath(); c.arc(0, 9.5, 11, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = '#E27C8D'; c.beginPath(); c.ellipse(0, 17.5, 5.5, 3, 0, 0, TAU); c.fill(); }
  else if (m === 3) { c.beginPath(); c.ellipse(0, 14.5, 8.5, 6.5, 0, 0, TAU); c.fill(); }
  else { c.beginPath(); c.ellipse(0, 14.5, 5, 4, 0, 0, TAU); c.fill(); }
  // hats
  if (p.hat === 1) {
    c.fillStyle = C.primary; c.strokeStyle = C.silver; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-R * 1.0, -R * 0.38); c.quadraticCurveTo(-R * 0.7, -R * 1.75, R * 0.6, -R * 1.55); c.quadraticCurveTo(R * 0.95, -R * 1.0, R * 1.0, -R * 0.38); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = C.white; c.beginPath(); c.roundRect(-R * 1.06, -R * 0.56, R * 2.12, R * 0.3, 6); c.fill(); c.beginPath(); c.arc(R * 0.6, -R * 1.55, R * 0.18, 0, TAU); c.fill();
  } else if (p.hat === 2) {
    c.fillStyle = C.hlYellow; c.strokeStyle = shade(C.hlYellow, 0.6); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-R * 0.72, -R * 0.78); c.lineTo(-R * 0.76, -R * 1.42); c.lineTo(-R * 0.38, -R * 1.08); c.lineTo(0, -R * 1.52); c.lineTo(R * 0.38, -R * 1.08); c.lineTo(R * 0.76, -R * 1.42); c.lineTo(R * 0.72, -R * 0.78); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = C.blue; c.beginPath(); c.arc(0, -R * 1.05, 3.2, 0, TAU); c.fill();
  }
}

function bodyDraw(c, p, o) {
  const bw = p.bw;
  c.save(); c.translate(0, o.bodyY);
  c.fillStyle = p.shirt; c.strokeStyle = shade(p.shirt, 0.65); c.lineWidth = 2;
  c.beginPath(); c.moveTo(-bw, 8); c.lineTo(-bw, -90); c.quadraticCurveTo(-bw, -122, -bw * 0.55, -124); c.lineTo(bw * 0.55, -124); c.quadraticCurveTo(bw, -122, bw, -90); c.lineTo(bw, 8); c.closePath(); c.fill(); c.stroke();
  if (p.shirt === shade(C.primary, 0.8)) { c.strokeStyle = rgba(C.white, 0.22); c.lineWidth = 3; c.beginPath(); for (let x = -bw + 12; x < bw; x += 14) { c.moveTo(x, -118); c.lineTo(x, 6); } c.stroke(); }
  // neck and collar
  c.fillStyle = p.skin; c.beginPath(); c.roundRect(-9, -140, 18, 22, 4); c.fill();
  c.fillStyle = C.white; c.strokeStyle = 'rgba(42,24,56,0.25)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(-14, -124); c.lineTo(0, -98); c.lineTo(14, -124); c.lineTo(8, -126); c.lineTo(0, -116); c.lineTo(-8, -126); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = p.skin; c.beginPath(); c.moveTo(-8, -124); c.lineTo(0, -108); c.lineTo(8, -124); c.closePath(); c.fill();
  if (p.tie) { c.fillStyle = p.tie; c.beginPath(); c.moveTo(-5, -112); c.lineTo(5, -112); c.lineTo(8, -70); c.lineTo(0, -62); c.lineTo(-8, -70); c.closePath(); c.fill(); }
  else { c.fillStyle = shade(p.shirt, 0.7); for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(0, -96 + k * 24, 2.2, 0, TAU); c.fill(); } }
  // head on the neck pivot
  c.translate(0, -136); c.rotate(o.headRot); c.translate(0, -22);
  headDraw(c, p, o);
  c.restore();
}

function plateDraw(c, i, t, o, pa) {
  c.fillStyle = C.white; c.strokeStyle = C.silver; c.lineWidth = 2; c.beginPath(); c.ellipse(6, 18, 44, 10.5, 0, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = rgba(C.primary, 0.45); c.lineWidth = 1.4; c.beginPath(); c.ellipse(6, 18, 37, 7.6, 0, 0, TAU); c.stroke();
  kh(c, 22, 3, 8.5, 0, 0); kh(c, 38, 3.5, 8.5, 0, 0);
  const n = cnt(i, o.t);
  c.globalAlpha = pa;
  for (let k = 0; k < n && k < PILE.length; k++) knob(c, PILE[k][0], PILE[k][1], 1);
  c.globalAlpha = 1;
}

/* ------------------------------------------------------------------ the scene */
export default function khinkali(shared) {
  const rand = mulberry32(3303);
  let W = 0, H = 0, s = 1, ox = 0, oy = 0, back = null, front = null, tcv = null, fx = 0, fy = 0, tx = 0, ty = 0, built = false, st = 0, titleFont = false, frame = 0;
  const FLAKES = []; for (let k = 0; k < 70; k++) FLAKES.push({ x: rand(), y: rand(), m: 2 + (k % 3), n: 2 + (k % 4), ph: rand() * TAU, r: 1.2 + rand() * 1.6 });
  const CONF = []; for (let k = 0; k < 80; k++) CONF.push({ x: 40 + rand() * 1480, ts: (k < 40 ? 10.0 : 31.4) + (k % 10) * 0.1, ph: rand() * TAU, col: k % 6 === 5 ? C.hlYellow : [C.white, C.blue, C.mid, C.silver, C.primary][k % 5], r: 0 });
  const TLIGHTS = []; for (let k = 0; k < 22; k++) { const y = 270 + rand() * 450, hw = 20 + (y - 235) * 0.2; TLIGHTS.push({ x: 1440 + (rand() * 2 - 1) * hw * 0.85, y, c: k % 6 === 5 ? C.hlYellow : [C.white, C.blue, C.silver, C.mid, C.white][k % 5], n: 2 + (k % 5), ph: rand() * TAU }); }
  const BULBS = []; for (let k = 0; k < 24; k++) { const seg = (k / 8) | 0, u = ((k % 8) + 0.5) / 8 * 2 - 1; BULBS.push({ x: seg * 520 + (u + 1) * 260, y: 22 + 40 * (1 - u * u) + 6, c: k % 6 === 5 ? C.hlYellow : [C.white, C.blue, C.silver, C.mid][k % 4], n: 3 + (k % 4), ph: k * 0.9 }); }
  const WIN = { x: 540, y: 110, w: 340, h: 230 };

  function layout(w, h) {
    // title pill (baked), fitted to the width
    const c0 = g2(mk(8, 8)); c0.font = '700 100px ' + FONT; const m100 = c0.measureText('Cyber Security Section').width;
    const fs = Math.min(h * 0.072, (w * 0.95) / (m100 / 100 + 1.4));
    const pw = Math.ceil(m100 * fs / 100 + fs * 1.4), ph = Math.ceil(fs * 1.7);
    freeCanvas(tcv); tcv = mk(pw, ph); const c = g2(tcv);
    c.fillStyle = rgba(C.primary, 0.95); c.beginPath(); c.roundRect(2, 2, pw - 4, ph - 4, (ph - 4) / 2); c.fill();
    c.strokeStyle = rgba(C.white, 0.55); c.lineWidth = Math.max(2, fs * 0.04); c.stroke();
    c.font = '700 ' + fs + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = C.white; c.fillText('Cyber Security Section', pw / 2, ph / 2 + fs * 0.03);
    titleFont = typeof document !== 'undefined' && document.fonts ? document.fonts.check('700 20px "Lota Grotesque"') : true;
    tx = Math.round((w - pw) / 2); ty = Math.round(h * 0.022);
    const top = ty + ph + h * 0.012, avail = h - top - h * 0.005;
    const bx = safeBox(w, h, CW, CHU + 130);                  // v3.3.1: keep the table, tree and gifts clear of the brand card (M1)
    const availB = bx.h - top - bx.h * 0.005;
    s = Math.min(bx.w / CW, availB / CHU); ox = (bx.w - CW * s) / 2; oy = top + Math.max(0, (availB - CHU * s) * 0.3);   // tall screens: scene sits close under the title, floor takes the rest
  }
  function build(w, h) {
    W = w; H = h; layout(w, h);
    freeCanvas(back); freeCanvas(front); back = mk(W, H); front = mk(Math.ceil(1330 * s) - Math.floor(20 * s) + 2, Math.ceil(190 * s) + 2);
    paintBack(g2(back)); fx = ox + Math.floor(20 * s); fy = oy + 625 * s; paintFront(g2(front));
    built = true;
  }
  function T(c) { c.setTransform(s, 0, 0, s, ox, oy); }

  function paintBack(c) {
    const fl = oy + FLOOR * s;
    let g = c.createLinearGradient(0, 0, 0, fl); g.addColorStop(0, mix(C.mid, C.white, 0.72)); g.addColorStop(1, mix(C.mid, C.white, 0.5)); c.fillStyle = g; c.fillRect(0, 0, W, fl);
    T(c);
    // wainscot, rail, floor
    const wl = -ox / s, wr = (W - ox) / s;
    c.fillStyle = shade(C.mid, 0.78); c.fillRect(wl, 560, wr - wl, FLOOR - 560); c.fillStyle = mix(C.mid, C.white, 0.35); c.fillRect(wl, 556, wr - wl, 8);
    c.strokeStyle = rgba(C.white, 0.14); c.lineWidth = 2; c.beginPath(); for (let x = Math.floor(wl / 120) * 120; x < wr; x += 120) { c.moveTo(x, 580); c.lineTo(x, FLOOR - 14); } c.stroke();
    c.fillStyle = WOOD; c.fillRect(wl, FLOOR, wr - wl, 4000); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.beginPath();
    for (let y = FLOOR + 40; y < FLOOR + 400; y += 46) { c.moveTo(wl, y); c.lineTo(wr, y); } c.stroke();
    c.fillStyle = shade(C.primary, 0.5); c.fillRect(wl, FLOOR - 6, wr - wl, 8);
    // window: night, moon, pines, sill, curtains
    const w = WIN; c.save(); c.beginPath(); c.rect(w.x, w.y, w.w, w.h); c.clip();
    g = c.createLinearGradient(0, w.y, 0, w.y + w.h); g.addColorStop(0, shade(C.primary, 0.42)); g.addColorStop(0.7, C.primary); g.addColorStop(1, C.mid); c.fillStyle = g; c.fillRect(w.x, w.y, w.w, w.h);
    c.fillStyle = mix(C.silver, C.white, 0.6); c.beginPath(); c.arc(w.x + 270, w.y + 62, 24, 0, TAU); c.fill(); c.fillStyle = shade(C.primary, 0.42); c.beginPath(); c.arc(w.x + 281, w.y + 56, 21, 0, TAU); c.fill();
    c.fillStyle = C.white; for (let k = 0; k < 18; k++) c.fillRect(w.x + ((k * 97) % 330) + 4, w.y + ((k * 53) % 120) + 8, 2, 2);
    c.fillStyle = shade(C.primary, 0.3); for (let k = 0; k < 7; k++) { const px = w.x + 24 + k * 52, ph2 = 50 + (k % 3) * 14; c.beginPath(); c.moveTo(px, w.y + w.h - ph2 - 20); c.lineTo(px + 24, w.y + w.h - 12); c.lineTo(px - 24, w.y + w.h - 12); c.fill(); }
    c.fillStyle = C.silver; c.beginPath(); c.moveTo(w.x, w.y + w.h); c.lineTo(w.x, w.y + w.h - 26); c.quadraticCurveTo(w.x + 170, w.y + w.h - 44, w.x + w.w, w.y + w.h - 24); c.lineTo(w.x + w.w, w.y + w.h); c.fill();
    c.restore();
    c.strokeStyle = C.white; c.lineWidth = 10; c.strokeRect(w.x - 5, w.y - 5, w.w + 10, w.h + 10); c.fillStyle = C.white; c.fillRect(w.x - 16, w.y + w.h + 5, w.w + 32, 12);
    for (const side of [-1, 1]) {                           // curtains outside the glass
      const x0 = side < 0 ? w.x - 78 : w.x + w.w + 12, cx0 = side < 0 ? x0 : x0;
      c.fillStyle = C.mid; c.beginPath(); c.moveTo(cx0, w.y - 18); c.lineTo(cx0 + 66, w.y - 18); c.lineTo(cx0 + 66, w.y + w.h + 6); c.quadraticCurveTo(cx0 + 33, w.y + w.h - 14, cx0, w.y + w.h + 6); c.closePath(); c.fill();
      c.strokeStyle = rgba(C.primary, 0.35); c.lineWidth = 3; c.beginPath(); for (let k = 1; k < 4; k++) { c.moveTo(cx0 + k * 16.5, w.y - 18); c.lineTo(cx0 + k * 16.5, w.y + w.h); } c.stroke();
    }
    c.fillStyle = shade(C.primary, 0.6); c.fillRect(w.x - 96, w.y - 30, w.w + 192, 12);
    // clock (23:58)
    c.fillStyle = C.white; c.strokeStyle = C.primary; c.lineWidth = 9; c.beginPath(); c.arc(1180, 190, 56, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = C.primary; c.lineWidth = 3; for (let k = 0; k < 12; k++) { const a = k * TAU / 12; c.beginPath(); c.moveTo(1180 + Math.cos(a) * 44, 190 + Math.sin(a) * 44); c.lineTo(1180 + Math.cos(a) * 50, 190 + Math.sin(a) * 50); c.stroke(); }
    c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(1180, 190); c.lineTo(1180 - 12, 190 - 26); c.moveTo(1180, 190); c.lineTo(1180 - 8, 190 - 40); c.stroke();
    // garland rope
    c.strokeStyle = shade(C.hlGreen, 0.4); c.lineWidth = 4; c.beginPath(); for (let sg = 0; sg < 3; sg++) { c.moveTo(sg * 520, 22); c.quadraticCurveTo(sg * 520 + 260, 22 + 80, sg * 520 + 520, 22); } c.stroke();
    // tree
    const gr = shade(C.hlGreen, 0.38), gr2 = shade(C.hlGreen, 0.3);
    c.fillStyle = WOOD; c.fillRect(1425, 735, 30, 60);
    const tier = (ay, by, hw, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(1440, ay); c.quadraticCurveTo(1440 + hw * 0.4, (ay + by) / 2, 1440 + hw, by); c.quadraticCurveTo(1440, by + 16, 1440 - hw, by); c.quadraticCurveTo(1440 - hw * 0.4, (ay + by) / 2, 1440, ay); c.fill(); };
    tier(430, 735, 118, gr2); tier(320, 560, 94, gr); tier(235, 400, 70, gr2);
    c.strokeStyle = rgba(C.white, 0.7); c.lineWidth = 3; c.beginPath(); for (const [y, hw] of [[380, 52], [500, 76], [650, 100]]) { c.moveTo(1440 - hw, y + 8); c.quadraticCurveTo(1440, y + 40, 1440 + hw, y + 8); } c.stroke();
    c.fillStyle = C.hlYellow; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 9 : 20, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(1440 + Math.cos(a) * r, 232 + Math.sin(a) * r); } c.closePath(); c.fill();
    const gift = (x, y, w2, h2, col) => { c.fillStyle = col; c.fillRect(x, y, w2, h2); c.fillStyle = C.white; c.fillRect(x + w2 / 2 - 3, y, 6, h2); c.fillRect(x, y + h2 * 0.35, w2, 6); };
    gift(1340, 760, 44, 40, C.blue); gift(1396, 772, 34, 28, C.silver); gift(1486, 756, 54, 44, C.mid);
    // chairs
    for (let i = 0; i < N; i++) {
      const p = PEOPLE[i], k = p.sc, bw = p.bw * 0.82 * k, top = SEAT - (i === 0 ? 168 : 128) * k;
      c.fillStyle = i === 0 ? shade(C.primary, 0.55) : WOOD; c.beginPath(); c.roundRect(p.x - bw, top, bw * 2, SEAT - top - 6, 14); c.fill();
      c.fillStyle = rgba(C.white, 0.12); c.fillRect(p.x - bw + 6, top + 6, bw * 2 - 12, 6);
      if (i === 0) { c.fillStyle = C.hlYellow; c.beginPath(); c.arc(p.x - bw + 8, top, 7, 0, TAU); c.arc(p.x + bw - 8, top, 7, 0, TAU); c.fill(); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  function paintFront(c) {
    c.setTransform(s, 0, 0, s, -Math.floor(20 * s), -625 * s);
    // top (trapezoid), apron, border, scallops
    c.fillStyle = mix(C.silver, C.white, 0.5); c.beginPath(); c.moveTo(70, 630); c.lineTo(1280, 630); c.lineTo(1310, 700); c.lineTo(40, 700); c.closePath(); c.fill();
    c.strokeStyle = rgba(C.mid, 0.5); c.lineWidth = 2; c.stroke();
    c.fillStyle = C.white; c.fillRect(40, 700, 1270, 100);
    const g = c.createLinearGradient(0, 700, 0, 800); g.addColorStop(0, rgba(C.mid, 0.16)); g.addColorStop(1, rgba(C.mid, 0)); c.fillStyle = g; c.fillRect(40, 700, 1270, 100);
    c.strokeStyle = rgba(C.mid, 0.25); c.lineWidth = 2; c.beginPath(); for (let x = 70; x < 1310; x += 60) { c.moveTo(x, 702); c.lineTo(x, 796); } c.stroke();
    c.fillStyle = C.primary; c.fillRect(40, 776, 1270, 10);
    c.fillStyle = C.white; c.strokeStyle = C.primary; c.lineWidth = 2; for (let x = 40; x < 1300; x += 30) { c.beginPath(); c.arc(x + 15, 786, 15, 0, Math.PI); c.fill(); c.stroke(); }
    c.fillStyle = C.primary; c.fillRect(40, 698, 1270, 4);
    // small decorations on the far edge (between the men)
    const GAPS = [235, 405, 555, 705, 855, 1005, 1155];
    for (let k = 0; k < GAPS.length; k++) {
      const x = GAPS[k], y = 646, kind = k % 4;
      if (kind === 0) { c.fillStyle = C.white; c.fillRect(x - 5, y - 24, 10, 26); c.fillStyle = C.primary; c.fillRect(x - 5, y - 8, 10, 3); }          // candle (flame is dynamic)
      else if (kind === 1) { c.fillStyle = shade(C.hlGreen, 0.4); c.beginPath(); c.moveTo(x, y - 34); c.lineTo(x + 13, y - 4); c.lineTo(x - 13, y - 4); c.fill(); c.fillStyle = C.white; c.fillRect(x - 2, y - 4, 4, 5); c.fillStyle = C.hlYellow; c.beginPath(); c.arc(x, y - 34, 3, 0, TAU); c.fill(); }
      else if (kind === 2) { c.fillStyle = k === 2 ? C.blue : C.mid; c.fillRect(x - 11, y - 20, 22, 20); c.fillStyle = C.white; c.fillRect(x - 2, y - 20, 4, 20); c.fillRect(x - 11, y - 12, 22, 3); }
      else { c.fillStyle = C.white; c.beginPath(); c.ellipse(x, y - 3, 14, 6, 0, 0, Math.PI); c.fill(); c.strokeStyle = C.silver; c.lineWidth = 1; c.stroke(); c.fillStyle = C.hlOrange; for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(x - 8 + q * 8, y - 8 + (q === 1 ? -3 : 0), 5, 0, TAU); c.fill(); } }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  const FLAME = [[235, 622], [855, 622]];

  function curT() { return isCalm() ? CALM_T : st; }
  function render(ctx, t, calm) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(back, 0, 0); ctx.drawImage(tcv, tx, ty);
    T(ctx);
    // window snow + mullions, garland bulbs, tree lights
    ctx.save(); ctx.beginPath(); ctx.rect(WIN.x, WIN.y, WIN.w, WIN.h); ctx.clip(); ctx.fillStyle = C.white; ctx.globalAlpha = 0.9;
    for (let k = 0; k < FLAKES.length; k++) {
      const f = FLAKES[k], tt = calm ? CALM_T : t;
      const y = ((f.y * WIN.h + f.m * WIN.h * tt / L) % WIN.h), x = f.x * WIN.w + 7 * per(f.n, tt, f.ph);
      ctx.fillRect(WIN.x + x, WIN.y + y, f.r, f.r);
    }
    ctx.globalAlpha = 1; ctx.restore();
    ctx.strokeStyle = C.white; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(WIN.x + WIN.w / 2, WIN.y); ctx.lineTo(WIN.x + WIN.w / 2, WIN.y + WIN.h); ctx.moveTo(WIN.x, WIN.y + WIN.h * 0.45); ctx.lineTo(WIN.x + WIN.w, WIN.y + WIN.h * 0.45); ctx.stroke();
    for (let k = 0; k < BULBS.length; k++) { const b = BULBS[k], a = calm ? 0.9 : 0.65 + 0.3 * per(b.n, t, b.ph); ctx.fillStyle = b.c; ctx.globalAlpha = 0.25 * a; ctx.beginPath(); ctx.arc(b.x, b.y, 14, 0, TAU); ctx.fill(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, TAU); ctx.fill(); }
    for (let k = 0; k < TLIGHTS.length; k++) { const b = TLIGHTS[k], a = calm ? 0.9 : 0.6 + 0.35 * per(b.n, t, b.ph); ctx.fillStyle = b.c; ctx.globalAlpha = 0.25 * a; ctx.beginPath(); ctx.arc(b.x, b.y, 10, 0, TAU); ctx.fill(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(b.x, b.y, 4.2, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    // poses, then bodies (chair is in the back layer)
    for (let i = 0; i < N; i++) {
      const p = PEOPLE[i], o = POSE[i]; pose(i, t, o); o.t = t;
      ctx.save(); ctx.translate(p.x, SEAT); ctx.scale(p.sc, p.sc); bodyDraw(ctx, p, o); ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(front, fx, fy); T(ctx);
    // flames
    for (let k = 0; k < FLAME.length; k++) { const fx2 = FLAME[k][0], fy2 = FLAME[k][1], fl = calm ? 1 : 1 + 0.12 * per(90 + k * 7, t, k); ctx.fillStyle = C.hlOrange; ctx.beginPath(); ctx.ellipse(fx2, fy2, 4 * fl, 8 * fl, 0, 0, TAU); ctx.fill(); ctx.fillStyle = C.hlYellow; ctx.beginPath(); ctx.ellipse(fx2, fy2 + 2, 2, 4.5 * fl, 0, 0, TAU); ctx.fill(); }
    // serving platter (moves between the 3rd and 4th man)
    const plx = X3 + (X4 - X3) * (sm(1.5, 3.2, t) - sm(33.4, 35.1, t));
    ctx.fillStyle = C.silver; ctx.strokeStyle = C.mid; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(plx, SEAT + 52, 38, 9, 0, 0, TAU); ctx.fill(); ctx.stroke();
    for (let k = 0; k < 5; k++) kh(ctx, plx - 24 + k * 12, SEAT + 40, 6.5, 0, 0);
    if (!calm) steam(ctx, plx, SEAT + 36, t, 1, 0.8, 34); else { ctx.globalAlpha = 0.5; steam(ctx, plx, SEAT + 36, CALM_T, 1, 0.8, 34); ctx.globalAlpha = 1; }
    // front of each man: plate, juice, glass, arms, items
    for (let i = 0; i < N; i++) {
      const p = PEOPLE[i], o = POSE[i], bw = p.bw;
      ctx.save(); ctx.translate(p.x, SEAT); ctx.scale(p.sc, p.sc);
      plateDraw(ctx, i, t, o, 1 - sm(33.8, 34.8, t));
      if (o.juice >= 0) { ctx.fillStyle = BROTH; for (let k = 0; k < 3; k++) { const a = o.juice * 0.9 - k * 0.22; if (a > 0 && a < 0.6) { ctx.globalAlpha = 1 - a; ctx.beginPath(); ctx.ellipse(3 + k * 5, -140 + a / 0.6 * 150, 2, 3, 0, 0, TAU); ctx.fill(); } } ctx.globalAlpha = 1; }
      // left hand + glass
      const sxl = -(bw - 6), sxr = bw - 6, sy = -108 + o.bodyY;
      const gx = lerp(o.lx, -64, o.gAway), gy = lerp(o.ly, 6, o.gAway), gtl = o.gTilt * (1 - o.gAway);
      ik(sxl, sy, o.lx, o.ly); const lex = IKR.ex, ley = IKR.ey, lhx = IKR.hx, lhy = IKR.hy;
      glass(ctx, gx, gy, gtl, i % 2 === 1);
      IKR.ex = lex; IKR.ey = ley; IKR.hx = lhx; IKR.hy = lhy;
      sleeve(ctx, sxl, sy, p.shirt); hand(ctx, p);
      if (o.toastW > 0.9 && !calm && Math.abs(t - 10.35) < 0.45) star4(ctx, gx, gy - 24, 18 * (1 - Math.abs(t - 10.35) / 0.45), C.white);
      else if (o.toastW > 0.9 && calm) star4(ctx, gx, gy - 24, 12, C.white);
      // right arm, item, hand
      ik(sxr, sy, o.rx, o.ry); sleeve(ctx, sxr, sy, p.shirt);
      if (o.item && o.itemS > 0.01) {
        const r = 9 * o.itemS;
        if (o.item === 3) knob(ctx, IKR.hx, IKR.hy + 2, 1.3); else kh(ctx, IKR.hx, IKR.hy + 2, r, o.item === 2 ? 1 : 0, o.itemRot);
        if (o.item === 1 && o.raised > 0.8) steam(ctx, IKR.hx + 6, IKR.hy - 12, t, 3, 0.8 * o.raised, 30);
      }
      hand(ctx, p);
      if (o.knobs > 0.5) { knob(ctx, IKR.hx, IKR.hy - 10, 1.4); ik(sxl, sy, o.lx, o.ly); knob(ctx, IKR.hx, IKR.hy - 10, 1.4); }
      if (o.fall >= 0) { const n = o.fallN, tx2 = PILE[n][0], ty2 = PILE[n][1], k = o.fall; knob(ctx, lerp(34, tx2, k), lerp(6, ty2, k * k) - 8 * Math.sin(Math.PI * k), 1); }
      ctx.restore();
    }
    // score badges on the tablecloth, winner star
    const pa = bump(15.6, 16.2, 33.6, 34.6, t);
    if (pa > 0.01) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 22px ' + FONT;
      for (let i = 0; i < N; i++) {
        const p = PEOPLE[i], x = p.x, y = 742, k = 0.6 + 0.4 * pa, w = i === WINNER ? bump(31.8, 32.4, 33.9, 34.6, t) : 0;
        ctx.globalAlpha = pa; ctx.fillStyle = C.primary; ctx.beginPath(); ctx.arc(x, y, 19 * k, 0, TAU); ctx.fill();
        if (w > 0) { ctx.strokeStyle = C.hlYellow; ctx.lineWidth = 4; ctx.stroke(); }
        ctx.fillStyle = C.white; ctx.fillText(String(cnt(i, t)), x, y + 1);
        ctx.globalAlpha = 1;
        if (w > 0) star4(ctx, x, SEAT - 262 + 4 * per(36, t, 0), 20 * w, C.hlYellow);
      }
    }
    // confetti (two bursts) and nothing else over the people
    if (!calm) {
      for (let k = 0; k < CONF.length; k++) {
        const f = CONF[k], age = t - f.ts; if (age < 0 || age > 3.4) continue;
        ctx.save(); ctx.translate(f.x + 25 * Math.sin(age * 3 + f.ph), -20 + age * 260); ctx.rotate(age * 4 + f.ph); ctx.fillStyle = f.col; ctx.globalAlpha = Math.min(1, (3.4 - age) * 2); ctx.fillRect(-4, -2.5, 8, 5); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const inst = {
    name: 'khinkali', duration: 36000, warm: 0,
    init(ctx, w, h) { st = 0; build(w, h); },
    resize(w, h) { build(w, h); },
    update(dtRaw) {
      st = (st + clampDt(dtRaw * 1000)) % L; frame++;
      if (!titleFont && (frame % 30) === 0 && typeof document !== 'undefined' && document.fonts && document.fonts.check('700 20px "Lota Grotesque"')) build(W, H);   // brand font arrived late: re-bake the title
    },
    draw(ctx) { if (built) render(ctx, curT(), isCalm()); },
    dispose() { freeCanvas(back); freeCanvas(front); freeCanvas(tcv); back = front = tcv = null; built = false; if (globalThis.__khinkali === dbg) delete globalThis.__khinkali; },
  };
  const dbg = { L, N, WINNER, cnt, BITES, seek(t) { st = ((t % L) + L) % L; }, get t() { return st; }, get rasters() { return back ? 3 : 0; }, layout() { return { s, ox, oy, tx, ty, tw: tcv && tcv.width, th: tcv && tcv.height }; } };
  globalThis.__khinkali = dbg;
  return inst;
}

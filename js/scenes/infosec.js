// Scene `infosec` (v3.3 S3): "Information Security Section". NOT in the idle rotation; reachable only with ?scene=infosec&idle=1.
// Story (loop 20 s): in the office four colleagues work at their desks. Santa carries a big gift in from the right, puts it down, steps aside.
// The colleagues gather, one of them opens the lid and a burst of risk, audit and report documents flutters up and fades out.
// Everybody cheers. Then the lid closes, Santa picks the box up again and walks out to the right, the colleagues return to their desks.
// At T = 0 and T = 20 Santa and the box are outside the frame, the colleagues stand at their desks: the loop closes without a jump.
// Layer order: back raster (wall, window, shelf, garland, floor, rug, desks), colleagues and Santa (sorted by feet y), gift box (lid, light beam),
// documents, burst rays, title (shell). One bright element: the light that comes out of the gift.
import { THEME } from '../theme.js';
import { CO, FONT, TAU, YEL, ORG, DARK, clamp01, lerp, sstep, bump, mk, g2, freeCanvas, shade, mix, defineScene, backRaster, figure, putGlow, dimsOf, toLocal } from './v33kit.js';

const LOOP = 20, CALM_T = 11.5;
const FEET = 960, BOX_FEET = 985, GX = 940, BW = 190, BH = 130, LID_W = 206, LID_H = 30;
const SC_E = 1.5, SC_S = 1.6;
const NDOC = 42, DOC_W = 60, DOC_H = 76;
const EMP = [
  { kind: 'staff', t: 1, coat: CO.blue, hair: CO.primary, hat: 0, hx: 360, gx: 610, ly: FEET + 4 },
  { kind: 'staff', t: 0, coat: CO.silver, hair: CO.mid, hat: 1, hx: 520, gx: 740, ly: FEET - 6 },
  { kind: 'staff', t: 2, coat: CO.primary, hair: CO.mid, hat: 0, hx: 1380, gx: 1290, ly: FEET + 2 },
  { kind: 'staff', t: 0, coat: CO.blue, hair: CO.primary, hat: 1, hx: 1540, gx: 1420, ly: FEET - 4 },
];
const SANTA = { kind: 'santa', arm: 1.1 };
const OPENER = 1;                                   // the colleague (index) who opens the lid
const mkPose = () => ({ x: 0, y: FEET, s: SC_E, flip: 1, bob: 0, lean: 0, drop: 0, alpha: 1, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: 0, blush: 0, lx: undefined, ly: undefined, rx: undefined, ry: undefined, lwx: 0, lwy: 0, rwx: 0, rwy: 0 });
const POSE = EMP.map(mkPose), SPOSE = mkPose();
SPOSE.s = SC_S; SPOSE.y = FEET + 2;

// ---- documents: one deterministic burst (pure function of T)
const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const DOCS = [];
for (let i = 0; i < NDOC; i++) {
  DOCS.push({
    t0: 9.0 + i * 0.027, kind: i % 3, x0: (rnd(i + 1) - 0.5) * 120, v0: -(400 + rnd(i + 7) * 260), vx: (rnd(i + 3) - 0.5) * 760,
    ph: rnd(i + 11) * TAU, w: 2.2 + rnd(i + 5) * 1.6, A: 14 + rnd(i + 9) * 18, rot: (rnd(i + 13) - 0.5) * 0.6, flipW: 2.4 + rnd(i + 17) * 2, sc: 0.9 + rnd(i + 19) * 0.35,
  });
}
const DK = 1.1, VT = 70, DOC_LIFE = 5.6;
const D_STATE = { x: 0, y: 0, a: 0, r: 0, fx: 1 };
/** world position, alpha, rotation and horizontal flip factor of document d at loop time T; false before it spawns / after it faded */
export function docState(d, T, topY, out = D_STATE) {
  const tau = T - d.t0;
  if (tau <= 0 || tau >= DOC_LIFE) return false;
  const e = Math.exp(-DK * tau);
  out.x = GX + d.x0 + d.vx * (1 - e) / DK + Math.sin(tau * d.w + d.ph) * d.A * sstep(0.2, 1.4, tau);
  out.y = topY + VT * tau + (d.v0 - VT) * (1 - e) / DK;
  out.a = sstep(0, 0.12, tau) * (1 - sstep(DOC_LIFE - 1.0, DOC_LIFE, tau));
  out.r = d.rot + 0.35 * Math.sin(tau * d.w * 0.8 + d.ph);
  out.fx = Math.max(0.28, Math.abs(Math.cos(tau * d.flipW + d.ph)));
  return out;
}
export const docCount = (T) => { let n = 0; for (let i = 0; i < NDOC; i++) if (docState(DOCS[i], T, 0)) n++; return n; };

// ---- timeline pieces (shared by compute and the node test)
export const SCHED = { santaIn: [0, 3.6], put: [3.6, 4.6], step: [4.6, 5.4], lidOpen: [8.3, 8.9], burst: 9.0, lidShut: [15.0, 15.5], stepBack: [15.0, 15.8], lift: [15.8, 16.6], santaOut: [16.6, 20] };
const easeOutBack = (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
export function lidAngle(T) {
  const o = clamp01((T - SCHED.lidOpen[0]) / (SCHED.lidOpen[1] - SCHED.lidOpen[0])), c = sstep(SCHED.lidShut[0], SCHED.lidShut[1], T);
  return -1.75 * easeOutBack(o) * (1 - c);
}
const SIDE_X = 1130, _p = [0, 0];
const Z = { T: 0, boxCx: GX, boxCy: 0, boxHeld: 1, lid: 0, beam: 0, burst: 0 };

function create() {
  let back = null, XR = 1900, XL = 0, sprites = null;
  const dbg = { docs: 0, lid: 0, santaX: 0, boxVisible: 1, emps: 4, rasters: 0 };

  function bakeDocs() {
    sprites = [];
    const labels = ['Risk', 'Audit', 'Report'], bands = [CO.primary, CO.blue, CO.mid];
    for (let k = 0; k < 3; k++) {
      const cv = mk(DOC_W * 2, DOC_H * 2), c = g2(cv); c.scale(2, 2);
      c.fillStyle = CO.white; c.beginPath(); c.roundRect(1, 1, DOC_W - 2, DOC_H - 2, 3); c.fill(); c.strokeStyle = CO.silver; c.lineWidth = 2; c.stroke();
      c.fillStyle = bands[k]; c.beginPath(); c.roundRect(1, 1, DOC_W - 2, 21, [3, 3, 0, 0]); c.fill();
      c.fillStyle = CO.white; c.font = `${THEME.font.bold} 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(labels[k], DOC_W / 2, 12);
      c.fillStyle = CO.mid; c.globalAlpha = 0.55;
      if (k === 0) { for (let i = 0; i < 3; i++) c.fillRect(8, 32 + i * 9, 30 - i * 5, 2.4); c.globalAlpha = 1; c.fillStyle = ORG; c.beginPath(); c.moveTo(46, 30); c.lineTo(54, 46); c.lineTo(38, 46); c.closePath(); c.fill(); c.fillStyle = CO.white; c.fillRect(45.4, 35, 1.6, 6); c.fillRect(45.4, 42.5, 1.6, 1.8); for (let i = 0; i < 2; i++) { c.globalAlpha = 0.55; c.fillStyle = CO.mid; c.fillRect(8, 56 + i * 8, 44 - i * 10, 2.4); } }
      else if (k === 1) { for (let i = 0; i < 4; i++) { c.globalAlpha = 0.55; c.fillStyle = CO.mid; c.fillRect(20, 31 + i * 10, 32 - (i % 2) * 8, 2.4); c.globalAlpha = 1; c.strokeStyle = CO.blue; c.lineWidth = 1.6; c.beginPath(); c.moveTo(8, 32 + i * 10); c.lineTo(11, 35 + i * 10); c.lineTo(16, 29 + i * 10); c.stroke(); } }
      else { c.globalAlpha = 1; const hs = [10, 18, 13, 24]; for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? CO.blue : CO.primary; c.fillRect(9 + i * 11, 62 - hs[i], 8, hs[i]); } c.globalAlpha = 0.55; c.fillStyle = CO.mid; c.fillRect(8, 66, 44, 2.4); c.fillRect(8, 70, 30, 2.4); }
      c.globalAlpha = 1; sprites.push(cv);
    }
  }

  function paintBack(c, L) {
    const X0 = -3000, X1 = 5000, WALL_B = 700;
    // wall
    let g = c.createLinearGradient(0, -1600, 0, WALL_B); g.addColorStop(0, shade(CO.primary, 0.5)); g.addColorStop(0.55, shade(CO.primary, 0.78)); g.addColorStop(1, mix(CO.primary, CO.mid, 0.35));
    c.fillStyle = g; c.fillRect(X0, -4000, X1 - X0, WALL_B + 4000);
    c.fillStyle = CO.white; c.globalAlpha = 0.05; for (let i = 0; i < 40; i++) c.fillRect(-300 + i * 70, -4000, 2, WALL_B + 4000); c.globalAlpha = 1;
    // window with night view
    const wx = 300, wy = 190, ww = 520, wh = 380;
    c.fillStyle = CO.silver; c.fillRect(wx - 14, wy - 14, ww + 28, wh + 28);
    g = c.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, shade(CO.primary, 0.45)); g.addColorStop(0.6, CO.primary); g.addColorStop(1, CO.mid); c.fillStyle = g; c.fillRect(wx, wy, ww, wh);
    c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip();
    c.fillStyle = CO.white; for (let i = 0; i < 40; i++) { const sx = wx + rnd(i + 40) * ww, sy = wy + rnd(i + 80) * wh * 0.6, r = 1 + rnd(i + 120) * 1.6; c.globalAlpha = 0.5 + rnd(i) * 0.5; c.fillRect(sx, sy, r, r); }
    c.globalAlpha = 1;
    const bx = [[0, 190, 70], [80, 250, 60], [150, 150, 80], [240, 220, 70], [320, 280, 60], [390, 180, 70], [470, 230, 60]];
    for (const [x, h, w] of bx) { c.fillStyle = mix(CO.primary, CO.mid, 0.5); c.globalAlpha = 0.85; c.fillRect(wx + x, wy + wh - h, w, h); c.globalAlpha = 1; c.fillStyle = CO.blue; for (let r = 0; r < h / 26 - 1; r++) for (let q = 0; q < 2; q++) { c.globalAlpha = rnd(x + r * 7 + q) > 0.5 ? 0.55 : 0.12; c.fillRect(wx + x + 12 + q * 28, wy + wh - h + 14 + r * 26, 14, 12); } }
    c.globalAlpha = 1; c.restore();
    c.fillStyle = CO.silver; c.fillRect(wx + ww / 2 - 4, wy, 8, wh); c.fillRect(wx, wy + wh / 2 - 4, ww, 8);
    // shelf with binders
    const sx0 = 1140, sy0 = 420;
    c.fillStyle = shade(CO.primary, 0.36); c.fillRect(sx0 - 8, sy0 - 190, 460, 200); c.fillStyle = mix(CO.silver, CO.mid, 0.3); c.fillRect(sx0 - 8, sy0 + 6, 476, 10); c.fillRect(sx0 - 8, sy0 - 98, 476, 8);
    const cols = [CO.blue, CO.mid, CO.silver, CO.white, CO.primary, CO.blue];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) { const hh = 62 + rnd(i + r * 20) * 20, y = sy0 + 6 - hh - r * 98; c.fillStyle = cols[(i + r * 2) % cols.length]; c.fillRect(sx0 + 4 + i * 26, y, 22, hh); c.fillStyle = CO.white; c.globalAlpha = 0.55; c.fillRect(sx0 + 4 + i * 26, y + 8, 22, 3); c.globalAlpha = 1; }
    // wall clock
    c.fillStyle = CO.silver; c.beginPath(); c.arc(960, 330, 46, 0, TAU); c.fill(); c.fillStyle = CO.white; c.beginPath(); c.arc(960, 330, 40, 0, TAU); c.fill();
    c.strokeStyle = CO.primary; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(960, 330); c.lineTo(960, 302); c.moveTo(960, 330); c.lineTo(980, 338); c.stroke();
    // garland (swags with small round bulbs)
    for (let sw = -4; sw < 12; sw++) {
      const x0 = sw * 220, x1 = x0 + 220;
      c.strokeStyle = CO.silver; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, 150); c.quadraticCurveTo((x0 + x1) / 2, 214, x1, 150); c.stroke();
      for (let k = 1; k < 6; k++) { const u = k / 6, bxp = lerp(x0, x1, u), byp = (1 - u) * (1 - u) * 150 + 2 * u * (1 - u) * 214 + u * u * 150 + 8; c.fillStyle = [CO.blue, CO.white, CO.mid, CO.silver, CO.blue][k % 5]; c.beginPath(); c.arc(bxp, byp, 6, 0, TAU); c.fill(); }
    }
    // floor, plank lines, rug
    g = c.createLinearGradient(0, WALL_B, 0, WALL_B + 700); g.addColorStop(0, mix(CO.silver, CO.mid, 0.55)); g.addColorStop(1, mix(CO.silver, CO.mid, 0.2)); c.fillStyle = g; c.fillRect(X0, WALL_B, X1 - X0, 4000);
    c.fillStyle = CO.primary; c.globalAlpha = 0.5; c.fillRect(X0, WALL_B - 6, X1 - X0, 8); c.globalAlpha = 0.1; c.fillRect(X0, WALL_B + 8, X1 - X0, 3);
    for (let i = 1; i < 14; i++) c.fillRect(X0, WALL_B + 8 + i * i * 2.3, X1 - X0, 2);
    c.globalAlpha = 1;
    c.fillStyle = CO.blue; c.globalAlpha = 0.22; c.beginPath(); c.ellipse(GX + 10, BOX_FEET - 6, 520, 64, 0, 0, TAU); c.fill(); c.globalAlpha = 0.5; c.strokeStyle = CO.white; c.lineWidth = 3; c.stroke(); c.globalAlpha = 1;
    // desks with monitors, left and right (behind the colleagues)
    const desk = (x0, w) => {
      c.fillStyle = shade(CO.primary, 0.5); c.fillRect(x0 + 14, 800, 10, 100); c.fillRect(x0 + w - 24, 800, 10, 100);
      c.fillStyle = mix(CO.mid, CO.primary, 0.4); c.fillRect(x0, 806, w, 70); c.fillStyle = CO.silver; c.fillRect(x0 - 8, 786, w + 16, 22);
      c.fillStyle = CO.mid; c.fillRect(x0, 876, w, 4);
      for (let m = 0; m < 2; m++) {
        const mx = x0 + 50 + m * 150;
        c.fillStyle = shade(CO.primary, 0.4); c.fillRect(mx + 55, 760, 10, 28); c.fillRect(mx + 38, 784, 44, 6);
        c.fillStyle = DARK; c.beginPath(); c.roundRect(mx, 660, 120, 100, 6); c.fill();
        const sg = c.createLinearGradient(mx, 668, mx + 120, 752); sg.addColorStop(0, CO.blue); sg.addColorStop(1, mix(CO.blue, CO.primary, 0.45)); c.fillStyle = sg; c.fillRect(mx + 6, 666, 108, 88);
        c.fillStyle = CO.white; c.globalAlpha = 0.7; for (let i = 0; i < 4; i++) c.fillRect(mx + 14, 676 + i * 14, 60 - (i % 2) * 22, 3); c.globalAlpha = 1;
      }
    };
    desk(280, 380); desk(1290, 380);
  }

  function documents(ctx, topY) {
    for (let i = 0; i < NDOC; i++) {
      const d = DOCS[i], s = docState(d, Z.T, topY); if (!s) continue;
      ctx.save(); ctx.globalAlpha = s.a; ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.scale(s.fx * d.sc, d.sc);
      ctx.drawImage(sprites[d.kind], -DOC_W / 2, -DOC_H / 2, DOC_W, DOC_H); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function box(ctx, cx, cy, lid, beam) {
    const top = cy - BH / 2;
    if (beam > 0.003) {             // the one bright element: light from the open box
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(0, top, 0, top - 430); g.addColorStop(0, `rgba(255,255,255,${0.42 * beam})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 84, top); ctx.lineTo(cx + 84, top); ctx.lineTo(cx + 190, top - 430); ctx.lineTo(cx - 190, top - 430); ctx.closePath(); ctx.fill();
      putGlow(ctx, YEL, cx, top - 6, 150, 0.5 * beam); ctx.restore();
    }
    ctx.fillStyle = CO.blue; ctx.fillRect(cx - BW / 2, top, BW, BH);
    ctx.fillStyle = shade(CO.blue, 0.74); ctx.fillRect(cx + BW * 0.2, top, BW * 0.3, BH);
    ctx.fillStyle = CO.white; ctx.fillRect(cx - 13, top, 26, BH); ctx.fillRect(cx - BW / 2, cy - 8, BW, 16);
    ctx.fillStyle = CO.primary; ctx.globalAlpha = 0.16; ctx.fillRect(cx - BW / 2, top + BH - 10, BW, 10); ctx.globalAlpha = 1;
    // lid, hinged at the left top corner
    const f = -lid / 1.75;           // 0 closed .. 1 open: the lid lifts off, tilts a little and fades out above the box (nothing beside it to collide with)
    ctx.save(); ctx.globalAlpha = 1 - 0.9 * clamp01(f); ctx.translate(cx, top - f * 130); ctx.rotate(0.25 * f); ctx.translate(-LID_W / 2, 0);
    ctx.fillStyle = CO.primary; ctx.fillRect(0, -LID_H, LID_W, LID_H); ctx.fillStyle = shade(CO.primary, 0.72); ctx.fillRect(LID_W * 0.7, -LID_H, LID_W * 0.3, LID_H);
    ctx.fillStyle = CO.white; ctx.fillRect(LID_W / 2 - 13, -LID_H, 26, LID_H);
    ctx.save(); ctx.translate(LID_W / 2, -LID_H); ctx.fillStyle = CO.white;
    for (let sd = -1; sd <= 1; sd += 2) { ctx.save(); ctx.rotate(sd * 0.5); ctx.beginPath(); ctx.ellipse(sd * 18, -12, 20, 11, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = CO.silver; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, -4, 7, 0, TAU); ctx.fill(); ctx.restore();
    ctx.restore();
  }

  // ---------------------------------------------------------------- poses
  function colleague(i, T, o) {
    const E = EMP[i], D = dimsOf(E), sy = -D.h + 40, bwH = D.bw * 0.5, rest = sy + 62;
    const go = sstep(4.8 + i * 0.15, 6.4 + i * 0.15, T), bk = sstep(16.2 + i * 0.12, 17.8 + i * 0.12, T), u = go - bk;
    o.x = lerp(E.hx, E.gx, u); o.y = E.ly; o.s = SC_E; o.flip = 1;
    const moving = u > 0.004 && u < 0.996;
    o.wk = moving ? 1 : 0; o.ph = o.x * 0.08;
    o.lx = o.ly = o.rx = o.ry = undefined;
    const beat = Math.sin(TAU * T / 0.5), hop = Math.abs(Math.sin(Math.PI * T / 0.5));
    const toS = o.x < SPOSE.x ? 1 : -1;
    o.bob = 0; o.mouth = 0; o.brow = 0; o.eyes = 0; o.blush = 0; o.lookx = 0;
    const ch = bump(T, 9.0, 9.5, 14.4, 15.4);                      // cheering
    const wow = bump(T, 2.4, 2.8, 3.8, 4.6);
    const wait = bump(T, 6.4, 6.9, 8.2, 8.9);
    const wave = bump(T, 15.2, 15.6, 16.0, 16.2);
    const idle = 1 - Math.max(ch, wow, wait, wave);
    // idle chat at the desks: one arm lifts slowly (period 5 s divides the loop)
    if (idle > 0.01) {
      const a = sstep(0.55, 0.9, 0.5 + 0.5 * Math.sin(TAU * T / 5 + i * 1.7)) * idle, ex = lerp(bwH + 3, bwH + 8, a), ey = lerp(rest, sy + 12, a);
      if (i % 2 === 0) { o.rx = ex; o.ry = ey; } else { o.lx = -ex; o.ly = ey; }
      o.lookx = toS * 0.6 * sstep(1.5, 2.4, T) * (1 - sstep(16.5, 17.5, T));
    }
    if (wow > 0.01) { o.eyes = 2; o.mouth = 1; o.brow = 1; o.lookx = toS * 0.8; const y = sy + 18 + (1 - wow) * 44; o.lx = -(bwH + 12); o.ly = y; o.rx = bwH + 12; o.ry = y; o.bob -= 6 * wow; }
    if (wait > 0.01) { const cl = wait * (0.5 + 0.5 * beat), x = lerp(bwH + 6, 7, cl); o.lx = -x; o.ly = sy + 40; o.rx = x; o.ry = sy + 40; o.mouth = 3; o.lookx = toS * 0.9; o.bob -= 5 * hop * wait; }
    if (i === OPENER) {
      const op = bump(T, 7.6, 8.1, 8.8, 9.3);
      if (op > 0.01) {
        toLocal(o, GX - 100, BOX_FEET - BH - 8, _p); const tlx = _p[0], tly = _p[1];
        toLocal(o, GX - 55, BOX_FEET - BH - 8, _p); const trx = _p[0], tr = _p[1];
        o.lx = lerp(o.lx != null ? o.lx : -(bwH + 3), tlx, op); o.ly = lerp(o.ly != null ? o.ly : rest, tly, op);
        o.rx = lerp(o.rx != null ? o.rx : bwH + 3, trx, op); o.ry = lerp(o.ry != null ? o.ry : rest, tr, op);
      }
    }
    if (ch > 0.01) {
      o.eyes = (T % 1.0) < 0.12 ? 1 : 0; o.mouth = 3; o.brow = 1; o.lookx = 0;
      const up = ch * (0.8 + 0.2 * beat);
      o.lx = -lerp(bwH + 3, bwH + 16, ch); o.ly = lerp(rest, sy - 46 - 10 * (i % 2) * up, ch);
      o.rx = lerp(bwH + 3, bwH + 16, ch); o.ry = lerp(rest, sy - 46 - 10 * ((i + 1) % 2) * up, ch);
      o.bob -= 20 * hop * ch; o.blush = ch * 0.8;
    }
    if (wave > 0.01) { o.rx = lerp(bwH + 3, bwH + 22, wave); o.ry = lerp(rest, sy - 20 + 10 * Math.sin(TAU * T / 0.5), wave); o.mouth = 3; o.lookx = toS * 0.8; }
    if (moving) { o.lx = -(bwH + 3); o.rx = bwH + 3; o.ly = rest + 8 * Math.sin(o.ph); o.ry = rest - 8 * Math.sin(o.ph); o.mouth = 3; o.bob = -2 * Math.abs(Math.sin(o.ph)); }
  }

  /** Santa and the box: x / box centre as plain piecewise functions of T (see SCHED) */
  function santaX(T) {
    const S = SCHED;
    if (T < S.put[0]) return lerp(XR, GX, T / S.put[0]);
    if (T < S.step[0]) return GX;
    if (T < S.step[1]) return lerp(GX, SIDE_X, sstep(S.step[0], S.step[1], T));
    if (T < S.stepBack[0]) return SIDE_X;
    if (T < S.stepBack[1]) return lerp(SIDE_X, GX, sstep(S.stepBack[0], S.stepBack[1], T));
    if (T < S.lift[1]) return GX;
    return lerp(GX, XR, (T - S.santaOut[0]) / (S.santaOut[1] - S.santaOut[0]));
  }
  function santa(T, o) {
    const S = SCHED, x = santaX(T), D = dimsOf(SANTA), sy = -D.h + 40;
    o.x = x; o.y = FEET + 2; o.s = SC_S; o.flip = 1; o.lean = 0;
    const walking = T < S.put[0] - 0.05 || (T > S.step[0] && T < S.step[1]) || (T > S.stepBack[0] && T < S.stepBack[1]) || T > S.santaOut[0] + 0.05;
    o.wk = walking ? 1 : 0; o.ph = x * 0.075; o.bob = walking ? -3 * Math.abs(Math.sin(o.ph)) : 0;
    o.mouth = 0; o.brow = 0; o.eyes = 0; o.blush = 0; o.lx = o.ly = o.rx = o.ry = undefined;
    // box centre: carried at the chest, on the floor between the two lifts
    const carryY = o.y - 92, downY = BOX_FEET - BH / 2;
    const put = sstep(S.put[0], S.put[1], T), lift = sstep(S.lift[0], S.lift[1], T);
    Z.boxCy = lerp(carryY, downY, put * (1 - lift));
    Z.boxCx = (T < S.put[0] || T >= S.lift[1]) ? x : GX;
    Z.boxHeld = T < S.put[1] || T >= S.lift[0] ? 1 : 0;           // Santa stands behind the box: body, box, then arms
    // hands: on the box sides while it is held, otherwise gestures
    const hl = clamp01((1 - sstep(4.3, 4.7, T)) + sstep(15.5, 15.9, T));
    if (hl > 0.01) {
      const bx = (Z.boxCx - x) / SC_S, by = (Z.boxCy - o.y) / SC_S - 4, sd = (BW / 2 - 4) / SC_S;
      o.lx = lerp(-(D.bw * 0.5 + 3), bx - sd, hl); o.ly = lerp(sy + 62, by, hl); o.rx = lerp(D.bw * 0.5 + 3, bx + sd, hl); o.ry = lerp(sy + 62, by, hl);
    }
    const gest = bump(T, 6.6, 7.0, 7.6, 8.1);                    // sweep of the arm: "open it"
    if (gest > 0.01) { o.lx = -lerp(D.bw * 0.5 + 3, 74, gest); o.ly = lerp(sy + 62, sy + 14, gest); o.mouth = 3; }
    const laugh = bump(T, 9.0, 9.6, 14.4, 15.0);
    if (laugh > 0.01) {
      const b = Math.sin(TAU * T / 0.5); o.mouth = b > -0.4 ? 3 : 1; o.eyes = b > 0.5 ? 1 : 0; o.bob -= 3 * Math.abs(b) * laugh;
      o.rx = lerp(D.bw * 0.5 + 3, 10, laugh); o.ry = lerp(sy + 62, sy + 44, laugh); o.lx = -lerp(D.bw * 0.5 + 3, 10, laugh); o.ly = lerp(sy + 62, sy + 44, laugh);
    }
    if (T >= 2.4 && T < S.put[1]) o.mouth = 3;
    o.lookx = T < 9 ? -0.7 : 0;
    SPOSE.x = x;
  }

  function computeAll(T, L) {
    Z.T = T;
    santa(T, SPOSE);
    for (let i = 0; i < EMP.length; i++) colleague(i, T, POSE[i]);
    Z.lid = lidAngle(T);
    Z.beam = bump(T, 8.7, 9.3, 14.6, 15.4) * 0.8 + bump(T, 8.9, 9.1, 9.5, 10.2) * 0.2;
    Z.burst = bump(T, 8.85, 9.05, 9.3, 10.0);
    dbg.lid = Z.lid; dbg.santaX = SPOSE.x; dbg.docs = docCount(T); dbg.boxX = Z.boxCx; dbg.boxY = Z.boxCy;
  }

  // draw order: feet y ascending (Santa and colleagues share lanes close to each other)
  const order = [0, 1, 2, 3, 4];
  return defineScene({
    name: 'infosec', loop: LOOP, calmT: CALM_T, safe: true, title: 'Information Security Section',
    build(L, d) {
      XR = L.xr + 220; XL = L.xl - 220; bakeDocs(); back = backRaster(L, paintBack); d.rasters = 1; d.xr = XR;
      for (const k in dbg) d[k] = dbg[k];
    },
    free() { freeCanvas(back); back = null; if (sprites) for (const s of sprites) freeCanvas(s); sprites = null; },
    compute(T, L, d) { computeAll(T, L); d.docs = dbg.docs; d.lid = dbg.lid; d.santaX = dbg.santaX; d.boxX = dbg.boxX; d.boxY = dbg.boxY; d.beam = Z.beam; },
    draw(ctx, L) {
      ctx.drawImage(back, 0, 0);
      L.world(ctx);
      // colleagues and Santa sorted by feet y (stable: ties keep index order)
      order.sort((a, b) => ((a === 4 ? SPOSE.y : POSE[a].y) - (b === 4 ? SPOSE.y : POSE[b].y)) || (a - b));
      for (let k = 0; k < order.length; k++) {
        const i = order[k];
        if (i === 4) {
          figure(ctx, SANTA, SPOSE, 1);
          if (Z.boxHeld) box(ctx, Z.boxCx, Z.boxCy, Z.lid, Z.beam);
          figure(ctx, SANTA, SPOSE, 2);
        } else figure(ctx, EMP[i], POSE[i], 0);
      }
      // the box rests in front of the people when it is on the floor
      if (!Z.boxHeld) box(ctx, Z.boxCx, Z.boxCy, Z.lid, Z.beam);
      documents(ctx, BOX_FEET - BH - 6);
      if (Z.burst > 0.003) {          // short ring of rays at the opening
        ctx.save(); ctx.translate(GX, BOX_FEET - BH - 6); ctx.strokeStyle = CO.white; ctx.lineCap = 'round'; ctx.lineWidth = 5; ctx.globalAlpha = 0.7 * Z.burst;
        ctx.beginPath(); for (let k = 0; k < 14; k++) { const a = -Math.PI + (k + 0.5) * Math.PI / 14, r0 = 70 + 130 * (1 - Z.burst), r1 = r0 + 46; ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.9); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.9); } ctx.stroke(); ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    debug: dbg,
  });
}
export default function infosec(shared) { return create()(shared); }

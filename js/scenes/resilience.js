// Scene `resilience` (v3.3 S2): "Business Resilience Section". NOT in the idle rotation; reachable only with ?scene=resilience&idle=1.
// Story: night in front of Azercell Plaza, the tree is lit, employees party. Three colleagues walk to a generator by the building and
// switch the power off: windows (top to bottom), canopy and door, three street lamps, then the tree lights go out. Everybody keeps
// celebrating: the tree comes back on a backup source (steady blue/white), phones and glow sticks appear, they dance. Power returns in
// reverse order, the colleagues walk back inside and the loop restarts. Loop LOOP seconds; every periodic term divides LOOP so T=0 and T=LOOP match.
// Layer order: sky+stars+skyline+ground (one cached full-frame raster), facade, lit panes, canopy, lamps, generator, tree, front strip,
// workers, crowd, [blackout veil], emissive layer (roof sign re-blit, tree lights, hand items, generator LED), title.
// The logo is painted unmodified into the facade raster (plaza_parts.paintLogo) and re-blitted above the veil, so it is never dimmed.
import { THEME } from '../theme.js';
import { buildPlaza, TREE_POS, GROUND } from '../../assets/plaza/plaza_shapes.js';
import { safeBox } from './util.js';
import { CO, FONT, clampDt, isCalm, sstep, rasterLayer, freeRaster, paintLogo, freeCanvas, mk, g2 } from './plaza_parts.js';

const TAU = Math.PI * 2, LOOP = 36, BEAT = 0.6, CALM_T = 3, VEIL = 0.56;
const ASSET = (p) => new URL('../../assets/' + p, import.meta.url).href;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
/** 1 before `off`, 0 after, back to 1 from `on` (all in loop seconds, d = ramp length) */
const lvl = (T, off, on, d = 0.18) => clamp01(1 - sstep(off, off + d, T) + sstep(on, on + d, T));
const bump = (T, a, b, c, d) => sstep(a, b, T) * (1 - sstep(c, d, T));

// ---- schedule (seconds in the loop)
const SCH = {
  gen: [10.0, 28.0], win: [10.4, 30.0], can: [13.3, 32.6], tree: [15.0, 28.6], backup: [17.0, 17.8, 28.6, 29.2],
  lamp: [[13.7, 29.0], [14.1, 29.3], [14.5, 29.6]], gasp: [14.9, 15.3, 16.3, 16.9], dance: [17.2, 18.0, 28.0, 28.6], cheer: [29.0, 29.2, 30.0, 30.3],
};
// ---- v3.3.2 drone disco: drones fly in once the scene is dark, coloured beams sweep, the crowd is tinted by a travelling colour wave.
// Safety: beam brightness only breathes at 1/BEAT (1.67 Hz) with a +-12% swing, no hard strobe. Reduced motion: compute() pins T=CALM_T, so DISCO is 0.
const DISCO = [18.0, 19.6, 26.4, 28.0];                              // fade in start/full, full/out end (arrival and departure inside this window)
const DRONES = [{ x: 1385, y: 300, k: 5, ph: 0.0, a: 0.36, d: 0 }, { x: 1545, y: 262, k: 4, ph: 2.1, a: 0.42, d: 0.45 }, { x: 1715, y: 306, k: 6, ph: 4.2, a: 0.34, d: 0.9 }];
const PAL = ['#8A3FFC', '#2F7BFF', '#19E0FF', '#FFB02E', '#FF2FB9'].map((h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
const easeOutBack = (t) => { const c = 1.45, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
/** smooth colour at palette position p (cyclic); returns [r,g,b] */
const COL = [0, 0, 0];
function colAt(p) {
  const n = PAL.length, q = ((p % n) + n) % n, i = Math.floor(q), f = sstep(0, 1, q - i), a = PAL[i], b = PAL[(i + 1) % n];
  COL[0] = Math.round(lerp(a[0], b[0], f)); COL[1] = Math.round(lerp(a[1], b[1], f)); COL[2] = Math.round(lerp(a[2], b[2], f)); return COL;
}
const PALHEX = ['#8A3FFC', '#2F7BFF', '#19E0FF', '#FFB02E', '#FF2FB9'];
/** baked radial glow at palette position p: cross-fade of the two neighbouring stops (needs globalCompositeOperation 'lighter') */
function putPal(ctx, p, x, y, r, a) {
  const n = PALHEX.length, q = ((p % n) + n) % n, i = Math.floor(q), f = sstep(0, 1, q - i);
  putGlow(ctx, PALHEX[i], x, y, r, a * (1 - f)); putGlow(ctx, PALHEX[(i + 1) % n], x, y, r, a * f); ctx.globalAlpha = 1;
}
/** baked light cone (256x256, apex top centre, base full width, same vertical alpha ramp as the old per-frame gradient), one per palette stop */
const cones = [];
function coneSprite(i) {
  if (cones[i]) return cones[i];
  const k = mk(256, 256), x = g2(k), c = PAL[i], gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(0.7, rgba(c, 0.16)); gr.addColorStop(1, rgba(c, 0.07));
  x.fillStyle = gr; x.beginPath(); x.moveTo(126, 0); x.lineTo(130, 0); x.lineTo(256, 256); x.lineTo(0, 256); x.closePath(); x.fill();
  return (cones[i] = k);
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const FLOORS = 12;
const winOff = (f) => SCH.win[0] + (FLOORS - 1 - f) * 0.22;      // top floor first
const winOn = (f) => SCH.win[1] + f * 0.2;                        // ground floor first

// ---- people: 3 body types as in the Plaza figures
const TYPES = [{ bw: 30, h: 132 }, { bw: 40, h: 126 }, { bw: 50, h: 118 }];
const CROWD = [
  { x: 1305, y: 924, s: 1.0, t: 1, coat: CO.blue, hair: CO.primary, hat: 1, item: 1, ic: CO.white, i0: 18.2 },
  { x: 1435, y: 924, s: 1.0, t: 0, coat: CO.silver, hair: CO.mid, hat: 0, item: 2, ic: CO.green, i0: 19.6 },
  { x: 1522, y: 920, s: 1.0, t: 2, coat: CO.primary, hair: CO.mid, hat: 0, item: 1, ic: CO.white, i0: 18.8 },
  { x: 1602, y: 912, s: 0.95, t: 0, coat: CO.blue, hair: CO.primary, hat: 1, item: 2, ic: CO.yellow, i0: 20.2 },
  { x: 1685, y: 924, s: 1.0, t: 1, coat: CO.silver, hair: CO.mid, hat: 0, item: 2, ic: CO.blue, i0: 19.0 },
  { x: 1765, y: 912, s: 0.95, t: 0, coat: CO.primary, hair: CO.mid, hat: 0, item: 2, ic: CO.orange, i0: 20.6 },
];
const DOOR_X = [740, 765, 790], WORK_X = [1088, 1196, 1224], WORK_START = [4.4, 4.2, 4.6], WORK_BACK = [30.6, 30.9, 31.2], WALK_S = 4.0;
const WORKERS = [
  { y: 908, s: 0.72, t: 1, coat: CO.silver, hair: CO.primary, hat: 2, item: 2, ic: CO.blue, i0: 20.4 },
  { y: 908, s: 0.72, t: 0, coat: CO.blue, hair: CO.mid, hat: 2, item: 1, ic: CO.white, i0: 21.0 },
  { y: 908, s: 0.72, t: 2, coat: CO.silver, hair: CO.mid, hat: 2, item: 2, ic: CO.green, i0: 21.6 },
];
const LAMPS = [{ x: 395, dir: 1 }, { x: 1250, dir: -1 }, { x: 1815, dir: -1 }];
const GEN = { x: 1105, y: 858, w: 65, h: 48, px: 1130, py: 852 };       // pivot of the lever

const ORDER = CROWD.map((p, i) => i).sort((a, b) => CROWD[a].y - CROWD[b].y);      // back to front
const NP = CROWD.length + WORKERS.length;
const HANDS = []; for (let i = 0; i < NP; i++) HANDS.push({ kind: 0, a: 0, col: CO.white, x: 0, y: 0, tx: 0, ty: 0, sc: 1 });
const POSE = []; for (let i = 0; i < NP; i++) POSE.push({ bob: 0, lean: 0, aL: 0.12, aR: 0.12, step: 0, mouth: 0, alpha: 1, x: 0 });

// ---- glow sprites (radial, baked once per colour)
const glows = new Map();
const hex = (c) => String(c).toLowerCase();
function glow(c) {
  const k = hex(c); let g = glows.get(k); if (g) return g;
  const n = parseInt(k.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  g = mk(96, 96); const x = g2(g), gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(0.3, `rgba(${r},${gg},${b},0.42)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 96, 96); glows.set(k, g); return g;
}
function putGlow(ctx, c, x, y, r, a) { if (a <= 0.003) return; ctx.globalAlpha = a; ctx.drawImage(glow(c), x - r, y - r, 2 * r, 2 * r); }

function create(shared) {
  const rand = shared.rand;
  const lay = buildPlaza().layers, B = lay.building;
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  let W = 0, H = 0, S = 1, ox = 0, oy = 0, wc = 1130, built = false, gen = 0;
  let back = null, rBuilding = null, rFront = null, rTree = null, logoImg = null, title = null, titleKey = '';
  let stars = null, st = 0;
  const panesW = [], panesY = [];
  for (let f = 0; f < FLOORS; f++) { panesW.push(new Path2D()); panesY.push(new Path2D()); }
  for (const p of B.panes) { const warm = (p.f * 5 + p.n * 3) % 7 === 0; (warm ? panesY : panesW)[p.f].rect(p.x, p.y, p.w, p.h); }
  const tl = lay.tree.lights.map((l, i) => Object.assign({}, l, { f: [0.25, 0.5, 0.75][i % 3], bc: i % 2 ? CO.blue : CO.white }));
  const Z = { T: 0, win: new Float32Array(FLOORS), can: 1, lamp: [1, 1, 1], tree: 1, backup: 0, disco: 0, dark: 0, gen: 1, dn: 0, gasp: 0, cheer: 0, lever: 0, wx: [0, 0, 0], wa: [0, 0, 0], wmove: [0, 0, 0], lvr: 0 };
  const dbg = { name: 'resilience', T: 0, dark: 0, litFloors: 12, can: 1, lamps: 3, tree: 1, backup: 0, gen: 1, items: 0, workers: 0, rasters: 0, loop: LOOP, veil: VEIL };

  function build(w, h) {
    free(); W = w; H = h;
    const bx = safeBox(w, h, 1440, 900);                              // v3.3.1: keep the street and the whole crowd clear of the brand card (M1)
    if (!bx.cut) S = Math.min(H / 1080, W / 1440);                    // world x 410..1850 always visible (building left edge 440, right lamp 1815)
    else { const top0 = H * 0.12; S = Math.min(bx.w / 1440, (bx.h - top0) / 810); }   // world y 130..940 (roof sign to feet) below the title, inside the box
    const span = bx.w / S; wc = 1130 - 170 * clamp01((span - 1440) / 480);
    ox = bx.w / 2 - wc * S; oy = bx.cut ? H * 0.12 - 130 * S : (H - 1080 * S) * 0.55;
    // cached full-frame back layer: sky gradient, stars, skyline, ground strip extended to the canvas edges
    back = mk(W, H); const c = g2(back);
    c.setTransform(S, 0, 0, S, ox, oy);
    const g = c.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, CO.primary); g.addColorStop(0.55, '#6B4A9C'); g.addColorStop(0.9, CO.mid); g.addColorStop(1, CO.mid);
    c.fillStyle = g; c.fillRect(-4000, -4000, 10000, 10000);
    c.fillStyle = CO.white; c.globalAlpha = 0.7; c.fill(stars); c.globalAlpha = 1;
    const rSky = rasterLayer(lay.skyline, S); c.drawImage(rSky, lay.skyline.x, lay.skyline.y, lay.skyline.w, lay.skyline.h); freeRaster(rSky);
    c.fillStyle = CO.silver; c.fillRect(-4000, GROUND, 10000, 30); c.globalAlpha = 0.55; c.fillStyle = CO.mid; c.fillRect(-4000, GROUND + 26, 10000, 14); c.globalAlpha = 1;
    c.fillStyle = '#5F2A87'; c.fillRect(-4000, GROUND + 40, 10000, 4000);
    rBuilding = rasterLayer(B, S); rFront = rasterLayer(lay.front, S); rTree = rasterLayer(lay.tree, S);
    dbg.rasters = 4;
    const my = ++gen;
    logoImg = new Image(); logoImg.onload = () => { if (my !== gen || !rBuilding) return; paintLogo(rBuilding, B, S, B.logoSlot, logoImg); };
    logoImg.src = ASSET('logo.webp');
    for (const c of PALHEX) glow(c);
    for (const l of tl) { glow(l.c); glow(l.bc); }
    for (const p of CROWD.concat(WORKERS)) glow(p.ic);
    glow(CO.white); glow(CO.blue); glow(CO.yellow); glow(CO.green); glow(CO.orange);
    bakeTitle();
    built = true;
  }
  function free() {
    gen++; freeCanvas(back); freeRaster(rBuilding); freeRaster(rFront); freeRaster(rTree); freeCanvas(title);
    back = rBuilding = rFront = rTree = title = null; titleKey = ''; built = false; dbg.rasters = 0;
    if (logoImg) { logoImg.onload = null; logoImg = null; }
  }
  function bakeTitle() {
    const text = 'Business Resilience Section';
    let fs = Math.round(Math.min(H * 0.05, W * 0.052)); const m = mk(1, 1).getContext('2d');
    const font = (px) => `${THEME.font.bold} ${px}px ${FONT}`;
    m.font = font(fs); const mw = m.measureText(text).width; if (mw > W * 0.86) fs = Math.floor(fs * W * 0.86 / mw);
    m.font = font(fs); const tw = Math.ceil(m.measureText(text).width), pad = Math.ceil(fs * 0.5);
    freeCanvas(title); title = mk(tw + pad * 2, Math.ceil(fs * 1.5) + pad * 2); const c = g2(title);
    c.font = font(fs); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(30,10,60,0.6)'; c.shadowBlur = fs * 0.28; c.shadowOffsetY = fs * 0.04; c.fillStyle = CO.white;
    c.fillText(text, title.width / 2, pad + fs * 1.05);
    dbg.title = { text, fs, w: tw, x: Math.round(W / 2 - title.width / 2), y: Math.round(H * 0.04 - pad) };
  }

  // ------------------------------------------------------------ timeline state (pure function of T)
  function compute(T) {
    Z.T = T;
    let lit = 0;
    for (let f = 0; f < FLOORS; f++) { const v = lvl(T, winOff(f), winOn(f)); Z.win[f] = v; if (v > 0.99) lit++; }
    Z.can = lvl(T, SCH.can[0], SCH.can[1], 0.3);
    for (let i = 0; i < 3; i++) Z.lamp[i] = lvl(T, SCH.lamp[i][0], SCH.lamp[i][1], 0.25);
    const fl = T > 14.4 && T < 15.0 ? 0.55 + 0.45 * Math.abs(Math.sin(T * 38)) : 1;       // flicker before the tree goes out
    Z.tree = lvl(T, SCH.tree[0], SCH.tree[1], 0.3) * (T < SCH.tree[0] ? fl : 1);
    const b = SCH.backup; Z.backup = sstep(b[0], b[1], T) * (1 - sstep(b[2], b[3], T));
    Z.dark = clamp01(sstep(10.4, 15.6, T) - sstep(29.0, 32.8, T));
    Z.gen = lvl(T, SCH.gen[0], SCH.gen[1], 0.25);
    Z.disco = isCalm() ? 0 : bump(T, ...DISCO); dbg.disco = Z.disco;
    Z.dn = bump(T, ...SCH.dance); Z.gasp = bump(T, ...SCH.gasp); Z.cheer = bump(T, ...SCH.cheer);
    Z.lvr = bump(T, 9.2, 9.8, 10.4, 11.0) + bump(T, 27.4, 28.0, 28.5, 29.1);
    let wk = 0;
    for (let i = 0; i < 3; i++) {
      const out = sstep(WORK_START[i], WORK_START[i] + WALK_S, T), bk = sstep(WORK_BACK[i], WORK_BACK[i] + WALK_S, T), u = out - bk;
      Z.wx[i] = lerp(DOOR_X[i], WORK_X[i], u);
      Z.wa[i] = sstep(WORK_START[i], WORK_START[i] + 0.5, T) * (1 - sstep(WORK_BACK[i] + WALK_S - 0.6, WORK_BACK[i] + WALK_S, T));
      Z.wmove[i] = u > 0.005 && u < 0.995 ? 1 : 0; if (Z.wa[i] > 0.01) wk++;
    }
    dbg.T = T; dbg.dark = Z.dark; dbg.litFloors = lit; dbg.can = Z.can; dbg.lamps = Z.lamp[0] + Z.lamp[1] + Z.lamp[2]; dbg.tree = Z.tree; dbg.backup = Z.backup; dbg.gen = Z.gen; dbg.workers = wk;
    for (let i = 0; i < NP; i++) pose(T, i);
    let items = 0; for (let i = 0; i < NP; i++) if (HANDS[i].a > 0.5) items++; dbg.items = items;
  }
  function pose(T, i) {
    const P = i < CROWD.length ? CROWD[i] : WORKERS[i - CROWD.length], w = i - CROWD.length, isW = w >= 0, o = POSE[i], h = HANDS[i];
    const ph = i * 0.9, u = TAU * T / BEAT + ph, dn = Z.dn;
    const itemA = sstep(P.i0, P.i0 + 0.5, T) * (1 - sstep(28.6, 29.4, T));
    const wv = (s) => sstep(0.62, 0.9, 0.5 + 0.5 * Math.sin(TAU * T / 3.6 + ph * 1.7 + s));
    let aR = 0.2 + wv(0) * (2.35 + 0.3 * Math.sin(2 * u)), aL = 0.2 + wv(Math.PI) * (2.35 + 0.3 * Math.sin(2 * u + 1));
    const dR = 1.2 + 1.3 * (0.5 + 0.5 * Math.sin(u + 0.6)), dL = 1.2 + 1.3 * (0.5 + 0.5 * Math.sin(u + 0.6 + Math.PI));
    const dRi = lerp(dR, 2.35 + 0.4 * Math.sin(u * 0.5 + ph), itemA);
    aR = lerp(aR, dRi, dn); aL = lerp(aL, dL, dn);
    let bob = lerp(-2.4, -7, dn) * (0.5 - 0.5 * Math.cos(2 * u)), lean = lerp(0.025 * Math.sin(u * 0.5), 0.09 * Math.sin(u), dn);
    const g = Z.gasp; if (g > 0) { aR = lerp(aR, 2.2, g); aL = lerp(aL, 2.2, g); bob -= 3 * g; }
    const cx = (T - 29.0) / 1.2, hop = cx > 0 && cx < 1 ? Math.abs(Math.sin(TAU * cx)) : 0, ch = Z.cheer;
    if (ch > 0) { aR = lerp(aR, 2.75, ch); aL = lerp(aL, 2.75, ch); bob -= 20 * hop; }
    let x = P.x, step = 0, alpha = 1;
    if (isW) {
      x = Z.wx[w]; alpha = Z.wa[w]; const mv = Z.wmove[w];
      if (mv) { step = Math.sin(TAU * T / 0.5); aR = lerp(aR, 0.12 + 0.35 * step, 1); aL = 0.12 - 0.35 * step; bob = -1.5 * Math.abs(step); lean = 0.03; }
      if (w === 0 && Z.lvr > 0) { aR = lerp(aR, 1.9, clamp01(Z.lvr)); aL = lerp(aL, 0.12, clamp01(Z.lvr)); }
    }
    o.bob = bob; o.lean = lean; o.aL = aL; o.aR = aR; o.step = step; o.mouth = g > 0.35 ? 1 : 0; o.alpha = alpha; o.x = x;
    h.kind = alpha > 0.5 ? P.item : 0; h.a = h.kind ? itemA : 0; h.col = P.ic;
  }

  // ------------------------------------------------------------ drawing
  function person(ctx, P, o, h) {
    const Ty = TYPES[P.t], bw = Ty.bw, hh = Ty.h, hy = -hh + 18, sy = -hh + 40, ga = o.alpha;
    ctx.save(); ctx.translate(o.x, P.y); ctx.rotate(o.lean); ctx.translate(0, o.bob); ctx.scale(P.s, P.s); ctx.globalAlpha = ga;
    const lift = (k) => (k > 0 ? 5 * k : 0);
    ctx.fillStyle = P.coat === CO.primary ? CO.mid : CO.primary;
    ctx.fillRect(-bw * 0.3, -36 - lift(o.step), bw * 0.24, 34); ctx.fillRect(bw * 0.06, -36 - lift(-o.step), bw * 0.24, 34);
    ctx.fillStyle = CO.white; ctx.fillRect(-bw * 0.34, -4 - lift(o.step), bw * 0.3, 4); ctx.fillRect(bw * 0.04, -4 - lift(-o.step), bw * 0.3, 4);
    const arm = (side, ang, hand) => {
      ctx.save(); ctx.translate(side * bw * 0.5, sy); ctx.rotate(-side * ang);
      ctx.lineCap = 'round'; ctx.strokeStyle = P.coat; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.stroke();
      ctx.strokeStyle = CO.white; ctx.lineWidth = 2; ctx.globalAlpha = 0.9 * ga; ctx.beginPath(); ctx.moveTo(-4.5, 27); ctx.lineTo(4.5, 27); ctx.stroke(); ctx.globalAlpha = ga;
      ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, 35, 4.8, 0, TAU); ctx.fill();
      if (hand) { const m = ctx.getTransform(); hand.x = m.e + m.c * 35; hand.y = m.f + m.d * 35; hand.tx = m.e + m.c * 61; hand.ty = m.f + m.d * 61; hand.sc = Math.hypot(m.a, m.b); }
      ctx.restore();
    };
    arm(-1, o.aL, null);
    ctx.fillStyle = P.coat; ctx.beginPath();
    ctx.moveTo(-bw * 0.5, sy - 2); ctx.quadraticCurveTo(0, sy - 12, bw * 0.5, sy - 2); ctx.lineTo(bw * 0.62, -32); ctx.lineTo(-bw * 0.62, -32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = P.coat === CO.silver ? CO.mid : CO.white; ctx.globalAlpha = (P.coat === CO.silver ? 0.6 : 0.8) * ga; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-bw * 0.62, -33); ctx.lineTo(bw * 0.62, -33); ctx.moveTo(0, sy + 2); ctx.lineTo(0, -33); ctx.stroke(); ctx.globalAlpha = ga;
    arm(1, o.aR, h.kind ? h : null);
    ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, hy, 13, 0, TAU); ctx.fill();
    ctx.strokeStyle = CO.mid; ctx.globalAlpha = 0.55 * ga; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = ga;
    ctx.fillStyle = P.hair; ctx.beginPath(); ctx.arc(0, hy, 13.4, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(7, hy - 9, 0, hy - 10); ctx.quadraticCurveTo(-8, hy - 9, -13.4, hy); ctx.fill();
    if (P.t === 2) { ctx.beginPath(); ctx.arc(0, hy - 14, 5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.primary; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(-4.5, hy + 1.5, 1.7, 0, TAU); ctx.arc(4.5, hy + 1.5, 1.7, 0, TAU); ctx.fill();
    ctx.beginPath(); if (o.mouth) ctx.arc(0, hy + 6, 2.6, 0, TAU); else ctx.arc(0, hy + 4, 4, 0.25, Math.PI - 0.25); ctx.stroke();
    if (P.hat === 1) {
      ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.moveTo(-13, hy - 6); ctx.quadraticCurveTo(-8, hy - 24, 9, hy - 26); ctx.quadraticCurveTo(12, hy - 14, 13, hy - 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = CO.silver; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = CO.white; ctx.fillRect(-14, hy - 8, 28, 5); ctx.beginPath(); ctx.arc(10, hy - 26, 3.4, 0, TAU); ctx.fill();
    } else if (P.hat === 2) {          // work helmet, Highlight Yellow used as a small accent
      ctx.fillStyle = CO.yellow; ctx.beginPath(); ctx.arc(0, hy - 2, 14, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.fillRect(-16, hy - 3, 32, 3.5);
    }
    ctx.restore();
  }

  function lamp(ctx, L, v) {
    const hx = L.x + L.dir * 34;
    ctx.fillStyle = CO.silver; ctx.fillRect(L.x - 2.5, 650, 5, 252); ctx.fillRect(Math.min(L.x, hx) - 2.5, 649, Math.abs(hx - L.x) + 5, 5);
    ctx.fillStyle = CO.mid; ctx.beginPath(); ctx.roundRect(hx - 16, 654, 32, 10, 4); ctx.fill();
    ctx.fillStyle = v > 0.5 ? CO.white : CO.silver; ctx.globalAlpha = 0.45 + 0.55 * v; ctx.fillRect(hx - 11, 663, 22, 4); ctx.globalAlpha = 1;
    if (v > 0.01) {
      ctx.globalAlpha = 0.08 * v; ctx.fillStyle = CO.white; ctx.beginPath(); ctx.moveTo(hx - 10, 667); ctx.lineTo(hx + 10, 667); ctx.lineTo(hx + 78, 900); ctx.lineTo(hx - 78, 900); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; putGlow(ctx, CO.white, hx, 667, 64, 0.65 * v); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  }
  function generator(ctx) {
    const G = GEN;
    ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(G.x + 14, G.y + G.h + 2, 6, 0, TAU); ctx.arc(G.x + G.w - 14, G.y + G.h + 2, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = CO.mid; ctx.fillRect(G.x + G.w - 10, G.y - 12, 5, 14);
    ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.roundRect(G.x, G.y, G.w, G.h, 5); ctx.fill(); ctx.strokeStyle = CO.mid; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = CO.primary; ctx.fillRect(G.x + 7, G.y + 8, 30, 24);
    ctx.fillStyle = CO.blue; ctx.beginPath(); ctx.arc(G.x + 22, G.y + 20, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = CO.white; ctx.beginPath(); ctx.moveTo(G.x + 24, G.y + 12); ctx.lineTo(G.x + 17, G.y + 21); ctx.lineTo(G.x + 22, G.y + 21); ctx.lineTo(G.x + 20, G.y + 29); ctx.lineTo(G.x + 28, G.y + 18); ctx.lineTo(G.x + 23, G.y + 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = CO.yellow; ctx.fillRect(G.x + 3, G.y + G.h - 8, G.w - 6, 4);
    ctx.fillStyle = CO.mid; ctx.fillRect(G.px - 7, G.py - 2, 14, 6);
    const th = lerp(-0.62, 0.62, Z.gen), tx = G.px + 24 * Math.sin(th), ty = G.py - 24 * Math.cos(th);
    ctx.strokeStyle = CO.silver; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(G.px, G.py); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = CO.blue; ctx.beginPath(); ctx.arc(tx, ty, 4.5, 0, TAU); ctx.fill();
  }

  function treeLights(ctx) {
    const m = Z.tree, bk = Z.backup, T = Z.T;
    ctx.save(); ctx.translate(TREE_POS.x, TREE_POS.y);
    ctx.globalCompositeOperation = 'lighter';
    if (bk > 0.003) { putGlow(ctx, CO.blue, 120, 150, 200, 0.2 * bk); putGlow(ctx, CO.white, 120, 190, 120, 0.16 * bk); }
    const star = lay.tree.star;
    putGlow(ctx, CO.yellow, star[0], star[1], 38, 0.55 * Math.max(m, bk * 0.85));
    for (let i = 0; i < tl.length; i++) {
      const l = tl[i], tw = 0.55 + 0.4 * Math.sin(TAU * l.f * T + l.ph * TAU);
      if (m > 0.003) putGlow(ctx, l.c, l.x, l.y, 15, 0.5 * tw * m);
      if (bk > 0.003) putGlow(ctx, l.bc, l.x, l.y, 21, 0.62 * (0.88 + 0.12 * Math.sin(TAU * T / 3.6)) * bk);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < tl.length; i++) {
      const l = tl[i], tw = 0.55 + 0.4 * Math.sin(TAU * l.f * T + l.ph * TAU);
      if (m > 0.003) { ctx.globalAlpha = (0.78 + 0.12 * tw) * m; ctx.fillStyle = l.c; ctx.beginPath(); ctx.arc(l.x, l.y, 2.8, 0, TAU); ctx.fill(); }
      if (bk > 0.003) { ctx.globalAlpha = 0.95 * bk; ctx.fillStyle = l.bc; ctx.beginPath(); ctx.arc(l.x, l.y, 3.2, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.restore();
  }

  function items(ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < NP; i++) {
      const h = HANDS[i]; if (!h.kind || h.a < 0.01) continue; const sc = h.sc;
      if (h.kind === 1) putGlow(ctx, CO.white, h.tx, h.ty, 78 * sc, 0.5 * h.a);
      else { putGlow(ctx, h.col, h.tx, h.ty, 64 * sc, 0.55 * h.a); putGlow(ctx, h.col, (h.x + h.tx) / 2, (h.y + h.ty) / 2, 44 * sc, 0.4 * h.a); }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round';
    for (let i = 0; i < NP; i++) {
      const h = HANDS[i]; if (!h.kind || h.a < 0.01) continue; const sc = h.sc; ctx.globalAlpha = h.a;
      if (h.kind === 2) {
        ctx.strokeStyle = h.col; ctx.lineWidth = 5 * sc; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.tx, h.ty); ctx.stroke();
        ctx.strokeStyle = CO.white; ctx.globalAlpha = 0.65 * h.a; ctx.lineWidth = 1.8 * sc; ctx.stroke();
      } else {
        const ang = Math.atan2(h.ty - h.y, h.tx - h.x) - Math.PI / 2, cx = h.x + (h.tx - h.x) * 0.3, cy = h.y + (h.ty - h.y) * 0.3;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.roundRect(-4.5 * sc, -8 * sc, 9 * sc, 16 * sc, 2 * sc); ctx.fill();
        ctx.fillStyle = CO.white; ctx.beginPath(); ctx.roundRect(-3.4 * sc, -6.8 * sc, 6.8 * sc, 13.6 * sc, 1.4 * sc); ctx.fill(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** drones, light cones, floor pools and the colour tint on the crowd (world transform active, drawn above the veil) */
  function disco(ctx) {
    const D = Z.disco, T = Z.T; if (D <= 0.003) return;
    const topY = -oy / S - 70, pulse = 0.88 + 0.12 * Math.sin(TAU * T / BEAT), spd = 5 / 12;     // palette steps per second
    const arr = DISCO[1] - DISCO[0], pos = [];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < DRONES.length; i++) {
      const d = DRONES[i], tin = clamp01((T - DISCO[0] - d.d) / (arr * 0.9)), tout = clamp01((T - (DISCO[2] + d.d * 0.3)) / (DISCO[3] - DISCO[2]));
      const e = easeOutBack(tin) * (1 - tout * tout * (3 - 2 * tout));       // 0 above the screen, 1 hovering, small overshoot on arrival
      const yy = lerp(topY, d.y, e) + 7 * Math.sin(TAU * 2 * T / LOOP * 3 + d.ph) * clamp01(tin);   // hover bob
      const xx = d.x + 22 * Math.sin(TAU * 3 * T / LOOP + d.ph) * clamp01(tin), tilt = 0.07 * Math.cos(TAU * 3 * T / LOOP + d.ph);
      pos.push(xx, yy, tilt);
      const al = D * clamp01(tin * 3) * pulse, c = colAt(i * 1.7 + T * spd * 3);
      const sw = d.a * Math.sin(TAU * d.k * T / LOOP + d.ph) + (1 - i) * 0.1, half = 0.115 + 0.03 * Math.sin(TAU * (d.k + 1) * T / LOOP + d.ph);   // sweep angle from vertical
      const ax = xx, ay = yy + 12, ty = 930, tx = ax + (ty - ay) * Math.tan(sw);
      const hw = Math.max(40, (ty - ay) * Math.tan(half));
      // cone = baked trapezoid sprite per palette stop, cross-faded and sheared onto (ax,ay)-(tx,ty); pool = baked glow squashed to an ellipse
      const pp = i * 1.7 + T * spd * 3, n = PAL.length, q = ((pp % n) + n) % n, qi = Math.floor(q), qf = sstep(0, 1, q - qi);
      ctx.save(); ctx.transform(hw / 128, 0, (tx - ax) / 256, (ty - ay) / 256, ax - hw, ay);
      ctx.globalAlpha = al * (1 - qf); ctx.drawImage(coneSprite(qi), 0, 0);
      ctx.globalAlpha = al * qf; ctx.drawImage(coneSprite((qi + 1) % n), 0, 0); ctx.restore();
      ctx.save(); ctx.translate(tx, ty + 4); ctx.scale(1, 0.28); putPal(ctx, pp, 0, 0, hw * 1.05, 0.38 * al); ctx.restore();
    }
    // crowd tint: a colour wave travelling along x, a soft glow around each body
    for (let k = 0; k < ORDER.length; k++) {
      const P = CROWD[ORDER[k]], o = POSE[ORDER[k]], c = colAt(T * spd * 3 + P.x / 330), bx = o.x, by = P.y - 62 * P.s + o.bob;
      putPal(ctx, T * spd * 3 + P.x / 330, bx, by, 118 * P.s, 0.5 * D * pulse);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < DRONES.length; i++) {            // drone bodies (opaque) on top of the light
      const xx = pos[i * 3], yy = pos[i * 3 + 1], tl2 = pos[i * 3 + 2], c = colAt(i * 1.7 + T * spd * 3), a = clamp01(D * 3);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(xx, yy); ctx.rotate(tl2);
      ctx.strokeStyle = CO.silver; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-30, -6); ctx.lineTo(30, -6); ctx.stroke();
      ctx.fillStyle = CO.silver; ctx.globalAlpha = 0.5 * a; ctx.beginPath(); ctx.ellipse(-30, -10, 17, 3, 0, 0, TAU); ctx.ellipse(30, -10, 17, 3, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = a;
      ctx.fillStyle = '#1B0E36'; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-20, -8, 40, 16, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(0, 6, 4.2, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter'; putPal(ctx, i * 1.7 + T * spd * 3, xx, yy + 8, 34, 0.9 * a); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  const api = {
    name: 'resilience', warm: 0, debug: dbg,
    init(ctx, w, h) {
      stars = new Path2D();
      for (let i = 0; i < 170; i++) { const x = -300 + rand() * 2700, y = -900 + Math.pow(rand(), 1.25) * 1460, r = 0.8 + rand() * 1.3; stars.rect(x, y, r * 1.6, r * 1.6); }
      st = parseFloat(qs.get('rt') || '0') || 0;      // test hook: start offset in seconds
      build(w, h); compute(isCalm() ? CALM_T : st % LOOP);
      if (typeof globalThis !== 'undefined') globalThis.__resilience = dbg;
    },
    resize(w, h) { build(w, h); },
    update(dtRaw) {
      const dt = clampDt(dtRaw * 1000); st += dt; if (st >= LOOP) st %= LOOP;
      compute(isCalm() ? CALM_T : st % LOOP);
    },
    /** test hook: jump the scene clock to `sec` of the loop */
    seek(sec) { st = ((sec % LOOP) + LOOP) % LOOP; compute(isCalm() ? CALM_T : st); },
    draw(ctx) {
      if (!built) return;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(S, 0, 0, S, ox, oy);
      ctx.drawImage(rBuilding, B.x, B.y, B.w, B.h);
      // lit panes: one fill per floor and tint
      ctx.fillStyle = CO.white;
      for (let f = 0; f < FLOORS; f++) { const v = Z.win[f]; if (v <= 0.003) continue; ctx.globalAlpha = 0.42 * v; ctx.fill(panesW[f]); }
      ctx.fillStyle = CO.yellow;
      for (let f = 0; f < FLOORS; f++) { const v = Z.win[f]; if (v <= 0.003) continue; ctx.globalAlpha = 0.6 * v; ctx.fill(panesY[f]); }
      // canopy lights and door glow
      const cl = B.canopyLights, cv = Z.can, T = Z.T;
      if (cv > 0.003) {
        for (let i = 0; i < cl.length; i++) { ctx.globalAlpha = (0.6 + 0.35 * Math.sin(TAU * 0.5 * T + i * 0.9)) * cv; ctx.fillStyle = i % 3 === 1 ? CO.blue : CO.white; ctx.beginPath(); ctx.arc(cl[i][0], cl[i][1], 2.6, 0, TAU); ctx.fill(); }
        const d = B.door, gl = 1 + 0.08 * Math.sin(TAU * 0.25 * T); ctx.fillStyle = CO.white;
        for (let j = 0; j < 3; j++) { ctx.globalAlpha = 0.07 * gl * cv; const e = 8 + j * 9; ctx.fillRect(d.x - e, d.y + 8 - e, d.w + 2 * e, d.h - 8 + e); }
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) lamp(ctx, LAMPS[i], Z.lamp[i]);
      generator(ctx);
      ctx.drawImage(rTree, TREE_POS.x, TREE_POS.y, lay.tree.w, lay.tree.h);
      ctx.drawImage(rFront, lay.front.x, lay.front.y, lay.front.w, lay.front.h);
      for (let i = 0; i < 3; i++) if (POSE[CROWD.length + i].alpha > 0.01) person(ctx, WORKERS[i], POSE[CROWD.length + i], HANDS[CROWD.length + i]);
      for (let k = 0; k < ORDER.length; k++) { const i = ORDER[k]; person(ctx, CROWD[i], POSE[i], HANDS[i]); }
      ctx.globalAlpha = 1;
      // blackout veil (deep purple), then everything that shines on its own
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (Z.dark > 0.003) { ctx.globalAlpha = VEIL * Z.dark; ctx.fillStyle = '#0F0624'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (Z.disco > 0.003) { ctx.setTransform(S, 0, 0, S, ox, oy); disco(ctx); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; }
      if (Z.dark > 0.003) {       // the roof sign (official logo asset, unchanged) stays undimmed
        ctx.setTransform(S, 0, 0, S, ox, oy);
        const sx = 470, sy = 142, sw = 290, sh = 64;      // the white roof-sign panel exactly (plaza_shapes building())
        ctx.drawImage(rBuilding, (sx - B.x) * S, (sy - B.y) * S, sw * S, sh * S, sx, sy, sw, sh);
      }
      ctx.setTransform(S, 0, 0, S, ox, oy);
      treeLights(ctx);
      // generator LED: green while the power is on, red when it is off
      ctx.globalCompositeOperation = 'lighter'; putGlow(ctx, Z.gen > 0.5 ? CO.green : CO.orange, GEN.x + GEN.w - 12, GEN.y + 12, 16, 0.8); ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1; ctx.fillStyle = Z.gen > 0.5 ? CO.green : CO.orange; ctx.beginPath(); ctx.arc(GEN.x + GEN.w - 12, GEN.y + 12, 3.5, 0, TAU); ctx.fill();
      items(ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.drawImage(title, dbg.title.x, dbg.title.y);
      ctx.restore();
    },
    dispose() { free(); stars = null; if (globalThis.__resilience === dbg) globalThis.__resilience = null; },
  };
  return api;
}
export default function resilience(shared) { return create(shared); }

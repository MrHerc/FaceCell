// Scene `penguinChase` (v3.3 S3): in the yard of Azercell Plaza a security guard chases a penguin. NOT in the idle rotation; reachable only
// with ?scene=penguinChase&idle=1.
// Story (loop 20 s): the penguin waddles in from the left with the guard 1.15 s behind it, they run once around the New Year tree (behind it and
// in front of it), then back left along the pavement. The penguin turns around and belly-slides past the guard, who skids and looks around,
// confused. The penguin stands and flaps its flippers (laughs), then both run off to the right.
// At T = 0 and T = 20 both are outside the frame: the loop closes without a jump.
// Layer order: back raster (sky, stars, skyline, ground), building (logo asset unchanged, lit windows), characters behind the tree, tree,
// front strip (pavement, road, steps, hedges), characters in front. No bright element: the scene is lit only by the windows.
import { buildPlaza, TREE_POS, GROUND } from '../../assets/plaza/plaza_shapes.js';
import { CO, FONT, rasterLayer, freeRaster, paintLogo } from './plaza_parts.js';
import { TAU, YEL, ORG, clamp01, lerp, sstep, bump, freeCanvas, shade, defineScene, backRaster, figure, dimsOf, faceHook } from './v33kit.js';
import { THEME } from '../theme.js';

const LOOP = 20, CALM_T = 13.1, LAG = 1.15, SG = 1.2, SP = 1.5;
const BACK_Y = 899, FRONT_Y = 945;                 // feet lanes: behind the tree (y < 902, the tree base) and in front of it
const ASSET = (p) => new URL('../../assets/' + p, import.meta.url).href;
const GUARD = { kind: 'guard', arm: 1.0 };
const PENG = shade(CO.primary, 0.34);

/** penguin path: position, heading and mode (0 run, 1 belly slide, 2 stand and flap) at time T; XL / XR = outside the frame left / right.
 *  A 0-5 s: along the back lane (behind the tree) left to right. 5-6.4 s: outside. C 6.4-10.4 s: back along the front lane to x = 760.
 *  D 10.4-12 s: belly slide to x = 420 (left). E 12-14 s: stands and flaps. F 14-17 s: waddles off to the left. Then outside until the loop restarts. */
export function penguinAt(T, XL, XR, o) {
  o.mode = 0;
  if (T < 5) { o.x = lerp(XL, XR, Math.max(0, T) / 5); o.y = BACK_Y; o.dir = 1; }
  else if (T < 6.4) { o.x = XR; o.y = 940; o.dir = -1; }       // outside the frame: the guard (1.15 s behind) has left before the penguin comes back
  else if (T < 10.4) { const u = (T - 6.4) / 4; o.x = lerp(XR, 760, u); o.y = lerp(940, FRONT_Y, sstep(8.4, 10.4, T)); o.dir = -1; }
  else if (T < 12) { const u = (T - 10.4) / 1.6; o.x = 760 - 340 * (1 - (1 - u) * (1 - u)); o.y = FRONT_Y; o.dir = -1; o.mode = 1; }
  else if (T < 14) { o.x = 420; o.y = FRONT_Y; o.dir = 1; o.mode = 2; }
  else if (T < 17) { o.x = lerp(420, XL, (T - 14) / 3); o.y = FRONT_Y; o.dir = -1; }
  else { o.x = XL; o.y = FRONT_Y; o.dir = -1; }
  return o;
}
const _t = { x: 0, y: 0, dir: 1, mode: 0 };
export const G_STOP = 11.55 + 0.9, G_X = 610;                 // the guard follows 1.15 s behind until 11.55 s, then stops at x = 610 (skid)
/** guard path: 0 run, 1 skid, 2 frustrated (shakes a fist); follows the penguin 1.15 s behind, stops short of the slide, then runs after it */
export function guardAt(T, XL, XR, o) {
  o.mode = 0;
  if (T < 11.55) { penguinAt(Math.max(0, T - LAG), XL, XR, _t); o.x = _t.x; o.y = _t.y + (_t.y < 905 ? 0 : 6); o.dir = _t.dir; return o; }
  o.y = FRONT_Y + 6; o.dir = -1;
  if (T < G_STOP) { const u = (T - 11.55) / 0.9; o.x = 760 - (760 - G_X) * (1 - (1 - u) * (1 - u)); o.mode = 1; }
  else if (T < 14.6) { o.x = G_X; o.mode = 2; }
  else if (T < 18.6) { o.x = lerp(G_X, XL, sstep(14.6, 18.6, T)); }
  else { o.x = XL; }
  return o;
}
const PG = { x: 0, y: 0, dir: 1, mode: 0 }, GD = { x: 0, y: 0, dir: 1, mode: 0 };
const GPOSE = { slot: 1, x: 0, y: 0, s: SG, flip: 1, bob: 0, lean: 0, drop: 0, alpha: 1, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: 0, blush: 0, lx: undefined, ly: undefined, rx: undefined, ry: undefined, lwx: 0, lwy: 0, rwx: 0, rwy: 0 };

function create() {
  const lay = buildPlaza().layers, B = lay.building;
  let back = null, rBuilding = null, rFront = null, rTree = null, logoImg = null, XL = -200, XR = 2100, T = 0, gen = 0, seen = null, W = 0, H = 0, S = 1, ox = 0, oy = 0;
  const dbg = { rasters: 0, sep: 999, guardX: 0, penguinX: 0, penguinMode: 0, guardMode: 0 };

  function paintStars(c) {
    c.fillStyle = CO.white; c.globalAlpha = 0.7;
    for (let i = 0; i < 160; i++) { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453, r = s - Math.floor(s), s2 = Math.sin(i * 17.3 + 7.7) * 43758.5453, q = s2 - Math.floor(s2); c.fillRect(-300 + r * 2700, -900 + Math.pow(q, 1.25) * 1460, 1.6 + (i % 3) * 0.7, 1.6 + (i % 3) * 0.7); }
    c.globalAlpha = 1;
  }
  function paintBack(c, L) {
    const g = c.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, CO.primary); g.addColorStop(0.55, '#6B4A9C'); g.addColorStop(0.9, CO.mid); g.addColorStop(1, CO.mid);
    c.fillStyle = g; c.fillRect(-4000, -4000, 10000, 5080);
    c.fillStyle = CO.primary; c.fillRect(-4000, -4000, 10000, 3000);        // above the world rectangle (tall canvases) the sky keeps the top colour
    paintStars(c);
    const rSky = rasterLayer(lay.skyline, L.S); c.drawImage(rSky, lay.skyline.x, lay.skyline.y, lay.skyline.w, lay.skyline.h); freeRaster(rSky);
    c.fillStyle = CO.silver; c.fillRect(-4000, GROUND, 10000, 30); c.globalAlpha = 0.55; c.fillStyle = CO.mid; c.fillRect(-4000, GROUND + 26, 10000, 14); c.globalAlpha = 1;
    c.fillStyle = '#5F2A87'; c.fillRect(-4000, GROUND + 40, 10000, 4000);
  }

  // ---------------------------------------------------------------- characters
  function penguin(ctx, o, T) {
    const s = SP, d = o.dir, ph = TAU * T / 0.2, mode = o.mode;
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(d * s, s);
    if (mode === 1) {                                   // belly slide: lying, head forward, snow spray behind
      for (let k = 0; k < 4; k++) { ctx.globalAlpha = 0.5 - k * 0.11; ctx.fillStyle = CO.white; ctx.beginPath(); ctx.arc(-40 - k * 14, -6 - (k % 2) * 4, 6 - k, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = ORG; ctx.beginPath(); ctx.ellipse(-36, -11, 7, 3.4, 0.5, 0, TAU); ctx.ellipse(-36, -4, 7, 3.4, -0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = PENG; ctx.beginPath(); ctx.ellipse(0, -16, 32, 15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = CO.white; ctx.beginPath(); ctx.ellipse(2, -9, 26, 8, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = PENG; ctx.beginPath(); ctx.arc(28, -21, 13, 0, TAU); ctx.fill();
      if (!(faceHook.fn && faceHook.fn(ctx, 0, 31, -22, 15, d))) {      // face swap: the live face replaces the penguin's face and beak
        ctx.fillStyle = CO.white; ctx.beginPath(); ctx.arc(32, -25, 4.6, 0, TAU); ctx.fill(); ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(33.4, -25, 2.1, 0, TAU); ctx.fill();
        ctx.fillStyle = ORG; ctx.beginPath(); ctx.moveTo(38, -23); ctx.lineTo(53, -18); ctx.lineTo(38, -15); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = PENG; ctx.beginPath(); ctx.ellipse(-8, -26, 22, 5, -0.25, 0, TAU); ctx.fill();         // flipper back along the body
    } else {
      const flap = mode === 2 ? Math.sin(ph * 0.5) : Math.sin(ph) * 0.5, lean = mode === 2 ? 0.05 * Math.sin(ph * 0.5) : 0.2 * Math.sin(ph);
      ctx.rotate(lean);
      const step = mode === 0 ? Math.sin(ph) : 0;
      ctx.fillStyle = ORG; ctx.beginPath(); ctx.ellipse(-8 + step * 5, -3 - Math.max(0, step) * 4, 9, 4, 0, 0, TAU); ctx.ellipse(10 - step * 5, -3 - Math.max(0, -step) * 4, 9, 4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = PENG; ctx.beginPath(); ctx.moveTo(-17, -12); ctx.lineTo(-30, -6); ctx.lineTo(-14, -20); ctx.closePath(); ctx.fill();    // tail
      ctx.beginPath(); ctx.ellipse(0, -36, 23, 33, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = CO.white; ctx.beginPath(); ctx.ellipse(5, -30, 15, 25, 0, 0, TAU); ctx.fill();
      if (!(faceHook.fn && faceHook.fn(ctx, 0, 9, -54, 17, d))) {      // face swap: the live face replaces the penguin's face and beak
        ctx.fillStyle = CO.white; ctx.beginPath(); ctx.arc(10, -57, 5.6, 0, TAU); ctx.fill(); ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(11.6, -57, 2.4, 0, TAU); ctx.fill();
        ctx.fillStyle = ORG; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(4, -48, 3.4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        const open = mode === 2 ? 5 : 0;
        ctx.fillStyle = ORG; ctx.beginPath(); ctx.moveTo(17, -54 - open * 0.3); ctx.lineTo(33, -50 - open); ctx.lineTo(17, -48); ctx.closePath(); ctx.fill();
        if (open) { ctx.beginPath(); ctx.moveTo(17, -47); ctx.lineTo(31, -45 + open * 0.6); ctx.lineTo(17, -43); ctx.closePath(); ctx.fill(); }
      }
      // flipper: swings back and forth while running, flaps up and down while laughing
      ctx.save(); ctx.translate(-6, -52); ctx.rotate(mode === 2 ? -1.0 - 0.8 * flap : 0.5 + 0.9 * flap);
      ctx.fillStyle = PENG; ctx.beginPath(); ctx.ellipse(-2, 18, 6.5, 19, 0.0, 0, TAU); ctx.fill(); ctx.restore();
      if (mode === 2) { ctx.save(); ctx.translate(14, -50); ctx.rotate(1.0 + 0.8 * flap); ctx.fillStyle = PENG; ctx.beginPath(); ctx.ellipse(2, 16, 6, 17, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }
  function guard(ctx, o, T) {
    const g = GPOSE, mode = o.mode, D = dimsOf(GUARD);
    g.x = o.x; g.y = o.y; g.flip = 1;
    const ph = TAU * T / 0.25, sy = -D.h + 40, bwH = D.bw * 0.5, rest = sy + 60;
    g.lx = g.ly = g.rx = g.ry = undefined; g.mouth = 0; g.brow = 0; g.eyes = 0; g.lookx = 0; g.blush = 0; g.bob = 0; g.lean = 0; g.wk = 0; g.ph = ph;
    if (mode === 0) {                   // running: leans into the run, arms pump, shouts
      g.wk = 1; g.lean = 0.14 * o.dir; g.bob = -4 * Math.abs(Math.sin(ph)); g.mouth = 3; g.brow = -1; g.lookx = o.dir * 0.8;
      const a = Math.sin(ph); g.lx = -(bwH + 8); g.rx = bwH + 8; g.ly = rest - 26 + 16 * a; g.ry = rest - 26 - 16 * a;
    } else if (mode === 1) {            // skid: leans back, arms out, wide eyes
      const k = 1 - sstep(G_STOP - 0.4, G_STOP, T); g.lean = -0.2 * k; g.eyes = 2; g.mouth = 1; g.brow = 1; g.lookx = -0.6;
      g.lx = -(bwH + 30); g.rx = bwH + 30; g.ly = rest - 40; g.ry = rest - 40; g.wk = 0.4 * k; g.bob = 0;
    } else {                            // frustrated: shakes a fist at the penguin, then catches his breath
      const shake = Math.sin(TAU * T / 0.25), fist = 1 - sstep(14.0, 14.5, T);
      g.brow = -1; g.mouth = 2; g.blush = 0.8 * fist; g.lookx = -0.9; g.bob = -1.2 * Math.abs(shake) * fist;
      g.lx = -(bwH + 4); g.ly = rest; g.rx = lerp(bwH + 4, bwH + 24, fist); g.ry = lerp(rest, sy - 24 + 6 * shake, fist);
    }
    figure(ctx, GUARD, g, 0);
    if (mode === 1 || (mode === 2 && T < 12.9)) {        // exclamation mark over the head as he sees the slide
      ctx.save(); ctx.font = `${THEME.font.black} 46px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = CO.white; ctx.strokeStyle = CO.primary; ctx.lineWidth = 6; ctx.lineJoin = 'round';
      const yy = o.y - SG * 150 - 14 - 5 * Math.abs(Math.sin(TAU * T / 0.5));
      ctx.strokeText('!', o.x + 22, yy); ctx.fillText('!', o.x + 22, yy); ctx.restore();
    }
  }

  const onScreen = (x) => x > -300 && x < 5000;      // tested against the layout in draw()
  return defineScene({
    name: 'penguinChase', loop: LOOP, calmT: CALM_T,
    build(L, d) {
      XL = L.xl - 150; XR = L.xr + 150; W = L.W; H = L.H; S = L.S; ox = L.ox; oy = L.oy;
      back = backRaster(L, paintBack);
      rBuilding = rasterLayer(B, L.S); rFront = rasterLayer(lay.front, L.S); rTree = rasterLayer(lay.tree, L.S);
      // lit windows are baked into the building raster once (most white, some warm)
      const c = rBuilding.getContext('2d'); c.save(); c.setTransform(L.S, 0, 0, L.S, -B.x * L.S, -B.y * L.S);
      for (const p of B.panes) { const warm = (p.f * 5 + p.n * 3) % 7 === 0; c.globalAlpha = warm ? 0.6 : 0.42; c.fillStyle = warm ? YEL : CO.white; c.fillRect(p.x, p.y, p.w, p.h); }
      c.restore();
      d.rasters = 4;
      const my = ++gen;
      if (typeof Image !== 'undefined') {
        logoImg = new Image(); logoImg.onload = () => { if (my !== gen || !rBuilding) return; paintLogo(rBuilding, B, L.S, B.logoSlot, logoImg); };
        logoImg.src = ASSET('logo.webp');
      }
    },
    free() { gen++; freeCanvas(back); freeRaster(rBuilding); freeRaster(rFront); freeRaster(rTree); back = rBuilding = rFront = rTree = null; if (logoImg) { logoImg.onload = null; logoImg = null; } },
    compute(Tn, L, d) {
      XL = L.xl - 150; XR = L.xr + 150; T = Tn;
      penguinAt(Tn, XL, XR, PG); guardAt(Tn, XL, XR, GD);
      d.penguinX = PG.x; d.guardX = GD.x; d.penguinMode = PG.mode; d.guardMode = GD.mode;
      d.sep = Math.hypot(PG.x - GD.x, 0);
      d.vis = (PG.x > L.xl - 100 && PG.x < L.xr + 100 ? 1 : 0) + (GD.x > L.xl - 100 && GD.x < L.xr + 100 ? 2 : 0);
      seen = L;
    },
    draw(ctx, L, d) {
      ctx.drawImage(back, 0, 0); L.world(ctx);
      ctx.drawImage(rBuilding, B.x, B.y, B.w, B.h);
      const lo = L.xl - 120, hi = L.xr + 120;
      const items = [];
      if (PG.x > lo && PG.x < hi) items.push({ y: PG.y, f: 0 });
      if (GD.x > lo && GD.x < hi) items.push({ y: GD.y, f: 1 });
      items.sort((a, b) => a.y - b.y);
      for (const it of items) if (it.y < 902) { if (it.f) guard(ctx, GD, T); else penguin(ctx, PG, T); }
      ctx.drawImage(rTree, TREE_POS.x, TREE_POS.y, lay.tree.w, lay.tree.h);
      ctx.drawImage(rFront, lay.front.x, lay.front.y, lay.front.w, lay.front.h);
      for (const it of items) if (it.y >= 902) { if (it.f) guard(ctx, GD, T); else penguin(ctx, PG, T); }
      ctx.globalAlpha = 1;
    },
    debug: dbg,
  });
}
export default function penguinChase(shared) { return create()(shared); }

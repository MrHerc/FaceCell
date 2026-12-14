// Scene `yolka` (v3.3.2 redesign, 45 s loop): a warm room, a big lush spruce with ~160 twinkling lights in garland waves, a pulsing star,
// Azercell-coloured gifts under the tree (two with a BIQ tag), one gift that slowly opens (sparkles, a plush cat peeks out), a window, falling snow.
// Everything static is prerendered into offscreen layers. Per frame: 3-4 blits, ~160 additive glow sprites, a few dozen snow dots.
// Loop seam: every moving part uses a period that divides 45 s (3, 4.5, 5, 9, 15, 45), snow is analytic, so frame 0 == frame 45 s.
// Flash rate: the fastest light cycle is 3 s (0.33 Hz), the sparkles twinkle at <= 0.8 Hz. Calm (reduced motion): one still frame, no snow.
// Layout: the content (tree + gifts) lives in a 1000 x 1000 world box that is fitted inside safeBox() (clear of the #brand card).
import { mk, g2, freeCanvas, glowSprite, dotSprite, mulberry32, TAU, safeBox, smooth } from './util.js';
import { C, mix, shade, rgba } from './brand.js';
import { isCalm, clampDt } from '../motion.js';
import { bakeBiq } from './plaza_parts.js';
import { THEME } from '../theme.js';
const ASSET = (p) => new URL('../../assets/' + p, import.meta.url).href;

const CX = 960, APEX = 175, NT = 7;
const G = mix(C.hlGreen, C.blue, 0.5);                       // spruce green derived from the brand highlights
const GT = [shade(G, 0.15), shade(G, 0.26), shade(G, 0.38), shade(G, 0.52), shade(G, 0.7)];
const LCOL = [[255, 226, 150], [255, 186, 80], [70, 205, 240], [215, 195, 255], [255, 140, 70], [150, 130, 235]];
const LPICK = [0, 0, 0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 5];
const PER = [3, 4.5, 5, 9];
const tierTop = (i) => APEX + i * 100, tierBot = (i) => APEX + i * 100 + 140 + 8 * i, tierHw = (i) => 80 + 41.5 * i;
const lerp = (a, b, t) => a + (b - a) * t;
const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); };

function bow(c, x, y, s, col) {
  const d = shade(col, 0.7), l = mix(col, '#FFFFFF', 0.35);
  for (let q = -1; q <= 1; q += 2) {
    c.save(); c.translate(x, y); c.rotate(q * 0.45);
    c.fillStyle = col; c.strokeStyle = d; c.lineWidth = Math.max(1.5, s * 0.07);
    ell(c, q * s * 0.62, -s * 0.05, s * 0.62, s * 0.36); c.fill(); c.stroke();
    c.fillStyle = l; ell(c, q * s * 0.62, -s * 0.1, s * 0.34, s * 0.14); c.fill(); c.restore();
  }
  c.fillStyle = col; c.strokeStyle = d; ell(c, x, y + s * 0.04, s * 0.19, s * 0.19); c.fill(); c.stroke();
}
function ribbonV(c, x, y0, y1, w, col) {
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, mix(col, '#FFFFFF', 0.3)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, 0.75));
  c.fillStyle = g; c.fillRect(x - w / 2, y0, w, y1 - y0);
}
/** Closed gift, front view with a thin top face. (x, base) = bottom centre. */
function giftBox(c, x, base, w, h, col, rib, bowK) {
  const x0 = x - w / 2, y0 = base - h, d = Math.min(18, w * 0.11);
  c.fillStyle = 'rgba(8,0,18,0.34)'; ell(c, x + 8, base + 1, w * 0.6, 10); c.fill();
  const g = c.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, mix(col, '#FFFFFF', 0.28)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, 0.66));
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  const gb = c.createLinearGradient(0, y0 + h * 0.7, 0, base); gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, 'rgba(10,0,20,0.28)');
  c.fillStyle = gb; c.fillRect(x0, y0, w, h);
  c.fillStyle = mix(col, '#FFFFFF', 0.4); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + d * 0.7, y0 - d); c.lineTo(x0 + w - d * 0.7, y0 - d); c.lineTo(x0 + w, y0); c.closePath(); c.fill();
  const rw = w * 0.17;
  ribbonV(c, x, y0 - d, base, rw, rib);
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(x0, y0, 3, h);
  bow(c, x, y0 - d + 2, bowK || w * 0.2, rib);
}
function tag(c, x, y, biq) {                                    // hanging tag, tilted; BIQ mark is drawn unmodified (white), clear space >= half its height
  c.save(); c.translate(x, y); c.rotate(-0.12);
  c.fillStyle = 'rgba(8,0,18,0.3)'; c.fillRect(-46, -26, 100, 60);
  c.fillStyle = C.primary; c.beginPath(); c.roundRect ? c.roundRect(-50, -30, 100, 60, 8) : c.rect(-50, -30, 100, 60); c.fill();
  c.strokeStyle = rgba(C.white, 0.5); c.lineWidth = 2; c.beginPath(); c.roundRect ? c.roundRect(-45, -25, 90, 50, 5) : c.rect(-45, -25, 90, 50); c.stroke();
  c.fillStyle = C.silver; ell(c, -40, -20, 3.2, 3.2); c.fill();
  if (biq) { const bw = 62, bh = bw / 2.282; c.drawImage(biq, -bw / 2 + 2, -bh / 2 - 7, bw, bh); }
  wordmark(c, 2, 17, 14, C.white);                              // v3.3.3: brand wordmark as plain text under the BIQ mark
  c.restore();
}
/** v3.3.3: the word "Azercell" as plain text (never the logo), brand font, centred on (x, y). */
function wordmark(c, x, y, px, col) {
  c.font = THEME.font.bold + ' ' + px + 'px ' + THEME.font.family; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText('Azercell', x, y);
}
/** Sticker plate across a gift's ribbon: (x, y) = centre. */
function plate(c, x, y, bg, fg) {
  c.fillStyle = 'rgba(8,0,18,0.28)'; c.beginPath(); c.roundRect ? c.roundRect(x - 43, y - 12, 90, 30, 7) : c.rect(x - 43, y - 12, 90, 30); c.fill();
  c.fillStyle = bg; c.beginPath(); c.roundRect ? c.roundRect(x - 45, y - 15, 90, 30, 7) : c.rect(x - 45, y - 15, 90, 30); c.fill();
  c.strokeStyle = fg; c.globalAlpha = 0.45; c.lineWidth = 1.5; c.stroke(); c.globalAlpha = 1;
  wordmark(c, x, y + 0.5, 18, fg);
}

export default function yolka(shared) {
  let W = 0, H = 0, sc = 1, ox = 0, oy = 0, rs = 1, m = 0, built = false, st = 0, gen = 0;
  let vx0 = 0, vx1 = 0, vy0 = 0, vy1 = 0, win = null;
  let bg = null, treeL = null, giftL = null, sBack = null, sBody = null, sLid = null;
  let sprL = null, sprStar = null, sprRays = null, sprGlowS = null, sprWarm = null, sprSp = null, dot = null, biq = null, biqImg = null;
  let bx, by, bph, bper, bcol, nb = 0;
  let fl = null, wfl = null, sp = null;
  const TL = { x: CX - 380, y: 110, w: 760, h: 890 }, GL = { x: 470, y: 780, w: 1000, h: 270 };
  const OG = { x: 1010, base: 995, w: 190, h: 128 };
  const tiers = [];

  const free = () => { [bg, treeL, giftL, sBack, sBody, sLid, sprStar, sprRays, sprGlowS, sprWarm, sprSp, dot, biq].forEach(freeCanvas); sprL && sprL.forEach(freeCanvas); bg = treeL = giftL = sBack = sBody = sLid = sprStar = sprRays = sprGlowS = sprWarm = sprSp = dot = biq = sprL = null; built = false; };
  const layer = (r, wx, wy, ww, wh) => { const cv = mk(Math.ceil(ww * r), Math.ceil(wh * r)), c = g2(cv); c.setTransform(r, 0, 0, r, -wx * r, -wy * r); return [cv, c]; };

  function paintRoom() {
    m = Math.ceil(26 * sc);
    bg = mk(W + 2 * m, H + 2 * m); const c = g2(bg);
    c.setTransform(sc, 0, 0, sc, ox + m, oy + m);
    const X0 = vx0 - 60, X1 = vx1 + 60, Y0 = vy0 - 60, Y1 = vy1 + 60, WY = 880;
    let g = c.createLinearGradient(0, Y0, 0, WY);
    g.addColorStop(0, shade(C.primary, 0.38)); g.addColorStop(0.55, shade(C.primary, 0.62)); g.addColorStop(1, shade(C.primary, 0.78));
    c.fillStyle = g; c.fillRect(X0, Y0, X1 - X0, WY - Y0);
    c.fillStyle = 'rgba(255,255,255,0.035)'; for (let x = Math.floor(X0 / 60) * 60; x < X1; x += 120) c.fillRect(x, Y0, 30, WY - Y0);
    c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(X0, 700, X1 - X0, WY - 700);        // wainscot
    c.fillStyle = rgba(C.silver, 0.35); c.fillRect(X0, 698, X1 - X0, 5);
    c.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = Math.floor(X0 / 150) * 150 + 40; x < X1; x += 150) c.fillRect(x, 722, 100, 130);
    c.fillStyle = rgba(C.silver, 0.5); c.fillRect(X0, 858, X1 - X0, 28);                   // skirting board
    const fb = shade(mix(C.hlOrange, C.hlYellow, 0.3), 0.34);
    g = c.createLinearGradient(0, 886, 0, Y1); g.addColorStop(0, shade(fb, 0.85)); g.addColorStop(1, shade(fb, 0.55));
    c.fillStyle = g; c.fillRect(X0, 886, X1 - X0, Y1 - 886);
    const rn = mulberry32(5);
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 2;
    for (let j = 0, y = 886; y < Y1; j++) {
      y += 14 + j * 5; c.beginPath(); c.moveTo(X0, y); c.lineTo(X1, y); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let x = X0 + rn() * 200; x < X1; x += 220 + rn() * 160) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6 - j, y - 14 - j * 5); c.stroke(); }
      c.strokeStyle = 'rgba(0,0,0,0.22)';
    }
    // warm glow behind the tree and a pool of light on the floor (additive)
    c.globalCompositeOperation = 'lighter';
    g = c.createRadialGradient(CX, 560, 20, CX, 560, 700); g.addColorStop(0, 'rgba(255,196,110,0.34)'); g.addColorStop(0.55, 'rgba(255,170,90,0.12)'); g.addColorStop(1, 'rgba(255,170,90,0)');
    c.fillStyle = g; c.fillRect(CX - 760, 0, 1520, 1300);
    c.save(); c.translate(CX, 980); c.scale(1, 0.22); g = c.createRadialGradient(0, 0, 10, 0, 0, 780); g.addColorStop(0, 'rgba(255,200,120,0.45)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.fillRect(-800, -800, 1600, 1600); c.restore();
    c.globalCompositeOperation = 'source-over';
    // rug
    c.fillStyle = 'rgba(8,0,18,0.3)'; ell(c, CX, 992, 640, 96); c.fill();
    g = c.createLinearGradient(0, 900, 0, 1070); g.addColorStop(0, mix(C.primary, C.mid, 0.25)); g.addColorStop(1, shade(C.primary, 0.8));
    c.fillStyle = g; ell(c, CX, 985, 620, 92); c.fill();
    c.strokeStyle = rgba(C.silver, 0.7); c.lineWidth = 6; ell(c, CX, 985, 585, 80); c.stroke();
    c.strokeStyle = rgba(C.blue, 0.6); c.lineWidth = 4; ell(c, CX, 985, 560, 74); c.stroke();
    // window
    const wx = Math.max(130, vx0 + 60), wy = 150, ww = 340, wh = 470; win = { x: wx, y: wy, w: ww, h: wh };
    g = c.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, shade(C.primary, 0.3)); g.addColorStop(0.55, shade(C.primary, 0.75)); g.addColorStop(1, mix(C.mid, '#FFFFFF', 0.3));
    c.fillStyle = g; c.fillRect(wx, wy, ww, wh);
    const sn = mulberry32(9); c.fillStyle = C.white;
    for (let i = 0; i < 34; i++) { c.globalAlpha = 0.4 + sn() * 0.6; c.fillRect(wx + sn() * ww, wy + sn() * wh * 0.6, 2.2, 2.2); }
    c.globalAlpha = 1;
    const mg = glowSprite(160, 235, 240, 255, 0.9); c.drawImage(mg, wx + 250 - 80, wy + 110 - 80, 160, 160); freeCanvas(mg);
    c.fillStyle = mix(C.silver, '#FFFFFF', 0.6); ell(c, wx + 250, wy + 110, 30, 30); c.fill();
    c.fillStyle = shade(C.primary, 0.3);
    for (let i = 0; i < 6; i++) { const px = wx + 30 + i * 60 + (i % 2) * 14, ph = 70 + (i * 37 % 40); c.beginPath(); c.moveTo(px, wy + wh - 70 - ph); c.lineTo(px + 26, wy + wh - 60); c.lineTo(px - 26, wy + wh - 60); c.closePath(); c.fill(); }
    c.fillStyle = mix(C.silver, C.mid, 0.25); c.beginPath(); c.moveTo(wx, wy + wh - 62); c.quadraticCurveTo(wx + ww * 0.5, wy + wh - 92, wx + ww, wy + wh - 58); c.lineTo(wx + ww, wy + wh); c.lineTo(wx, wy + wh); c.closePath(); c.fill();
    g = c.createLinearGradient(0, wy + wh * 0.6, 0, wy + wh); g.addColorStop(0, 'rgba(255,170,80,0)'); g.addColorStop(1, 'rgba(255,170,80,0.35)'); c.fillStyle = g; c.fillRect(wx, wy + wh * 0.6, ww, wh * 0.4);
    c.strokeStyle = mix(C.silver, '#FFFFFF', 0.4); c.lineWidth = 16; c.strokeRect(wx, wy, ww, wh);
    c.lineWidth = 9; c.beginPath(); c.moveTo(wx + ww / 2, wy); c.lineTo(wx + ww / 2, wy + wh); c.moveTo(wx, wy + wh * 0.5); c.lineTo(wx + ww, wy + wh * 0.5); c.stroke();
    c.fillStyle = C.silver; c.fillRect(wx - 26, wy + wh + 4, ww + 52, 18); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(wx - 26, wy + wh + 22, ww + 52, 6);
    c.globalCompositeOperation = 'lighter';
    g = c.createRadialGradient(wx + ww / 2, wy + wh / 2, 30, wx + ww / 2, wy + wh / 2, 420); g.addColorStop(0, 'rgba(255,190,110,0.22)'); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(wx - 420, wy - 300, ww + 840, wh + 600);
    c.globalCompositeOperation = 'source-over';
    for (const q of [-1, 1]) {                                                                // curtains
      const cxm = q < 0 ? wx - 42 : wx + ww + 42, cw = 92;
      g = c.createLinearGradient(cxm - cw / 2, 0, cxm + cw / 2, 0);
      g.addColorStop(0, shade(C.mid, 0.6)); g.addColorStop(0.25, mix(C.mid, '#FFFFFF', 0.15)); g.addColorStop(0.5, shade(C.mid, 0.7)); g.addColorStop(0.75, mix(C.mid, '#FFFFFF', 0.1)); g.addColorStop(1, shade(C.mid, 0.55));
      c.fillStyle = g; c.beginPath(); c.moveTo(cxm - cw / 2, wy - 36); c.lineTo(cxm + cw / 2, wy - 36); c.lineTo(cxm + cw / 2 - q * 10, wy + wh + 120); c.lineTo(cxm - cw / 2 - q * 10, wy + wh + 120); c.closePath(); c.fill();
      c.fillStyle = C.silver; c.fillRect(cxm - cw / 2 - q * 8, wy + 300, cw, 10);
    }
    c.fillStyle = shade(C.silver, 0.7); c.fillRect(wx - 100, wy - 46, ww + 200, 12);
  }

  function paintTiers() {
    const [cv, c] = layer(rs, TL.x, TL.y, TL.w, TL.h); treeL = cv;
    c.fillStyle = shade(mix(C.hlOrange, C.primary, 0.5), 0.4); c.fillRect(CX - 24, 890, 48, 80);
    for (let i = NT - 1; i >= 0; i--) {
      const top = tierTop(i), bot = tierBot(i), hw = tierHw(i), rnd = mulberry32(77 + i), p = new Path2D();
      const n = 7 + i, pts = [];
      for (let s = 1; s <= n; s++) { const u = s / n; pts.push([hw * u * 0.97 + (s % 2 ? 9 : 0) + rnd() * 5, top + (bot - top) * u * 0.9 - (s % 2 ? 3 : 0)]); }
      p.moveTo(CX, top);
      for (const q of pts) p.lineTo(CX + q[0], q[1]);
      p.lineTo(CX + hw, bot - 6);
      const k = Math.max(3, Math.round(2 * hw / 46));
      for (let s = 0; s < k; s++) { const x1 = CX + hw - (2 * hw) * (s + 1) / k, xm = CX + hw - (2 * hw) * (s + 0.5) / k; p.quadraticCurveTo(xm, bot + 16 + rnd() * 12, x1, bot - 5 + rnd() * 6); }
      for (let s = pts.length - 1; s >= 0; s--) p.lineTo(CX - pts[s][0], pts[s][1]);
      p.closePath(); tiers[i] = p;
      if (i < NT - 1) {                                                                        // shadow of this hem on the tier below
        c.save(); c.clip(tiers[i + 1]); c.fillStyle = 'rgba(6,0,16,0.2)'; for (let d = 8; d <= 26; d += 9) { c.save(); c.translate(0, d); c.fill(p); c.restore(); } c.restore();
      }
      c.fillStyle = GT[1]; c.fill(p);
      c.save(); c.clip(p);
      const g = c.createLinearGradient(CX - hw, 0, CX + hw, 0);
      g.addColorStop(0, rgba(GT[3], 0.7)); g.addColorStop(0.45, rgba(GT[2], 0.2)); g.addColorStop(1, rgba(GT[0], 0.7));
      c.fillStyle = g; c.fillRect(CX - hw - 20, top - 5, 2 * hw + 40, bot - top + 40);
      c.lineCap = 'round';
      const cnt = 170 + i * 60;
      for (let s = 0; s < cnt; s++) {
        const y = top + rnd() * (bot - top + 8), halfw = hw * Math.max(0.05, (y - top) / (bot - top)), xx = CX + (rnd() * 2 - 1) * halfw;
        const dx = (xx - CX) / (halfw + 1), a = Math.atan2(0.85, dx * 1.7 + (rnd() - 0.5) * 0.7), len = 16 + rnd() * 20;
        const lit = 0.5 - dx * 0.35 + (rnd() - 0.5) * 0.7;
        c.strokeStyle = rgba(GT[lit > 0.75 ? 4 : lit > 0.5 ? 3 : lit > 0.28 ? 2 : 0], 0.55 + rnd() * 0.3); c.lineWidth = 2 + rnd() * 1.6;
        c.beginPath(); c.moveTo(xx, y); c.lineTo(xx + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
      }
      c.restore();
      c.strokeStyle = rgba(GT[0], 0.55); c.lineWidth = 2; c.stroke(p);
    }
    // baubles
    const rn = mulberry32(31), bc = [C.primary, C.mid, C.blue, C.white, C.silver, C.primary, C.blue, C.hlYellow];
    for (let i = 1; i < NT; i++) for (let s = 0; s < 4 + (i > 3 ? 1 : 0); s++) {
      const top = tierTop(i), bot = tierBot(i), hw = tierHw(i), y = top + (bot - top) * (0.74 + rn() * 0.2), halfw = hw * (y - top) / (bot - top);
      const x = CX + (rn() * 2 - 1) * halfw * 0.82, r = 14 + rn() * 6, col = bc[(i * 3 + s * 5) % bc.length];
      c.strokeStyle = rgba(C.silver, 0.6); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - r - 12); c.lineTo(x, y - r); c.stroke();
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, mix(col, '#FFFFFF', 0.7)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, 0.5));
      c.fillStyle = g; ell(c, x, y, r, r); c.fill();
      c.fillStyle = C.silver; c.fillRect(x - 3.5, y - r - 4, 7, 5);
      c.fillStyle = 'rgba(255,255,255,0.8)'; ell(c, x - r * 0.35, y - r * 0.4, r * 0.2, r * 0.12); c.fill();
    }
    // garland wires, tinsel and unlit bulb bodies
    const bxs = [], bys = [], bps = [], bpr = [], bcs = [], rn2 = mulberry32(55);
    for (let i = 0; i < NT; i++) {
      const top = tierTop(i), bot = tierBot(i), hw = tierHw(i), rows = i === 0 ? [0.62] : i < 3 ? [0.62, 0.36] : [0.62, 0.36, 0.88];
      rows.forEach((f, ri) => {
        const y0 = top + (bot - top) * f, w = hw * f * 0.92, sag = 12 + i * 2.2, waves = 2 + ((i + ri) % 2);
        const at = (u) => [CX + (u * 2 - 1) * w, y0 + sag * Math.sin(Math.PI * u) + 5 * Math.sin(TAU * u * waves)];
        c.lineCap = 'round'; c.beginPath(); for (let s = 0; s <= 24; s++) { const q = at(s / 24); s ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
        c.strokeStyle = rgba(C.silver, 0.2); c.lineWidth = 5; c.stroke(); c.strokeStyle = rgba(GT[0], 0.9); c.lineWidth = 2; c.stroke();
        const cnt = Math.max(3, Math.round(2 * w / 26)), per = (i * 2 + ri) % 4;
        for (let s = 0; s < cnt; s++) {
          const u = (s + 0.5) / cnt, q = at(u), ci = LPICK[Math.floor(rn2() * LPICK.length)];
          bxs.push(q[0]); bys.push(q[1] + 5); bps.push(u * (1 + ri * 0.5) + i * 0.13); bpr.push(per); bcs.push(ci);
          c.fillStyle = rgba(mix('#000000', '#' + LCOL[ci].map((v) => v.toString(16).padStart(2, '0')).join(''), 0.7), 0.95); ell(c, q[0], q[1] + 5, 4.2, 5.2); c.fill();
        }
      });
    }
    nb = bxs.length; bx = Float32Array.from(bxs); by = Float32Array.from(bys); bph = Float32Array.from(bps); bper = Uint8Array.from(bpr); bcol = Uint8Array.from(bcs);
  }

  function paintGifts() {
    const [cv, c] = layer(rs, GL.x, GL.y, GL.w, GL.h); giftL = cv;
    c.fillStyle = 'rgba(8,0,18,0.3)'; ell(c, CX + 4, 962, 280, 50); c.fill();                 // tree skirt
    let g = c.createRadialGradient(CX, 950, 40, CX, 954, 280); g.addColorStop(0, mix(C.silver, C.mid, 0.25)); g.addColorStop(1, C.white);
    c.fillStyle = g; ell(c, CX, 952, 270, 44); c.fill();
    c.strokeStyle = C.primary; c.lineWidth = 5; c.setLineDash([14, 10]); ell(c, CX, 954, 252, 38); c.stroke(); c.setLineDash([]);
    c.strokeStyle = rgba(C.blue, 0.8); c.lineWidth = 3; ell(c, CX, 952, 262, 41); c.stroke();
    c.fillStyle = shade(mix(C.hlOrange, C.primary, 0.5), 0.4); ell(c, CX, 948, 34, 9); c.fill();
    giftBox(c, 700, 952, 150, 170, C.mid, C.silver);                                        // back row
    giftBox(c, 1235, 956, 160, 130, C.white, C.blue);
    giftBox(c, 1345, 946, 110, 150, C.primary, C.hlYellow, 24);
    giftBox(c, 640, 995, 170, 110, C.blue, C.white);                                        // front row
    giftBox(c, 830, 998, 130, 105, C.white, C.primary);
    giftBox(c, 1185, 998, 150, 95, C.silver, C.primary);
    giftBox(c, 745, 1018, 80, 66, C.hlYellow, C.primary, 18);
    giftBox(c, 1320, 1010, 90, 70, C.blue, C.silver, 20);
    plate(c, 700, 850, C.white, C.primary); plate(c, 1235, 878, C.primary, C.white);          // v3.3.3 Azercell sticker plates
    plate(c, 640, 944, C.white, C.primary); plate(c, 1345, 892, C.white, C.primary);
    tag(c, 862, 968, biq); tag(c, 1214, 970, biq);
    c.strokeStyle = rgba(C.silver, 0.9); c.lineWidth = 1.6;
    for (const a of [[830, 944, 856, 950], [1185, 946, 1208, 952]]) { c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + a[2]) / 2, a[1] + 14, a[2], a[3]); c.stroke(); }
  }

  function paintOpenGift() {
    const w = OG.w, h = OG.h, rim = OG.base - h, col = C.primary, rib = C.white;
    let [cv, c] = layer(rs, OG.x - w / 2 - 20, rim - 40, w + 40, h + 60); sBack = cv;            // interior strip (behind the cat)
    c.fillStyle = shade(col, 0.4); c.fillRect(OG.x - w / 2 + 6, rim - 16, w - 12, 18);
    [cv, c] = layer(rs, OG.x - w / 2 - 20, rim - 40, w + 40, h + 60); sBody = cv;                // front wall
    c.fillStyle = 'rgba(8,0,18,0.34)'; ell(c, OG.x + 8, OG.base + 1, w * 0.6, 10); c.fill();
    let g = c.createLinearGradient(OG.x - w / 2, 0, OG.x + w / 2, 0);
    g.addColorStop(0, mix(col, '#FFFFFF', 0.28)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, 0.66));
    c.fillStyle = g; c.fillRect(OG.x - w / 2, rim, w, h);
    g = c.createLinearGradient(0, rim + h * 0.7, 0, OG.base); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,0,20,0.28)'); c.fillStyle = g; c.fillRect(OG.x - w / 2, rim, w, h);
    ribbonV(c, OG.x, rim, OG.base, w * 0.17, rib);
    c.fillStyle = mix(col, '#FFFFFF', 0.35); c.fillRect(OG.x - w / 2, rim, w, 6);
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(OG.x - w / 2, rim, 3, h);
    const lw = w + 24, lh = 36;                                                                  // lid, origin = bottom centre
    [cv, c] = layer(rs, -lw / 2 - 10, -lh - 40, lw + 20, lh + 60); sLid = cv;
    g = c.createLinearGradient(-lw / 2, 0, lw / 2, 0); g.addColorStop(0, mix(col, '#FFFFFF', 0.35)); g.addColorStop(0.45, mix(col, '#FFFFFF', 0.1)); g.addColorStop(1, shade(col, 0.7));
    c.fillStyle = g; c.fillRect(-lw / 2, -lh, lw, lh);
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(-lw / 2, -6, lw, 6);
    ribbonV(c, 0, -lh, 0, w * 0.17, rib); bow(c, 0, -lh + 2, 40, rib);
  }

  function paintSprites() {
    sprL = LCOL.map((q) => glowSprite(64, q[0], q[1], q[2], 1));
    sprGlowS = glowSprite(256, 255, 214, 110, 0.9); sprWarm = glowSprite(192, 255, 190, 90, 0.9);
    dot = dotSprite(16);
    sprStar = mk(160, 160); let c = g2(sprStar);
    c.translate(80, 82); c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 29 : 70, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath();
    let g = c.createRadialGradient(0, -6, 4, 0, 0, 72); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.5, mix(C.hlYellow, '#FFFFFF', 0.55)); g.addColorStop(1, C.hlYellow);
    c.fillStyle = g; c.fill(); c.lineJoin = 'round'; c.strokeStyle = mix(C.hlYellow, '#FFFFFF', 0.7); c.lineWidth = 5; c.stroke();
    sprRays = mk(512, 512); c = g2(sprRays); c.translate(256, 256);
    for (let k = 0; k < 8; k++) {
      const len = k % 2 ? 150 : 250, hwid = k % 2 ? 7 : 9;
      c.save(); c.rotate(k * Math.PI / 4); g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, 'rgba(255,240,190,0.75)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -hwid); c.lineTo(len, 0); c.lineTo(0, hwid); c.closePath(); c.fill(); c.restore();
    }
    sprSp = mk(64, 64); c = g2(sprSp); c.translate(32, 32);
    g = c.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,240,200,0.3)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64);
    c.fillStyle = '#FFFFFF'; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 3 : 29, a = i * Math.PI / 4 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
  }

  function makeFlakes(n, rand, x0, x1, kmax, szA, szB) {
    const a = { n, x: new Float32Array(n), y: new Float32Array(n), k: new Float32Array(n), s: new Float32Array(n), al: new Float32Array(n), am: new Float32Array(n), m: new Float32Array(n), ph: new Float32Array(n) };
    for (let i = 0; i < n; i++) { a.x[i] = x0 + rand() * (x1 - x0); a.y[i] = rand(); a.k[i] = 1 + Math.floor(rand() * kmax); a.s[i] = szA + rand() * (szB - szA); a.al[i] = 0.45 + rand() * 0.45; a.am[i] = 6 + rand() * 14; a.m[i] = 3 + Math.floor(rand() * 4); a.ph[i] = rand() * TAU; }
    return a;
  }
  function drawFlakes(c, a, tt, y0, rng, alpha) {
    for (let i = 0; i < a.n; i++) {
      let y = (a.y[i] + a.k[i] * tt / 45) % 1; const yy = y0 + y * rng, x = a.x[i] + a.am[i] * Math.sin(TAU * a.m[i] * tt / 45 + a.ph[i]), s = a.s[i] * 2.6;
      c.globalAlpha = a.al[i] * alpha; c.drawImage(dot, x - s / 2, yy - s / 2, s, s);
    }
    c.globalAlpha = 1;
  }

  function build(w, h) {
    free(); gen++;
    W = w; H = h;
    const box = safeBox(W, H, 1000, 1000);
    sc = Math.max(0.2, Math.min(box.w / 1000, box.h / 1000)); ox = box.w / 2 - 960 * sc; oy = box.h / 2 - 540 * sc; rs = sc * 1.05;
    vx0 = -ox / sc; vx1 = (W - ox) / sc; vy0 = -oy / sc; vy1 = (H - oy) / sc;
    const my = gen;
    paintSprites(); paintRoom(); paintTiers(); paintOpenGift(); paintGifts();
    const rnd = mulberry32(332);
    fl = [makeFlakes(46, rnd, vx0, vx1, 1, 1.4, 2.2), makeFlakes(34, rnd, vx0, vx1, 2, 2.2, 3.4), makeFlakes(14, rnd, vx0, vx1, 3, 5, 8)];
    wfl = makeFlakes(26, rnd, win.x, win.x + win.w, 2, 1.2, 2.4);
    const rr = mulberry32(8); sp = []; for (let i = 0; i < 36; i++) sp.push({ b: 4.2 + i * 0.17, x: (rr() - 0.5) * 130, vx: (rr() - 0.5) * 80, vy: -(70 + rr() * 120), s: 14 + rr() * 16, ph: rr() * TAU, col: i % 3 });
    if (typeof Image !== 'undefined') {                                                          // BIQ mark: assets/plaza/biq_white.svg, unmodified; the gift layer is repainted once it is ready
      biqImg = new Image();
      biqImg.onload = () => { if (my !== gen || !built) return; biq = bakeBiq(biqImg, 200); freeCanvas(giftL); paintGifts(); };
      biqImg.src = ASSET('plaza/biq_white.svg');
    }
    if (typeof document !== 'undefined' && document.fonts && document.fonts.load)               // repaint the gift labels once the brand font is ready
      document.fonts.load(THEME.font.bold + ' 18px ' + THEME.font.family, 'Azercell').then(() => { if (my === gen && built && giftL) { freeCanvas(giftL); paintGifts(); } }, () => {});
    built = true;
  }

  const catHead = (c, x, y, tt, rise) => {
    const wig = Math.sin(TAU * tt / 5) * 0.06 * rise;
    for (const q of [-1, 1]) {
      c.save(); c.translate(x + q * 27, y - 22); c.rotate(q * (0.25 + wig));
      c.fillStyle = mix(C.silver, '#FFFFFF', 0.5); c.beginPath(); c.moveTo(-14, 6); c.lineTo(0, -36); c.lineTo(14, 6); c.closePath(); c.fill();
      c.fillStyle = mix(C.mid, '#FFFFFF', 0.55); c.beginPath(); c.moveTo(-8, 4); c.lineTo(0, -24); c.lineTo(8, 4); c.closePath(); c.fill(); c.restore();
    }
    const g = c.createRadialGradient(x - 10, y - 12, 4, x, y, 44); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, mix(C.silver, C.mid, 0.2));
    c.fillStyle = g; ell(c, x, y, 40, 35); c.fill();
    c.fillStyle = C.primary; c.beginPath(); c.moveTo(x - 25, y - 24); c.quadraticCurveTo(x - 4, y - 70, x + 26, y - 78); c.lineTo(x + 28, y - 25); c.closePath(); c.fill();
    c.fillStyle = C.white; ell(c, x + 1, y - 25, 30, 8); c.fill(); ell(c, x + 27, y - 79, 8.5, 8.5); c.fill();
    const ph = (tt % 15), blink = ph > 7.3 && ph < 7.55 ? 0.15 : 1;
    c.fillStyle = shade(C.primary, 0.3); for (const q of [-1, 1]) { ell(c, x + q * 14, y + 1, 4.6, 5.8 * blink); c.fill(); }
    c.fillStyle = '#FFFFFF'; for (const q of [-1, 1]) { ell(c, x + q * 14 - 1.5, y - 1.5, 1.6, 1.6 * blink); c.fill(); }
    c.fillStyle = rgba(C.hlOrange, 0.28); ell(c, x - 26, y + 10, 8, 5); c.fill(); ell(c, x + 26, y + 10, 8, 5); c.fill();
    c.fillStyle = mix(C.hlOrange, '#FFFFFF', 0.45); c.beginPath(); c.moveTo(x - 4, y + 8); c.lineTo(x + 4, y + 8); c.lineTo(x, y + 13); c.closePath(); c.fill();
    c.strokeStyle = shade(C.primary, 0.4); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y + 13); c.quadraticCurveTo(x - 5, y + 20, x - 10, y + 16); c.moveTo(x, y + 13); c.quadraticCurveTo(x + 5, y + 20, x + 10, y + 16); c.stroke();
    c.strokeStyle = rgba(C.silver, 0.9); c.lineWidth = 1.2; c.beginPath();
    for (const q of [-1, 1]) for (let k = -1; k <= 1; k++) { c.moveTo(x + q * 22, y + 11 + k * 3); c.lineTo(x + q * 46, y + 8 + k * 7); }
    c.stroke();
  };

  const setW = (ctx, z, par) => ctx.setTransform(sc * z, 0, 0, sc * z, ox + sc * (960 - 960 * z + par), oy + sc * (600 - 600 * z));

  return {
    name: 'yolka', duration: 45000, warm: 0,
    init(ctx, w, h) { st = 0; build(w, h); },
    resize(w, h) { build(w, h); },
    update(dtRaw) { st += clampDt(dtRaw * 1000); },
    draw(ctx) {
      if (!built) return;
      const calm = isCalm(), tt = calm ? 9 : st % 45, sw = calm ? 0 : Math.sin(TAU * tt / 45);
      const z = calm ? 1 : 1 + 0.0125 * (1 - Math.cos(TAU * tt / 45)), zg = 1 + (z - 1) * 1.7;
      ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, -m + sw * 9 * sc, -m);
      if (!calm) {                                                                              // snow seen through the window
        setW(ctx, 1, sw * 9); ctx.save(); ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip(); drawFlakes(ctx, wfl, tt, win.y, win.h, 0.9); ctx.restore();
      }
      setW(ctx, z, 0); ctx.drawImage(treeL, TL.x, TL.y, TL.w, TL.h);
      // twinkling lights: additive glow, a slow wave travels along each garland
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < nb; i++) {
        const b = calm ? 0.85 : 0.6 + 0.4 * Math.sin(TAU * (tt / PER[bper[i]] - bph[i] * 1.6)), s = 30 + 22 * b;
        ctx.globalAlpha = 0.35 + 0.65 * b; ctx.drawImage(sprL[bcol[i]], bx[i] - s / 2, by[i] - s / 2, s, s);
      }
      // star: soft pulse (3 s) and slowly turning rays (45 s)
      const pu = calm ? 0.5 : 0.5 + 0.5 * Math.sin(TAU * tt / 3), sy = 158;
      ctx.globalAlpha = 0.5 + 0.3 * pu; const gs = 330 + 50 * pu; ctx.drawImage(sprGlowS, CX - gs / 2, sy - gs / 2, gs, gs);
      ctx.save(); ctx.translate(CX, sy); ctx.rotate(TAU * tt / 45); ctx.globalAlpha = 0.4 + 0.4 * pu; const rk = 470 + 40 * pu; ctx.drawImage(sprRays, -rk / 2, -rk / 2, rk, rk); ctx.restore();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      const ss = 1 + 0.05 * pu; ctx.drawImage(sprStar, CX - 40 * ss, sy - 41 * ss, 80 * ss, 80 * ss);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.4 * pu; ctx.drawImage(sprGlowS, CX - 55, sy - 55, 110, 110);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      // gifts (nearer layer: a little more parallax) and the opening gift
      setW(ctx, zg, -sw * 7); ctx.drawImage(giftL, GL.x, GL.y, GL.w, GL.h);
      const cy = tt % 15, op = smooth((cy - 2) / 2.5) * (1 - smooth((cy - 12.5) / 2)), rise = smooth((cy - 4) / 2.5) * (1 - smooth((cy - 11) / 2));
      const rim = OG.base - OG.h, sx = OG.x - OG.w / 2 - 20, sy0 = rim - 40;
      ctx.drawImage(sBack, sx, sy0, OG.w + 40, OG.h + 60);
      if (op > 0.01) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * op; ctx.drawImage(sprWarm, OG.x - 120, rim - 100, 240, 200); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      if (rise > 0.005) catHead(ctx, OG.x + 4, lerp(rim + 52, rim - 12, rise), tt, rise);
      ctx.drawImage(sBody, sx, sy0, OG.w + 40, OG.h + 60);
      if (rise > 0.7) { const pa = (rise - 0.7) / 0.3; ctx.globalAlpha = pa; ctx.fillStyle = '#FFFFFF'; for (const q of [-1, 1]) { ell(ctx, OG.x + q * 38, rim + 3, 15, 10); ctx.fill(); } ctx.globalAlpha = 1; }
      ctx.save(); ctx.translate(OG.x + (-70) * op, rim + 2 - 118 * op + 4 * Math.sin(TAU * tt / 5) * op); ctx.rotate(-0.3 * op);
      const lw = OG.w + 24, lh = 36; ctx.drawImage(sLid, -lw / 2 - 10, -lh - 40, lw + 20, lh + 60); ctx.restore();
      if (!calm || true) {                                                                       // sparkles released by the gift
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sp.length; i++) {
          const q = sp[i], age = cy - q.b, L = 2.6; if (age <= 0 || age >= L) continue;
          const a = age / L, e = a * (2 - a) * 0.5 * L, al = Math.pow(Math.sin(Math.PI * a), 1.2) * (0.65 + 0.35 * Math.sin(age * 5 + q.ph)), s = q.s * (0.7 + 0.3 * al) * 1.6;
          ctx.globalAlpha = al; const px = OG.x + q.x + q.vx * e, py = rim - 6 + q.vy * e; ctx.drawImage(sprSp, px - s / 2, py - s / 2, s, s);
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      if (!calm) { setW(ctx, 1, 0); for (let l = 0; l < 3; l++) drawFlakes(ctx, fl[l], tt, vy0 - 20, vy1 - vy0 + 60, l === 2 ? 0.55 : 1); }
      ctx.restore();
    },
    dispose() { gen++; if (biqImg) { biqImg.onload = null; biqImg = null; } free(); },
  };
}

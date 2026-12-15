// logo30 (v3.3.9): the Azercell 30th-anniversary lettering "30 il səninlə başlayır" redrawn as vector strokes (no raster, sharp at any size).
// Layout follows the owner's logo image: cursive "30" with a small "il" inside the 0, "səninlə" on line 1, "başlayır" on line 2.
// Look: silver-violet metallic tube (dark violet rim, vertical metal gradient, white top highlight) plus a soft white glow.
// Shared by anniv30 (animated handwriting reveal, shine, glow pulse) and cake30 (static, same lettering).
// shortcut: the glyph outlines are hand-made single-stroke curves, not a font; add letters to GLYPH before using other words.
import { mk, g2, freeCanvas } from './util.js';

const GLYPH = {
  n: [['M0,-95 C-3,-60 -2,-25 0,0', 'M0,-55 C10,-98 54,-104 56,-58 C57,-30 54,-8 66,-8'], 70],
  i: [['M2,-92 C0,-55 0,-20 6,-4 C12,4 22,-6 30,-10', 'M6,-128 L7,-128'], 34],
  'ı': [['M2,-92 C0,-55 0,-20 6,-4 C12,4 22,-6 30,-10'], 30],
  l: [['M0,-6 C26,-40 46,-188 30,-190 C12,-192 8,-60 10,-22 C11,2 26,0 38,-10'], 42],
  s: [['M44,-80 C40,-100 6,-100 10,-72 C14,-52 44,-52 44,-28 C44,0 6,0 2,-24'], 54],
  'ş': [['M44,-80 C40,-100 6,-100 10,-72 C14,-52 44,-52 44,-28 C44,0 6,0 2,-24', 'M22,2 C34,8 34,22 18,28'], 54],
  'ə': [['M2,-86 C26,-98 48,-82 44,-40 C38,6 4,-8 6,-48 L46,-50'], 56],
  b: [['M0,-6 C26,-40 44,-190 28,-190 C10,-190 6,-60 8,-24', 'M10,-70 C30,-108 60,-94 56,-52 C52,-10 14,-2 9,-30'], 66],
  a: [['M44,-70 C30,-100 4,-90 4,-50 C4,-12 36,-6 44,-40', 'M46,-92 C44,-60 44,-26 50,-6 C56,2 62,-6 70,-10'], 72],
  y: [['M0,-92 C-4,-50 8,-10 30,-14 C44,-18 48,-60 48,-92', 'M48,-92 C50,-30 52,30 28,56 C10,74 -10,56 10,46'], 62],
  r: [['M0,-92 C-2,-55 0,-20 2,0', 'M2,-50 C10,-96 30,-104 46,-86'], 50],
};
const BIG = ['M10,-205 C70,-250 160,-215 115,-150 C95,-120 75,-114 62,-110 C150,-114 176,-55 126,-12 C90,18 36,8 14,-28',
  'M345,-215 C230,-228 185,-115 200,-40 C215,45 330,35 358,-58 C380,-135 372,-208 345,-215'];
const SLANT = 0.22, WID = 24, RIM = 9, PAD = 44;

/** transform every point of an absolute M/L/C path */
function xf(d, f) {
  return d.replace(/([MLC])([^MLC]*)/g, (m, c, a) => {
    const n = a.trim().split(/[ ,]+/).map(Number), o = [];
    for (let i = 0; i < n.length; i += 2) { const p = f(n[i], n[i + 1]); o.push(p[0].toFixed(1) + ',' + p[1].toFixed(1)); }
    return c + o.join(' ');
  });
}
function pts(d) {                                  // control points per segment: [[x,y],...] segments
  const segs = []; let cur = null;
  d.replace(/([MLC])([^MLC]*)/g, (m, c, a) => {
    const n = a.trim().split(/[ ,]+/).map(Number), P = []; for (let i = 0; i < n.length; i += 2) P.push([n[i], n[i + 1]]);
    if (c === 'M') cur = P[0]; else { segs.push([cur].concat(P)); cur = P[P.length - 1]; }
    return m;
  });
  return segs;
}
function length(d) {
  let L = 0;
  for (const s of pts(d)) {
    let px = s[0][0], py = s[0][1];
    for (let k = 1; k <= 20; k++) {
      const t = k / 20, u = 1 - t; let x, y;
      if (s.length === 2) { x = s[0][0] + (s[1][0] - s[0][0]) * t; y = s[0][1] + (s[1][1] - s[0][1]) * t; }
      else { x = u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0]; y = u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]; }
      L += Math.hypot(x - px, y - py); px = x; py = y;
    }
  }
  return Math.max(L, 1);
}

function word(str, ox, oy, sx, sy, post) {
  const out = []; let x = ox;
  for (const ch of str) {
    const g = GLYPH[ch];
    for (const d of g[0]) out.push(xf(d, (px, py) => { const a = [x + px * sx - SLANT * sy * py, oy + py * sy]; return post ? post(a[0], a[1]) : a; }));
    x += g[1] * sx;
  }
  return out;
}

/** The "30" mark with the small "il" inside the 0 as SVG path strings, for scenes that stack the 3 over the 0 (cake).
 *  f(x, y, part) maps logo units to the caller's space; part 0 = the 3, 1 = the 0 and its "il". Draw with a round line cap. */
export function markStrokes(f) {
  const g = (part) => (x, y) => f(x, y, part);
  return [xf(BIG[0], g(0)), xf(BIG[1], g(1)), ...word('il', 245, -4, 0.8, 0.58, g(1))];
}

function build() {
  const out = [BIG[0], BIG[1]];
  out.push(...word('il', 245, -4, 0.8, 0.58), ...word('səninlə', 400, 0, 1.9, 1), ...word('başlayır', 290, 240, 1.9, 1));
  const strokes = out.map((d) => ({ d, len: length(d), p2d: null }));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, tot = 0;
  for (const s of strokes) {
    s.start = tot; tot += s.len;
    for (const sg of pts(s.d)) for (const p of sg) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  }
  const m = PAD + WID / 2;
  return { strokes, total: tot, bx: x0 - m, by: y0 - m, bw: x1 - x0 + 2 * m, bh: y1 - y0 + 2 * m };
}
const MODEL = build();
export const LOGO30_ASPECT = MODEL.bw / MODEL.bh;

/** paint strokes in unit space; p = reveal progress 0..1 (strokes are written one after another, in reading order) */
function paint(c, p) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const pass = (width, style, dx, dy) => {
    c.save(); c.translate(dx, dy); c.lineWidth = width; c.strokeStyle = style;
    for (const s of MODEL.strokes) {
      const q = Math.min(1, Math.max(0, (p * MODEL.total - s.start) / s.len)); if (q <= 0) break;
      if (!s.p2d) s.p2d = new Path2D(s.d);
      if (q >= 1) c.setLineDash([]); else { c.setLineDash([s.len, s.len + 4]); c.lineDashOffset = s.len * (1 - q); }
      c.stroke(s.p2d);
    }
    c.restore();
  };
  const g = c.createLinearGradient(0, MODEL.by, 0, MODEL.by + MODEL.bh);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.3, '#E9DFFA'); g.addColorStop(0.55, '#B79CE0'); g.addColorStop(0.8, '#8D68C8'); g.addColorStop(1, '#C9B4EE');
  pass(WID + RIM, '#3A1A66', 0, 0);
  pass(WID, g, 0, 0);
  pass(WID * 0.3, 'rgba(255,255,255,0.8)', -WID * 0.14, -WID * 0.2);
  pass(WID * 0.22, 'rgba(70,30,130,0.35)', WID * 0.2, WID * 0.28);
}

/** a sized view of the logo: view.size(widthPx); view.draw(ctx, cx, cy, {p, alpha, pulse, shine}) */
export function logo30View() {
  let w = 0, h = 0, full = null, glow = null, sc = null;
  const free = () => { [full, glow, sc].forEach(freeCanvas); full = glow = sc = null; };
  const place = (c, x0, y0) => { c.translate(x0, y0); c.scale(w / MODEL.bw, w / MODEL.bw); c.translate(-MODEL.bx, -MODEL.by); };
  return {
    aspect: LOGO30_ASPECT,
    get w() { return w; }, get h() { return h; },
    size(px) {
      px = Math.max(40, Math.round(px)); if (px === w && full) return;
      free(); w = px; h = Math.round(w / LOGO30_ASPECT);
      full = mk(w, h); const c = g2(full); c.save(); place(c, 0, 0); paint(c, 1); c.restore();
      glow = mk(w, h); const gc = g2(glow); gc.filter = 'blur(' + Math.max(2, w * 0.014).toFixed(1) + 'px)'; gc.drawImage(full, 0, 0); gc.drawImage(full, 0, 0); gc.filter = 'none';
      sc = mk(w, h);
    },
    draw(ctx, cx, cy, o) {
      if (!full) return; const p = o.p === undefined ? 1 : o.p, al = o.alpha === undefined ? 1 : o.alpha; if (al <= 0.003 || p <= 0) return;
      const x0 = Math.round(cx - w / 2), y0 = Math.round(cy - h / 2);
      ctx.save(); ctx.globalAlpha = al; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * (0.3 + 0.22 * (o.pulse || 0)) * Math.min(1, p * 1.5); ctx.drawImage(glow, x0, y0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = al;
      if (p >= 1) ctx.drawImage(full, x0, y0); else { ctx.save(); place(ctx, x0, y0); paint(ctx, p); ctx.restore(); }
      if (o.shine >= 0 && o.shine <= 1 && p >= 1) {
        const c = g2(sc), bx = -w * 0.25 + o.shine * w * 1.5, bwid = w * 0.16;
        c.clearRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
        const g = c.createLinearGradient(bx - bwid, 0, bx + bwid, h * 0.5);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-in'; c.drawImage(full, 0, 0); c.globalCompositeOperation = 'source-over';
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al; ctx.drawImage(sc, x0, y0);
      }
      ctx.restore();
    },
    free,
  };
}

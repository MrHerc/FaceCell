// Plaza illustration geometry (P3b). ONE source for both outputs:
//   node assets/_src/build_plaza.mjs   -> assets/plaza/plaza.svg, yolka.svg, plaza_geom.json
//   js/scenes/plaza.js                 -> paints the same shapes into offscreen canvases (Path2D from the same `d` strings)
// World = 1920 x 1080. Flat vector, brand palette only (BRAND_SPEC section 1). Reference photo: layout only, nothing copied.
export const C = {
  purple: '#5C2483', mid: '#7C6EB0', blue: '#00B0DB', silver: '#EDEDED', white: '#FFFFFF',
  yellow: '#EBBD00', orange: '#EA5B0C', green: '#BCCF00',
};
export const GROUND = 900;            // pavement line: figures, tree and clip stand here
export const CX = 760;                // building centre line
export const FLOORS = 12;
export const TREE_POS = { x: 1250, y: GROUND + 2 - 350 };   // tree layer top-left in the world (base on the pavement)

const R = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const P = (pts) => 'M' + pts.map((p) => p.join(' ')).join('L') + 'z';
const sh = (d, f, o, extra) => Object.assign({ d, f, o: o == null ? 1 : o }, extra);
const ln = (d, s, sw, o) => ({ d, f: null, s, sw, o: o == null ? 1 : o });

function skyline() {
  const a = [];
  // far buildings left and right, soft Mid Purple silhouettes; balcony stripes in white at low alpha
  a.push(sh(R(60, 640, 150, 300), C.mid, 0.28), sh(R(210, 720, 110, 220), C.mid, 0.2), sh(R(320, 790, 90, 150), C.mid, 0.16));
  for (let i = 0; i < 12; i++) a.push(sh(R(70, 660 + i * 22, 130, 3), C.white, 0.08));
  // neighbour tower right: balconies as stacked ledges (white 0.28), window dots
  const tx = 1230, tw = 140, ty = 300;
  a.push(sh(R(tx, ty, tw, 640), C.mid, 0.46), sh(R(tx + tw - 26, ty, 26, 640), C.purple, 0.18));
  for (let i = 0; i < 24; i++) {
    const y = ty + 14 + i * 26;
    a.push(sh(R(tx - 6, y, tw + 12, 5), C.white, 0.34), sh(R(tx + 12, y + 8, 22, 14), C.blue, 0.22), sh(R(tx + 54, y + 8, 22, 14), C.blue, 0.22), sh(R(tx + 96, y + 8, 22, 14), C.blue, 0.22));
  }
  a.push(sh(R(tx + 20, ty - 14, tw - 40, 14), C.mid, 0.46));
  a.push(sh(R(1390, 470, 100, 470), C.mid, 0.3), sh(R(1500, 640, 120, 300), C.mid, 0.22), sh(R(1640, 560, 90, 380), C.mid, 0.26), sh(R(1740, 700, 180, 240), C.mid, 0.2));
  for (let i = 0; i < 14; i++) a.push(sh(R(1394, 484 + i * 32, 92, 4), C.white, 0.14));
  for (let i = 0; i < 12; i++) a.push(sh(R(1644, 574 + i * 30, 82, 4), C.white, 0.12));
  a.push(sh(R(0, 930, 1920, 20), C.mid, 0.22));
  return { x: 0, y: 270, w: 1920, h: 690, shapes: a };
}

function building() {
  const a = [], panes = [], glass = [];
  const T = 205, B = 900;
  // shoulders (upper block) with overhang wedges, lower body slightly widening toward the base
  a.push(sh(R(440, T, 640, 125), C.silver));
  a.push(sh(P([[470, 330], [1050, 330], [1066, B], [454, B]]), C.silver));
  a.push(sh(P([[440, 330], [528, 330], [528, 368]]), C.mid, 0.7), sh(P([[1080, 330], [992, 330], [992, 368]]), C.mid, 0.7));
  a.push(sh(R(440, 326, 640, 4), C.purple, 0.22));
  a.push(sh(P([[1000, 330], [1050, 330], [1066, B], [1010, B]]), C.purple, 0.09));            // far-side shade
  a.push(sh(P([[454, 330], [470, 330], [470, B], [454, B]]), C.white, 0.7));                  // lit edge
  // panel seams: 20 columns x 14 rows over the whole facade (Mid Purple hairlines)
  let seams = '';
  for (let i = 1; i < 16; i++) { const x = 440 + i * 40; seams += `M${x} ${T}V${B}`; }
  for (let j = 1; j < 16; j++) { const y = T + j * 44; if (y < B) seams += `M440 ${y}H1080`; }
  a.push(ln(seams, C.mid, 1.2, 0.22));
  // centre tower: curved parapet, glass columns of unequal width (curve illusion)
  a.push(sh('M628 232Q760 190 892 232V246H628z', C.white, 1), ln('M628 232Q760 190 892 232', C.mid, 2, 0.5));
  a.push(sh(R(636, 244, 248, 552), C.silver));
  const gT = 252, gB = 790, fh = (gB - gT) / FLOORS;
  const cw = [26, 36, 52, 52, 36, 26];                         // centre tower pane widths, 228 total
  const colsX = [];
  { let x = 646; for (const w of cw) { colsX.push([x, w]); x += w + 2; } }
  const sides = [[526, 26], [558, 26], [590, 26]], sidesR = [[912, 26], [944, 26], [976, 26]];
  const colList = sides.concat(colsX, sidesR);                 // 12 columns: 0-2 left, 3-8 centre, 9-11 right
  // glass base per column (Blue + Purple overlay), shading by column for the curved tower
  colList.forEach(([x, w], n) => {
    a.push(sh(R(x, gT, w, gB - gT), C.blue, 1));
    const edge = n >= 3 && n <= 8 ? Math.abs(n - 5.5) / 2.5 : 0.35;      // 0 centre, 1 edge
    a.push(sh(R(x, gT, w, gB - gT), C.purple, 0.38 + 0.3 * edge));
    if (n >= 3 && n <= 8) a.push(sh(R(x + 3, gT, w * 0.34, gB - gT), C.white, 0.16 * (1 - edge)));
  });
  for (let f = 0; f < FLOORS; f++) {
    const y = gB - (f + 1) * fh;
    colList.forEach(([x, w], n) => { panes.push({ id: `w-${f}-${n}`, f, n, x, y: +(y + 2).toFixed(1), w, h: +(fh - 4).toFixed(1) }); });
  }
  // mullions: horizontal rows across glass, thin Silver
  let mu = '';
  for (let f = 0; f <= FLOORS; f++) { const y = +(gB - f * fh).toFixed(1); colList.forEach(([x, w]) => { mu += `M${x} ${y}h${w}`; }); }
  a.push(ln(mu, C.silver, 3, 1));
  glass.push(...colList.map(([x, w]) => R(x, gT, w, gB - gT)));
  // side columns frame
  a.push(sh(R(520, 246, 92, 4), C.silver), sh(R(906, 246, 92, 4), C.silver));
  // plinth and lobby (ground floor): three glass bays, revolving door
  a.push(sh(R(470, 800, 580, 100), C.silver), sh(R(470, 888, 580, 12), C.purple, 0.16));
  const bays = [[560, 806, 88, 90], [872, 806, 88, 90]];
  bays.forEach(([x, y, w, h]) => { a.push(sh(R(x, y, w, h), C.blue), sh(R(x, y, w, h), C.purple, 0.55), sh(R(x + 6, y, 18, h), C.white, 0.12), ln(R(x, y, w, h), C.silver, 3, 1)); glass.push(R(x, y, w, h)); });
  a.push(sh(R(668, 806, 184, 94), C.blue), sh(R(668, 806, 184, 94), C.purple, 0.5), ln(R(668, 806, 184, 94), C.silver, 3, 1));
  a.push(sh(R(700, 820, 120, 80), C.purple, 0.85), sh(R(700, 820, 120, 80), C.blue, 0.15));
  a.push(sh('M706 900A54 54 0 0 1 814 900z', C.white, 0.18));                                   // revolving door drum
  a.push(ln('M760 826V900M726 872L794 872', C.silver, 3, 0.9), ln('M706 900A54 54 0 0 1 814 900', C.silver, 3, 1));
  glass.push(R(668, 806, 184, 94));
  // canopy: blue steel lattice in front of the entrance
  a.push(sh(P([[585, 802], [935, 802], [900, 772], [620, 772]]), C.blue, 0.22));
  let lat = '';
  for (let x = 620; x < 900; x += 20) lat += `M${x} 772L${x + 10} 802L${x + 20} 772`;
  a.push(ln(lat, C.blue, 2, 1), ln('M620 772H900M585 802H935M620 772L585 802M900 772L935 802', C.blue, 3.5, 1));
  const canopyLights = [];
  for (let i = 0; i < 15; i++) canopyLights.push([+(590 + i * 24.6).toFixed(1), 803]);
  // roof sign: light panel (the logo is drawn unmodified on it by the scene), antenna
  a.push(sh(R(470, 142, 290, 64), C.white, 1), ln(R(470, 142, 290, 64), C.mid, 1.5, 0.45), sh(R(484, 204, 12, 8), C.mid, 0.6), sh(R(734, 204, 12, 8), C.mid, 0.6));
  a.push(sh(R(1068, 160, 5, 48), C.silver), ln(R(1068, 160, 5, 48), C.mid, 1, 0.5), sh('M1070.5 155a5 5 0 1 1 0.01 0z', C.blue, 0.9));
  return {
    x: 420, y: 100, w: 680, h: 810, shapes: a,
    panes, glass, canopyLights, logoSlot: { x: 480, y: 148, w: 270, h: 52 },
    door: { x: 668, y: 806, w: 184, h: 94 },
  };
}

function front() {
  const a = [];
  // pavement, kerb, road, markings
  a.push(sh(R(0, GROUND, 1920, 30), C.silver), sh(R(0, GROUND + 26, 1920, 14), C.mid, 0.55));
  let pv = ''; for (let x = 0; x < 1920; x += 60) pv += `M${x} ${GROUND}v26`;
  a.push(ln(pv, C.mid, 1, 0.2));
  a.push(sh(R(0, GROUND + 40, 1920, 140), C.purple, 0.92));
  a.push(sh(R(0, GROUND + 40, 1920, 5), C.white, 0.18));
  // fix2 N11 (DESIGN_REVIEW_v3_rc1 m4): the white squares and the yellow dashes were leftovers; only the road's centre line stays
  let zebra = ''; for (let i = 0; i < 9; i++) zebra += R(560 + i * 74, 958, 38, 12);
  a.push(sh(zebra, C.white, 0.65));
  // steps (4 treads going down toward the road)
  for (let i = 0; i < 4; i++) a.push(sh(R(520 - i * 12, GROUND + i * 7, 480 + i * 24, 7), i % 2 ? C.silver : C.white, 1), sh(R(520 - i * 12, GROUND + i * 7 + 6, 480 + i * 24, 2), C.purple, 0.3));
  // hedges at both ends of the steps (rounded bumps; a few Highlight Green leaves, sparingly)
  const hedge = (x0, x1) => {
    a.push(sh(R(x0, GROUND - 22, x1 - x0, 24), C.purple, 0.8));
    let b = ''; for (let x = x0 + 8; x < x1 - 4; x += 16) b += `M${x - 8} ${GROUND - 14}a8 10 0 0 1 16 0z`;
    a.push(sh(b, C.mid, 0.95));
    for (let x = x0 + 18, i = 0; x < x1 - 8; x += 24, i++) a.push(sh(`M${x} ${GROUND - 12}a2.5 2.5 0 1 1 0.01 0z`, i % 4 === 3 ? C.green : C.silver, i % 4 === 3 ? 0.9 : 0.5));
  };
  hedge(410, 470); hedge(1018, 1066);
  // two P signs on poles
  const psign = (x) => {
    a.push(sh(R(x - 1.5, GROUND - 56, 3, 58), C.silver, 1), sh(R(x - 16, GROUND - 100, 32, 44), C.blue, 1), ln(R(x - 16, GROUND - 100, 32, 44), C.white, 2, 1));
    a.push(sh(`M${x - 8} ${GROUND - 92}h9a8 8 0 0 1 0 16h-4v10h-5zM${x - 3} ${GROUND - 87}v6h4a3 3 0 0 0 0-6z`, C.white, 1, { eo: true }));
  };
  psign(446); psign(1050);
  return { x: 0, y: GROUND - 110, w: 1920, h: 1080 - (GROUND - 110), shapes: a };
}

// Tree layer in local coordinates (0,0 = top-left of its bbox). Tree width 220, height 330.
function tree() {
  const a = [], lights = [];
  const W = 240, H = 350, cx = 120;
  a.push(sh(R(cx - 14, H - 54, 28, 54), C.purple, 1), sh(R(cx - 14, H - 54, 10, 54), C.white, 0.14));
  const tiers = [[44, 128, 36], [96, 168, 52], [148, 208, 70], [200, 248, 88]];     // [y0, y1, halfwidth], bottom-most last
  for (let i = tiers.length - 1; i >= 0; i--) { /* draw back to front: top tier last is visible over lower ones */ }
  const order = [3, 2, 1, 0];
  order.forEach((k) => {
    const [y0, y1, hw] = tiers[k];
    const yb = y1 + 30 + (k === 3 ? 20 : 0), top = y0 - 24 + (k === 0 ? 8 : 0);
    // fix2 N13: solid tiers in Purple / Mid Purple with a Silver outline, so the tree reads as a decorated tree, not a pictogram
    // v3.3 I3 (R6): every tier Purple. Mid Purple tiers 1 and 3 matched the yolka sky (#7C6EB0 band) and read as half transparent
    a.push(sh(P([[cx, top], [cx + hw + 20, yb], [cx - hw - 20, yb]]), C.purple, 1));
    a.push(sh(P([[cx, top], [cx - hw - 20, yb], [cx - (hw + 20) * 0.35, yb]]), C.white, 0.08));
    a.push(ln(P([[cx, top], [cx + hw + 20, yb], [cx - hw - 20, yb]]), C.silver, 2.5, 0.9));
    // snow cap along the lower edge (white scallops)
    let cap = ''; const n = 5 + k;
    for (let j = 0; j < n; j++) { const x = cx - hw - 14 + (j + 0.5) * ((hw + 14) * 2 / n); cap += `M${(x - 9).toFixed(1)} ${yb}a9 7 0 0 1 18 0z`; }
    a.push(sh(cap, C.white, 0.92));
    // garland of lights: points along a shallow zigzag on the tier
    for (let j = 0; j < 4 + k; j++) {
      const t = (j + 0.5) / (4 + k), x = cx - (hw + 8) * (1 - t * 2) * (1 - 0) * 0.92 + 0, y = top + (yb - top) * (0.45 + 0.35 * Math.sin(j * 1.7 + k));
      const half = ((y - top) / (yb - top)) * (hw + 20) * 0.85;
      lights.push([+(cx + (t * 2 - 1) * half).toFixed(1), +y.toFixed(1)]);
    }
  });
  // star Highlight Yellow
  const sx = cx, sy = 12, ro = 20, ri = 8.5; let st = '';
  for (let i = 0; i < 10; i++) { const r = i % 2 ? ri : ro, ang = -Math.PI / 2 + i * Math.PI / 5; st += (i ? 'L' : 'M') + (sx + Math.cos(ang) * r).toFixed(1) + ' ' + (sy + 20 + Math.sin(ang) * r).toFixed(1); }
  a.push(sh(st + 'z', C.yellow, 1));
  // gifts under the tree: Purple / Blue / Silver, white ribbons
  const gift = (x, y, w, h, col) => { a.push(sh(R(x, y, w, h), col, 1), sh(R(x + w / 2 - 3, y, 6, h), C.white, 0.9), sh(R(x, y + h * 0.35, w, 6), C.white, 0.9), sh(R(x + w / 2 - 9, y - 7, 18, 7), C.white, 0.9)); };
  gift(24, H - 36, 40, 36, C.blue); gift(176, H - 30, 36, 30, C.mid); gift(62, H - 22, 28, 22, C.silver);
  return { x: 0, y: 0, w: W, h: H, shapes: a, lights, star: [sx, sy + 20] };
}

export function buildPlaza() {
  const L = { skyline: skyline(), building: building(), front: front(), tree: tree() };
  // tree light colours: Purple-family palette, accents (Yellow/Orange/Green) exactly 1 in 6
  const pal = [C.white, C.blue, C.silver, C.mid, C.white, C.blue];
  const acc = [C.yellow, C.orange, C.green];
  L.tree.lights = L.tree.lights.map((p, i) => ({ x: p[0], y: p[1], c: i % 6 === 5 ? acc[((i / 6) | 0) % 3] : pal[i % pal.length], ph: (i * 0.37) % 1, acc: i % 6 === 5 }));
  return { layers: L, ground: GROUND, cx: CX, floors: FLOORS };
}

/** SVG text of one layer (shapes at world coordinates, viewBox = layer bbox). */
export function layerSvg(layer, idPrefix, tx = 0, ty = 0) {
  const body = layer.shapes.map((s) => {
    const at = [`d="${s.d}"`];
    at.push(s.f ? `fill="${s.f}"` : 'fill="none"');
    if (s.s) at.push(`stroke="${s.s}" stroke-width="${s.sw}"`);
    if (s.o != null && s.o !== 1) at.push(`opacity="${s.o}"`);
    if (s.eo) at.push('fill-rule="evenodd"');
    return `<path ${at.join(' ')}/>`;
  }).join('\n');
  return `<g id="${idPrefix}" transform="translate(${tx} ${ty})">\n${body}\n</g>`;
}

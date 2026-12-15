// Scene `cake30` (v3.3.6, 40 s seamless loop): seven employees share the Azercell 30th anniversary cake on one long table.
// The cake (purple fondant, twisted rope border, blue-to-teal ribbon, white script "30") is drawn in code, no photo. It is wheeled in from the left,
// sparkles, and ten slices are cut with a spatula and lifted onto the plates; the cake visibly shrinks, then the rest is wheeled out to the right.
// Everything is a pure function of the loop time t (no particle state), so the loop closes by construction: at t = 0 and t = 40 the cake is off screen,
// plates are empty, nobody eats, and every periodic motion (blink 4 s, chew 60 and bites 11..14 per loop) has a period that divides 40 s.
// Flash rate: sparkles/hearts fade slowly (<= 0.5 Hz per element), nothing strobes. Layout uses safeBox() so the #brand card stays clear.
import { TAU, safeBox, smooth } from './util.js';
import { C, mix, shade } from './brand.js';
import { THEME } from '../theme.js';
import { isCalm } from '../motion.js';
import { PEOPLE, drawPerson } from './cake30_people.js';
import { logo30View, markStrokes } from './logo30.js';
const brand = logo30View();

const T = 40, CALM_T = 20, WW = 1600, WH = 900, TABLE = 575;
const fr = (x) => x - Math.floor(x);
const sm = (a, b, x) => smooth((x - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const hs = (i) => fr(Math.sin(i * 127.1 + 311.7) * 43758.5453);
const FONT = THEME.font.family;
// v3.3.9: the tall sheet cake lies on the table in slight perspective (top edge WT wide, bottom edge WB wide), centred on x = 800, board bottom at y 892.
// Art is drawn flat as a 3:4 plan (AW x AH, K x resolution), warped once into the trapezoid (buildArt) and clipped per cell when slices are cut.
const AW = 300, AH = 400, K = 3, COLS = 5, ROWS = 4, CX = 800, Y0 = 552, CAKE_H = 300, WT = 224, WB = 290, THICK = 20;
const CW = WB / COLS, CH = CAKE_H / ROWS;
const wAt = (v) => WT + (WB - WT) * v;
const cellP = (u, v) => [CX + (u - 0.5) * wAt(v), Y0 + v * CAKE_H];
// cut order: left column first (only the empty left rim), then the right rim and top cells; ribbon and 30 stay readable most of the loop
const ORDER = [[0, 3], [0, 2], [0, 1], [0, 0], [4, 3], [4, 0], [3, 0], [4, 2], [4, 1], [2, 0]];
const WHO = [2, 1, 5, 0, 6, 2, 4, 0, 4, 5];   // v3.3.9: the centre man (3) has no plate any more
const EV0 = 5, EV_DT = 3, EV_D = 2.2;
const PX = [215, 392, 596, 800, 1004, 1208, 1385];
const PLATE = PX.map((x) => [x, 592]); 
const SKIN = ['#D9A878', '#C99468', '#D8AE82', '#CF9C6E', '#C08A5E', '#D6A57A', '#C9966A'];
const HAIR = '#15110f';
// 0 bald+stubble, light-blue jacket | 1 bald+thick beard, brown shirt | 2..5 varied | 6 black-and-white, handlebar moustache
const SPEC = [
  { hair: 'bald', beard: 'stubble', top: '#8FCBEA', inner: '#F2F2F2', jacket: true },
  { hair: 'bald', beard: 'thick', top: '#7A4A2B', inner: '#7A4A2B' },
  { hair: 'wavy', glasses: true, top: '#1E8F8F', inner: '#1E8F8F' },
  { hair: 'long', woman: true, top: '#E0684A', inner: '#E0684A' },
  { hair: 'short', top: '#7C6EB0', inner: '#F4F4F4', tie: '#5C2483' },
  { hair: 'bun', woman: true, top: '#2A7BD0', inner: '#F4F4F4' },
  { hair: 'slick', mus: true, top: '#161616', inner: '#FFFFFF', vest: true },
];
const PHASE = [0.0, 0.31, 0.62, 0.17, 0.47, 0.78, 0.93], BN = [12, 13, 11, 14, 12, 13, 11];
const CONF = [C.primary, C.blue, '#FFFFFF', C.hlYellow, C.mid, '#C9A7EE'];

export default function create(shared) {
  let W = 1920, H = 1080, st = 0, art = null, S = 1, OX = 0, OY = 0, bgc = null;
  const serve = [[], [], [], [], [], [], []];            // placement times per person
  for (let k = 0; k < ORDER.length; k++) serve[WHO[k]].push(EV0 + k * EV_DT + EV_D * 0.88);

  function mkc(w, h) { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function layout() {
    const b = safeBox(W, H, WW, WH);
    S = Math.min(b.w / WW, b.h / WH); OX = (b.w - WW * S) / 2; OY = (b.h - WH * S) / 2;
  }
  /* -------------------------------------------------------------- cake art (plan view 640 x 320, drawn at 2x, shown at 640 x 160) */
  function buildArt() {
    // 1) flat plan, AW x AH, drawn at K x. Shapes are traced in the photo's pixel coordinates; uv() maps a photo point into the plan through the
    //    photo's own cake quad (inverse bilinear), so the photo's skew and perspective are removed before the plan is warped for the scene.
    const flat = mkc(AW * K, AH * K); const x = flat.getContext('2d'); x.scale(K, K);
    const Q = [[165, 470], [808, 458], [1110, 1268], [185, 1500]];   // photo corners TL, TR, BR, BL of the cake top
    const bil = (u, v, i) => (1 - u) * (1 - v) * Q[0][i] + u * (1 - v) * Q[1][i] + u * v * Q[2][i] + (1 - u) * v * Q[3][i];
    const uv = (px, py) => {
      let u = 0.5, v = 0.5;
      for (let it = 0; it < 12; it++) {
        const ex = bil(u, v, 0) - px, ey = bil(u, v, 1) - py;
        const a = (1 - v) * (Q[1][0] - Q[0][0]) + v * (Q[2][0] - Q[3][0]), b = (1 - u) * (Q[3][0] - Q[0][0]) + u * (Q[2][0] - Q[1][0]);
        const c = (1 - v) * (Q[1][1] - Q[0][1]) + v * (Q[2][1] - Q[3][1]), d = (1 - u) * (Q[3][1] - Q[0][1]) + u * (Q[2][1] - Q[1][1]);
        const det = a * d - b * c; if (Math.abs(det) < 1e-9) break;
        u -= (d * ex - b * ey) / det; v -= (-c * ex + a * ey) / det;
      }
      return [u * AW, v * AH];
    };
    const P = (px, py) => uv(px, py), SC = AW / 780;   // SC: photo pixels -> plan units
    const mv = (px, py) => x.moveTo(...P(px, py)), bz = (a, b, c, d, e, f) => x.bezierCurveTo(...P(a, b), ...P(c, d), ...P(e, f));
    const arc = (cx, cy, a, b, rot, t0, t1, n = 90) => {   // elliptical arc in photo pixels, sampled and mapped
      for (let i = 0; i <= n; i++) {
        const th = t0 + (t1 - t0) * i / n, ex = a * Math.cos(th), ey = b * Math.sin(th);
        const p = P(cx + ex * Math.cos(rot) - ey * Math.sin(rot), cy + ex * Math.sin(rot) + ey * Math.cos(rot)); i ? x.lineTo(...p) : x.moveTo(...p);
      }
    };
    x.save(); x.beginPath(); x.roundRect(0, 0, AW, AH, 16); x.clip();   // rounded corners
    // matte purple, lighter violet in the middle, darker toward the edges
    x.fillStyle = '#86398C'; x.fillRect(0, 0, AW, AH);
    const g = x.createRadialGradient(AW * 0.55, AH * 0.5, 10, AW * 0.5, AH * 0.5, AH * 0.62); g.addColorStop(0, '#A15AA6'); g.addColorStop(0.55, '#8E4294'); g.addColorStop(1, '#7A3084');
    x.fillStyle = g; x.fillRect(0, 0, AW, AH);
    x.globalAlpha = 0.07; x.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) x.fillRect(hs(i) * 260, 24 + hs(i + 90) * 350, 20 + hs(i + 5) * 50, 1);
    x.globalAlpha = 1;
    // ribbon: wider, airbrushed blue (top) to teal (bottom); starts at the top edge centre-left, bends left, sweeps down and right to the bottom edge
    const L0 = [[428, 440], [430, 478], [447, 520], [360, 588], [302, 658], [296, 760], [330, 870], [400, 990], [500, 1100], [600, 1205], [690, 1330], [700, 1420]];
    const R0 = [[527, 440], [527, 500], [528, 575], [430, 628], [390, 702], [405, 802], [450, 902], [520, 1002], [610, 1112], [700, 1212], [776, 1318], [790, 1420]];
    const L = [], R = [];   // widen by 18% about the centre line
    for (let i = 0; i < L0.length; i++) { const cx = (L0[i][0] + R0[i][0]) / 2, cy = (L0[i][1] + R0[i][1]) / 2, hx = (R0[i][0] - L0[i][0]) / 2 * 1.1, hy = (R0[i][1] - L0[i][1]) / 2 * 1.1; L.push([cx - hx, cy - hy]); R.push([cx + hx, cy + hy]); }
    const top = P(470, 440), bot = P(740, 1330);
    const rg = x.createLinearGradient(0, top[1], 0, bot[1]); rg.addColorStop(0, '#1790E4'); rg.addColorStop(0.35, '#1B9AD6'); rg.addColorStop(0.62, '#1AA3B8'); rg.addColorStop(0.85, '#17A99A'); rg.addColorStop(1, '#14A887');
    x.fillStyle = rg; x.beginPath(); mv(...L[0]);
    for (let i = 1; i < L.length - 1; i++) { const m = [(L[i][0] + L[i + 1][0]) / 2, (L[i][1] + L[i + 1][1]) / 2]; x.quadraticCurveTo(...P(...L[i]), ...P(...m)); }
    x.lineTo(...P(...L[L.length - 1])); x.lineTo(...P(...R[R.length - 1]));
    for (let i = R.length - 2; i > 0; i--) { const m = [(R[i][0] + R[i - 1][0]) / 2, (R[i][1] + R[i - 1][1]) / 2]; x.quadraticCurveTo(...P(...R[i]), ...P(...m)); }
    x.lineTo(...P(...R[0])); x.closePath(); x.fill();
    // white glossy cursive 30, thick even strokes
    const white = x.createLinearGradient(...P(400, 690), ...P(850, 1050)); white.addColorStop(0, '#FFFFFF'); white.addColorStop(0.6, '#F6F2FA'); white.addColorStop(1, '#E6DDF0');
    x.strokeStyle = white; x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round'; x.shadowColor = 'rgba(40,10,60,.38)'; x.shadowBlur = 3; x.shadowOffsetY = 1.5;
    // v3.3.9: the "30" with the small "il" inside the 0 is the anniv30 logo glyph (logo30.js), 3 above the 0 as on the photo, drawn in plan units
    const mark = markStrokes((px, py, part) => [96 + (px - 10 - (part ? 120 : 0)) / 230 * 154, 62 + (py + 255 + (part ? 285 : 0)) / 590 * 250]);
    x.lineWidth = 15;
    mark.forEach((d, i) => { x.lineWidth = i < 2 ? 15 : 6; x.stroke(new Path2D(d)); });
    x.shadowColor = 'transparent';
    x.restore();
    // thick twisted rope border with clear bumps on all four sides (drawn on top, not clipped)
    x.save(); x.beginPath(); x.roundRect(0, 0, AW, AH, 16); x.clip();
    const RW = 17, BAND = '#6C2C80'; x.strokeStyle = BAND; x.lineWidth = RW * 2; x.beginPath(); x.roundRect(0, 0, AW, AH, 16); x.stroke();
    x.restore();
    const bump = (cx, cy, ang) => {
      x.save(); x.translate(cx, cy); x.rotate(ang);
      x.fillStyle = '#7D3C92'; x.strokeStyle = '#4C1B62'; x.lineWidth = 1.2; x.beginPath(); x.ellipse(0, 0, 11, 6.6, 0, 0, TAU); x.fill(); x.stroke();
      x.strokeStyle = '#A468B8'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-6, -1.6); x.quadraticCurveTo(0, -4, 6, -1.8); x.stroke();
      x.strokeStyle = '#4C1B62'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(1.5, -5.4); x.lineTo(-1.5, 5.4); x.stroke();
      x.restore();
    };
    const step = 12.5, inset = RW / 2 - 0.5;
    for (let xx = 14; xx <= AW - 14; xx += step) { bump(xx, inset, 0.9); bump(xx, AH - inset, 0.9); }
    for (let yy = 14; yy <= AH - 14; yy += step) { bump(inset, yy, 0.9 + Math.PI / 2); bump(AW - inset, yy, 0.9 + Math.PI / 2); }
    // 2) warp the plan into the trapezoid: one row at a time, each row scaled to the width of the cake at that depth
    const Wb = Math.round(WB * K), Hb = Math.round(CAKE_H * K); art = mkc(Wb, Hb); const y2 = art.getContext('2d');
    for (let j = 0; j < Hb; j++) { const v = (j + 0.5) / Hb, w = wAt(v) * K; y2.drawImage(flat, 0, v * AH * K - 0.75, AW * K, 1.5, (Wb - w) / 2, j, w, 1.25); }
  }
  function buildBg() {
    bgc = mkc(Math.max(2, W), Math.max(2, H)); const x = bgc.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2B0F45'); g.addColorStop(0.6, C.primary); g.addColorStop(1, '#6A3C98');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const r = (30 + hs(i) * 90) * (H / 1080), px = hs(i + 40) * W, py = hs(i + 70) * H * 0.55; const rg = x.createRadialGradient(px, py, 0, px, py, r); const col = i % 3 ? '190,170,255' : '0,176,219'; rg.addColorStop(0, `rgba(${col},.22)`); rg.addColorStop(1, `rgba(${col},0)`); x.fillStyle = rg; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
  }
  /* -------------------------------------------------------------- state helpers */
  const cakeDx = (t) => (t < 3.4 ? -1900 * (1 - sm(0, 3.4, t)) : t > 36.3 ? 1900 * sm(36.3, 39.6, t) : 0);
  function removed(c, r, t) { for (let k = 0; k < ORDER.length; k++) if (ORDER[k][0] === c && ORDER[k][1] === r) return t >= EV0 + k * EV_DT + EV_D * 0.3; return false; }
  const env = (p, t) => { const s = serve[p]; return s.length ? sm(s[0] + 0.2, s[0] + 1.0, t) * (1 - sm(38.2, 39.4, t)) : 0; };

  /* -------------------------------------------------------------- drawing */
  function slab(ctx, x, y, k, a) {
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(k, k);
    ctx.fillStyle = '#EBD6A6'; ctx.fillRect(-53, 0, 106, 30);
    ctx.fillStyle = '#C79AD2'; ctx.fillRect(-53, 13, 106, 4);
    ctx.fillStyle = '#6B2F80'; ctx.fillRect(-53, 0, 106, 7);
    const g = ctx.createLinearGradient(-53, -27, 53, 27); g.addColorStop(0, '#9A4AA4'); g.addColorStop(1, '#6B2F80');
    ctx.fillStyle = g; ctx.fillRect(-53, -27, 106, 27); ctx.strokeStyle = '#4C1D68'; ctx.lineWidth = 2; ctx.strokeRect(-53, -27, 106, 27);
    ctx.restore();
  }
  function drawCake(ctx, t) {
    const dx = cakeDx(t), bob = dx !== 0 ? Math.sin(t * 9) * 1.5 : 0;
    ctx.save(); ctx.translate(dx, bob);
    const poly = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    // white board under the cake (trapezoid like the cake, a little larger), with a lip and a soft shadow on the table
    const bT = Y0 - 14, bB = Y0 + CAKE_H + THICK + 12, bwT = WT + 30, bwB = WB + 36;
    ctx.fillStyle = 'rgba(60,30,90,.16)'; poly([[CX - bwT / 2 - 4, bT + 6], [CX + bwT / 2 + 4, bT + 6], [CX + bwB / 2 + 8, bB + 8], [CX - bwB / 2 - 8, bB + 8]]); ctx.fill();
    ctx.fillStyle = '#CDC4DB'; poly([[CX - bwB / 2, bB - 1], [CX + bwB / 2, bB - 1], [CX + bwB / 2, bB + 6], [CX - bwB / 2, bB + 6]]); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; poly([[CX - bwT / 2, bT], [CX + bwT / 2, bT], [CX + bwB / 2, bB], [CX - bwB / 2, bB]]); ctx.fill();
    // remaining cells of the top (warped bitmap clipped by trapezoid cells)
    ctx.save(); ctx.beginPath();
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (!removed(c, r, t)) {
      const a = cellP(c / COLS, r / ROWS), b = cellP((c + 1) / COLS, r / ROWS), d = cellP((c + 1) / COLS, (r + 1) / ROWS), e = cellP(c / COLS, (r + 1) / ROWS);
      ctx.moveTo(a[0] - 0.4, a[1] - 0.4); ctx.lineTo(b[0] + 0.4, b[1] - 0.4); ctx.lineTo(d[0] + 0.4, d[1] + 0.4); ctx.lineTo(e[0] - 0.4, e[1] + 0.4); ctx.closePath();
    }
    ctx.clip(); ctx.drawImage(art, CX - WB / 2, Y0, WB, CAKE_H); ctx.restore();
    // front faces: dark purple side with the piping at the base; sponge where slices were taken
    for (let c = 0; c < COLS; c++) {
      let r = ROWS - 1; while (r >= 0 && removed(c, r, t)) r--;
      if (r < 0) continue;
      const v1 = (r + 1) / ROWS, A = cellP(c / COLS, v1), B = cellP((c + 1) / COLS, v1), w = B[0] - A[0];
      if (r === ROWS - 1) {
        ctx.fillStyle = '#5A2477'; poly([[A[0], A[1]], [B[0] + 0.5, B[1]], [B[0] + 0.5, B[1] + THICK], [A[0], A[1] + THICK]]); ctx.fill();
        ctx.fillStyle = '#7A3A92'; ctx.fillRect(A[0], A[1], w + 0.5, 6);
        ctx.fillStyle = '#34114A'; ctx.fillRect(A[0], A[1] + THICK - 7, w + 0.5, 7);
        for (let xx = 5; xx < w; xx += 9) { ctx.beginPath(); ctx.arc(A[0] + xx, A[1] + THICK - 6, 4.6, 0, TAU); ctx.fill(); }
      } else {
        ctx.fillStyle = '#EBD6A6'; poly([[A[0], A[1]], [B[0] + 0.5, B[1]], [B[0] + 0.5, B[1] + THICK], [A[0], A[1] + THICK]]); ctx.fill();
        ctx.fillStyle = '#C79AD2'; ctx.fillRect(A[0], A[1] + 14, w + 0.5, 4); ctx.fillStyle = '#7A3A92'; ctx.fillRect(A[0], A[1], w + 0.5, 5);
      }
    }
    // exposed cut edges at the left of removed cells (thin light line)
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let k = 0; k < ORDER.length; k++) { const c = ORDER[k][0], r = ORDER[k][1]; if (!removed(c, r, t) || c === 0 || removed(c - 1, r, t)) continue; const a = cellP(c / COLS, r / ROWS); ctx.fillRect(a[0] - 2, a[1], 2, CH); }
    ctx.restore();
  }
  function plates(ctx, t) {
    for (let p = 0; p < 7; p++) {
      if (!serve[p].length) continue;
      const [x, y] = PLATE[p];
      ctx.fillStyle = 'rgba(40,10,60,.18)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 6, 66, 17, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(x, y, 64, 16, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#E8E1F0'; ctx.beginPath(); ctx.ellipse(x, y, 42, 9, 0, 0, TAU); ctx.fill();
      const s = serve[p]; let k = -1; for (let i = 0; i < s.length; i++) if (t >= s[i]) k = i;
      if (k < 0) continue;
      const end = k + 1 < s.length ? s[k + 1] : 38.4, f = Math.min(1, Math.max(0, (t - s[k] - 0.7) / (end - s[k] - 1.2)));
      slab(ctx, x, y - 5, 0.5 * (1 - 0.7 * f), 1 - sm(38.6, 39.6, t));
    }
  }
  function eventDraw(ctx, t) {
    for (let k = 0; k < ORDER.length; k++) {
      const t0 = EV0 + k * EV_DT, u = (t - t0) / EV_D;
      if (u < 0 || u > 1) continue;
      const c = ORDER[k][0], r = ORDER[k][1], cc = cellP((c + 0.5) / COLS, (r + 0.5) / ROWS), cx = cc[0], cy = cc[1] + 6, px = PLATE[WHO[k]][0], py = PLATE[WHO[k]][1] - 17;
      let x, y, carry = false;
      if (u < 0.18) { const e = sm(0, 0.18, u); x = lerp(cx + 280, cx, e); y = lerp(cy - 440, cy - 10, e); }
      else if (u < 0.3) { x = cx; y = cy - 10 + 14 * sm(0.18, 0.3, u); }
      else if (u < 0.8) { const w = sm(0.3, 0.8, u); x = lerp(cx, px, w); y = lerp(cy + 4, py, w) - Math.sin(Math.PI * w) * 150; carry = true; }
      else if (u < 0.88) { x = px; y = py; }
      else { const e = sm(0.88, 1, u); x = lerp(px, px + 300, e); y = lerp(py, py - 440, e); }
      // blade + handle (handle leaves the picture to the upper right)
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = '#7A4A2B'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(50, -6); ctx.lineTo(430, -300); ctx.stroke();
      ctx.fillStyle = '#C9CED6'; ctx.strokeStyle = '#8A93A0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(62, 0); ctx.lineTo(70, -10); ctx.lineTo(48, -12); ctx.lineTo(-62, -9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (carry || (u >= 0.8 && u < 0.88)) slab(ctx, x, y - 9, lerp(0.62, 0.5, sm(0.3, 0.8, u)), 1);
      // cut flash + crumbs
      if (u >= 0.18 && u < 0.5) {
        const a = Math.min(1, (u - 0.18) / 0.12) * (1 - sm(0.3, 0.5, u));
        ctx.save(); ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - CW / 2, cy - CH / 2 - 3); ctx.lineTo(cx - CW / 2, cy + CH / 2 - 3); ctx.stroke(); ctx.restore();
        const age = (u - 0.3) * EV_D;
        if (age > 0) for (let i = 0; i < 7; i++) { ctx.globalAlpha = Math.max(0, 1 - age / 0.7); ctx.fillStyle = i % 2 ? '#8A4A9E' : '#EBD6A6'; ctx.fillRect(cx + (hs(i + k) - 0.5) * 90 + (hs(i) - 0.5) * age * 90, cy + 20 + age * (60 + hs(i + 4) * 80) + age * age * 160, 5, 5); }
        ctx.globalAlpha = 1;
      }
    }
  }
  function fx(ctx, t) {
    // hearts: three per serve, drift up from the person, slow fade
    for (let k = 0; k < ORDER.length; k++) {
      const a0 = EV0 + k * EV_DT + EV_D * 0.88 + 0.9, age = t - a0; if (age < 0 || age > 2.6) continue;
      for (let i = 0; i < 3; i++) {
        const ag = age - i * 0.35; if (ag < 0) continue;
        const al = Math.min(1, ag * 3) * (1 - sm(1.3, 2.3, ag)) * 0.9, hx = PX[WHO[k]] + (i - 1) * 34 + Math.sin(ag * 3 + i) * 10, hy = 290 - ag * 55 - i * 8, r = 9 + i * 2;
        ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = i === 1 ? '#FFFFFF' : i === 0 ? '#E9A9F0' : '#7FD6F2'; ctx.translate(hx, hy); ctx.beginPath(); ctx.moveTo(0, r * 0.9); ctx.bezierCurveTo(-r * 1.6, -r * 0.3, -r * 0.7, -r * 1.3, 0, -r * 0.4); ctx.bezierCurveTo(r * 0.7, -r * 1.3, r * 1.6, -r * 0.3, 0, r * 0.9); ctx.fill(); ctx.restore();
      }
    }
    // confetti: reveal burst and a second small one
    for (const [c0, n, dur] of [[2.4, 46, 6.5], [21, 24, 5]]) {
      const age = t - c0; if (age < 0 || age > dur) continue;
      for (let i = 0; i < n; i++) {
        const ag = age - hs(i + c0) * 0.8; if (ag < 0) continue;
        const x = 120 + hs(i + c0 * 3) * 1360 + Math.sin(ag * 2 + i) * 24, y = -30 + ag * (110 + hs(i + 20) * 80), al = 1 - sm(dur - 1.5, dur, age);
        if (y > 560) continue;
        ctx.save(); ctx.globalAlpha = al; ctx.fillStyle = CONF[i % CONF.length]; ctx.translate(x, y); ctx.rotate(ag * (1 + hs(i))); ctx.scale(1, Math.cos(ag * 3 + i)); ctx.fillRect(-5, -3, 10, 6); ctx.restore();
      }
    }
    // bite crumbs
    for (let p = 0; p < 7; p++) {
      const e = env(p, t); if (e < 0.5) continue;
      const q = fr(t * BN[p] / T + PHASE[p]), ag = (q - 0.62) * (T / BN[p]);
      if (ag > 0 && ag < 0.7) for (let i = 0; i < 3; i++) { ctx.globalAlpha = 1 - ag / 0.7; ctx.fillStyle = i % 2 ? '#8A4A9E' : '#EBD6A6'; ctx.fillRect(PX[p] + (i - 1) * 9 + (hs(i + p) - 0.5) * 16 * ag, 405 + ag * 70 + ag * ag * 160, 3.5, 3.5); }
    }
    ctx.globalAlpha = 1;
  }
  function garland(ctx, t) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const x = -200 + i * 50, y = 28 + Math.sin(i * 0.5) * 6 + 22 * Math.pow(Math.sin(Math.PI * fr(i / 8)), 1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    for (let i = 0; i < 40; i++) {
      const x = -200 + i * 50, y = 28 + Math.sin(i * 0.5) * 6 + 22 * Math.sin(Math.PI * fr(i / 8)), a = 0.55 + 0.45 * Math.sin(TAU * (t / 4 + i / 5)); // 0.25 Hz
      ctx.globalAlpha = a; ctx.fillStyle = [C.blue, '#FFFFFF', C.hlYellow, '#C9A7EE'][i % 4]; ctx.beginPath(); ctx.arc(x, y + 8, 6, 0, TAU); ctx.fill();
      ctx.globalAlpha = a * 0.25; ctx.beginPath(); ctx.arc(x, y + 8, 14, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  return {
    name: 'cake30', duration: T * 1000, warm: 0,
    init(ctx, w, h) { W = w; H = h; st = 0; layout(); buildArt(); buildBg(); },
    resize(w, h) { W = w; H = h; layout(); buildBg(); },
    update(dt) { st += dt; },
    draw(ctx) {
      const t = isCalm() ? CALM_T : st % T;
      ctx.drawImage(bgc, 0, 0, W, H);
      ctx.save(); ctx.translate(OX, OY); ctx.scale(S, S);
      garland(ctx, t);
      // table: extends over the whole canvas width and down to the bottom edge
      const tx0 = -OX / S - 50, tx1 = (W - OX) / S + 50, ty1 = (H - OY) / S + 50;
      const tg = ctx.createLinearGradient(0, TABLE, 0, TABLE + 340); tg.addColorStop(0, '#F6F1FA'); tg.addColorStop(1, '#DCD2E8');
      ctx.fillStyle = tg; ctx.fillRect(tx0, TABLE, tx1 - tx0, ty1 - TABLE); ctx.fillStyle = '#CBBEDC'; ctx.fillRect(tx0, TABLE, tx1 - tx0, 6);
      for (let p = 0; p < 7; p++) { const e = env(p, t), bp = fr(t * BN[p] / T + PHASE[p]); drawPerson(ctx, PEOPLE[p], PX[p], 612, 0.98, t, e > 0.02 ? bp : 0); }
      drawCake(ctx, t); plates(ctx, t);
      eventDraw(ctx, t); fx(ctx, t);
      ctx.restore();
      // v3.3.9: the same "30 il səninlə başlayır" lettering as anniv30 (vector, logo30.js), drawn in device px above the table
      brand.size(340 * S); brand.draw(ctx, OX + 800 * S, OY + 135 * S, { p: 1, alpha: 1, pulse: 0.5 + 0.5 * Math.sin(TAU * t / 5), shine: ((t % 10) - 3) / 2.5 });
    },
    dispose() { art = null; bgc = null; brand.free(); },
  };
}

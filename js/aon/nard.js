// NARD vignette: two elves play nard (Azerbaijani backgammon). Procedural canvas 2D, no assets, no network.
// Contract: export default {id,title,aspect,load(env),start(env),draw(g,t,dt,rect,env),stop()}.
// Design space 600x760 (uniform scale, contain), wall/floor extend to fill any rect.
// Orientation: board is drawn in screen space and never mirrored. Only the right elf is drawn mirrored (scale -1).
// Board: players sit at the two long edges. Left elf = WHITE (points 1-12 on the left edge, 1 nearest the viewer = his right hand),
// right elf = DARK (points 13-24 on the right edge, 24 across from 1). Standard start position, bar across the middle.
const DW = 600, DH = 760, LOOP = 24;
const BX = 195, BY = 325, BW = 210, BD = 360, K = 0.6, RAD = 12, TH = 4.5, FR = 18, PITCH = 27, EDGE = 6, BARW = 24;
const COL = { purple: '#5C2483', mid: '#7C6EB0', blue: '#00B0DB', silver: '#EDEDED', yellow: '#EBBD00', orange: '#EA5B0C', green: '#BCCF00' };
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const eio = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const eout = x => { x = clamp(x); return 1 - (1 - x) * (1 - x) * (1 - x); };
const PI = Math.PI;

// ---------- board geometry ----------
const BAR_W = 25, BAR_D = 26, OFF_W = 27, OFF_D = 28; // list indices (1..24 = points)
function ptV(i) { return i <= 6 ? BD - EDGE - (i - 0.5) * PITCH : BD - EDGE - 6 * PITCH - BARW - (i - 6.5) * PITCH; }
function slot(pl, k, o) {
  let u, v, z = 0;
  if (pl <= 24) {
    const i = pl <= 12 ? pl : 25 - pl, row = k % 5, lay = (k / 5) | 0;
    const s = 4 + RAD + row * 16 + lay * 2;
    u = pl <= 12 ? s : BW - s; v = ptV(i); z = lay * TH;
  } else if (pl === BAR_W) { u = BW / 2 - 14 - (k % 3) * 16; v = BD / 2; z = ((k / 3) | 0) * TH; }
  else if (pl === BAR_D) { u = BW / 2 + 14 + (k % 3) * 16; v = BD / 2; z = ((k / 3) | 0) * TH; }
  else if (pl === OFF_W) { u = -37; v = 24 + ((k / 5) | 0) * 30; z = (k % 5) * TH; }
  else { u = BW + 37; v = BD - 24 - ((k / 5) | 0) * 30; z = (k % 5) * TH; }
  o.x = BX + u; o.y = BY + v * K; o.z = z; return o;
}
const mk = spec => { const L = Array.from({ length: 29 }, () => []); let w = 0, d = 15; for (const [pl, c, n] of spec) for (let i = 0; i < n; i++) L[pl].push(c === 0 ? w++ : d++); return L; };
const cp = L => L.map(a => a.slice());
const SPEC_INIT = [[24, 0, 2], [13, 0, 5], [8, 0, 3], [6, 0, 5], [1, 1, 2], [12, 1, 5], [17, 1, 3], [19, 1, 5]];
const SPEC_END = [[1, 0, 1], [2, 0, 1], [OFF_W, 0, 13], [7, 1, 1], [12, 1, 2], [15, 1, 1], [17, 1, 2], [18, 1, 1], [19, 1, 3], [21, 1, 2], [22, 1, 1], [24, 1, 2]];

// ---------- script: legal move sequence ----------
// White rolls 3-1: 8/5 6/5.  Dark rolls 6-4: 1/11 (run).  White 2-1: 13/11* (hit) 6/5.  Dark 4-1: bar/4 19/20.
// [time skip]  White 2-1 bears off the last two checkers (2 and 1) and wins.
const ROLLS = [
  { who: 0, R: 0.8, vals: [3, 1] }, { who: 1, R: 5.2, vals: [6, 4] }, { who: 0, R: 9.0, vals: [2, 1] },
  { who: 1, R: 13.2, vals: [4, 1] }, { who: 0, R: 18.0, vals: [2, 1] }];
const MOVES_A = [[8, 5, 3.7, 4.4], [6, 5, 4.4, 5.0], [1, 11, 7.6, 8.7], [13, 11, 10.9, 11.9, 'hit'], [6, 5, 11.9, 12.5],
  [BAR_D, 4, 15.3, 16.1], [19, 20, 16.1, 16.7]];
const MOVES_B = [[2, OFF_W, 20.0, 20.5], [1, OFF_W, 20.5, 21.1]];
function buildEvents(baseL, defs) {
  const L = cp(baseL), evs = [], tmp = {};
  for (const [from, to, t0, t1, kind] of defs) {
    if (kind === 'hit') { // captured dark checker leaves first (array order = application order)
      const cid = L[to][L[to].length - 1], S = slot(to, L[to].length - 1, {}); L[to].pop(); L[BAR_D].push(cid);
      const E = slot(BAR_D, L[BAR_D].length - 1, {});
      const tl = t0 + 0.9 * (t1 - t0);
      evs.push({ id: cid, from: to, to: BAR_D, t0: tl - 0.03, t1: tl + 0.72, tl: tl + 0.72, kind: 'cap', S, E, who: 1 });
    }
    const id = L[from][L[from].length - 1], S = slot(from, L[from].length - 1, {}); L[from].pop();
    const E = slot(to, L[to].length, {}); L[to].push(id);
    evs.push({ id, from, to, t0, t1, tl: t0 + 0.9 * (t1 - t0), kind: kind === 'hit' ? 'move' : 'move', S, E, who: id < 15 ? 0 : 1, hit: kind === 'hit' });
  }
  return { evs, end: L };
}

// ---------- helpers ----------
const ell = (g, x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, PI * 2); };
function lg(g, x0, y0, x1, y1, stops) { const r = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => r.addColorStop(o, c)); return r; }
function rg(g, x, y, r0, r1, stops) { const r = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => r.addColorStop(o, c)); return r; }
function mkCanvas(w, h) { return typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h); }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// window geometry
const WIN = { x: 165, y: 28, w: 270, h: 234, fr: 12 };
function winPath(g, inset, nb) {
  const x = WIN.x + inset, y = WIN.y + inset, w = WIN.w - 2 * inset, h = WIN.h - 2 * inset, r = w / 2 - 20;
  if (!nb) g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r + 20, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h); g.closePath();
}

// ---------- static layer A: wall + night window scene ----------
function paintA(g) {
  g.fillStyle = lg(g, 0, -600, 0, 420, [[0, '#1b0d3a'], [0.6, '#2c1a5c'], [1, '#3a2574']]); g.fillRect(-700, -700, 2000, 1120);
  // wallpaper dots
  g.fillStyle = 'rgba(124,110,176,0.10)';
  for (let y = -300; y < 410; y += 34) for (let x = -300; x < 900; x += 34) { ell(g, x + ((y / 34) & 1 ? 17 : 0), y, 1.6, 1.6); g.fill(); }
  // wainscot
  g.fillStyle = '#2a1650'; g.fillRect(-700, 330, 2000, 80);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-700, 330, 2000, 3);
  g.fillStyle = 'rgba(237,237,237,0.10)'; g.fillRect(-700, 333, 2000, 2);
  for (let x = -300; x < 900; x += 70) { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5; g.strokeRect(x + 6, 348, 58, 54); }
  // window glass: night sky
  g.save(); winPath(g, WIN.fr); g.clip();
  g.fillStyle = lg(g, 0, WIN.y, 0, WIN.y + WIN.h, [[0, '#0b1740'], [0.55, '#243a8c'], [1, '#4b4aa8']]); g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
  g.fillStyle = '#fff';
  for (let i = 0; i < 26; i++) { const x = WIN.x + 20 + (i * 97 % 230), y = WIN.y + 20 + (i * 53 % 110); g.globalAlpha = 0.35 + (i % 4) * 0.15; ell(g, x, y, 0.9 + (i % 3) * 0.3, 0.9 + (i % 3) * 0.3); g.fill(); }
  g.globalAlpha = 1;
  g.fillStyle = rg(g, 370, 90, 6, 60, [[0, 'rgba(255,240,200,0.55)'], [1, 'rgba(255,240,200,0)']]); g.fillRect(300, 20, 140, 140);
  g.fillStyle = '#FFF3C8'; ell(g, 370, 90, 15, 15); g.fill();
  g.fillStyle = '#243a8c'; ell(g, 376, 85, 13, 13); g.fill(); // crescent cut
  g.fillStyle = lg(g, 0, 90, 0, 250, [[0, '#2c3a86'], [1, '#161f55']]);
  g.beginPath(); g.moveTo(WIN.x, 205); g.quadraticCurveTo(250, 175, 320, 205); g.quadraticCurveTo(380, 225, WIN.x + WIN.w, 190); g.lineTo(WIN.x + WIN.w, 262); g.lineTo(WIN.x, 262); g.fill();
  const pines = [[200, 205, 22], [225, 212, 30], [395, 200, 26], [415, 195, 34], [340, 212, 18]];
  g.fillStyle = '#0d1440';
  for (const [x, y, h] of pines) { g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * 0.33, y); g.lineTo(x - h * 0.33, y); g.fill(); g.beginPath(); g.moveTo(x, y - h * 0.72); g.lineTo(x + h * 0.42, y - h * 0.15); g.lineTo(x - h * 0.42, y - h * 0.15); g.fill(); }
  g.fillStyle = COL.yellow; for (const [x, y] of [[262, 205], [272, 208], [305, 214], [356, 208]]) g.fillRect(x, y, 3, 3);
  g.restore();
}

// ---------- static layer B: frame, floor, rug, table, board (transparent over glass) ----------
function triPt(g, n) {
  const i = n <= 12 ? n : 25 - n, v = ptV(i), y = BY + v * K, hw = (PITCH / 2 - 1.5) * K, L = 98;
  const x0 = n <= 12 ? BX : BX + BW, dir = n <= 12 ? 1 : -1;
  g.beginPath(); g.moveTo(x0, y - hw); g.lineTo(x0 + dir * L, y); g.lineTo(x0, y + hw); g.closePath();
}
function paintB(g) {
  // window frame
  g.save(); winPath(g, 0); g.clip(); // outer
  g.restore();
  g.fillStyle = lg(g, 0, 0, 0, 260, [[0, '#8a5a63'], [1, '#5c3a4e']]);
  g.beginPath(); winPath(g, 0, 1); winPath(g, WIN.fr, 1); g.fill('evenodd');
  g.strokeStyle = '#6e4656'; g.lineWidth = 7; winPath(g, WIN.fr); g.stroke();
  g.beginPath(); g.moveTo(WIN.x + WIN.w / 2, WIN.y + WIN.fr); g.lineTo(WIN.x + WIN.w / 2, WIN.y + WIN.h - WIN.fr); g.moveTo(WIN.x + WIN.fr, 150); g.lineTo(WIN.x + WIN.w - WIN.fr, 150); g.stroke();
  // sill + snow
  g.fillStyle = '#7a4d5a'; rrect(g, WIN.x - 14, WIN.y + WIN.h - 4, WIN.w + 28, 14, 4); g.fill();
  g.fillStyle = '#F4F1FF'; g.beginPath(); g.moveTo(WIN.x - 6, WIN.y + WIN.h - 3); g.quadraticCurveTo(WIN.x + 40, WIN.y + WIN.h - 20, WIN.x + 110, WIN.y + WIN.h - 8); g.quadraticCurveTo(WIN.x + 200, WIN.y + WIN.h - 18, WIN.x + WIN.w + 6, WIN.y + WIN.h - 3); g.fill();
  // curtains
  for (const sd of [-1, 1]) {
    const cx = sd < 0 ? WIN.x - 18 : WIN.x + WIN.w + 18;
    g.fillStyle = lg(g, cx - 28, 0, cx + 28, 0, [[0, '#4a3a8a'], [0.5, '#7C6EB0'], [1, '#4a3a8a']]);
    g.beginPath(); g.moveTo(cx - 26, 10); g.lineTo(cx + 26, 10); g.quadraticCurveTo(cx + 10 * sd, 150, cx + 20 * sd, 300); g.lineTo(cx - 20 * sd, 300); g.quadraticCurveTo(cx - 8 * sd, 150, cx - 26, 10); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx + k * 12, 14); g.quadraticCurveTo(cx + k * 14 + 4, 150, cx + k * 14, 296); g.stroke(); }
    g.fillStyle = COL.yellow; rrect(g, cx - 22, 178, 44, 7, 3); g.fill();
  }
  g.fillStyle = '#5c3a4e'; rrect(g, 100, 6, 400, 9, 4); g.fill(); // curtain rod
  // shelf left, clock right
  g.fillStyle = '#6b4256'; rrect(g, 14, 150, 112, 8, 3); g.fill();
  const gifts = [[22, 118, 30, 32, COL.blue], [56, 126, 26, 24, COL.orange], [86, 112, 28, 38, COL.mid]];
  for (const [x, y, w, h, c] of gifts) { g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = COL.silver; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h / 2 - 2, w, 4); }
  g.fillStyle = '#EDEDED'; ell(g, 530, 120, 36, 36); g.fill(); g.strokeStyle = '#6e4656'; g.lineWidth = 6; g.stroke();
  g.strokeStyle = COL.purple; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(530, 120); g.lineTo(530, 96); g.moveTo(530, 120); g.lineTo(522, 140); g.stroke();
  g.fillStyle = COL.purple; for (let i = 0; i < 12; i++) { const a = i * PI / 6; g.fillRect(530 + Math.sin(a) * 29 - 1, 120 - Math.cos(a) * 29 - 1, 2.2, 2.2); }
  // garland wire
  g.strokeStyle = '#2b1a45'; g.lineWidth = 2; g.beginPath(); g.moveTo(-40, 14); for (let x = -40; x <= 640; x += 10) g.lineTo(x, garY(x)); g.stroke();
  // lantern chain
  g.strokeStyle = '#2b1a45'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(300, -700); g.lineTo(300, 176); g.stroke();
  // floor
  g.fillStyle = lg(g, 0, 410, 0, 860, [[0, '#33204c'], [1, '#150a26']]); g.fillRect(-700, 410, 2000, 800);
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.5;
  for (let k = 1; k < 14; k++) { const y = 410 + k * k * 2.4 + k * 4; g.beginPath(); g.moveTo(-700, y); g.lineTo(1300, y); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-700, 410, 2000, 5);
  // rug
  g.fillStyle = '#4a1d70'; g.beginPath(); g.moveTo(80, 452); g.lineTo(520, 452); g.lineTo(580, 735); g.lineTo(20, 735); g.closePath(); g.fill();
  g.strokeStyle = COL.mid; g.lineWidth = 5; g.stroke();
  g.strokeStyle = COL.blue; g.lineWidth = 2.5; g.beginPath(); g.moveTo(98, 468); g.lineTo(502, 468); g.lineTo(556, 720); g.lineTo(44, 720); g.closePath(); g.stroke();
  g.fillStyle = 'rgba(237,237,237,0.18)'; for (let i = 0; i < 9; i++) { const x = 130 + i * 42; g.beginPath(); g.moveTo(x, 600); g.lineTo(x + 10, 614); g.lineTo(x, 628); g.lineTo(x - 10, 614); g.fill(); }
  // table shadow + legs
  g.fillStyle = 'rgba(0,0,0,0.35)'; ell(g, 300, 590, 215, 50); g.fill();
  g.fillStyle = '#4a2a3a'; for (const [x, y0, y1] of [[140, 560, 668], [460, 560, 668], [146, 330, 410], [454, 330, 410]]) g.fillRect(x - 7, y0, 14, y1 - y0);
  // apron + top
  g.fillStyle = '#5a3346'; g.fillRect(126, 562, 348, 30);
  g.fillStyle = '#3d2233'; g.fillRect(126, 590, 348, 3);
  g.fillStyle = lg(g, 0, 304, 0, 562, [[0, '#9a6a58'], [1, '#7a4e4c']]); g.fillRect(126, 304, 348, 258);
  g.strokeStyle = 'rgba(60,30,40,0.22)'; g.lineWidth = 1; for (let y = 312; y < 560; y += 11) { g.beginPath(); g.moveTo(126, y + (y % 3)); g.lineTo(474, y - (y % 5)); g.stroke(); }
  g.fillStyle = 'rgba(255,230,200,0.35)'; g.fillRect(126, 560, 348, 2);
  // board frame + bed
  const fx = BX - FR, fy = BY - FR * K, fw = BW + 2 * FR, fh = BD * K + 2 * FR * K;
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(fx + 3, fy + 5, fw, fh);
  g.fillStyle = lg(g, 0, fy, 0, fy + fh, [[0, '#6a3f4f'], [1, '#43243a']]); g.fillRect(fx, fy, fw, fh);
  g.fillStyle = 'rgba(255,220,190,0.25)'; g.fillRect(fx, fy, fw, 1.5);
  g.fillStyle = '#2b1252'; g.fillRect(BX, BY, BW, BD * K);
  for (let n = 1; n <= 24; n++) { g.fillStyle = (n & 1) ? '#16B4DE' : '#8d80c4'; triPt(g, n); g.fill(); }
  // bar
  const by0 = BY + (BD / 2 - BARW / 2) * K;
  g.fillStyle = lg(g, 0, by0, 0, by0 + BARW * K, [[0, '#6a3f4f'], [1, '#43243a']]); g.fillRect(BX, by0, BW, BARW * K);
  g.fillStyle = COL.yellow; g.fillRect(BX + BW / 2 - 4, by0 + 2, 8, BARW * K - 4);
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(BX, by0 + BARW * K, BW, 1.5);
  // tray slots
  g.fillStyle = 'rgba(0,0,0,0.22)'; rrect(g, BX - 46, BY + 8, 20, BD * K - 16, 4); g.fill(); rrect(g, BX + BW + 26, BY + 8, 20, BD * K - 16, 4); g.fill();
}
function garY(x) { return 20 + 26 * (1 - Math.pow((x - 300) / 340, 2)); }

// ---------- checkers, dice, cup, tea ----------
const CK = [{ top: '#F7F4FC', side: '#a99fc6', ring: '#cdc4e4' }, { top: '#4d1c78', side: '#1f0d36', ring: COL.yellow }];
function checker(g, x, y, z, c, sx = 1, sy = 1, flip = 1, a = 1) {
  const q = CK[c], r = RAD * sx, ry = RAD * K * sy * flip, t = TH * sy;
  if (a < 1) g.globalAlpha *= a;
  g.fillStyle = 'rgba(0,0,0,0.30)'; ell(g, x + 1.5, y + 2, r * 1.04, Math.max(1, ry * 1.05)); g.fill();
  y -= z; g.fillStyle = q.side; ell(g, x, y, r, ry); g.fill(); g.fillRect(x - r, y - t, 2 * r, t); ell(g, x, y, r, ry); g.fill();
  y -= t; g.fillStyle = q.top; ell(g, x, y, r, ry); g.fill();
  g.strokeStyle = q.ring; g.lineWidth = 1.4; ell(g, x, y, r * 0.66, ry * 0.66); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - r * 0.5, y - ry * 0.8, r * 0.5, 1.2);
  if (a < 1) g.globalAlpha /= a;
}
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
function die(g, x, y, z, ang, val, S) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; ell(g, x + 2, y + 3, S * 0.75, S * 0.5); g.fill();
  g.save(); g.translate(x, y - z); g.scale(1, 0.8); g.rotate(ang);
  g.fillStyle = '#b8add4'; rrect(g, -S / 2, -S / 2 + 5, S, S, 3); g.fill();
  g.fillStyle = '#F7F4FF'; rrect(g, -S / 2, -S / 2, S, S, 3); g.fill();
  g.fillStyle = COL.purple; for (const [px, py] of PIPS[val]) { ell(g, px * S * 0.27, py * S * 0.27, S * 0.085, S * 0.085); g.fill(); }
  g.restore();
}
const REST = [{ x: 150, y: 550 }, { x: 440, y: 553 }], HOLD = [{ x: 262, y: 470 }, { x: 338, y: 392 }];
const LAND = [[{ x: BX + BW / 2 - 6, y: BY + 262 * K, a: 0.4 }, { x: BX + BW / 2 + 8, y: BY + 292 * K, a: 2.1 }],
  [{ x: BX + BW / 2 + 6, y: BY + 92 * K, a: 1.1 }, { x: BX + BW / 2 - 8, y: BY + 66 * K, a: 2.7 }]];
function cupState(r, t, o) {
  const w = r.who, tau = t - r.R, rp = REST[w], hp = HOLD[w], dir = w === 0 ? 1 : -1;
  let x = rp.x, y = rp.y, z = 0, rot = 0;
  if (tau < 0) { o.x = x; o.y = y; o.z = 0; o.rot = 0; return o; }
  if (tau < 0.35) { const k = eio(tau / 0.35); x = lerp(rp.x, hp.x, k); y = lerp(rp.y, hp.y, k); z = 34 * k; }
  else if (tau < 1.2) {
    x = hp.x; y = hp.y; z = 34;
    if (tau < 0.95) { const s = tau - 0.35, am = 1 - s / 0.8 * 0.4; z += Math.sin(s * 58) * 5 * am; rot = Math.sin(s * 58 + 1) * 0.16 * am * dir; x += Math.sin(s * 29) * 2 * dir; }
    else { const k = eio((tau - 0.95) / 0.25); rot = dir * 1.9 * k; x += dir * 12 * k; z = 34 - 4 * k; }
  } else if (tau < 1.7) { const k = eio((tau - 1.2) / 0.5); x = lerp(hp.x + dir * 12, rp.x, k); y = lerp(hp.y, rp.y, k); z = lerp(30, 0, k); rot = dir * 1.9 * (1 - eio(k * 1.6)); }
  o.x = x; o.y = y; o.z = z; o.rot = rot; return o;
}
function cup(g, x, y, z, rot, c) {
  g.save(); g.translate(x, y - z); g.rotate(rot);
  g.fillStyle = 'rgba(0,0,0,0.3)'; if (z < 1) { ell(g, 2, 3, 12, 4); g.fill(); }
  g.fillStyle = lg(g, -12, 0, 12, 0, [[0, '#3b1a5e'], [0.45, COL.purple], [1, '#34174f']]);
  g.beginPath(); g.moveTo(-9, 0); g.lineTo(-12, -26); g.lineTo(12, -26); g.lineTo(9, 0); g.closePath(); g.fill();
  ell(g, 0, 0, 9, 3); g.fill();
  g.fillStyle = COL.yellow; g.fillRect(-10.4, -17, 20.8, 3); g.fillRect(-9.6, -6, 19.2, 2);
  g.fillStyle = '#1b0b30'; ell(g, 0, -26, 12, 4); g.fill();
  g.strokeStyle = '#c9b8e6'; g.lineWidth = 1.2; ell(g, 0, -26, 12, 4); g.stroke();
  g.restore();
}
function diceDraw(g, r, t, tr) {
  const rel = r.R + 1.15, tau = t - rel; if (tau < 0) return;
  const cs = cupState(r, rel, {}), ln = LAND[r.who], D = 0.95;
  for (let i = 0; i < 2; i++) {
    const L = ln[i], u = clamp(tau / D), k = eout(u);
    const x = lerp(cs.x + (i ? 5 : -3), L.x, k), y = lerp(cs.y - 8, L.y, k);
    // vertical: fall from cup height then 3 bounces
    let z; const segs = [[0.26, 0], [0.24, 15], [0.16, 6], [0.09, 2.2]]; let s = u * 1.0, acc = 0; z = 0;
    for (let b = 0; b < 4; b++) {
      const d = segs[b][0] / 0.75 * 0.75, a = acc; acc += d;
      if (s < acc || b === 3) { const q = clamp((s - a) / d); z = b === 0 ? (cs.z + 4) * (1 - q * q) + 0 : segs[b][1] * 4 * q * (1 - q); if (s >= acc) z = 0; break; }
    }
    const spin = (1 - eout(u)) * (i ? -11 : 9), ang = L.a + spin;
    const tumble = u < 0.7 ? 1 : 1;
    const val = u < 0.62 ? 1 + ((Math.floor(tau * 16) + i * 3 + r.who) % 6) : r.vals[i];
    const fade = tr < 1 ? tr : 1;
    g.globalAlpha *= fade; die(g, x, y, z, ang, val, 14.5 * (0.93 + 0.07 * Math.abs(Math.cos(tau * 14)) * (u < 0.7 ? 1 : 0)));
    g.globalAlpha /= fade;
  }
}
function tea(g, t, level, hx, hy) {
  g.fillStyle = 'rgba(0,0,0,0.3)'; ell(g, hx + 2, hy + 3, 18, 6); g.fill();
  g.fillStyle = '#EDEDED'; ell(g, hx, hy, 17, 6); g.fill(); g.strokeStyle = COL.yellow; g.lineWidth = 1.2; ell(g, hx, hy, 17, 6); g.stroke();
  const gl = () => { g.beginPath(); g.moveTo(hx - 6, hy - 1); g.quadraticCurveTo(hx - 3, hy - 11, hx - 4.5, hy - 14); g.quadraticCurveTo(hx - 9, hy - 19, hx - 8.5, hy - 28); g.lineTo(hx + 8.5, hy - 28); g.quadraticCurveTo(hx + 9, hy - 19, hx + 4.5, hy - 14); g.quadraticCurveTo(hx + 3, hy - 11, hx + 6, hy - 1); g.closePath(); };
  gl(); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fill();
  g.save(); gl(); g.clip(); g.fillStyle = lg(g, hx - 8, 0, hx + 8, 0, [[0, '#a8400e'], [0.5, '#e0721c'], [1, '#9a3a0c']]); g.fillRect(hx - 10, hy - 1 - 26 * level, 20, 30); g.restore();
  gl(); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(hx - 5.5, hy - 25, 1.4, 9);
  g.strokeStyle = '#d9d9e6'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(hx + 9, hy - 2); g.lineTo(hx + 17, hy - 10); g.stroke();
  // steam
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.45 + i / 3) % 1; g.strokeStyle = `rgba(255,255,255,${0.30 * Math.sin(ph * PI)})`; g.lineWidth = 2.6 + ph * 2;
    g.beginPath(); for (let s = 0; s <= 8; s++) { const h = ph * 38 + s * 3; const px = hx + (i - 1) * 3 + Math.sin(h * 0.22 + t * 1.6 + i * 2) * (2 + h * 0.08); const py = hy - 30 - h; s ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
  }
}

// ---------- elves ----------
// face = [smile, open, browNear, browFar, tilt, squint, blush]
const F = {
  neutral: [.2, 0, 0, 0, 0, 0, .15], think: [-.15, 0, .15, .85, -.1, 0, .1], smug: [.75, 0, .1, .55, .2, .2, .35],
  gasp: [-.05, .85, .95, .95, -.35, 0, .25], laugh: [1, .95, .55, .55, 0, .95, .75], ugh: [-.7, .05, .3, .3, -.8, .95, .2],
  cheer: [1, .8, .9, .9, 0, .55, .7], worry: [-.45, .12, .75, .75, -.75, 0, .1], focus: [.05, 0, -.15, -.15, .5, .1, .15],
  curious: [.15, .05, .5, .1, -.1, 0, .15], happy: [.85, .15, .35, .35, 0, .3, .5]
};
const L_ = (x, y) => ({ k: 'L', x, y }), H_ = (x, y) => ({ k: 'H', x, y });
const PZ = {
  idle: { lean: .03, hr: 0, face: F.neutral, gaze: [.8, .3], near: L_(46, -12), far: L_(40, -8) },
  watch: { lean: .07, hr: -.03, face: F.curious, gaze: [.9, .55], near: L_(60, -16), far: L_(40, -8) },
  smug: { lean: -.05, hr: -.06, face: F.smug, gaze: [.95, .1], near: H_(-26, -24), far: H_(-20, -20) },
  think: { lean: .16, hr: .12, face: F.think, gaze: [.7, .7], near: H_(14, 30), far: L_(44, -6) },
  worry: { lean: .04, hr: .02, face: F.worry, gaze: [.9, .4], near: H_(26, 28), far: L_(40, -8) },
  roll: { lean: .1, hr: .05, face: F.focus, gaze: [.8, .9], near: { k: 'cup' }, far: L_(46, -10) },
  move: { lean: .14, hr: .08, face: F.focus, gaze: [.8, .9], near: { k: 'ev' }, far: L_(46, -10) },
  cheer: { lean: -.1, hr: -.2, face: F.cheer, gaze: [.5, -.6], near: L_(66, -178), far: L_(24, -190), hop: 1 },
  laugh: { lean: -.12, hr: -.2, face: F.laugh, gaze: [.7, .2], near: L_(30, -34), far: L_(24, -30), jig: 1 },
  gasp: { lean: -.12, hr: -.08, face: F.gasp, gaze: [.9, .5], near: H_(26, 26), far: L_(40, -8) },
  palm: { lean: .22, hr: .3, face: F.ugh, gaze: [0, 1], near: H_(22, 0), far: L_(46, -8) },
  clap: { lean: 0, hr: -.04, face: F.happy, gaze: [.8, .2], near: { k: 'clap', s: 1 }, far: { k: 'clap', s: -1 } }
};
const ELF = [
  { side: 1, x: 106, y: 463, hat: '#00B0DB', hatD: '#007c9c', tun: '#E4DEF2', tunD: '#b4a9d2', trim: '#ffffff', hair: '#4a2a3c', shoe: '#7C6EB0', pants: '#5C2483', skin: '#F5C9A3', iris: '#2f78c8', bell: COL.yellow },
  { side: -1, x: 494, y: 463, hat: '#EA5B0C', hatD: '#a83f08', tun: '#5C2483', tunD: '#3d1860', trim: '#EDEDED', hair: '#E3C97A', shoe: '#EBBD00', pants: '#7C6EB0', skin: '#EFBE98', iris: '#3a8a4a', bell: '#EBBD00' }
];
// segments: [t0,t1,pose,extra]
let SEG = [[], []], EVS_ALL = [];
function buildSegs() {
  const A = (i, t0, t1, p, x) => SEG[i].push({ t0, t1, p, x: x || null });
  const M = n => EVS_ALL[n];
  A(0, 0, .8, 'idle'); A(0, .8, 2.5, 'roll', { r: 0 }); A(0, 2.5, 3.7, 'think'); A(0, 3.7, 4.4, 'move', { e: 0 }); A(0, 4.4, 5.0, 'move', { e: 1 });
  A(0, 5.0, 7.6, 'watch'); A(0, 7.6, 8.7, 'worry'); A(0, 8.7, 9.0, 'idle'); A(0, 9.0, 10.7, 'roll', { r: 2 }); A(0, 10.7, 11.9, 'move', { e: 4 });
  A(0, 11.9, 12.5, 'move', { e: 5 }); A(0, 12.5, 13.6, 'laugh'); A(0, 13.6, 15.3, 'smug'); A(0, 15.3, 17.2, 'watch'); A(0, 17.2, 18.0, 'idle');
  A(0, 18.0, 19.8, 'roll', { r: 4 }); A(0, 19.8, 20.0, 'idle'); A(0, 20.0, 20.5, 'move', { e: 8 }); A(0, 20.5, 21.1, 'move', { e: 9 }); A(0, 21.1, 23.3, 'cheer'); A(0, 23.3, 24.01, 'idle');
  A(1, 0, .8, 'idle'); A(1, .8, 2.9, 'watch'); A(1, 2.9, 5.0, 'smug'); A(1, 5.0, 5.2, 'idle'); A(1, 5.2, 6.9, 'roll', { r: 1 }); A(1, 6.9, 7.6, 'think');
  A(1, 7.6, 8.7, 'move', { e: 2 }); A(1, 8.7, 9.1, 'smug'); A(1, 9.1, 11.7, 'watch'); A(1, 11.7, 12.2, 'gasp'); A(1, 12.2, 13.1, 'palm'); A(1, 13.1, 13.2, 'idle');
  A(1, 13.2, 14.95, 'roll', { r: 3 }); A(1, 14.95, 15.3, 'idle'); A(1, 15.3, 16.1, 'move', { e: 6 }); A(1, 16.1, 16.7, 'move', { e: 7 }); A(1, 16.7, 18.0, 'worry');
  A(1, 18.0, 20.0, 'watch'); A(1, 20.0, 21.1, 'worry'); A(1, 21.1, 22.2, 'palm'); A(1, 22.2, 23.3, 'clap'); A(1, 23.3, 24.01, 'idle');
}
const S2 = (a, b, k) => a + (b - a) * k;
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
// geometry of upper body in elf-local frame (origin = hip)
function geo(lean, hr, o) {
  const N = rot(6, -80, lean); o.nx = N[0]; o.ny = N[1]; o.lean = lean; o.hr = hr;
  const s = rot(6, -66, lean); o.sx = s[0]; o.sy = s[1];
  return o;
}
function headPt(G, x, y) { const h = rot(4 + x, -34 + y, G.hr), n = rot(6 + h[0], -80 + h[1], G.lean); return n; }
const tmpC = {}, tmpK = {};
function flight(ev, t, o) {
  const d = ev.t1 - ev.t0, u = (t - ev.t0) / d, S = ev.S, E = ev.E;
  o.flip = 1; o.sq = 1;
  if (ev.kind === 'cap') {
    const a = clamp(u / 0.7), b = clamp((u - 0.7) / 0.3), k = eout(a);
    o.x = lerp(S.x, E.x, k); o.y = lerp(S.y, E.y, k); o.z = lerp(S.z, E.z, k) + 46 * 4 * a * (1 - a) * (u < 0.7 ? 1 : 0) + (u >= 0.7 ? 7 * 4 * b * (1 - b) : 0);
    o.flip = u < 0.7 ? Math.max(0.25, Math.abs(Math.cos(u * 17))) : 1; return o;
  }
  const big = Math.hypot(E.x - S.x, E.y - S.y) > 120 ? 44 : 26;
  if (u < 0.3) { o.x = S.x; o.y = S.y; o.z = S.z; }
  else if (u < 0.4) { o.x = S.x; o.y = S.y; o.z = S.z + 10 * eio((u - 0.3) / 0.1); }
  else if (u < 0.82) { const a = eio((u - 0.4) / 0.42); o.x = lerp(S.x, E.x, a); o.y = lerp(S.y, E.y, a); o.z = lerp(S.z + 10, E.z + 4, a) + big * Math.sin(PI * a); }
  else if (u < 0.9) { o.x = E.x; o.y = E.y; o.z = lerp(E.z + 4, E.z, eio((u - 0.82) / 0.08)); }
  else { o.x = E.x; o.y = E.y; o.z = E.z; }
  return o;
}
const SIM = [{ a1: 0, v1: 0, a2: 0, v2: 0, b: 0, vb: 0, px: 0, py: 0 }, { a1: 0, v1: 0, a2: 0, v2: 0, b: 0, vb: 0, px: 0, py: 0 }];
const ES = [{ face: new Array(7).fill(0), g: {}, fa: [0, 0], fb: [0, 0] }, { face: new Array(7).fill(0), g: {}, fa: [0, 0], fb: [0, 0] }];
function evalSpec(sp, i, G, t, seg, out) {
  const E = ELF[i];
  switch (sp.k) {
    case 'L': out[0] = sp.x; out[1] = sp.y; break;
    case 'H': { const p = headPt(G, sp.x, sp.y); out[0] = p[0]; out[1] = p[1]; break; }
    case 'clap': { const w = Math.sin(t * 22) * 9 * sp.s; out[0] = 68 + w; out[1] = -60 - sp.s * 2; break; }
    case 'cup': { cupState(ROLLS[seg.x.r], t, tmpC); out[0] = (tmpC.x - E.x) * E.side + 4; out[1] = tmpC.y - tmpC.z - 14 - E.y; break; }
    case 'ev': { const ev = EVS_ALL[seg.x.e]; flight(ev, Math.min(t, ev.tl), tmpK); out[0] = (tmpK.x - E.x) * E.side; out[1] = tmpK.y - tmpK.z - 10 - E.y; break; }
  }
}
function lerpHand(i, which, segP, segC, a, G, t, out) {
  const A = [0, 0], B = [0, 0];
  const pP = PZ[segP.p], pC = PZ[segC.p];
  evalSpec(pP[which], i, G, Math.min(t, segP.t1), segP, A); evalSpec(pC[which], i, G, t, segC, B);
  out[0] = S2(A[0], B[0], a); out[1] = S2(A[1], B[1], a);
}
function solveElf(i, t, dt) {
  const segs = SEG[i]; let k = 0; while (k < segs.length - 1 && t >= segs[k + 1].t0) k++;
  const C = segs[k], P = segs[k > 0 ? k - 1 : segs.length - 1], zc = PZ[C.p], zp = PZ[P.p];
  const a = k > 0 ? eio((t - C.t0) / 0.32) : 1, st = ES[i];
  let lean = S2(zp.lean, zc.lean, a); const hr = S2(zp.hr, zc.hr, a);
  if (C.p === 'move') { const ev = EVS_ALL[C.x.e], dx = Math.hypot(ev.S.x - ELF[i].x, 0), dy = Math.max(0, Math.hypot(ev.E.x - ELF[i].x, 0)); const need = Math.max(dx, dy); lean += 0.3 * clamp((need - 150) / 170) * a; }
  for (let j = 0; j < 7; j++) st.face[j] = S2(zp.face[j], zc.face[j], a);
  st.gx = S2(zp.gaze[0], zc.gaze[0], a); st.gy = S2(zp.gaze[1], zc.gaze[1], a);
  const hop = (zc.hop ? Math.abs(Math.sin(t * 9)) * -16 : 0) * a + (zp.hop ? Math.abs(Math.sin(t * 9)) * -16 * (1 - a) : 0);
  const jig = (zc.jig ? Math.sin(t * 26) * 2.2 : 0) * a;
  const br = Math.sin(t * 2.1 + i * 1.3);
  const G = geo(lean + br * 0.006 + jig * 0.01, hr + (zc.jig ? Math.sin(t * 13) * .03 : 0), st.g);
  st.hop = hop + jig; st.br = br;
  lerpHand(i, 'near', P, C, a, G, t, st.fa); lerpHand(i, 'far', P, C, a, G, t, st.fb);
  // blink
  const bp = ((t * 0.31 + i * 0.37) % 1), blink = bp < 0.045 ? Math.sin(bp / 0.045 * PI) : 0; st.blink = blink;
  // head position (local) for secondary motion
  const hp = headPt(G, 0, 0); st.hx = hp[0]; st.hy = hp[1];
  // spring sim
  const S = SIM[i]; const h = Math.min(dt, 1 / 30), vx = h > 0 ? (st.hx - S.px) / h : 0, vy = h > 0 ? (st.hy - S.py) / h : 0; S.px = st.hx; S.py = st.hy;
  if (h > 0) for (let n = 0; n < 2; n++) {
    const hh = h / 2, tg1 = clamp(-vx * 0.0045 - vy * 0.0012, -.7, .7), tg2 = clamp(-vx * .004 + S.a1 * .3, -.9, .9);
    S.v1 += ((tg1 - S.a1) * 55 - S.v1 * 4.2) * hh; S.a1 += S.v1 * hh;
    S.v2 += ((tg2 - S.a2) * 85 - S.v2 * 3.6) * hh; S.a2 += S.v2 * hh;
    S.vb += ((clamp(-vx * .006 - vy * .003, -1, 1) - S.b) * 150 - S.vb * 3) * hh; S.b += S.vb * hh;
  }
}
// two-bone arm with rubber stretch
function arm(g, sx, sy, hx, hy, col, colD, cuff, skin, L1, L2, big) {
  let dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy) || 1; const base = L1 + L2;
  const f = Math.max(1, Math.min(1.75, d / base)); const a1 = L1 * f, a2 = L2 * f;
  if (d > a1 + a2) { hx = sx + dx / d * (a1 + a2); hy = sy + dy / d * (a1 + a2); dx = hx - sx; dy = hy - sy; d = a1 + a2; }
  d = Math.max(d, Math.abs(a1 - a2) + 4);
  const a = (a1 * a1 - a2 * a2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a1 * a1 - a * a));
  let ex = sx + dx / d * a, ey = sy + dy / d * a; const px = -dy / d, py = dx / d;
  const s1 = [ex + px * h, ey + py * h], s2 = [ex - px * h, ey - py * h];
  const e = (s1[1] + s1[0] * -0.25 > s2[1] + s2[0] * -0.25) ? s1 : s2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = colD; g.lineWidth = 17; g.beginPath(); g.moveTo(sx, sy); g.lineTo(e[0], e[1]); g.stroke();
  g.lineWidth = 14.5; g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(hx, hy); g.stroke();
  g.strokeStyle = col; g.lineWidth = 14; g.beginPath(); g.moveTo(sx, sy); g.lineTo(e[0], e[1]); g.stroke();
  g.lineWidth = 11.5; g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(hx, hy); g.stroke();
  const ang = Math.atan2(hy - e[1], hx - e[0]);
  g.fillStyle = cuff; g.save(); g.translate(hx - Math.cos(ang) * 7, hy - Math.sin(ang) * 7); g.rotate(ang); rrect(g, -3.5, -8.5, 7, 17, 3); g.fill(); g.restore();
  g.fillStyle = skin; ell(g, hx + Math.cos(ang) * 3, hy + Math.sin(ang) * 3, 8, 7.5); g.fill();
  g.beginPath(); ell(g, hx + Math.cos(ang - .9) * 7, hy + Math.sin(ang - .9) * 7, 3.6, 3.2); g.fill();
  g.strokeStyle = 'rgba(120,60,50,.35)'; g.lineWidth = 1; ell(g, hx + Math.cos(ang) * 3, hy + Math.sin(ang) * 3, 8, 7.5); g.stroke();
}
function drawHat(g, E, S, G, st, tipPulse) {
  // coordinates in head space (origin neck pivot): head centre (4,-34)
  const bl = [-34, -52], br = [36, -58];
  const a = -0.45 + S.a1, L = 82; const tx = -14 + Math.sin(a) * L * 0.9, ty = -64 - Math.cos(a) * L;
  const cx1 = lerp(bl[0], tx, .5) - 16, cy1 = lerp(bl[1], ty, .5) + 6, cx2 = lerp(br[0], tx, .5) + 12, cy2 = lerp(br[1], ty, .5) + 14;
  g.fillStyle = lg(g, 0, ty, 0, -50, [[0, E.hat], [1, E.hatD]]);
  g.beginPath(); g.moveTo(bl[0], bl[1]); g.quadraticCurveTo(cx1, cy1, tx, ty); g.quadraticCurveTo(cx2, cy2, br[0], br[1]); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(bl[0] + 12, bl[1] - 8); g.quadraticCurveTo(cx1 + 6, cy1 - 4, tx + 2, ty + 8); g.stroke();
  g.strokeStyle = E.trim; g.globalAlpha = .55; g.lineWidth = 5; g.beginPath(); const m = .55;
  g.moveTo(lerp(bl[0], cx1, m) * 0.7 + lerp(cx1, tx, m) * 0.3, lerp(bl[1], cy1, m) * 0.7 + lerp(cy1, ty, m) * 0.3); g.lineTo(lerp(br[0], cx2, m) * 0.7 + lerp(cx2, tx, m) * 0.3, lerp(br[1], cy2, m) * 0.7 + lerp(cy2, ty, m) * 0.3); g.stroke(); g.globalAlpha = 1;
  // band
  g.fillStyle = E.trim; rrect(g, -42, -64, 86, 16, 8); g.fill();
  g.fillStyle = 'rgba(160,150,190,.35)'; for (let x = -34; x < 40; x += 14) { ell(g, x, -52, 5, 3); g.fill(); }
  // pom + bell
  const pa = a + S.a2, px = tx + Math.sin(pa) * 4 + 4, py = ty + 10 + Math.cos(pa) * 3;
  g.fillStyle = '#fff'; ell(g, px, py, 10.5, 10.5); g.fill(); g.fillStyle = 'rgba(160,150,200,.4)'; ell(g, px + 3, py + 3, 6, 6); g.fill();
  const bx = px + S.b * 9, by = py + 14 + Math.abs(S.b) * -2; g.strokeStyle = '#8a6d00'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py + 8); g.lineTo(bx, by - 4); g.stroke();
  g.fillStyle = E.bell; ell(g, bx, by, 4.8, 4.8); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; ell(g, bx - 1.5, by - 1.5, 1.4, 1.4); g.fill(); g.fillStyle = '#6b5200'; g.fillRect(bx - 3.5, by + .5, 7, 1);
}
function drawFace(g, E, st, t) {
  const f = st.face, sm = f[0], op = f[1], bn = f[2], bf = f[3], tl = f[4], sq = clamp(f[5] + st.blink * 1.2), bl = f[6];
  // head
  g.fillStyle = rg(g, 14, -42, 4, 46, [[0, E.skin], [1, '#d9a07c']]); ell(g, 4, -34, 37, 34); g.fill();
  // cheeks
  g.fillStyle = 'rgba(255,110,110,' + (bl * 0.4) + ')'; ell(g, 14, -22, 8, 6); g.fill(); ell(g, 33, -22, 5, 5); g.fill();
  // eyes
  const eyes = [[16, -36, 8.6, 10.5], [32, -36, 6, 9.8]];
  for (let n = 0; n < 2; n++) {
    const [x, y, w, h] = eyes[n];
    if (sq > 0.75) { g.strokeStyle = '#4a2433'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - w * .8, y + 2); g.quadraticCurveTo(x, y - 5 * (f[5] > .5 ? 1 : -.2), x + w * .8, y + 2); g.stroke(); continue; }
    const hh = h * (1 - sq * 0.9) * (1 + op * .12);
    g.fillStyle = '#fff'; ell(g, x, y, w, hh); g.fill();
    g.save(); ell(g, x, y, w, hh); g.clip();
    const gx = x + st.gx * 2.8, gy = y + st.gy * 3; g.fillStyle = E.iris; ell(g, gx, gy, w * .62, w * .62); g.fill(); g.fillStyle = '#1a0b25'; ell(g, gx, gy, w * .3, w * .3); g.fill();
    g.fillStyle = '#fff'; ell(g, gx - 1.8, gy - 2, 1.5, 1.5); g.fill();
    g.fillStyle = E.skin; g.fillRect(x - w, y - hh - 1, 2 * w, hh * (0.28 + sq * 1.2) + 1); g.restore();
    g.strokeStyle = '#4a2433'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - w, y - hh * (0.45 - sq)); g.quadraticCurveTo(x, y - hh * 1.05, x + w, y - hh * (0.45 - sq)); g.stroke();
  }
  // brows
  g.strokeStyle = E.hair; g.lineWidth = 3.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(7, -50 - bn * 7 + tl * 2); g.quadraticCurveTo(16, -55 - bn * 8, 25, -50 - bn * 7 - tl * 3); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(27, -50 - bf * 7 + tl * 2); g.quadraticCurveTo(33, -54 - bf * 8, 39, -49 - bf * 7 - tl * 3); g.stroke();
  // nose
  g.fillStyle = '#e5a384'; ell(g, 41, -26, 6, 5.6); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; ell(g, 39.6, -28, 1.8, 1.4); g.fill();
  // mouth
  const mx0 = 16, mx1 = 38, my = -12;
  if (op > 0.08) {
    const o = op * 14; g.fillStyle = '#5a1528'; g.beginPath(); g.moveTo(mx0, my - sm * 1.5); g.quadraticCurveTo((mx0 + mx1) / 2, my + sm * 6 - 1, mx1, my - sm * 1.5); g.quadraticCurveTo((mx0 + mx1) / 2, my + o + sm * 4, mx0, my - sm * 1.5); g.fill();
    if (op > 0.3) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(mx0 + 2, my - sm * 1.2); g.quadraticCurveTo((mx0 + mx1) / 2, my + sm * 6 - 1, mx1 - 2, my - sm * 1.2); g.lineTo(mx1 - 3, my + 1.5); g.quadraticCurveTo((mx0 + mx1) / 2, my + sm * 6 + 2, mx0 + 3, my + 1.5); g.fill(); }
    g.fillStyle = '#e8748a'; ell(g, 27, my + o * 0.75, 6, Math.max(.5, o * .22)); g.fill();
  } else { g.strokeStyle = '#8c3a3a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(mx0, my - sm * 1.5); g.quadraticCurveTo((mx0 + mx1) / 2, my + sm * 8, mx1, my - sm * 3); g.stroke(); }
}
function drawElfBody(g, i, t) {
  const E = ELF[i], st = ES[i], G = st.g, S = SIM[i];
  g.save(); g.translate(E.x, E.y); g.scale(E.side, 1);
  // stool
  g.fillStyle = '#4a2a3a'; for (const x of [-30, -6, 22]) g.fillRect(x, 6, 6, 66);
  g.fillStyle = '#7a4a52'; rrect(g, -38, -2, 76, 10, 4); g.fill(); g.fillStyle = 'rgba(255,230,200,.3)'; g.fillRect(-36, -1, 72, 1.5);
  // far arm (behind torso)
  g.save(); g.translate(0, st.hop);
  arm(g, G.sx - 4, G.sy, st.fb[0], st.fb[1], E.tunD, E.tunD === '#3d1860' ? '#2b1044' : '#8b80a8', E.trim, E.skin, 60, 66);
  g.restore();
  // legs (clipped at table edge so they tuck under the table)
  g.save(); g.beginPath(); g.rect(-80, -10, 80 + 44, 100); g.clip();
  const sw = Math.sin(t * 1.7 + i) * 3;
  for (const [ox, oy, dark] of [[8, -3, 1], [0, 0, 0]]) {
    const kx = 32 + ox * 0.5 + sw * 0.3, ky = -6 + oy, ax = 10 + ox * 0.5 + sw, ay = 62 + oy;
    g.lineCap = 'round'; g.strokeStyle = dark ? '#3d1860' : E.pants; g.lineWidth = 19; g.beginPath(); g.moveTo(6 + ox, -4); g.lineTo(kx, ky); g.lineTo(ax, ay); g.stroke();
    g.fillStyle = dark ? '#6a5d98' : E.shoe; g.beginPath(); g.moveTo(ax - 10, ay - 6); g.lineTo(ax - 12, 76); g.lineTo(ax + 22, 76); g.quadraticCurveTo(ax + 36, 74, ax + 34, 60); g.quadraticCurveTo(ax + 30, 64, ax + 24, 62); g.lineTo(ax + 8, ay - 6); g.closePath(); g.fill();
    g.fillStyle = COL.yellow; ell(g, ax + 34, 58, 3.4, 3.4); g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(ax - 12, 74, 34, 2.4);
  }
  g.restore();
  // torso
  g.save(); g.translate(0, st.hop); g.rotate(G.lean); g.scale(1, 1 + st.br * 0.012);
  g.fillStyle = lg(g, -28, 0, 28, 0, [[0, E.tunD], [0.55, E.tun], [1, E.tun]]);
  g.beginPath(); g.moveTo(-27, 2); g.lineTo(-28, -40); g.quadraticCurveTo(-30, -66, -16, -76); g.lineTo(16, -76); g.quadraticCurveTo(30, -66, 28, -36); g.quadraticCurveTo(31, -10, 26, 2); g.closePath(); g.fill();
  g.fillStyle = E.trim; rrect(g, -30, -6, 60, 9, 4.5); g.fill();
  g.fillStyle = '#2a1442'; g.fillRect(-28, -24, 56, 8); g.fillStyle = COL.yellow; rrect(g, 6, -26, 11, 12, 2); g.fill(); g.fillStyle = '#6b5200'; g.fillRect(9, -22, 5, 4);
  g.fillStyle = E.trim; g.beginPath(); g.moveTo(-14, -76); for (let x = -14; x <= 14; x += 7) { g.lineTo(x + 3.5, -64); g.lineTo(x + 7, -76); } g.fill();
  g.strokeStyle = 'rgba(255,200,120,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(28, -36); g.quadraticCurveTo(31, -10, 26, 2); g.stroke();
  g.restore();
  // head
  g.save(); g.translate(0, st.hop); g.rotate(G.lean); g.translate(6, -80); g.rotate(G.hr);
  const ear = 0.12 * Math.sin(t * 20) * clamp(st.face[1] - 0.5, 0, 1) + 0.25 * Math.min(0, st.face[4]);
  g.fillStyle = E.hair; g.beginPath(); g.moveTo(-30, -52); g.quadraticCurveTo(-48, -30, -34, -4); g.quadraticCurveTo(-26, -14, -20, -40); g.fill();
  g.save(); g.translate(-30, -30); g.rotate(ear); g.fillStyle = '#e6aa84'; g.beginPath(); g.moveTo(8, 8); g.quadraticCurveTo(-10, -2, -34, -26); g.quadraticCurveTo(-14, -26, 6, -14); g.closePath(); g.fill();
  g.fillStyle = '#e48b8b'; g.beginPath(); g.moveTo(5, 3); g.quadraticCurveTo(-8, -2, -24, -18); g.quadraticCurveTo(-10, -17, 3, -9); g.fill(); g.restore();
  drawFace(g, E, st, t);
  g.fillStyle = E.hair; g.beginPath(); g.moveTo(-34, -48); g.quadraticCurveTo(0, -54, 38, -50); g.lineTo(38, -58); g.lineTo(-34, -58); g.fill();
  drawHat(g, E, S, G, st);
  g.restore();
  g.restore();
}
function drawElfArm(g, i) {
  const E = ELF[i], st = ES[i], G = st.g;
  g.save(); g.translate(E.x, E.y); g.scale(E.side, 1); g.translate(0, st.hop);
  arm(g, G.sx, G.sy, st.fa[0], st.fa[1], E.tun, E.tunD, E.trim, E.skin, 60, 66);
  g.restore();
}

// ---------- world: events, replay ----------
let INIT_L, END_L, EVA, EVB, FIN_A, FIN_B, CUR, flights = [], sqm = new Float32Array(30), built = false;
function build() {
  if (built) return; built = true;
  INIT_L = mk(SPEC_INIT); END_L = mk(SPEC_END);
  EVA = buildEvents(INIT_L, MOVES_A); EVB = buildEvents(END_L, MOVES_B);
  EVS_ALL = EVA.evs.concat(EVB.evs); FIN_A = EVA.end; FIN_B = EVB.end; CUR = cp(INIT_L);
  for (const ev of EVS_ALL) { /* reach for lean */ }
  SEG = [[], []]; buildSegs();
}
function replay(base, evs, t) {
  for (let i = 0; i < 29; i++) { const a = CUR[i], b = base[i]; a.length = b.length; for (let j = 0; j < b.length; j++) a[j] = b[j]; }
  flights.length = 0;
  for (const ev of evs) {
    if (t >= ev.tl) { const id = CUR[ev.from].pop(); CUR[ev.to].push(id); }
    else if (t >= ev.t0) { const id = CUR[ev.from].pop(); flights.push(ev); }
  }
}
const sl = {};
function drawLists(g, L, t, evs, alpha) {
  if (alpha < 1) g.globalAlpha *= alpha;
  const one = (pl) => { const a = L[pl]; for (let k = 0; k < a.length; k++) { const id = a[k]; slot(pl, k, sl); const q = sqm[id]; checker(g, sl.x, sl.y, sl.z, id < 15 ? 0 : 1, q === 1 ? 1 : 1 + (1 - q) * 0.5, q); } };
  for (let i = 12; i >= 1; i--) { one(i); one(25 - i); if (i === 7) { one(BAR_W); one(BAR_D); } }
  one(OFF_W); one(OFF_D);
  if (alpha < 1) g.globalAlpha /= alpha;
}
function drawFlights(g, t) {
  for (const ev of flights) {
    flight(ev, t, tmpK); const c = ev.id < 15 ? 0 : 1;
    if (tmpK.z > 1) { g.fillStyle = 'rgba(0,0,0,0.22)'; const gy = lerp(ev.S.y, ev.E.y, 0); }
    checker(g, tmpK.x, tmpK.y, tmpK.z, c, 1, 1, tmpK.flip);
  }
}
function landFx(g, t, evs) {
  for (const ev of evs) {
    const tau = t - ev.tl; if (tau < 0 || tau > 0.4) continue;
    if (tau < 0.4) sqm[ev.id] = 1 - 0.4 * Math.exp(-tau * 14) * Math.cos(tau * 30) * (ev.kind === 'cap' ? 0.4 : 1);
  }
}
function clickFx(g, t, evs) {
  for (const ev of evs) {
    const tau = t - ev.tl; if (tau < 0 || tau > 0.3 || ev.kind === 'cap') continue;
    const k = tau / 0.3, x = ev.E.x, y = ev.E.y - ev.E.z;
    g.strokeStyle = `rgba(255,236,160,${0.7 * (1 - k)})`; g.lineWidth = 1.5; ell(g, x, y, RAD * (1 + k * 0.9), RAD * K * (1 + k * 0.9)); g.stroke();
    g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x + s * (RAD + 4 + k * 4), y - 3); g.lineTo(x + s * (RAD + 9 + k * 7), y - 7); } g.stroke();
    if (ev.hit) { g.strokeStyle = `rgba(235,189,0,${1 - k})`; g.lineWidth = 2; g.beginPath(); for (let n = 0; n < 8; n++) { const a = n * PI / 4; g.moveTo(x + Math.cos(a) * (10 + k * 6), y + Math.sin(a) * (7 + k * 4)); g.lineTo(x + Math.cos(a) * (18 + k * 16), y + Math.sin(a) * (12 + k * 10)); } g.stroke(); }
  }
}

// ---------- layers / sprites ----------
let LA = null, LB = null, LKEY = '', GLOW = null, BULB = [];
function mkGlow(c0, c1, size) { const cv = mkCanvas(size, size), g = cv.getContext('2d'); g.fillStyle = rg(g, size / 2, size / 2, 0, size / 2, [[0, c0], [0.4, c1], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, size, size); return cv; }
function layers(rect, sc, s, ox, oy) {
  const key = [rect.w, rect.h, sc].join('/'); if (key === LKEY) return; LKEY = key;
  const W = Math.ceil(rect.w * sc), H = Math.ceil(rect.h * sc);
  LA = mkCanvas(W, H); LB = mkCanvas(W, H);
  for (const [cv, fn] of [[LA, paintA], [LB, paintB]]) { const g = cv.getContext('2d'); g.setTransform(sc * s, 0, 0, sc * s, sc * ox, sc * oy); fn(g); }
}
const SNOW = Array.from({ length: 70 }, (_, i) => { const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5; return x - Math.floor(x); }; return { x: r(1), y: r(2), s: 0.7 + r(3) * 1.9, v: 12 + r(4) * 26, p: r(5) * 6.28, a: 0.4 + r(6) * 0.5 }; });
const CONF = Array.from({ length: 46 }, (_, i) => { const r = (n) => { const x = Math.sin(i * 91.7 + n * 17.3) * 12345.6; return x - Math.floor(x); }; return { x: 20 + r(1) * 560, vx: (r(2) - .5) * 60, vy: 40 + r(3) * 90, c: [COL.blue, COL.yellow, COL.orange, COL.mid, '#fff', COL.green][i % 6], w: 4 + r(4) * 4, ph: r(5) * 6 }; });

function frame(g, t, dt, rect) {
  const tt = ((t % LOOP) + LOOP) % LOOP;
  if (tt < LAST_T - 0.5 || Math.abs(tt - LAST_T) > 0.5) { for (const S of SIM) { S.a1 = S.v1 = S.a2 = S.v2 = S.b = S.vb = 0; S.px = 1e9; } }
  const step = (tt - LAST_T > 0 && tt - LAST_T < 0.5) ? tt - LAST_T : 0; LAST_T = tt;
  const sc = (g.getTransform ? g.getTransform().a : 1) || 1;
  const s = Math.min(rect.w / DW, rect.h / DH), ox = (rect.w - DW * s) / 2, oy = (rect.h - DH * s) * 0.62;
  layers(rect, sc, s, ox, oy);
  g.save(); g.beginPath(); g.rect(0, 0, rect.w, rect.h); g.clip();
  g.drawImage(LA, 0, 0, rect.w, rect.h);
  g.save(); g.transform(s, 0, 0, s, ox, oy);
  // snow in window
  g.save(); winPath(g, WIN.fr); g.clip(); g.fillStyle = '#fff';
  const gw = WIN.w - 2 * WIN.fr, gh = WIN.h - 2 * WIN.fr;
  for (const f of SNOW) { const y = (f.y * gh + tt * f.v) % gh, x = (f.x * gw + Math.sin(tt * 0.8 + f.p) * 8 + tt * 4) % gw; g.globalAlpha = f.a; ell(g, WIN.x + WIN.fr + x, WIN.y + WIN.fr + y, f.s, f.s); g.fill(); }
  g.globalAlpha = 1; g.restore(); g.restore();
  g.drawImage(LB, 0, 0, rect.w, rect.h);
  g.save(); g.transform(s, 0, 0, s, ox, oy);
  // time-of-day: lantern flicker, dims during the skip
  const skip = tt > 17.2 && tt < 18.2 ? Math.sin((tt - 17.2) * PI) : 0;
  const fl = 0.85 + 0.1 * Math.sin(tt * 9.3) + 0.05 * Math.sin(tt * 23.1) - skip * 0.5;
  if (!GLOW) GLOW = [mkGlow('rgba(255,214,120,0.9)', 'rgba(255,150,60,0.25)', 256), mkGlow('rgba(255,236,200,0.7)', 'rgba(255,180,90,0.2)', 256)];
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.45 * fl; g.drawImage(GLOW[0], 300 - 230, 222 - 230, 460, 460);
  g.globalAlpha = 0.28 * fl; g.save(); g.translate(300, 440); g.scale(1.3, 0.65); g.drawImage(GLOW[1], -230, -230, 460, 460); g.restore();
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // garland bulbs
  const bc = [COL.blue, COL.yellow, COL.orange, COL.mid, COL.green];
  for (let i = 0; i < 17; i++) { const x = -30 + i * 40, y = garY(x) + 5, a = 0.65 + 0.35 * Math.sin(tt * 2.2 + i * 1.7); g.fillStyle = bc[i % 5]; g.globalAlpha = a * 0.25; ell(g, x, y + 4, 12, 12); g.fill(); g.globalAlpha = 1; ell(g, x, y + 4, 4, 5.6); g.fill(); g.fillStyle = '#2b1a45'; g.fillRect(x - 2, y - 3, 4, 3); }
  // lantern
  g.save(); g.translate(300, 176); g.rotate(Math.sin(tt * 0.9) * 0.025);
  g.fillStyle = '#2b1a45'; rrect(g, -12, -2, 24, 8, 3); g.fill(); g.beginPath(); g.moveTo(-14, 6); g.lineTo(14, 6); g.lineTo(20, 14); g.lineTo(-20, 14); g.fill();
  g.fillStyle = lg(g, 0, 14, 0, 52, [[0, '#ffe9a8'], [1, '#ff9a3c']]); g.globalAlpha = 0.55 + 0.45 * fl; g.fillRect(-16, 14, 32, 38); g.globalAlpha = 1;
  g.fillStyle = '#fff6d0'; g.globalAlpha = fl; g.beginPath(); g.moveTo(0, 22 - Math.sin(tt * 11) * 1.5); g.quadraticCurveTo(7, 36, 0, 46); g.quadraticCurveTo(-7, 36, 0, 22 - Math.sin(tt * 11) * 1.5); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = '#2b1a45'; g.lineWidth = 3; g.strokeRect(-16, 14, 32, 38); g.beginPath(); g.moveTo(0, 14); g.lineTo(0, 52); g.stroke();
  g.fillStyle = '#2b1a45'; g.beginPath(); g.moveTo(-20, 52); g.lineTo(20, 52); g.lineTo(12, 60); g.lineTo(-12, 60); g.fill();
  g.restore();
  // solve poses (+ spring sim)
  for (let i = 0; i < 2; i++) solveElf(i, tt, step);
  // elves bodies
  drawElfBody(g, 0, tt); drawElfBody(g, 1, tt);
  // pieces: game phase / skip / endgame / reset
  sqm.fill(1);
  if (tt < 17.2) { replay(INIT_L, EVA.evs, tt); landFx(g, tt, EVA.evs); drawLists(g, CUR, tt, null, 1); drawFlights(g, tt); clickFx(g, tt, EVA.evs); }
  else if (tt < 18.2) { const a = eio(tt - 17.2); drawLists(g, FIN_A, tt, null, 1 - a); drawLists(g, END_L, tt, null, a); }
  else if (tt < 23.3) { replay(END_L, EVB.evs, tt); landFx(g, tt, EVB.evs); drawLists(g, CUR, tt, null, 1); drawFlights(g, tt); clickFx(g, tt, EVB.evs); }
  else { const a = eio((tt - 23.3) / 0.7); drawLists(g, FIN_B, tt, null, 1 - a); drawLists(g, INIT_L, tt, null, a); }
  // cups, dice
  const cs = {};
  for (let r = 0; r < ROLLS.length; r++) { const R = ROLLS[r]; cupState(R, tt, cs); const busy = tt >= R.R && tt < R.R + 1.7; if (!busy) { const rp = REST[R.who]; if (r < 2 || r === 2 || r === 3 || r === 4) { /* drawn once per owner below */ } } }
  for (const w of [0, 1]) { let used = false; for (const R of ROLLS) if (R.who === w && tt >= R.R && tt < R.R + 1.7) { cupState(R, tt, cs); cup(g, cs.x, cs.y, cs.z, cs.rot, w); used = true; } if (!used) cup(g, REST[w].x, REST[w].y, 0, 0, w); }
  for (let r = 0; r < ROLLS.length; r++) {
    const R = ROLLS[r], rel = R.R + 1.15; const nxt = ROLLS[r + 1]; if (tt < rel) continue;
    let vis = 1; if (nxt && tt > nxt.R + 0.4) vis = 0; else if (nxt && tt > nxt.R) vis = 1 - (tt - nxt.R) / 0.4;
    if (r === 3 && tt > 17.2) vis = Math.max(0, 1 - (tt - 17.2) / 0.5);
    if (r === 4 && tt > 23.3) vis = Math.max(0, 1 - (tt - 23.3) / 0.5);
    if (vis > 0) diceDraw(g, R, tt, vis);
  }
  tea(g, tt, 0.78 - 0.4 * eio((tt - 17.2) / 1.0), 463, 548);
  // arms on top
  drawElfArm(g, 0); drawElfArm(g, 1);
  // celebration confetti
  if (tt > 21.2 && tt < 23.6) { const c = tt - 21.2; for (const p of CONF) { const y = -20 + p.vy * c + 40 * c * c, x = p.x + p.vx * c + Math.sin(c * 5 + p.ph) * 10; g.save(); g.translate(x, y); g.rotate(c * 6 + p.ph); g.fillStyle = p.c; g.globalAlpha = clamp((23.6 - tt) / 0.6); g.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); g.restore(); } }
  g.restore(); g.restore();
}
let LAST_T = 0;
export default {
  id: 'nard', title: 'Nard', aspect: 0.6,
  async load(env) { build(); },
  start(env) { build(); LAST_T = 0; },
  draw(g, t, dt, rect, env) { build(); frame(g, t, dt, rect); },
  stop() { LA = LB = null; LKEY = ''; }
};

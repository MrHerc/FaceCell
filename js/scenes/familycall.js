// Scene `familycall` (v3.3.3, 40 s loop): an Azercell employee in a cosy New Year room calls three relatives on a phone.
// Left: the room (window with snow, small tree, garland, the employee with the phone, "Azercell" on its screen).
// Middle: a stylised globe with dotted arcs and moving packets that connect the phone to the places.
// Right: three call windows: grandmother in a snowy village (tandir, samovar), a sister/brother in a big city at dusk with fireworks,
// a child with a tablet. They wave, laugh, then everybody raises a tea glass and clinks: "Yeni iliniz mübarək!".
// Timeline (s): 0-3 dialling ("Zəng..."), 3.5 / 8 / 12.5 the three windows connect, 17-23 laughing and waving, 24-36 tea glasses (clinks at 30 and 33),
// 30-37 greeting, 36.5-39 everything fades back to the dialling picture, so frame 0 == frame 40.
// Every periodic term divides 40 (0.8, 1.25, 2, 2.5, 4, 5, 8, 10), flashes: nothing faster than 1 Hz changes brightness by more than a soft glow.
// Brand: THEME tokens only; "Azercell" is plain text in the brand font, the logo is not drawn. No camera, no face data, nothing stored.
import { CO, FONT, TAU, YEL, ORG, DARK, clamp01, lerp, sstep, mk, g2, freeCanvas, shade, mix, defineScene, backRaster, figure, putGlow, reach, faceDefer } from './v33kit.js';
import { mulberry32, dotSprite } from './util.js';

const LOOP = 40, CALM_T = 31.6;
const ZOOM = 0.94;
let ST = null;                                                       // per-scene state (one live instance at a time)
const PX0 = 250, PX1 = 900, PY0 = 100, PY1 = 1010;                 // room panel
const TW = 530, TH = 280, TX = 1150, TY = [100, 415, 730];          // call windows
const GL = { x: 1025, y: 555, r: 100 };                              // globe
const EMP = { x: 570, y: 960, s: 3.8 };                              // scale 3.8 (other scenes ~1.2-2): this scene is about the person, kept big for legibility
const STAFF = { kind: 'staff', t: 1, coat: CO.blue, hair: CO.primary, hat: 0, arm: 1.3 };
const APPEAR = [3.5, 8, 12.5];
const SKIN = mix(CO.silver, ORG, 0.2);
const TEA = mix(ORG, CO.primary, 0.35);
const font = (px, w) => `${w || 700} ${px}px ${FONT}`;
const rr = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); };
const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
const clock = (s) => pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
const bumpAt = (T, t) => Math.max(0, 1 - Math.abs(T - t) / 0.35);

function heart(c, x, y, s) {
  c.beginPath(); c.moveTo(x, y + s * 0.4);
  c.bezierCurveTo(x - s * 1.2, y - s * 0.3, x - s * 0.55, y - s * 1.0, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.55, y - s * 1.0, x + s * 1.2, y - s * 0.3, x, y + s * 0.4); c.fill();
}
function star4(c, x, y, r) {
  c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, q = i % 2 ? r * 0.25 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill();
}
/** Armudu tea glass, (x, y) = bottom centre, height 46k. */
function glass(c, x, y, k) {
  const p = () => {
    c.beginPath(); c.moveTo(x - 12 * k, y - 46 * k); c.quadraticCurveTo(x - 6 * k, y - 26 * k, x - 13 * k, y - 9 * k);
    c.quadraticCurveTo(x - 12 * k, y, x - 7 * k, y); c.lineTo(x + 7 * k, y); c.quadraticCurveTo(x + 12 * k, y, x + 13 * k, y - 9 * k);
    c.quadraticCurveTo(x + 6 * k, y - 26 * k, x + 12 * k, y - 46 * k); c.closePath();
  };
  c.save(); p(); c.clip(); c.fillStyle = TEA; c.fillRect(x - 15 * k, y - 37 * k, 30 * k, 40 * k);
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x - 15 * k, y - 37 * k, 30 * k, 3 * k); c.restore();
  p(); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, 1.6 * k); c.stroke();
  c.strokeStyle = YEL; c.lineWidth = Math.max(1, 2 * k); c.beginPath(); c.moveTo(x - 12 * k, y - 46 * k); c.lineTo(x + 12 * k, y - 46 * k); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(1, 1.4 * k); c.beginPath(); c.moveTo(x - 7 * k, y - 34 * k); c.lineTo(x - 8 * k, y - 12 * k); c.stroke();
}
function steam(c, x, y, k, T, ph) {
  c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = Math.max(1, 2 * k); c.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const u = ((T / 5 + ph + i * 0.5) % 1), yy = y - 52 * k - u * 36 * k;
    c.globalAlpha = 0.5 * Math.sin(Math.PI * u); c.beginPath(); c.moveTo(x + (i - 0.5) * 8 * k, yy + 14 * k);
    c.quadraticCurveTo(x + (i - 0.5) * 8 * k + 6 * k * Math.sin(TAU * (u + i)), yy + 6 * k, x + (i - 0.5) * 8 * k, yy); c.stroke();
  }
  c.globalAlpha = 1;
}

/* ------------------------------------------------------------------ static paint */
function paintBack(c, L) {
  // night-purple sky for the whole canvas
  let g = c.createLinearGradient(0, L.yt, 0, L.yb);
  g.addColorStop(0, shade(CO.primary, 0.42)); g.addColorStop(0.55, shade(CO.primary, 0.7)); g.addColorStop(1, CO.primary);
  c.fillStyle = g; c.fillRect(L.xl - 5, L.yt - 5, L.xr - L.xl + 10, L.yb - L.yt + 10);
  const rn = mulberry32(41); c.fillStyle = CO.white;
  for (let i = 0; i < 90; i++) { c.globalAlpha = 0.2 + rn() * 0.5; const s = 1.2 + rn() * 1.6; c.fillRect(L.xl + rn() * (L.xr - L.xl), L.yt + rn() * (L.yb - L.yt), s, s); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
  for (const q of [[1025, 555, 460, CO.blue, 0.2], [1420, 560, 520, CO.mid, 0.2], [560, 560, 480, ORG, 0.1]]) {
    g = c.createRadialGradient(q[0], q[1], 10, q[0], q[1], q[2]); const n = parseInt(q[3].slice(1), 16);
    g.addColorStop(0, `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${q[4]})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(q[0] - q[2], q[1] - q[2], 2 * q[2], 2 * q[2]);
  }
  c.globalCompositeOperation = 'source-over';
  c.save(); c.translate(960, 540); c.scale(ZOOM, ZOOM); c.translate(-960, -540);   // content is drawn 6 % smaller so the windows keep a margin at 800x800 and portrait
  paintRoom(c);
  paintGlobe(c);
  for (let k = 0; k < 3; k++) {                                                     // call window frames (dark glass behind the live picture)
    c.fillStyle = 'rgba(8,0,18,0.35)'; rr(c, TX - 4, TY[k] - 4 + 6, TW + 8, TH + 8, 30); c.fill();
  }
  c.restore();
}
function paintRoom(c) {
  c.save(); rr(c, PX0, PY0, PX1 - PX0, PY1 - PY0, 36); c.clip();
  let g = c.createLinearGradient(0, PY0, 0, 880);
  g.addColorStop(0, mix(CO.mid, CO.primary, 0.45)); g.addColorStop(1, mix(CO.mid, CO.white, 0.3));
  c.fillStyle = g; c.fillRect(PX0, PY0, PX1 - PX0, 880 - PY0);
  c.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = PX0 + 20; x < PX1; x += 90) c.fillRect(x, PY0, 34, 780);        // wall stripes
  c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(PX0, 720, PX1 - PX0, 160);                                         // wainscot
  c.fillStyle = CO.silver; c.fillRect(PX0, 716, PX1 - PX0, 6); c.fillRect(PX0, 872, PX1 - PX0, 16);
  const fb = shade(mix(ORG, YEL, 0.3), 0.36);
  g = c.createLinearGradient(0, 888, 0, PY1); g.addColorStop(0, shade(fb, 0.9)); g.addColorStop(1, shade(fb, 0.55)); c.fillStyle = g; c.fillRect(PX0, 888, PX1 - PX0, PY1 - 888);
  c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 2; for (let y = 906, j = 0; y < PY1; y += 18 + j * 6, j++) { c.beginPath(); c.moveTo(PX0, y); c.lineTo(PX1, y); c.stroke(); }
  c.fillStyle = 'rgba(8,0,18,0.28)'; ell(c, 585, 978, 270, 40); c.fill();                                              // rug
  g = c.createLinearGradient(0, 940, 0, 1010); g.addColorStop(0, mix(CO.primary, CO.mid, 0.3)); g.addColorStop(1, shade(CO.primary, 0.8)); c.fillStyle = g; ell(c, 585, 972, 252, 34); c.fill();
  c.strokeStyle = CO.silver; c.lineWidth = 4; ell(c, 585, 972, 232, 27); c.stroke(); c.strokeStyle = CO.blue; c.lineWidth = 3; ell(c, 585, 972, 218, 23); c.stroke();
  // window
  const wx = 290, wy = 170, ww = 190, wh = 300;
  g = c.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, shade(CO.primary, 0.35)); g.addColorStop(0.6, shade(CO.primary, 0.75)); g.addColorStop(1, mix(CO.mid, CO.white, 0.3)); c.fillStyle = g; c.fillRect(wx, wy, ww, wh);
  const rn = mulberry32(9); c.fillStyle = CO.white; for (let i = 0; i < 20; i++) { c.globalAlpha = 0.4 + rn() * 0.5; c.fillRect(wx + rn() * ww, wy + rn() * wh * 0.55, 2, 2); } c.globalAlpha = 1;
  const mg = putMoon(c, wx + 140, wy + 70);
  c.fillStyle = shade(CO.primary, 0.3); for (let i = 0; i < 4; i++) { const px = wx + 30 + i * 46, ph = 60 + (i * 37 % 34); c.beginPath(); c.moveTo(px, wy + wh - 50 - ph); c.lineTo(px + 22, wy + wh - 40); c.lineTo(px - 22, wy + wh - 40); c.closePath(); c.fill(); }
  c.fillStyle = mix(CO.silver, CO.mid, 0.2); c.beginPath(); c.moveTo(wx, wy + wh - 40); c.quadraticCurveTo(wx + ww * 0.5, wy + wh - 62, wx + ww, wy + wh - 38); c.lineTo(wx + ww, wy + wh); c.lineTo(wx, wy + wh); c.closePath(); c.fill();
  c.strokeStyle = mix(CO.silver, CO.white, 0.4); c.lineWidth = 12; c.strokeRect(wx, wy, ww, wh);
  c.lineWidth = 7; c.beginPath(); c.moveTo(wx + ww / 2, wy); c.lineTo(wx + ww / 2, wy + wh); c.moveTo(wx, wy + wh * 0.5); c.lineTo(wx + ww, wy + wh * 0.5); c.stroke();
  c.fillStyle = CO.silver; c.fillRect(wx - 18, wy + wh + 2, ww + 36, 14);
  for (const q of [-1, 1]) {                                                                                          // curtains
    const cx = q < 0 ? wx - 26 : wx + ww + 26, cw = 56; g = c.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
    g.addColorStop(0, shade(CO.primary, 0.75)); g.addColorStop(0.5, mix(CO.primary, CO.white, 0.12)); g.addColorStop(1, shade(CO.primary, 0.7)); c.fillStyle = g;
    c.beginPath(); c.moveTo(cx - cw / 2, wy - 22); c.lineTo(cx + cw / 2, wy - 22); c.lineTo(cx + cw / 2 - q * 6, wy + wh + 60); c.lineTo(cx - cw / 2 - q * 6, wy + wh + 60); c.closePath(); c.fill();
  }
  c.fillStyle = CO.silver; c.fillRect(wx - 70, wy - 30, ww + 140, 8);
  // picture frames with family silhouettes
  for (const f of [[560, 160, 120, 150], [722, 196, 104, 124]]) {
    c.fillStyle = 'rgba(8,0,18,0.3)'; rr(c, f[0] + 4, f[1] + 5, f[2], f[3], 6); c.fill();
    c.fillStyle = CO.silver; rr(c, f[0], f[1], f[2], f[3], 6); c.fill();
    g = c.createLinearGradient(0, f[1], 0, f[1] + f[3]); g.addColorStop(0, mix(CO.blue, CO.white, 0.5)); g.addColorStop(1, mix(CO.mid, CO.white, 0.5)); c.fillStyle = g; c.fillRect(f[0] + 9, f[1] + 9, f[2] - 18, f[3] - 18);
    c.fillStyle = CO.mid; for (const q of [-0.22, 0.22]) { c.beginPath(); c.arc(f[0] + f[2] / 2 + q * f[2], f[1] + f[3] * 0.45, f[2] * 0.11, 0, TAU); c.fill(); ell(c, f[0] + f[2] / 2 + q * f[2], f[1] + f[3] * 0.82, f[2] * 0.17, f[3] * 0.2); c.fill(); }
    c.fillStyle = CO.primary; heart(c, f[0] + f[2] / 2, f[1] + f[3] * 0.34, f[2] * 0.07);
  }
  // little tree with presents (lights are animated)
  const tx = 345, tb = 900; c.fillStyle = shade(ORG, 0.4); c.fillRect(tx - 7, tb - 30, 14, 30);
  const G1 = mix(CO.hlGreen, CO.blue, 0.5);
  for (let i = 0; i < 3; i++) { const top = tb - 250 + i * 70, hw = 38 + i * 26; c.fillStyle = shade(G1, 0.5 - i * 0.04); c.beginPath(); c.moveTo(tx, top); c.lineTo(tx + hw, top + 96); c.lineTo(tx - hw, top + 96); c.closePath(); c.fill(); c.fillStyle = shade(G1, 0.7); c.beginPath(); c.moveTo(tx, top); c.lineTo(tx + hw, top + 96); c.lineTo(tx + hw * 0.2, top + 96); c.closePath(); c.fill(); }
  c.fillStyle = YEL; star4(c, tx, tb - 262, 15);
  c.fillStyle = CO.white; rr(c, tx - 70, tb - 28, 46, 30, 3); c.fill(); c.fillStyle = CO.blue; c.fillRect(tx - 49, tb - 28, 5, 30);
  c.fillStyle = CO.primary; rr(c, tx + 30, tb - 36, 40, 38, 3); c.fill(); c.fillStyle = YEL; c.fillRect(tx + 48, tb - 36, 5, 38);
  // garland wire along the top
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 24; i++) { const x = PX0 + (PX1 - PX0) * i / 24, y = 128 + 16 * Math.sin(Math.PI * ((i % 6) / 6)); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; rr(c, PX0, PY0, PX1 - PX0, PY1 - PY0, 36); c.stroke();
  void mg;
}
function putMoon(c, x, y) {
  const g = c.createRadialGradient(x, y, 4, x, y, 40); g.addColorStop(0, 'rgba(235,240,255,0.95)'); g.addColorStop(1, 'rgba(235,240,255,0)'); c.fillStyle = g; c.fillRect(x - 40, y - 40, 80, 80);
  c.fillStyle = mix(CO.silver, CO.white, 0.6); ell(c, x, y, 17, 17); c.fill(); return null;
}
const LAND = [[0.25, -0.38, 0.72, 0.3], [0.0, 0.32, 0.26, 0.38], [0.52, 0.12, 0.13, 0.2], [0.28, 0.02, 0.16, 0.14], [-0.78, -0.15, 0.18, 0.55], [0.7, -0.05, 0.2, 0.3]];
function paintGlobe(c) {
  const { x, y, r } = GL;
  let g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r * 1.05); g.addColorStop(0, mix(CO.blue, CO.mid, 0.35)); g.addColorStop(0.7, mix(CO.primary, CO.mid, 0.3)); g.addColorStop(1, shade(CO.primary, 0.6));
  c.fillStyle = g; ell(c, x, y, r, r); c.fill();
  c.save(); ell(c, x, y, r, r); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1.3;
  for (let i = -2; i <= 2; i++) { ell(c, x, y, r * Math.abs(i) / 3 + 0.01, r); c.stroke(); c.beginPath(); c.moveTo(x - r, y + i * r / 3); c.lineTo(x + r, y + i * r / 3); c.stroke(); }
  c.fillStyle = CO.white;
  for (let gy = -r; gy <= r; gy += 7) for (let gx = -r; gx <= r; gx += 7) {
    const u = gx / r, v = gy / r; if (u * u + v * v > 0.95) continue;
    let on = false; for (const L of LAND) { const a = (u - L[0]) / L[2], b = (v - L[1]) / L[3]; if (a * a + b * b < 1) { on = true; break; } }
    if (on) { c.globalAlpha = 0.55; c.beginPath(); c.arc(x + gx, y + gy, 1.9, 0, TAU); c.fill(); }
  }
  c.globalAlpha = 1;
  g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, 4, x - r * 0.2, y - r * 0.2, r * 1.1); g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(10,0,30,0.4)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; ell(c, x, y, r, r); c.stroke();
}
/** call-window backgrounds, tile-local coordinates (0..TW, 0..TH) */
function paintTileBg(c, k) {
  const rn = mulberry32(100 + k); let g;
  if (k === 0) {                                                                     // snowy village at night
    g = c.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, shade(CO.primary, 0.36)); g.addColorStop(0.6, shade(CO.primary, 0.7)); g.addColorStop(1, mix(CO.mid, CO.blue, 0.2)); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
    c.fillStyle = CO.white; for (let i = 0; i < 40; i++) { c.globalAlpha = 0.3 + rn() * 0.6; c.fillRect(rn() * TW, rn() * 120, 1.8, 1.8); } c.globalAlpha = 1;
    c.fillStyle = mix(CO.silver, CO.white, 0.5); ell(c, 440, 38, 15, 15); c.fill();
    c.fillStyle = mix(CO.silver, CO.mid, 0.3); c.beginPath(); c.moveTo(0, 190); c.quadraticCurveTo(140, 150, 300, 185); c.quadraticCurveTo(430, 160, TW, 180); c.lineTo(TW, TH); c.lineTo(0, TH); c.closePath(); c.fill();
    for (const h of [[330, 170, 60, 40], [405, 176, 50, 32], [30, 168, 54, 36]]) {                                    // village houses with lit windows
      c.fillStyle = shade(CO.primary, 0.4); c.fillRect(h[0], h[1], h[2], h[3]); c.beginPath(); c.moveTo(h[0] - 6, h[1]); c.lineTo(h[0] + h[2] / 2, h[1] - 22); c.lineTo(h[0] + h[2] + 6, h[1]); c.closePath(); c.fill();
      c.fillStyle = CO.white; c.beginPath(); c.moveTo(h[0] - 6, h[1]); c.lineTo(h[0] + h[2] / 2, h[1] - 22); c.lineTo(h[0] + h[2] + 6, h[1]); c.lineTo(h[0] + h[2] / 2, h[1] - 12); c.closePath(); c.fill();
      c.fillStyle = YEL; c.fillRect(h[0] + 10, h[1] + 10, 11, 11); c.fillRect(h[0] + h[2] - 21, h[1] + 10, 11, 11);
    }
    c.fillStyle = CO.white; c.fillRect(0, 224, TW, TH - 224);
    g = c.createLinearGradient(0, 224, 0, TH); g.addColorStop(0, 'rgba(0,176,219,0.25)'); g.addColorStop(1, 'rgba(92,36,131,0.3)'); c.fillStyle = g; c.fillRect(0, 224, TW, TH - 224);
    // tandir (clay oven): dome with a glowing mouth
    c.fillStyle = 'rgba(8,0,18,0.3)'; ell(c, 78, 262, 52, 9); c.fill();
    g = c.createLinearGradient(40, 0, 118, 0); g.addColorStop(0, mix(ORG, CO.silver, 0.2)); g.addColorStop(0.5, mix(ORG, CO.primary, 0.4)); g.addColorStop(1, shade(mix(ORG, CO.primary, 0.5), 0.6)); c.fillStyle = g;
    c.beginPath(); c.moveTo(34, 262); c.quadraticCurveTo(30, 196, 78, 192); c.quadraticCurveTo(126, 196, 122, 262); c.closePath(); c.fill();
    c.fillStyle = CO.white; c.beginPath(); c.ellipse(78, 194, 30, 9, 0, Math.PI, TAU); c.fill();                           // snow cap
    c.fillStyle = shade(CO.primary, 0.3); c.beginPath(); c.moveTo(62, 262); c.lineTo(62, 238); c.quadraticCurveTo(78, 222, 94, 238); c.lineTo(94, 262); c.closePath(); c.fill();
    // table with samovar (right)
    c.fillStyle = shade(mix(ORG, CO.primary, 0.5), 0.5); c.fillRect(420, 214, 100, 8); c.fillRect(428, 222, 8, 50); c.fillRect(504, 222, 8, 50);
    g = c.createLinearGradient(448, 0, 496, 0); g.addColorStop(0, mix(YEL, CO.silver, 0.5)); g.addColorStop(0.5, mix(YEL, CO.white, 0.5)); g.addColorStop(1, mix(YEL, CO.primary, 0.4)); c.fillStyle = g;
    c.beginPath(); c.moveTo(452, 214); c.quadraticCurveTo(440, 186, 458, 170); c.lineTo(486, 170); c.quadraticCurveTo(504, 186, 492, 214); c.closePath(); c.fill();
    c.fillStyle = mix(YEL, CO.primary, 0.4); c.fillRect(466, 160, 12, 10); ell(c, 472, 158, 12, 5); c.fill(); c.fillRect(440, 192, 12, 5); c.fillStyle = YEL; ell(c, 472, 192, 4, 4); c.fill();
  } else if (k === 1) {                                                              // big city at dusk
    g = c.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, shade(CO.primary, 0.5)); g.addColorStop(0.5, mix(CO.primary, CO.mid, 0.5)); g.addColorStop(0.8, mix(CO.mid, ORG, 0.45)); g.addColorStop(1, mix(ORG, YEL, 0.35)); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
    c.fillStyle = CO.white; for (let i = 0; i < 24; i++) { c.globalAlpha = 0.25 + rn() * 0.5; c.fillRect(rn() * TW, rn() * 90, 1.6, 1.6); } c.globalAlpha = 1;
    for (let layer = 0; layer < 2; layer++) {
      let x = -10 - layer * 20; const col = shade(CO.primary, layer ? 0.5 : 0.32);
      while (x < TW) { const w = 28 + rn() * 36, h = (layer ? 70 : 110) + rn() * (layer ? 40 : 90), by = layer ? 250 : 280; c.fillStyle = col; c.fillRect(x, by - h, w, h + 40);
        c.fillStyle = YEL; c.globalAlpha = layer ? 0.5 : 0.85; for (let wy = by - h + 8; wy < by - 6; wy += 13) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (rn() < 0.45) c.fillRect(wx, wy, 4, 6);
        c.globalAlpha = 1; x += w + 3; }
    }
    c.fillStyle = shade(CO.primary, 0.3); c.fillRect(395, 40, 6, 210); c.beginPath(); c.moveTo(380, 250); c.lineTo(398, 60); c.lineTo(416, 250); c.closePath(); c.fill();   // radio tower
    c.fillStyle = ORG; ell(c, 398, 56, 3, 3); c.fill();
    c.fillStyle = shade(CO.primary, 0.28); c.fillRect(0, 262, TW, TH - 262);
  } else {                                                                            // child's room
    g = c.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, mix(CO.mid, CO.primary, 0.35)); g.addColorStop(1, mix(CO.mid, CO.white, 0.35)); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
    c.fillStyle = YEL; for (let i = 0; i < 12; i++) { c.globalAlpha = 0.55; star4(c, 30 + rn() * 470, 30 + rn() * 150, 6 + rn() * 6); } c.globalAlpha = 1;
    c.fillStyle = shade(mix(ORG, CO.primary, 0.4), 0.5); c.fillRect(0, 240, TW, 40);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 236, TW, 5);
    const G1 = mix(CO.hlGreen, CO.blue, 0.5);                                                                          // corner tree
    for (let i = 0; i < 3; i++) { const top = 62 + i * 52, hw = 30 + i * 20; c.fillStyle = shade(G1, 0.5 - i * 0.04); c.beginPath(); c.moveTo(70, top); c.lineTo(70 + hw, top + 76); c.lineTo(70 - hw, top + 76); c.closePath(); c.fill(); }
    c.fillStyle = YEL; star4(c, 70, 56, 12); c.fillStyle = shade(ORG, 0.4); c.fillRect(64, 216, 12, 24);
    c.fillStyle = CO.white; rr(c, 20, 224, 38, 28, 3); c.fill(); c.fillStyle = CO.blue; c.fillRect(35, 224, 5, 28);
    c.fillStyle = CO.primary; rr(c, 100, 218, 34, 34, 3); c.fill(); c.fillStyle = YEL; c.fillRect(114, 218, 5, 34);
    c.fillStyle = CO.blue; rr(c, 410, 90, 90, 100, 8); c.fill(); c.fillStyle = shade(CO.primary, 0.5); rr(c, 418, 98, 74, 84, 5); c.fill();    // night window
    c.fillStyle = CO.white; c.fillRect(455, 98, 4, 84); c.fillRect(418, 138, 74, 4); c.fillStyle = mix(CO.silver, CO.white, 0.5); ell(c, 472, 118, 8, 8); c.fill();
  }
}

/* ------------------------------------------------------------------ people in the call windows */
const _e = { ex: 0, ey: 0, hx: 0, hy: 0 };
function limb(c, sx, sy, tx, ty, l, side, r, sleeve, glassK, T) {
  reach(sx, sy, tx, ty, l, side, _e);
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = shade(sleeve, 0.6); c.lineWidth = r * 0.58; c.beginPath(); c.moveTo(sx, sy); c.lineTo(_e.ex, _e.ey); c.lineTo(_e.hx, _e.hy); c.stroke();
  c.strokeStyle = sleeve; c.lineWidth = r * 0.46; c.stroke();
  if (glassK > 0) { glass(c, _e.hx, _e.hy + r * 0.2, glassK); }
  c.fillStyle = SKIN; c.strokeStyle = CO.mid; c.lineWidth = 1; c.beginPath(); c.arc(_e.hx, _e.hy, r * 0.28, 0, TAU); c.fill(); c.stroke();
  return _e.hx;
}
/** P: { kind, cx, cy, r, base, coat }; z: { wave, glass, laugh, talk, clink, T } */
function person(c, P, z) {
  const { kind, cx, r, base } = P, T = z.T, ws = Math.sin(TAU * T / 0.8);
  const bob = z.laugh * Math.abs(Math.sin(TAU * T / 0.8)) * -r * 0.06, cy = P.cy + bob, sy = cy + r * 1.55, l = r * 1.25;
  // body
  c.fillStyle = P.coat; c.beginPath(); c.moveTo(cx - r * 1.7, base + 10); c.lineTo(cx - r * 1.45, sy + r * 0.2); c.quadraticCurveTo(cx - r * 1.25, sy - r * 0.25, cx - r * 0.5, sy - r * 0.25);
  c.lineTo(cx + r * 0.5, sy - r * 0.25); c.quadraticCurveTo(cx + r * 1.25, sy - r * 0.25, cx + r * 1.45, sy + r * 0.2); c.lineTo(cx + r * 1.7, base + 10); c.closePath(); c.fill();
  c.fillStyle = SKIN; c.fillRect(cx - r * 0.22, cy + r * 0.8, r * 0.44, r * 0.9);
  if (kind === 'nana') { c.fillStyle = CO.white; c.beginPath(); c.moveTo(cx - r * 0.62, sy - r * 0.22); c.lineTo(cx, sy + r * 0.55); c.lineTo(cx + r * 0.62, sy - r * 0.22); c.closePath(); c.fill(); }
  else if (kind === 'sib') { c.fillStyle = CO.white; ell(c, cx, sy - r * 0.1, r * 0.95, r * 0.34); c.fill(); c.fillStyle = CO.primary; for (let i = -2; i <= 2; i++) c.fillRect(cx + i * r * 0.36 - r * 0.07, sy - r * 0.4, r * 0.14, r * 0.62); c.fillStyle = CO.white; ell(c, cx - r * 0.55, sy + r * 0.4, r * 0.2, r * 0.42); c.fill(); }
  else { c.fillStyle = CO.white; for (let i = 0; i < 5; i++) star4(c, cx - r * 1.0 + i * r * 0.5, sy + r * (0.55 + (i % 2) * 0.55), r * 0.14); }
  // arms: kid holds a tablet with both hands; the others rest, wave with the right hand (screen right) and hold the glass with the left
  const rest = (s) => [cx + s * r * 1.5, base + r * 0.7];
  const lt = kind === 'kid' ? [cx - r * 0.95, base - r * 0.5] : rest(-1), rt0 = kind === 'kid' ? [cx + r * 0.95, base - r * 0.5] : rest(1);
  const gl = [cx - r * 1.2 + z.clink * 0, cy + r * 0.85 - z.clink * r * 0.22];
  const lh = [lerp(lt[0], gl[0], z.glass), lerp(lt[1], gl[1], z.glass)];
  const wv = [cx + r * 1.95 + ws * r * 0.22, cy - r * 0.55 - Math.abs(ws) * 0 + (ws > 0 ? 0 : 0)];
  const rh = [lerp(rt0[0], wv[0], z.wave), lerp(rt0[1], wv[1], z.wave)];
  const sleeve = kind === 'kid' ? CO.blue : P.coat;
  if (kind === 'kid') tablet(c, cx, base - r * 0.55, r, T);
  limb(c, cx - r * 1.2, sy + r * 0.2, lh[0], lh[1], l, -1, r, sleeve, 0, T);
  limb(c, cx + r * 1.2, sy + r * 0.2, rh[0], rh[1], l, 1, r, sleeve, 0, T);
  // head
  if (kind === 'nana') { c.fillStyle = CO.mid; ell(c, cx, cy + r * 0.2, r * 1.14, r * 1.12); c.fill(); }
  if (kind === 'sib') { c.fillStyle = CO.primary; ell(c, cx - r * 0.92, cy + r * 0.08, r * 0.2, r * 0.45); c.fill(); ell(c, cx + r * 0.92, cy + r * 0.08, r * 0.2, r * 0.45); c.fill(); }
  c.fillStyle = SKIN; c.strokeStyle = CO.mid; c.lineWidth = 1.5; ell(c, cx, cy, r, r * 1.04); c.fill(); c.stroke();
  const ey = cy - r * 0.05, ex = r * 0.38, closed = z.laugh > 0.3 || z.blink;
  c.fillStyle = CO.white; c.globalAlpha = 0.0; c.globalAlpha = 1;
  const sw = P.slot != null && faceDefer(c, P.slot, cx, cy, r, 1);   // v3.3.4 face swap: the live face is painted last, over hair, glasses and hands
  c.fillStyle = ORG; c.globalAlpha = sw ? 0 : 0.28; ell(c, cx - r * 0.62, cy + r * 0.3, r * 0.2, r * 0.13); c.fill(); ell(c, cx + r * 0.62, cy + r * 0.3, r * 0.2, r * 0.13); c.fill(); c.globalAlpha = 1;
  c.fillStyle = CO.primary; c.strokeStyle = CO.primary; c.lineWidth = Math.max(1.6, r * 0.05); c.lineCap = 'round';
  for (const s of (sw ? [] : [-1, 1])) {
    if (closed) { c.beginPath(); c.arc(cx + s * ex, ey + r * 0.06, r * 0.1, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else { const er = kind === 'kid' ? r * 0.13 : r * 0.09; ell(c, cx + s * ex, ey, er, er * 1.15); c.fill(); if (kind === 'kid') { c.fillStyle = CO.white; ell(c, cx + s * ex - er * 0.3, ey - er * 0.4, er * 0.35, er * 0.35); c.fill(); c.fillStyle = CO.primary; } }
  }
  const my = cy + r * 0.45, open = Math.max(z.laugh * 0.9, z.talk * (0.35 + 0.35 * Math.sin(TAU * T / 0.4)));
  if (sw) { /* swapped face replaces eyes and mouth */ } else if (open > 0.12) {
    c.fillStyle = shade(CO.primary, 0.6); c.beginPath(); c.moveTo(cx - r * 0.38, my - r * 0.04); c.quadraticCurveTo(cx, my + r * (0.2 + 0.6 * open), cx + r * 0.38, my - r * 0.04); c.closePath(); c.fill();
    c.fillStyle = mix(ORG, CO.white, 0.4); c.beginPath(); c.ellipse(cx, my + r * 0.2 + r * 0.1 * open, r * 0.17, r * 0.07 * open + 1, 0, 0, TAU); c.fill();
  } else { c.beginPath(); c.arc(cx, my - r * 0.12, r * 0.34, 0.25, Math.PI - 0.25); c.stroke(); }
  // head gear
  if (kind === 'nana') {
    c.fillStyle = CO.mid; c.beginPath(); c.moveTo(cx - r * 1.02, cy + r * 0.05); c.quadraticCurveTo(cx - r * 1.0, cy - r * 1.25, cx, cy - r * 1.18); c.quadraticCurveTo(cx + r * 1.0, cy - r * 1.25, cx + r * 1.02, cy + r * 0.05);
    c.quadraticCurveTo(cx + r * 0.85, cy - r * 0.55, cx, cy - r * 0.5); c.quadraticCurveTo(cx - r * 0.85, cy - r * 0.55, cx - r * 1.02, cy + r * 0.05); c.fill();
    c.fillStyle = CO.white; for (const d of [[-0.7, -0.35], [-0.35, -0.8], [0.05, -0.95], [0.5, -0.8], [0.78, -0.35], [-0.78, 0.0], [0.82, 0.0]]) { c.beginPath(); c.arc(cx + d[0] * r, cy + d[1] * r, r * 0.06, 0, TAU); c.fill(); }
    c.strokeStyle = CO.primary; c.lineWidth = Math.max(1.5, r * 0.045); for (const s of [-1, 1]) { ell(c, cx + s * ex, ey, r * 0.25, r * 0.22); c.stroke(); } c.beginPath(); c.moveTo(cx - r * 0.13, ey); c.lineTo(cx + r * 0.13, ey); c.stroke();
    c.strokeStyle = shade(SKIN, 0.7); c.lineWidth = 1.2; c.beginPath(); c.arc(cx - r * 0.5, my - r * 0.1, r * 0.1, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(cx + r * 0.5, my - r * 0.1, r * 0.1, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
  } else if (kind === 'sib') {
    c.fillStyle = CO.blue; c.beginPath(); c.moveTo(cx - r * 1.03, cy - r * 0.35); c.quadraticCurveTo(cx - r * 1.1, cy - r * 1.35, cx, cy - r * 1.35); c.quadraticCurveTo(cx + r * 1.1, cy - r * 1.35, cx + r * 1.03, cy - r * 0.35); c.closePath(); c.fill();
    c.fillStyle = CO.white; rr(c, cx - r * 1.08, cy - r * 0.62, r * 2.16, r * 0.34, r * 0.1); c.fill(); ell(c, cx, cy - r * 1.42, r * 0.22, r * 0.22); c.fill();
    c.fillStyle = CO.primary; ell(c, cx - r * 0.5, cy - r * 0.62, r * 0.28, r * 0.12); c.fill();
  } else if (kind === 'kid') {
    c.fillStyle = CO.primary; c.beginPath(); c.moveTo(cx - r * 1.02, cy - r * 0.38); c.quadraticCurveTo(cx - r * 0.9, cy - r * 1.4, cx + r * 0.55, cy - r * 1.55); c.quadraticCurveTo(cx + r * 0.75, cy - r * 0.9, cx + r * 1.02, cy - r * 0.38); c.closePath(); c.fill();
    c.fillStyle = CO.white; rr(c, cx - r * 1.1, cy - r * 0.62, r * 2.2, r * 0.32, r * 0.14); c.fill(); ell(c, cx + r * 0.58, cy - r * 1.58, r * 0.2, r * 0.2); c.fill();
    c.fillStyle = mix(CO.primary, CO.mid, 0.5); ell(c, cx - r * 0.55, cy - r * 0.28, r * 0.2, r * 0.1); c.fill();
  }
  // glass is drawn on the left hand: redraw it here so it sits in front of the sleeve (after the head, it stays beside the face)
  if (z.glass > 0.02) { reach(cx - r * 1.2, sy + r * 0.2, lh[0], lh[1], l, -1, _e); const k = r * 0.019; glass(c, _e.hx, _e.hy + r * 0.2, k); steam(c, _e.hx, _e.hy + r * 0.2, k, T, P.ph); c.fillStyle = SKIN; c.strokeStyle = CO.mid; c.lineWidth = 1; c.beginPath(); c.arc(_e.hx + r * 0.12, _e.hy + r * 0.1, r * 0.22, 0, TAU); c.fill(); c.stroke(); }
  return z.glass > 0.5 ? [lh[0], lh[1]] : null;
}
function tablet(c, x, y, r, T) {
  c.save(); c.translate(x, y); c.rotate(-0.04);
  c.fillStyle = 'rgba(8,0,18,0.3)'; rr(c, -r * 1.25 + 4, -r * 0.8 + 5, r * 2.5, r * 1.6, r * 0.18); c.fill();
  c.fillStyle = shade(CO.primary, 0.4); rr(c, -r * 1.25, -r * 0.8, r * 2.5, r * 1.6, r * 0.18); c.fill();
  const g = c.createLinearGradient(0, -r * 0.7, 0, r * 0.7); g.addColorStop(0, CO.blue); g.addColorStop(1, CO.primary); c.fillStyle = g; rr(c, -r * 1.14, -r * 0.7, r * 2.28, r * 1.4, r * 0.1); c.fill();
  c.fillStyle = CO.white; heart(c, 0, -r * 0.05, r * (0.34 + 0.03 * Math.sin(TAU * T / 1.25)));
  c.restore();
}

/* ------------------------------------------------------------------ scene */
export default defineScene({
  name: 'familycall', loop: LOOP, calmT: CALM_T, safe: true,
  build(L, dbg) {
    const S = L.S;
    const st = ST = dbg._s = { back: backRaster(L, paintBack), tiles: [], dot: dotSprite(16), win: null, fl: null, sp: null, hearts: null, bulbs: null };
    for (let k = 0; k < 3; k++) { const cv = mk(Math.ceil(TW * S), Math.ceil(TH * S)), c = g2(cv); c.setTransform(S, 0, 0, S, 0, 0); paintTileBg(c, k); st.tiles.push(cv); }
    const rn = mulberry32(7);
    const mkF = (n, x0, x1, kmax, a, b) => { const o = []; for (let i = 0; i < n; i++) o.push({ x: x0 + rn() * (x1 - x0), y: rn(), k: 1 + Math.floor(rn() * kmax), s: a + rn() * (b - a), al: 0.4 + rn() * 0.5, am: 5 + rn() * 12, m: 3 + Math.floor(rn() * 4), ph: rn() * TAU }); return o; };
    st.win = mkF(22, 296, 474, 2, 1.8, 3.2); st.fl = mkF(46, 250, 1680, 2, 2.4, 5); st.snowT = [mkF(24, 0, TW, 2, 2, 4), mkF(18, 0, TW, 2, 2, 4), mkF(16, 0, TW, 1, 2.4, 4.4)];
    st.bulbs = []; const tx = 345, tb = 900;
    for (let i = 0; i < 3; i++) { const top = tb - 250 + i * 70, hw = 38 + i * 26; for (let j = 0; j < 4; j++) { const u = (j + 0.5) / 4, y = top + 24 + 64 * u; st.bulbs.push([tx + (rn() * 2 - 1) * hw * (y - top) / 96 * 0.8, y, [CO.hlYellow, CO.blue, ORG, CO.white][(i + j) % 4], (i * 4 + j) % 4]); } }
    for (let i = 0; i < 24; i++) st.bulbs.push([PX0 + (PX1 - PX0) * (i + 0.5) / 24, 128 + 16 * Math.sin(Math.PI * (((i + 0.5) % 6) / 6)) + 6, [CO.hlYellow, CO.blue, CO.white, CO.mid][i % 4], i % 4]);
    st.sp = [];
  },
  free() { const s = ST; ST = null; if (s) { freeCanvas(s.back); s.tiles.forEach(freeCanvas); freeCanvas(s.dot); } },
  compute(T, L, dbg) { dbg.sec = T < 3 ? 0 : Math.floor(Math.min(T - 3, 35)); },
  draw(ctx, L, dbg) {
    const s = dbg._s, T = dbg.T, calm = false;
    void calm;
    L.ident(ctx); ctx.drawImage(s.back, 0, 0);
    L.world(ctx); ctx.translate(960, 540); ctx.scale(ZOOM, ZOOM); ctx.translate(-960, -540);
    const tAl = APPEAR.map((a, k) => sstep(a, a + 1.1, T) * (1 - sstep(36.5 + k * 0.5, 38 + k * 0.5, T)));
    const conn = sstep(2.4, 3.4, T) * (1 - sstep(37.5, 38.8, T));
    const glassG = sstep(23.5, 25.5, T) * (1 - sstep(35.5, 37, T));
    const clink = Math.max(bumpAt(T, 30), bumpAt(T, 33));
    const dotsN = (Math.floor(T * 1.5) % 3) + 1;

    // ---- room animation: window snow, tree and garland lights
    ctx.save(); ctx.beginPath(); ctx.rect(290, 170, 190, 300); ctx.clip(); ctx.fillStyle = '#fff';
    for (const f of s.win) { const y = ((f.y + f.k * T / 40) % 1), yy = 170 + y * 300, x = f.x + f.am * Math.sin(TAU * f.m * T / 40 + f.ph); ctx.globalAlpha = f.al; ctx.drawImage(s.dot, x - f.s, yy - f.s, f.s * 2, f.s * 2); }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of s.bulbs) { const per = [4, 5, 8, 10][b[3]]; putGlow(ctx, b[2], b[0], b[1], 13 + 5 * Math.sin(TAU * T / per + b[0]), 0.55 + 0.35 * Math.sin(TAU * T / per + b[0])); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // ---- signal rings and dotted arcs
    const ph = { x: 0, y: 0 };
    const gp = tAl.map((a, k) => a); void gp;
    const o = this._o || (this._o = { x: EMP.x, y: EMP.y, s: EMP.s, flip: 1, bob: 0, lean: 0, drop: 0, alpha: 1, wk: 0, ph: 0, mouth: 0, brow: 0, eyes: 0, lookx: 0, blush: 0.5, lx: 0, ly: 0, rx: 0, ry: 0, slot: 0 });
    const waveE = sstep(4, 5, T) * (1 - sstep(23, 24, T)), laughG = sstep(17, 18, T) * (1 - sstep(22.5, 23.5, T));
    const ws = Math.sin(TAU * T / 0.8);
    o.bob = -3 * laughG * Math.abs(Math.sin(TAU * T / 0.8)) - 1.2 * Math.sin(TAU * T / 2.5);
    o.rx = 62; o.ry = -118 + 2 * Math.sin(TAU * T / 2.5);
    o.lx = lerp(lerp(-23, -66 + 8 * ws, waveE), -50, glassG); o.ly = lerp(lerp(-12, -134 - 6 * Math.abs(ws), waveE), -112 - 14 * clink, glassG);
    o.mouth = laughG > 0.3 || T > 30 && T < 36 ? 3 : (Math.floor(T * 2.5) % 5 === 0 && T > 3 ? 1 : 0);
    o.eyes = ((T + 2.5) % 5 > 4.82 || laughG > 0.3) ? 1 : 0; o.lookx = T < 3 ? 0.3 : 0;
    figure(ctx, STAFF, o);
    const hx = o.rwx, hy = o.rwy, pcx = hx + 6, pcy = hy - 40;
    // rings from the phone toward the globe
    const wg = sstep(1, 2, T) * (1 - sstep(37.5, 39, T));
    if (wg > 0.01) {
      ctx.lineCap = 'round';
      // v3.3.5: three evenly phased arcs (period 2.5 s divides 40), small radius so they stay between phone and globe and never stack or cross the text
      for (let i = 0; i < 3; i++) { const u = ((T / 2.5) + i / 3) % 1, rad = 34 + 78 * u; ctx.strokeStyle = CO.white; ctx.globalAlpha = 0.7 * wg * Math.sin(Math.PI * u) * (1 - u * 0.4); ctx.lineWidth = 4 - 1.5 * u; ctx.beginPath(); ctx.arc(pcx + 36, pcy - 12, rad, -0.5, 0.5); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    phone(ctx, pcx, pcy, -0.1, T, dbg.sec, conn, dotsN, tAl);
    // dotted arcs: phone -> globe, globe -> windows, with travelling packets
    const bak = [GL.x + 30, GL.y - 14];
    const paths = [[[pcx + 54, pcy - 24], bak, [(pcx + bak[0]) / 2 + 20, pcy - 90], conn, 0]];
    const pins = [[GL.x + 18, GL.y + 6], [GL.x - 36, GL.y - 40], [GL.x + 44, GL.y - 4]];
    for (let k = 0; k < 3; k++) paths.push([pins[k], [TX, TY[k] + TH / 2], [(pins[k][0] + TX) / 2, TY[k] + TH / 2 + (k === 1 ? 0 : (k === 0 ? 40 : -40)) + (k === 1 ? -70 : 0)], tAl[k], k + 1]);
    ctx.save();
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i], a = p[3]; if (a < 0.01) continue;
      ctx.strokeStyle = i === 0 ? CO.white : [CO.hlYellow, ORG, CO.blue][i - 1]; ctx.globalAlpha = 0.85 * a; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([1, 14]); ctx.lineDashOffset = -T * 60;
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.quadraticCurveTo(p[2][0], p[2][1], p[1][0], p[1][1]); ctx.stroke(); ctx.setLineDash([]);
      const u = ((T / 4) + i * 0.23) % 1, v = 1 - u; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      putGlow(ctx, CO.white, v * v * p[0][0] + 2 * u * v * p[2][0] + u * u * p[1][0], v * v * p[0][1] + 2 * u * v * p[2][1] + u * u * p[1][1], 14, 0.9 * a); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore(); ctx.globalAlpha = 1;
    // globe pins
    for (let i = 0; i < 4; i++) {
      const pp = i === 0 ? bak : pins[i - 1], a = i === 0 ? conn : tAl[i - 1]; if (a < 0.01) continue;
      const u = ((T / 2.5) + i * 0.25) % 1; ctx.strokeStyle = CO.white; ctx.globalAlpha = 0.6 * a * (1 - u); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(pp[0], pp[1], 5 + 16 * u, 0, TAU); ctx.stroke();
      ctx.globalAlpha = a; ctx.fillStyle = i === 0 ? YEL : CO.white; ctx.beginPath(); ctx.arc(pp[0], pp[1], 5, 0, TAU); ctx.fill(); ctx.strokeStyle = CO.primary; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // wordmark text above the globe and the call timer under it
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = CO.white; ctx.font = font(30, 700); ctx.shadowColor = 'rgba(30,10,60,0.7)'; ctx.shadowBlur = 8; ctx.fillText('Azercell', GL.x, GL.y - GL.r - 36); ctx.shadowBlur = 0;
    const cal = sstep(2.4, 3.4, T) * (1 - sstep(37.5, 38.8, T));
    ctx.globalAlpha = 0.25 + 0.75 * cal; ctx.fillStyle = 'rgba(8,0,24,0.5)'; rr(ctx, GL.x - 80, GL.y + GL.r + 22, 160, 54, 27); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = CO.white; ctx.font = font(34, 700); ctx.fillText(cal > 0.5 ? clock(dbg.sec) : '00:00', GL.x + 8, GL.y + GL.r + 50);
    ctx.fillStyle = conn > 0.5 ? CO.hlGreen : YEL; ctx.beginPath(); ctx.arc(GL.x - 52, GL.y + GL.r + 49, 7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;

    // ---- call windows
    const zs = [{ w: [4.5, 23], gl: 0 }, { w: [9, 23], gl: 0.3 }, { w: [13.5, 23], gl: 0.6 }];
    const tp = [
      { kind: 'nana', cx: 265, cy: 120, r: 48, base: TH, coat: CO.primary, ph: 0, slot: 1 },
      { kind: 'sib', cx: 265, cy: 130, r: 44, base: TH, coat: shade(CO.primary, 0.62), ph: 0.3, slot: 2 },
      { kind: 'kid', cx: 265, cy: 108, r: 42, base: TH, coat: CO.blue, ph: 0.6, slot: 3 },
    ];
    const glassTips = [];
    for (let k = 0; k < 3; k++) {
      const a = tAl[k]; if (a < 0.005) continue;
      const z = { T, wave: sstep(zs[k].w[0], zs[k].w[0] + 1, T) * (1 - sstep(zs[k].w[1], zs[k].w[1] + 1, T)), glass: glassG, clink, laugh: sstep(17 + k * 0.4, 18 + k * 0.4, T) * (1 - sstep(22.5, 23.5, T)), talk: sstep(14 + k, 15 + k, T) * (1 - sstep(17, 18, T)) * 0.7 + sstep(24, 25, T) * (1 - sstep(28, 29, T)) * 0.5, blink: ((T + k * 1.3 + 2.5) % 5) > 4.85 };
      ctx.save(); ctx.translate(TX, TY[k] + TH * (1 - a) * 0.15); ctx.globalAlpha = a;
      rr(ctx, 0, 0, TW, TH, 28); ctx.clip();
      ctx.drawImage(s.tiles[k], 0, 0, TW, TH);
      tileLive(ctx, k, T, s, a);
      const tip = person(ctx, tp[k], z);
      if (tip) glassTips.push([TX + tip[0], TY[k] + tip[1] - 60]);
      // hearts and bubbles on the window edge
      ctx.restore();
      ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = CO.white; ctx.lineWidth = 4; rr(ctx, TX, TY[k] + TH * (1 - a) * 0.15, TW, TH, 28); ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    // hearts flying from the windows to the room
    const hg = sstep(15, 17, T) * (1 - sstep(37, 39, T));
    if (hg > 0.01) {
      for (let i = 0; i < 18; i++) {
        const per = [8, 10, 5][i % 3], u = ((T + i * 1.7) / per) % 1, k = i % 3;
        const x = lerp(TX - 20, 830, u) + 16 * Math.sin(TAU * (u * 2 + i * 0.13)), y = lerp(TY[k] + TH / 2, 430, u) - 40 * Math.sin(Math.PI * u);
        ctx.globalAlpha = hg * Math.sin(Math.PI * u) * 0.85; ctx.fillStyle = [CO.hlOrange, CO.white, CO.blue][i % 3]; heart(ctx, x, y, 10 + (i % 4) * 3);
      }
      ctx.globalAlpha = 1;
    }
    // employee's tea glass: drawn on top of the figure at its left hand
    if (glassG > 0.02) { glass(ctx, o.lwx, o.lwy + 8, 1.7); steam(ctx, o.lwx, o.lwy + 8, 1.7, T, 0.1); ctx.fillStyle = SKIN; ctx.strokeStyle = CO.mid; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(o.lwx + 8, o.lwy - 6, 14, 0, TAU); ctx.fill(); ctx.stroke(); }
    // sparkles at the clinks
    if (clink > 0.02) {
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = CO.white;
      const tips = glassTips.concat([[o.lwx, o.lwy - 82]]); for (const t of tips) { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.4, d = 14 + 34 * (1 - clink); ctx.globalAlpha = clink * 0.9; star4(ctx, t[0] + Math.cos(a) * d, t[1] + Math.sin(a) * d, 7 * clink + 2); } putGlow(ctx, YEL, t[0], t[1], 40, clink * 0.8); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // tiny snowflakes floating over everything
    ctx.fillStyle = CO.white;
    for (const f of s.fl) { const yy = L.yt + ((f.y + f.k * T / 40) % 1) * (L.yb - L.yt), x = f.x + f.am * Math.sin(TAU * f.m * T / 40 + f.ph); ctx.globalAlpha = f.al * 0.55; ctx.drawImage(s.dot, x - f.s, yy - f.s, f.s * 2, f.s * 2); }
    ctx.globalAlpha = 1;
    // greeting
    const ga = sstep(30, 31.2, T) * (1 - sstep(37, 38.5, T));
    if (ga > 0.01) {
      const sc = 0.9 + 0.1 * sstep(30, 31.5, T); ctx.save(); ctx.translate(960, 54); ctx.scale(sc, sc); ctx.globalAlpha = ga; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font(60, 800); ctx.shadowColor = 'rgba(30,10,60,0.8)'; ctx.shadowBlur = 14; ctx.fillStyle = CO.white; ctx.fillText('Yeni iliniz mübarək!', 0, 0); ctx.shadowBlur = 0;
      ctx.fillStyle = YEL; heart(ctx, -352, 2, 14); heart(ctx, 352, 2, 14); ctx.restore();
    }
    void ph;
  },
});

/** animated parts of a call window, tile-local coordinates, clip already applied */
function tileLive(c, k, T, s, a) {
  c.fillStyle = '#fff';
  const sn = s.snowT[k];
  if (k === 0) {
    for (const f of sn) { const y = (f.y + f.k * T / 40) % 1, x = f.x + f.am * Math.sin(TAU * f.m * T / 40 + f.ph); c.globalAlpha = f.al; c.drawImage(s.dot, x - f.s, y * TH - f.s, f.s * 2, f.s * 2); }
    c.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {                                              // chimney smoke
      const u = ((T / 5) + i / 5) % 1; c.globalAlpha = 0.3 * Math.sin(Math.PI * u); c.fillStyle = CO.silver; c.beginPath(); c.arc(370 + 12 * Math.sin(TAU * u * 1.5) + u * 24, 150 - u * 70, 5 + 9 * u, 0, TAU); c.fill();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
    const fl = 0.7 + 0.2 * Math.sin(TAU * T / 1.25) + 0.1 * Math.sin(TAU * T / 0.8);                                   // tandir ember glow (<= 1.25 Hz)
    putGlow(c, ORG, 78, 244, 46, 0.6 * fl); putGlow(c, YEL, 78, 250, 22, 0.55 * fl); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    steam(c, 472, 222, 1.2, T, 0.2);
  } else if (k === 1) {
    c.globalCompositeOperation = 'lighter';
    const B = [[95, 70, 1.2, CO.blue], [440, 62, 4.6, YEL], [330, 112, 7.4, CO.white], [200, 40, 9.1, CO.mid]];
    for (const b of B) {
      const u = ((T - b[2]) % 10 + 10) % 10 / 2.6; if (u >= 1) continue;
      const R = 70 * (1 - (1 - u) * (1 - u)), al = Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.05));
      putGlow(c, b[3], b[0], b[1], 30 + 20 * u, 0.35 * al);
      for (let i = 0; i < 14; i++) { const an = i * TAU / 14; c.globalAlpha = al * 0.9; putGlow(c, b[3], b[0] + Math.cos(an) * R, b[1] + Math.sin(an) * R + 14 * u * u, 9, 0.9); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (const f of sn.slice(0, 8)) { const y = (f.y + f.k * T / 40) % 1, x = f.x + f.am * Math.sin(TAU * f.m * T / 40 + f.ph); c.globalAlpha = f.al * 0.7; c.drawImage(s.dot, x - f.s, y * TH - f.s, f.s * 2, f.s * 2); }
    c.globalAlpha = 1;
  } else {
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) { const x = 20 + i * 38, y = 14 + 10 * Math.sin(Math.PI * ((i % 5) / 5)) + 6, per = [4, 5, 8, 10][i % 4]; putGlow(c, [YEL, CO.blue, ORG, CO.white][i % 4], x, y, 12, 0.5 + 0.35 * Math.sin(TAU * T / per + i)); }
    putGlow(c, CO.hlYellow, 70, 120, 34 + 4 * Math.sin(TAU * T / 5), 0.35);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
function phone(c, x, y, rot, T, sec, conn, dots, tAl) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = 'rgba(8,0,18,0.3)'; rr(c, -42, -78, 92, 168, 16); c.fill();
  c.fillStyle = shade(CO.primary, 0.4); rr(c, -46, -84, 92, 168, 16); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.stroke();
  const g = c.createLinearGradient(0, -78, 0, 78); g.addColorStop(0, CO.primary); g.addColorStop(1, CO.blue); c.fillStyle = g; rr(c, -40, -78, 80, 156, 11); c.fill();
  c.fillStyle = shade(CO.primary, 0.4); rr(c, -14, -78, 28, 7, 3); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = CO.white; c.font = font(19, 800); c.fillText('Azercell', 0, -50);
  c.fillStyle = YEL; rr(c, -9, -36, 18, 13, 3); c.fill(); c.strokeStyle = shade(YEL, 0.6); c.lineWidth = 1; c.beginPath(); c.moveTo(-9, -29.5); c.lineTo(9, -29.5); c.moveTo(0, -36); c.lineTo(0, -23); c.stroke();
  c.fillStyle = CO.white;
  if (conn > 0.5) { c.font = font(25, 700); c.fillText(clock(sec), 0, -2); } else { c.font = font(17, 700); c.fillText('Zəng' + '.'.repeat(dots), 0, -2); }
  for (let i = 0; i < 3; i++) { c.globalAlpha = 0.35 + 0.65 * tAl[i]; c.fillStyle = [CO.hlYellow, CO.white, CO.mid][i]; c.beginPath(); c.arc(-23 + i * 23, 30, 10, 0, TAU); c.fill(); }
  c.globalAlpha = 1; c.fillStyle = ORG; c.beginPath(); c.arc(0, 60, 11, 0, TAU); c.fill(); c.fillStyle = CO.white; rr(c, -7, 58, 14, 4, 2); c.fill();
  c.restore();
}

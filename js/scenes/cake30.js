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

const T = 40, CALM_T = 20, WW = 1600, WH = 900, TABLE = 575;
const fr = (x) => x - Math.floor(x);
const sm = (a, b, x) => smooth((x - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const hs = (i) => fr(Math.sin(i * 127.1 + 311.7) * 43758.5453);
const FONT = THEME.font.family;
const COLS = 6, ROWS = 3, CW = 640 / COLS, CH = 160 / ROWS, CX0 = 480, CY0 = 650, THICK = 46;
// cut order: right columns first, front row first
const ORDER = [[5, 2], [5, 1], [5, 0], [4, 2], [4, 1], [4, 0], [3, 2], [3, 1], [3, 0], [2, 2]];
const WHO = [3, 1, 5, 0, 6, 2, 4, 0, 3, 5];
const EV0 = 5, EV_DT = 3, EV_D = 2.2;
const PX = [215, 392, 596, 800, 1004, 1208, 1385];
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
    art = mkc(1280, 640); const x = art.getContext('2d'); x.scale(2, 2);
    const g = x.createLinearGradient(0, 0, 640, 320); g.addColorStop(0, '#9A4AA4'); g.addColorStop(0.5, '#86408F'); g.addColorStop(1, '#6B2F80');
    x.fillStyle = g; x.fillRect(0, 0, 640, 320);
    x.globalAlpha = 0.07; x.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) x.fillRect(hs(i) * 600, hs(i + 90) * 300, 40 + hs(i + 5) * 80, 2);
    x.globalAlpha = 1;
    // ribbon, blue at the top to teal at the bottom
    const rg = x.createLinearGradient(0, 0, 0, 320); rg.addColorStop(0, '#0E9CE6'); rg.addColorStop(0.55, '#1BA2C0'); rg.addColorStop(1, '#17AB88');
    x.strokeStyle = rg; x.lineWidth = 50; x.lineCap = 'butt'; x.beginPath(); x.moveTo(190, -4); x.bezierCurveTo(95, 70, 80, 200, 210, 324); x.stroke();
    // white script 30
    x.strokeStyle = '#FFFFFF'; x.lineCap = 'round'; x.lineJoin = 'round'; x.shadowColor = 'rgba(40,10,60,.35)'; x.shadowBlur = 5; x.shadowOffsetY = 2;
    x.lineWidth = 17; x.beginPath(); x.moveTo(262, 105); x.bezierCurveTo(300, 70, 372, 88, 352, 138); x.bezierCurveTo(338, 168, 300, 150, 282, 158);
    x.bezierCurveTo(332, 150, 392, 186, 350, 232); x.bezierCurveTo(318, 262, 268, 246, 262, 226); x.stroke();
    x.lineWidth = 21; x.beginPath(); x.ellipse(456, 176, 62, 88, -0.3, 0, TAU); x.stroke();
    x.lineWidth = 12; x.beginPath(); x.moveTo(438, 200); x.bezierCurveTo(470, 214, 492, 190, 480, 168); x.stroke();
    x.shadowColor = 'transparent'; x.beginPath(); x.fillStyle = '#fff'; x.arc(484, 150, 8, 0, TAU); x.fill();
    // twisted rope border
    for (let pass = 0; pass < 2; pass++) {
      x.strokeStyle = pass ? '#7A3A92' : '#4C1D68'; x.lineWidth = pass ? 12 : 17;
      for (let i = 0; i < 46; i++) { const px = 8 + i * 13.7; for (const py of [10, 310]) { x.beginPath(); x.moveTo(px - 5, py - 9); x.lineTo(px + 5, py + 9); x.stroke(); } }
      for (let i = 0; i < 24; i++) { const py = 8 + i * 13.4; for (const px of [10, 630]) { x.beginPath(); x.moveTo(px - 9, py - 5); x.lineTo(px + 9, py + 5); x.stroke(); } }
    }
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
    // white board
    ctx.fillStyle = '#E4DDEE'; ctx.fillRect(CX0 - 44, CY0 - 36 + THICK + 4, 728, 22); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(CX0 - 44, CY0 - 36, 728, THICK + 30 + 160 - 4 - 0 + 0 - 0 - 0);
    ctx.fillStyle = 'rgba(92,36,131,.10)'; ctx.fillRect(CX0 - 44, CY0 + 160 + THICK + 8, 728, 12);
    // remaining cells
    ctx.save(); ctx.beginPath();
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (!removed(c, r, t)) ctx.rect(CX0 + c * CW, CY0 + r * CH, CW + 0.6, CH + 0.6);
    ctx.clip(); ctx.drawImage(art, CX0, CY0, 640, 160); ctx.restore();
    // front faces
    for (let c = 0; c < COLS; c++) {
      let r = ROWS - 1; while (r >= 0 && removed(c, r, t)) r--;
      if (r < 0) continue;
      const y = CY0 + (r + 1) * CH, x0 = CX0 + c * CW;
      if (r === ROWS - 1) { ctx.fillStyle = '#5A2477'; ctx.fillRect(x0, y, CW + 0.6, THICK); ctx.fillStyle = '#7A3A92'; ctx.fillRect(x0, y, CW + 0.6, 9); ctx.fillStyle = '#3F1658'; ctx.fillRect(x0, y + THICK - 7, CW + 0.6, 7); }
      else { ctx.fillStyle = '#EBD6A6'; ctx.fillRect(x0, y, CW + 0.6, THICK); ctx.fillStyle = '#C79AD2'; ctx.fillRect(x0, y + 17, CW + 0.6, 5); ctx.fillStyle = '#7A3A92'; ctx.fillRect(x0, y, CW + 0.6, 6); }
    }
    // exposed cut edges at the left of removed cells (sponge side), only a thin line
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let k = 0; k < ORDER.length; k++) { const c = ORDER[k][0], r = ORDER[k][1]; if (!removed(c, r, t) || c === 0 || removed(c - 1, r, t)) continue; ctx.fillRect(CX0 + c * CW - 2, CY0 + r * CH, 2, CH); }
    // sparkle (candle-less): slow twinkles on the 30 and the rope, 0.4 Hz each
    if (t > 2.6 && t < 36) for (let i = 0; i < 6; i++) {
      const a = Math.pow(Math.max(0, Math.sin(TAU * (t / 2.5 + hs(i) * 3))), 3) * sm(2.6, 3.6, t) * (1 - sm(33, 36, t));
      if (a < 0.02) continue;
      const sx = CX0 + 200 + hs(i + 3) * 340, sy = CY0 + 20 + hs(i + 9) * 110, r = 11 * a + 3;
      if (removed(Math.min(COLS - 1, Math.floor((sx - CX0) / CW)), Math.min(ROWS - 1, Math.floor((sy - CY0) / CH)), t)) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(sx, sy - r * 2); ctx.lineTo(sx + r * 0.4, sy - r * 0.4); ctx.lineTo(sx + r * 2, sy); ctx.lineTo(sx + r * 0.4, sy + r * 0.4); ctx.lineTo(sx, sy + r * 2); ctx.lineTo(sx - r * 0.4, sy + r * 0.4); ctx.lineTo(sx - r * 2, sy); ctx.lineTo(sx - r * 0.4, sy - r * 0.4); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  function plates(ctx, t) {
    for (let p = 0; p < 7; p++) {
      const x = PX[p], y = 592;
      ctx.fillStyle = 'rgba(40,10,60,.18)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 6, 66, 17, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(x, y, 64, 16, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#E8E1F0'; ctx.beginPath(); ctx.ellipse(x, y, 42, 9, 0, 0, TAU); ctx.fill();
      const s = serve[p]; let k = -1; for (let i = 0; i < s.length; i++) if (t >= s[i]) k = i;
      if (k < 0) continue;
      const end = k + 1 < s.length ? s[k + 1] : 38.4, f = Math.min(1, Math.max(0, (t - s[k] - 0.7) / (end - s[k] - 1.2)));
      slab(ctx, x, y - 5, 0.55 * (1 - 0.7 * f), 1 - sm(38.6, 39.6, t));
    }
  }
  function eventDraw(ctx, t) {
    for (let k = 0; k < ORDER.length; k++) {
      const t0 = EV0 + k * EV_DT, u = (t - t0) / EV_D;
      if (u < 0 || u > 1) continue;
      const c = ORDER[k][0], r = ORDER[k][1], cx = CX0 + (c + 0.5) * CW, cy = CY0 + (r + 0.5) * CH + 6, px = PX[WHO[k]], py = 575;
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
      if (carry || (u >= 0.8 && u < 0.88)) slab(ctx, x, y - 9, lerp(1, 0.55, sm(0.3, 0.8, u)), 1);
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
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 74px ${FONT}`;
      ctx.shadowColor = 'rgba(30,5,60,.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; ctx.fillText('Azercell 30 il', 800, 112); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      // table: extends over the whole canvas width and down to the bottom edge
      const tx0 = -OX / S - 50, tx1 = (W - OX) / S + 50, ty1 = (H - OY) / S + 50;
      const tg = ctx.createLinearGradient(0, TABLE, 0, TABLE + 340); tg.addColorStop(0, '#F6F1FA'); tg.addColorStop(1, '#DCD2E8');
      ctx.fillStyle = tg; ctx.fillRect(tx0, TABLE, tx1 - tx0, ty1 - TABLE); ctx.fillStyle = '#CBBEDC'; ctx.fillRect(tx0, TABLE, tx1 - tx0, 6);
      for (let p = 0; p < 7; p++) { const e = env(p, t), bp = fr(t * BN[p] / T + PHASE[p]); drawPerson(ctx, PEOPLE[p], PX[p], 612, 0.98, t, e > 0.02 ? bp : 0); }
      plates(ctx, t); drawCake(ctx, t);
      eventDraw(ctx, t); fx(ctx, t);
      ctx.restore();
    },
    dispose() { art = null; bgc = null; },
  };
}

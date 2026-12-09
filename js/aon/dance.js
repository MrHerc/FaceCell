// "Camera always on" side stage vignette: Santa and the cut-out clip man dance a yalli together in a snowy courtyard.
// Contract: export default {id,title,aspect,async load(env),start(env),draw(g,t,dt,rect,env),stop()}. No network, no audio.
// Design space: 600 x 1000 units (portrait panel, aspect 0.6). ONE uniform scale s = min(rect.w/600, rect.h/1000); the scene is
// centred, the backdrop fills any extra width/height (so 1.0 aspect shows more courtyard, never stretched figures).
// Backdrop is baked once per rect size (device pixels, blitted 1:1). Per frame: beat glows, snow, shadows, Santa (vector skeleton), man (sprite).
// Everything is a pure function of t (no state except caches), so frames are repeatable and pause/resume is free.
// The man is the pre-cut sprite sheet assets/plaza/clip/clipcut.webp at its own 21 fps; Santa's 12-beat cycle equals ONE loop of the clip
// (124 / 21 s), so they stay in phase for ever.
import { THEME } from '../theme.js';

const C = THEME.color;
const PURPLE = C.primary, MID = C.mid, BLUE = C.blue, SILVER = C.silver, WHITE = C.white;
const PURPLE_D = '#4A1C6B', PURPLE_DD = '#2B1244', PURPLE_L = '#7B3FA8', NIGHT = '#150B33', WARM = '#FFC46B', WARM_D = '#E8923A';
const TAU = Math.PI * 2;
const DW = 600, DH = 1000;
const ASSET = new URL('../../assets/plaza/clip/', import.meta.url).href;
const CLIP_FALLBACK = { fps: 21, n: 124, fw: 301, fh: 300, cols: 12, manH: 296, feetCx: 150 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeIn = (x) => x * x * x;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const lerp = (a, b, k) => a + (b - a) * k;
const R = Math.round;
// small deterministic PRNG (backdrop and snow are the same every run)
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };

/* ----------------------------------------------------------------------------- choreography (12 beats = one clip loop) */
const BEATS = 12;
// hand targets relative to the shoulder: x outward, y down (units of design px)
const POSE = {
  side: [76, -12, 0.45], up: [30, -84, 1], open: [46, 26, 0], clap: [3, 30, 0],
};
// [beat, pose, easing of the segment that ENDS at this key]
const KEYS = [
  [0, 'side', ease], [1, 'up', ease], [4, 'up', ease], [5, 'side', ease], [7.5, 'side', ease],
  [8, 'open', ease], [8.5, 'clap', easeIn], [9, 'open', easeOut], [9.5, 'clap', easeIn], [10, 'open', easeOut],
  [10.5, 'clap', easeIn], [11, 'open', easeOut], [11.5, 'clap', easeIn], [12, 'side', easeOut],
];
const CLAPS = [8.5, 9.5, 10.5, 11.5];
function poseAt(b) {
  b = ((b % BEATS) + BEATS) % BEATS;
  let i = 1; while (i < KEYS.length - 1 && KEYS[i][0] < b) i++;
  const a = KEYS[i - 1], c = KEYS[i], k = c[2]((b - a[0]) / (c[0] - a[0])), p = POSE[a[1]], q = POSE[c[1]];
  return [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
}

/* ----------------------------------------------------------------------------- Santa (vector skeleton, local space: feet at 0,0, up is -y) */
const L1 = 52, L2 = 48;
function solveArm(hx, hy) {            // two-bone IK in the arm frame (x outward, y down). returns elbow and hand
  const D = clamp(Math.hypot(hx, hy), 14, L1 + L2 - 0.6), th = Math.atan2(hy, hx);
  const al = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
  const e1 = [L1 * Math.cos(th + al), L1 * Math.sin(th + al)], e2 = [L1 * Math.cos(th - al), L1 * Math.sin(th - al)];
  const e = (e1[0] + 0.6 * e1[1] >= e2[0] + 0.6 * e2[1]) ? e1 : e2;
  return { e, h: [D * Math.cos(th), D * Math.sin(th)] };
}
function limb(g, pts, w, fill, edge) {
  g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.strokeStyle = edge; g.lineWidth = w + 3.4; g.stroke(); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
}
function santa(g, t, hands) {
  const b = t / BEAT, pb = Math.sin(Math.PI * b);
  const dip = 5 * (0.5 + 0.5 * Math.cos(TAU * b));                 // knees bend on every beat
  const sway = 7 * pb;                                             // side step, period 2 beats
  const shim = Math.sin(TAU * 2 * b);                              // shoulder shimmy, 2 per beat
  const lean = 0.045 * pb + 0.03 * shim;
  const liftR = 11 * Math.pow(Math.max(0, pb), 1.5), liftL = 11 * Math.pow(Math.max(0, -pb), 1.5);
  const hipY = -92 + dip;
  g.save(); g.translate(sway, 0);
  // legs: pants capsules + boots, feet drift against the sway so the planted foot stays put
  const fx = [-17 - sway * 0.45, 17 - sway * 0.45], fl = [liftL, liftR];
  for (let i = 0; i < 2; i++) {
    const hx = (i ? 13 : -13), x = fx[i] + (i ? 4 : -4), y = -fl[i] - 12, kx = (hx + x) / 2 + (i ? 3 : -3) * (1 + fl[i] / 6);
    limb(g, [[hx, hipY], [kx, (hipY + y) / 2], [x, y]], 26, PURPLE_D, SILVER);
    g.fillStyle = PURPLE_DD; g.strokeStyle = SILVER; g.lineWidth = 2.2; g.beginPath(); g.roundRect(x - 13 + (i ? 3 : -3), y + 2 - fl[i] * 0.2, 28, 17, 7); g.fill(); g.stroke();
    g.fillStyle = WHITE; g.beginPath(); g.roundRect(x - 12 + (i ? 3 : -3), y - 3 - fl[i] * 0.2, 26, 7, 3.5); g.fill();
  }
  // torso (leans, shimmy tilts the shoulder line)
  g.save(); g.translate(0, dip * 0.8); g.translate(0, -92); g.rotate(lean); g.translate(0, 92);
  g.scale(1.14, 1);
  const body = new Path2D('M-34 -196 Q-52 -150 -48 -112 Q-47 -90 -38 -86 L38 -86 Q47 -90 48 -112 Q52 -150 34 -196 Q0 -208 -34 -196Z');
  const cg = g.createLinearGradient(-50, 0, 50, 0); cg.addColorStop(0, PURPLE_L); cg.addColorStop(0.35, PURPLE); cg.addColorStop(1, PURPLE_D);
  g.fillStyle = cg; g.fill(body); g.strokeStyle = SILVER; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(body);
  g.scale(1 / 1.14, 1);
  g.fillStyle = WHITE; g.beginPath(); g.roundRect(-5, -200, 10, 114, 5); g.fill();                                   // coat opening trim
  g.beginPath(); g.roundRect(-46 - Math.sin(Math.PI * b - 1) * 1.5, -97, 92, 13, 6.5); g.fill();                     // hem trim (sways late)
  g.fillStyle = PURPLE_DD; g.fillRect(-48, -128 + Math.sin(TAU * b) * 0.6, 96, 13);                                   // belt
  g.fillStyle = SILVER; g.beginPath(); g.roundRect(-10, -131 + Math.sin(TAU * b) * 0.6, 20, 19, 3); g.fill();         // buckle (bounces)
  g.fillStyle = PURPLE_DD; g.fillRect(-5, -126, 10, 9);
  g.fillStyle = MID; for (const yy of [-176, -158]) { g.beginPath(); g.arc(0, yy, 2.6, 0, TAU); g.fill(); }
  g.restore();
  // arms
  const sh = 34;
  for (let i = 0; i < 2; i++) {
    const d = i ? 1 : -1, sy = -194 + dip * 0.8 + d * 3 * shim * 0.8;
    const hd = hands[i], arm = solveArm(hd[0], hd[1]);
    const P = [[d * sh, sy], [d * (sh + arm.e[0]), sy + arm.e[1]], [d * (sh + arm.h[0]), sy + arm.h[1]]];
    limb(g, [P[0], P[1], P[2]], 22, PURPLE, SILVER);
    const cx = lerp(P[1][0], P[2][0], 0.7), cy = lerp(P[1][1], P[2][1], 0.7);
    g.lineCap = 'butt'; g.strokeStyle = WHITE; g.lineWidth = 24; g.beginPath(); g.moveTo(cx, cy); g.lineTo(lerp(P[1][0], P[2][0], 0.88), lerp(P[1][1], P[2][1], 0.88)); g.stroke();
    // mitten with a thumb: the thumb swings with the wrist rotation
    const wr = hd[3];
    g.fillStyle = WHITE; g.strokeStyle = MID; g.lineWidth = 1.6; g.beginPath(); g.arc(P[2][0], P[2][1], 9.5, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(P[2][0] + Math.cos(wr) * 8.5, P[2][1] + Math.sin(wr) * 8.5, 5.2, 3.6, wr, 0, TAU); g.fill(); g.stroke();
  }
  // head (turned a little toward the partner on the right)
  const hb = dip * 0.8, hx = 3.5 + pb * 1.5, hy = -234 + hb, tilt = 0.07 * pb + 0.02 * shim;
  g.save(); g.translate(hx, hy); g.rotate(tilt); g.scale(1.12, 1.12);
  const lagB = Math.sin(Math.PI * b - 0.9) * 3.2 + Math.sin(TAU * 2 * b - 1.6) * 1.3;     // beard tip, late
  g.fillStyle = SILVER; g.strokeStyle = SILVER; g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fill();
  g.fillStyle = 'rgba(236,110,160,.30)'; g.beginPath(); g.arc(-11 + 3, 5, 5, 0, TAU); g.arc(14 + 3, 5, 5, 0, TAU); g.fill();
  const beard = new Path2D(`M-21 2 Q-24 28 ${-2 + lagB * 0.4} ${40 + 0} Q${6 + lagB} ${46} ${22 + lagB * 0.5} 28 Q26 12 21 2 Q10 14 3 11 Q-8 14 -21 2Z`);
  g.fillStyle = WHITE; g.fill(beard); g.strokeStyle = 'rgba(92,36,131,.45)'; g.lineWidth = 1.4; g.stroke(beard);
  g.fillStyle = WHITE; g.beginPath(); g.ellipse(-6 + 3, 9, 8, 4.4, 0.2, 0, TAU); g.ellipse(12 + 3, 9, 8, 4.4, -0.2, 0, TAU); g.fill();   // moustache
  g.fillStyle = '#E58AA8'; g.beginPath(); g.arc(3 + 3, 4, 3.6, 0, TAU); g.fill();                                                        // nose
  g.fillStyle = PURPLE; const blink = (t % 3.4) > 3.28 ? 0.2 : 1;
  g.beginPath(); g.ellipse(-8 + 4, -6, 2.4, 2.6 * blink, 0, 0, TAU); g.ellipse(10 + 4, -6, 2.4, 2.6 * blink, 0, 0, TAU); g.fill();
  g.strokeStyle = WHITE; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-14 + 4, -12); g.lineTo(-3 + 4, -13); g.moveTo(7 + 4, -13); g.lineTo(18 + 4, -12); g.stroke();
  g.strokeStyle = PURPLE_DD; g.lineWidth = 1.8; g.beginPath(); g.arc(3 + 3, 17, 4.6, 0.25, Math.PI - 0.25); g.stroke();                       // smile
  // hat: cone with a late-swinging tail and pompom, white band
  const pa = 0.5 * Math.sin(Math.PI * b - 1.1) + 0.16 * Math.sin(TAU * 2 * b - 2), tx = 24 + Math.sin(pa) * 30, ty = -50 + Math.cos(pa) * 8;
  const hat = new Path2D(`M-24 -14 Q-22 -42 4 -48 Q20 -50 ${tx - 12} ${ty - 6} Q${tx + 4} ${ty + 6} ${tx + 6} ${ty + 12} Q${tx + 20} -18 26 -14Z`);
  g.fillStyle = PURPLE; g.fill(hat); g.strokeStyle = SILVER; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(hat);
  g.fillStyle = WHITE; g.strokeStyle = SILVER; g.lineWidth = 1.4; g.beginPath(); g.roundRect(-27, -22, 54, 13, 6.5); g.fill(); g.stroke();
  g.beginPath(); g.arc(tx + 6, ty + 14, 7.5, 0, TAU); g.fill(); g.stroke();
  g.restore();
  g.restore();
}

/* ----------------------------------------------------------------------------- module state */
const BPM_T = BEATS;                  // placeholder so the constant below reads clearly
let BEAT = CLIP_FALLBACK.n / CLIP_FALLBACK.fps / BPM_T;         // seconds per beat, set from the clip meta in load()
let meta = CLIP_FALLBACK, sheet = null, loaded = false, bg = null, bgKey = '', glow = null, flake = null, snowSeed = null, spark = null;

function bakeGlow() {
  const c = mk(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(0.18, 'rgba(255,190,100,.55)'); r.addColorStop(0.5, 'rgba(255,150,60,.16)'); r.addColorStop(1, 'rgba(255,140,50,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c;
}
function bakeFlake() {
  const c = mk(16, 16), g = c.getContext('2d'), r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 16, 16); return c;
}

// lantern positions (design coords, x relative to the centre) on two garlands; shared by the bake and the beat glow
function garlands(LW) {
  const out = [], cx = LW / 2, span = Math.max(LW, DW) + 40;
  for (const [y0, sag, n, ph] of [[150, 60, 9, 0], [250, 46, 8, 0.5]]) {
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + ph * 0) / n, x = -20 + u * span - (span - LW) / 2 + 20, k = (u - 0.5) * 2, r = ph ? 11 : 13, y = y0 + sag * (1 - k * k) + (ph ? 10 : 0) - 3 + r * 1.9;
      out.push({ x, y, ph: i * 0.37 + (ph ? 0.5 : 0), r });
    }
  }
  void cx; return out;
}
function lanternBody(g, x, y, r) {
  g.strokeStyle = PURPLE_DD; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y - r * 1.9); g.lineTo(x, y - r); g.stroke();
  g.fillStyle = PURPLE_DD; g.beginPath(); g.roundRect(x - r * 0.55, y - r * 1.15, r * 1.1, r * 0.35, 2); g.fill();
  const lg = g.createRadialGradient(x, y, 0, x, y, r * 1.1); lg.addColorStop(0, '#FFF1C9'); lg.addColorStop(0.6, WARM); lg.addColorStop(1, WARM_D);
  g.fillStyle = lg; g.beginPath(); g.ellipse(x, y, r * 0.82, r, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(92,36,131,.35)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, r * 0.3, r, 0, 0, TAU); g.stroke();
  g.fillStyle = PURPLE_DD; g.beginPath(); g.roundRect(x - r * 0.45, y + r * 0.88, r * 0.9, r * 0.3, 2); g.fill();
}
function pine(g, x, base, h, w, snow) {
  g.fillStyle = '#12302F'; g.fillRect(x - w * 0.05, base - h * 0.1, w * 0.1, h * 0.1);
  for (let i = 0; i < 4; i++) {
    const y1 = base - h * 0.08 - i * h * 0.23, ww = w * (1 - i * 0.2), yt = y1 - h * 0.34;
    g.fillStyle = i % 2 ? '#17403B' : '#1B4A43'; g.beginPath(); g.moveTo(x - ww / 2, y1); g.lineTo(x, yt); g.lineTo(x + ww / 2, y1); g.quadraticCurveTo(x, y1 + h * 0.04, x - ww / 2, y1); g.fill();
    if (snow) { g.fillStyle = 'rgba(240,244,255,.9)'; g.beginPath(); g.moveTo(x - ww * 0.3, y1 - h * 0.1); g.lineTo(x, yt); g.lineTo(x + ww * 0.3, y1 - h * 0.1); g.quadraticCurveTo(x, y1 - h * 0.04, x - ww * 0.3, y1 - h * 0.1); g.fill(); }
  }
}
function gift(g, x, y, w, h, col, rib) {                     // x,y = bottom centre
  g.fillStyle = 'rgba(21,11,51,.35)'; g.beginPath(); g.ellipse(x, y + 2, w * 0.62, h * 0.12, 0, 0, TAU); g.fill();
  g.fillStyle = col; g.beginPath(); g.roundRect(x - w / 2, y - h, w, h, 4); g.fill();
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x - w / 2, y - h, w, h * 0.16);
  g.fillStyle = 'rgba(21,11,51,.18)'; g.fillRect(x + w * 0.2, y - h, w * 0.3, h);
  g.fillStyle = rib; g.fillRect(x - w * 0.09, y - h, w * 0.18, h);
  g.fillStyle = col; g.beginPath(); g.roundRect(x - w * 0.56, y - h - h * 0.16, w * 1.12, h * 0.17, 3); g.fill();
  g.fillStyle = rib; g.fillRect(x - w * 0.09, y - h - h * 0.16, w * 0.18, h * 0.17);
  g.beginPath(); g.ellipse(x - w * 0.16, y - h - h * 0.24, w * 0.15, h * 0.1, -0.5, 0, TAU); g.ellipse(x + w * 0.16, y - h - h * 0.24, w * 0.15, h * 0.1, 0.5, 0, TAU); g.fill();
  g.beginPath(); g.arc(x, y - h - h * 0.17, h * 0.06, 0, TAU); g.fill();
}

function layout(rect) {
  const s = Math.min(rect.w / DW, rect.h / DH), LW = rect.w / s, LH = rect.h / s;
  return { s, LW, LH, GY: LH - 200, cxS: LW / 2 - 118, cxM: LW / 2 + 122 };
}

function bake(rect) {
  const L = layout(rect), c = mk(rect.w, rect.h), g = c.getContext('2d'), { s, LW, LH, GY } = L, rnd = rng(7);
  g.scale(s, s);
  // sky: deep night to a warm violet horizon
  const sk = g.createLinearGradient(0, 0, 0, GY - 150); sk.addColorStop(0, '#0E0828'); sk.addColorStop(0.45, '#2A1160'); sk.addColorStop(0.85, '#5C2483'); sk.addColorStop(1, '#9A5FC0');
  g.fillStyle = sk; g.fillRect(0, 0, LW, LH);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`; const r = rnd() * 1.3 + 0.4; g.beginPath(); g.arc(rnd() * LW, rnd() * (GY - 330), r, 0, TAU); g.fill(); }
  // moon
  const mx = LW * 0.78, my = 92, mg = g.createRadialGradient(mx, my, 6, mx, my, 120); mg.addColorStop(0, 'rgba(235,225,255,.55)'); mg.addColorStop(1, 'rgba(235,225,255,0)');
  g.fillStyle = mg; g.fillRect(mx - 130, my - 130, 260, 260);
  g.fillStyle = '#F4EEFF'; g.beginPath(); g.arc(mx, my, 30, 0, TAU); g.fill();
  g.fillStyle = '#2A1160'; g.beginPath(); g.arc(mx + 14, my - 6, 27, 0, TAU); g.fill();
  // distant hills and a lit building (silhouette with warm windows)
  g.fillStyle = '#3B1B70'; g.beginPath(); g.moveTo(0, GY - 150); for (let x = 0; x <= LW + 20; x += 20) g.lineTo(x, GY - 150 - 22 * Math.sin(x * 0.012 + 1) - 12 * Math.sin(x * 0.031)); g.lineTo(LW, GY - 60); g.lineTo(0, GY - 60); g.fill();
  const bx = LW / 2 - 250, bw = 500, by = GY - 330, bh = 250;
  g.fillStyle = '#241049'; g.fillRect(bx, by, bw, bh); g.fillStyle = '#2E1560'; g.beginPath(); g.moveTo(bx - 14, by); g.lineTo(bx + bw / 2, by - 56); g.lineTo(bx + bw + 14, by); g.fill();
  g.fillStyle = 'rgba(240,244,255,.9)'; g.beginPath(); g.moveTo(bx - 14, by); g.lineTo(bx + bw / 2, by - 56); g.lineTo(bx + bw + 14, by); g.lineTo(bx + bw + 4, by + 2); g.quadraticCurveTo(bx + bw / 2, by - 40, bx - 4, by + 2); g.fill();
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const wx = bx + 30 + i * 78, wy = by + 40 + r * 84, lit = rnd() > 0.28;
    g.fillStyle = lit ? WARM : '#3A2370'; g.globalAlpha = lit ? 0.85 : 1; g.fillRect(wx, wy, 40, 54); g.globalAlpha = 1;
    g.fillStyle = 'rgba(21,11,51,.55)'; g.fillRect(wx + 19, wy, 2, 54); g.fillRect(wx, wy + 26, 40, 2);
    g.fillStyle = 'rgba(240,244,255,.85)'; g.fillRect(wx - 3, wy + 54, 46, 5);
  }
  // pines (left, right, back)
  const trees = [[-10, 330, 120], [LW + 10, 360, 130], [80, 250, 90], [LW - 70, 270, 95]];
  if (LW > 700) trees.push([LW * 0.18, 230, 84], [LW * 0.82, 240, 88]);
  for (const [x, h, w] of trees) pine(g, x, GY - 20, h, w, true);
  // snowy ground: gradient, soft shadows, drifts, a trodden path
  const gr = g.createLinearGradient(0, GY - 70, 0, LH); gr.addColorStop(0, '#CFC4EA'); gr.addColorStop(0.25, '#E9E4F7'); gr.addColorStop(1, '#F7F6FF');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, GY - 62); for (let x = 0; x <= LW + 20; x += 20) g.lineTo(x, GY - 66 + 7 * Math.sin(x * 0.02) + 4 * Math.sin(x * 0.05 + 2)); g.lineTo(LW, LH); g.lineTo(0, LH); g.fill();
  g.fillStyle = 'rgba(92,36,131,.10)'; g.beginPath(); g.ellipse(LW / 2, GY + 6, 250, 34, 0, 0, TAU); g.fill();       // stage of trodden snow
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(LW / 2, GY + 2, 220, 26, 0, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(140,120,190,.35)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = rnd() * LW, y = GY + 30 + rnd() * (LH - GY - 40); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 5, x + 30, y); g.stroke(); }
  // fence posts with snow caps
  for (let x = -10; x < LW + 30; x += 44) { g.fillStyle = '#3A2370'; g.fillRect(x, GY - 82, 7, 26); g.fillStyle = 'rgba(240,244,255,.95)'; g.beginPath(); g.roundRect(x - 2, GY - 86, 11, 6, 3); g.fill(); }
  g.fillStyle = '#3A2370'; g.fillRect(0, GY - 76, LW, 4);
  // garlands + lanterns (static bodies; the beat glow is drawn per frame)
  const lan = garlands(LW);
  for (const [y0, sag, n, off] of [[150, 60, 9, 0], [250, 46, 8, 10]]) {
    g.strokeStyle = PURPLE_DD; g.lineWidth = 2; g.beginPath(); const span = Math.max(LW, DW) + 40; g.moveTo(-10, y0 - 20 + off);
    for (let i = 0; i <= 40; i++) { const u = i / 40, k = (u - 0.5) * 2; g.lineTo(-20 + u * span - (span - LW) / 2 + 20, y0 + sag * (1 - k * k) + off - 3); } g.stroke();
  }
  for (const l of lan) lanternBody(g, l.x, l.y, l.r);
  // foreground gifts
  gift(g, LW / 2 - 232, LH - 70, 78, 62, BLUE, WHITE); gift(g, LW / 2 - 168, LH - 52, 52, 40, SILVER, PURPLE); gift(g, LW / 2 - 205, LH - 124, 40, 34, MID, WHITE);
  gift(g, LW / 2 + 226, LH - 62, 70, 56, PURPLE, SILVER); gift(g, LW / 2 + 168, LH - 44, 44, 34, WHITE, BLUE);
  // vignette so the figures read first
  const vg = g.createRadialGradient(LW / 2, GY - 150, 150, LW / 2, GY - 150, Math.max(LW, LH) * 0.75); vg.addColorStop(0, 'rgba(255,200,120,.10)'); vg.addColorStop(1, 'rgba(14,8,40,.35)');
  g.fillStyle = vg; g.fillRect(0, 0, LW, LH);
  return { c, L, lan };
}

/* ----------------------------------------------------------------------------- snow */
function makeSnow() {
  const r = rng(99), a = []; for (let i = 0; i < 56; i++) a.push({ x: r(), y: r(), v: 18 + r() * 40, s: 2.2 + r() * 4.5, ph: r() * TAU, w: 6 + r() * 14 });
  return a;
}

/* ----------------------------------------------------------------------------- module */
export default {
  id: 'dance',
  title: 'Yallı',
  aspect: 0.6,
  async load(env) {
    if (loaded) return;
    try { meta = await (await fetch(ASSET + 'clipcut.json')).json(); } catch (_) { meta = CLIP_FALLBACK; }
    BEAT = (meta.n / meta.fps) / BEATS;
    const im = new Image(); im.src = ASSET + 'clipcut.webp'; await im.decode(); sheet = im;
    glow = bakeGlow(); flake = bakeFlake(); snowSeed = makeSnow(); loaded = true;
    void env;
  },
  start() { bg = null; bgKey = ''; },
  stop() { bg = null; bgKey = ''; },
  draw(g, t, dt, rect, env) {
    void dt; void env;
    if (!loaded) return;
    const key = rect.w + 'x' + rect.h;
    if (!bg || bgKey !== key) { bg = bake(rect); bgKey = key; }
    const { s, LW, LH, GY, cxS, cxM } = bg.L;
    g.save(); g.beginPath(); g.rect(0, 0, rect.w, rect.h); g.clip();
    g.drawImage(bg.c, 0, 0);
    const b = t / BEAT, ph = ((b % 1) + 1) % 1, pulse = Math.exp(-ph * 3.2);
    g.scale(s, s);
    // beat glow on the lanterns
    g.globalCompositeOperation = 'lighter';
    for (const l of bg.lan) { const a = clamp(0.28 + 0.5 * pulse + 0.06 * Math.sin(t * 2 + l.ph * 6), 0, 1), rr = l.r * (3.4 + 1.8 * pulse); g.globalAlpha = a; g.drawImage(glow, l.x - rr, l.y - rr, rr * 2, rr * 2); }
    // warm pool on the snow under the dancers
    g.globalAlpha = 0.16 + 0.12 * pulse; g.drawImage(glow, LW / 2 - 300, GY - 70, 600, 150);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // ground shadows (pixel-snapped row)
    const gy = R(GY * s) / s, dipS = 0.5 + 0.5 * Math.cos(TAU * b);
    g.fillStyle = 'rgba(30,14,70,.30)'; g.beginPath(); g.ellipse(cxS + 4, gy + 2, 62 - dipS * 3, 11, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cxM, gy + 2, 70, 11, 0, 0, TAU); g.fill();
    // Santa
    const hands = [0, 1].map((i) => {
      const p = poseAt(b), d = i ? 1 : -1, orb = TAU * b + (i ? 0 : Math.PI) * 0 , bobY = Math.sin(TAU * b + (i ? Math.PI : 0)) * 6 * p[2];
      const wa = d * orb * 1.0, r = 6.5 * p[2];
      return [p[0] + Math.cos(wa) * r * 0.8, p[1] + Math.sin(wa) * r + bobY * 0.5, 0, wa];
    });
    g.save(); g.translate(cxS, gy); santa(g, t, hands); g.restore();
    // clap sparks at the meeting point
    for (const cb of CLAPS) {
      const k = (((b - cb) % BEATS) + BEATS) % BEATS;
      if (k < 0.5) {
        const a = 1 - k / 0.5, e = easeOut(k / 0.5);
        g.save(); g.translate(cxS + 7 * Math.sin(Math.PI * b), gy - 164); g.globalAlpha = a; g.strokeStyle = WHITE; g.lineWidth = 2.4; g.lineCap = 'round';
        for (let i = 0; i < 7; i++) { const an = -Math.PI * 0.95 + i * (Math.PI * 0.9 / 6) - 0.1; g.beginPath(); g.moveTo(Math.cos(an) * (14 + e * 6), Math.sin(an) * (14 + e * 6) - 6); g.lineTo(Math.cos(an) * (22 + e * 22), Math.sin(an) * (22 + e * 22) - 6); g.stroke(); }
        g.restore();
      }
    }
    // the man: his own loop at its native fps, cut out, mirrored so his lead arm points to Santa
    if (sheet) {
      const fi = ((Math.floor(Math.max(0, t) * meta.fps) % meta.n) + meta.n) % meta.n, k = 292 / meta.manH;
      const w = meta.fw * k, h = meta.fh * k, sx = (fi % meta.cols) * meta.fw, sy = Math.floor(fi / meta.cols) * meta.fh;
      g.save(); g.globalAlpha = easeOut(clamp(t / 0.5, 0, 1)); g.translate(cxM, gy); g.scale(-1, 1);
      g.drawImage(sheet, sx, sy, meta.fw, meta.fh, -meta.feetCx * k, -h, w, h); g.restore();
    }
    // snow in front (deterministic from t): far small, near larger
    for (const f of snowSeed) {
      const y = ((f.y * LH + t * f.v) % (LH + 20)), x = f.x * LW + Math.sin(t * 0.7 + f.ph) * f.w;
      g.globalAlpha = 0.35 + 0.5 * (f.s / 6.7); g.drawImage(flake, x - f.s, y - 10, f.s * 2, f.s * 2);
    }
    g.globalAlpha = 1;
    g.restore();
  },
};

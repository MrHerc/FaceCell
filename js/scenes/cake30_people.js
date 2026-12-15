// cake30 people: 7 seated employees, upper body seen from the front (self-contained, no imports).
// drawPerson(ctx, spec, x, y, s, t, eat): x,y = centre of the torso bottom edge, s = scale (1 = ~300 px tall),
// t = seconds, eat = 0..1 bite loop (0 fork on plate, 0.5 at mouth, 1 back). The viewer's left arm is the person's right arm and holds the fork.
// Hair: 0 bald, 1 short, 2 long, 3 bun, 4 side part. beard: 0 none, 1 stubble, 2 thick. outfit: jacket | shirt | suit | bw | blouse | sweater.
const TAU = Math.PI * 2;
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export const PEOPLE = [
  { id: 'p1', seed: 1, skin: '#E2B58C', hair: '#0F0C12', hs: 0, beard: 1, mus: 0, gl: 0, outfit: 'jacket', c1: '#9CCBEF', c2: '#F2F6FA', brow: 1.0 },
  { id: 'p2', seed: 2, skin: '#D9A57A', hair: '#0F0C12', hs: 0, beard: 2, mus: 0, gl: 0, outfit: 'shirt', c1: '#7A4B30', c2: '#5E3822', brow: 1.3, wide: 1.08 },
  { id: 'p3', seed: 3, skin: '#E6BC94', hair: '#14101A', hs: 4, beard: 0, mus: 0, gl: 1, outfit: 'sweater', c1: '#3E7D6B', c2: '#2E5F51', brow: 1.0 },
  { id: 'p4', seed: 4, skin: '#E8BE98', hair: '#0F0C12', hs: 1, beard: 0, mus: 0, gl: 0, outfit: 'shirt', c1: '#4A6FA5', c2: '#E8EEF7', brow: 1.2 },
  { id: 'p5', seed: 5, skin: '#DCAA80', hair: '#18141A', hs: 1, beard: 0, mus: 0, gl: 0, outfit: 'suit', c1: '#2B3447', c2: '#FFFFFF', tie: '#A8323E', brow: 1.1 },
  { id: 'p6', seed: 6, skin: '#E4B78F', hair: '#0F0C12', hs: 4, beard: 0, mus: 0, gl: 0, outfit: 'sweater', c1: '#E0A63A', c2: '#B9852A', brow: 1.1 },
  { id: 'p7', seed: 7, skin: '#DDAE84', hair: '#0F0C12', hs: 1, beard: 0, mus: 1, gl: 0, outfit: 'bw', c1: '#17141C', c2: '#F8F8F8', brow: 1.2 },
];

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function torso(c, p) {
  const w = 96 * (p.wide || 1), top = -140, o = p.outfit;
  const body = (fill) => {
    c.fillStyle = fill; c.beginPath();
    c.moveTo(-w - 8, 0); c.lineTo(-w - 4, top + 34); c.quadraticCurveTo(-w, top + 4, -52, top); c.lineTo(52, top);
    c.quadraticCurveTo(w, top + 4, w + 4, top + 34); c.lineTo(w + 8, 0); c.closePath(); c.fill();
  };
  c.lineJoin = 'round';
  body(p.c1); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.stroke();
  // neck skin + collar by outfit
  c.fillStyle = shade(p.skin, 0.92); c.beginPath(); c.rect(-20, top - 26, 40, 34); c.fill();
  c.fillStyle = p.skin; c.beginPath(); c.moveTo(-34, top); c.lineTo(34, top); c.lineTo(0, top + 46); c.closePath(); c.fill();
  if (o === 'jacket' || o === 'suit') {
    c.fillStyle = p.c2; c.beginPath(); c.moveTo(-30, top); c.lineTo(30, top); c.lineTo(0, top + 90); c.closePath(); c.fill();
    if (p.tie) { c.fillStyle = p.tie; c.beginPath(); c.moveTo(-7, top + 6); c.lineTo(7, top + 6); c.lineTo(10, top + 80); c.lineTo(0, top + 94); c.lineTo(-10, top + 80); c.closePath(); c.fill(); }
    c.fillStyle = shade(p.c1, 0.82);
    c.beginPath(); c.moveTo(-36, top); c.lineTo(-30, top); c.lineTo(0, top + 96); c.lineTo(-6, top + 120); c.lineTo(-48, top + 40); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(36, top); c.lineTo(30, top); c.lineTo(0, top + 96); c.lineTo(6, top + 120); c.lineTo(48, top + 40); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, top + 110); c.lineTo(0, 0); c.stroke();
  } else if (o === 'shirt') {
    c.strokeStyle = p.c2; c.lineWidth = 2; c.beginPath(); c.moveTo(0, top + 44); c.lineTo(0, 0); c.stroke();
    c.fillStyle = p.c2; c.beginPath(); c.moveTo(-34, top); c.lineTo(-8, top + 8); c.lineTo(0, top + 46); c.lineTo(-22, top + 30); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(34, top); c.lineTo(8, top + 8); c.lineTo(0, top + 46); c.lineTo(22, top + 30); c.closePath(); c.fill();
    c.fillStyle = shade(p.c1, 1.25); for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(0, top + 44 + i * 30, 3, 0, TAU); c.fill(); }
  } else if (o === 'bw') {
    // black jacket, white shirt, black bow tie, white lapel stripes
    c.fillStyle = p.c2; c.beginPath(); c.moveTo(-30, top); c.lineTo(30, top); c.lineTo(0, top + 100); c.closePath(); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.moveTo(0, top + 14); c.lineTo(-22, top + 4); c.lineTo(-22, top + 26); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, top + 14); c.lineTo(22, top + 4); c.lineTo(22, top + 26); c.closePath(); c.fill();
    c.fillStyle = '#EEE'; c.beginPath(); c.moveTo(-44, top + 6); c.lineTo(-30, top); c.lineTo(0, top + 100); c.lineTo(-8, top + 100); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(44, top + 6); c.lineTo(30, top); c.lineTo(0, top + 100); c.lineTo(8, top + 100); c.closePath(); c.fill();
    c.fillStyle = '#111'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, top + 40 + i * 24, 3, 0, TAU); c.fill(); }
  } else if (o === 'blouse') {
    c.fillStyle = p.c2; c.beginPath(); c.moveTo(-34, top); c.lineTo(34, top); c.quadraticCurveTo(0, top + 62, -34, top); c.fill();
    c.fillStyle = p.skin; c.beginPath(); c.moveTo(-26, top); c.lineTo(26, top); c.quadraticCurveTo(0, top + 44, -26, top); c.fill();
    c.strokeStyle = '#E9C46A'; c.lineWidth = 3; c.beginPath(); c.arc(0, top + 26, 24, 0.25, Math.PI - 0.25); c.stroke();
  } else { // sweater: round neck
    c.fillStyle = p.c2; c.beginPath(); c.ellipse(0, top + 4, 42, 20, 0, 0, Math.PI); c.fill();
    c.fillStyle = p.skin; c.beginPath(); c.ellipse(0, top + 2, 30, 15, 0, 0, Math.PI); c.fill();
  }
}

function ear(c, p, sx) {
  c.fillStyle = shade(p.skin, 0.95); c.beginPath(); c.ellipse(sx * 53, -212, 9, 15, 0, 0, TAU); c.fill();
  c.fillStyle = shade(p.skin, 0.75); c.beginPath(); c.ellipse(sx * 53, -212, 4, 8, 0, 0, TAU); c.fill();
}

function hairBack(c, p) {
  if (p.hs === 2) { c.fillStyle = p.hair; c.beginPath(); c.moveTo(-60, -230); c.quadraticCurveTo(-72, -150, -58, -112); c.lineTo(58, -112); c.quadraticCurveTo(72, -150, 60, -230); c.closePath(); c.fill(); }
  if (p.hs === 3) { c.fillStyle = p.hair; c.beginPath(); c.arc(0, -296, 20, 0, TAU); c.fill(); }
}

function hairFront(c, p) {
  if (p.hs === 0) return;
  c.fillStyle = p.hair; c.beginPath();
  if (p.hs === 1) { c.moveTo(-56, -214); c.quadraticCurveTo(-62, -290, 0, -292); c.quadraticCurveTo(62, -290, 56, -214); c.quadraticCurveTo(50, -248, 0, -252); c.quadraticCurveTo(-50, -248, -56, -214); }
  else if (p.hs === 4) { c.moveTo(-57, -210); c.quadraticCurveTo(-66, -296, 6, -296); c.quadraticCurveTo(64, -292, 57, -210); c.quadraticCurveTo(54, -246, 30, -258); c.quadraticCurveTo(-16, -240, -44, -236); c.quadraticCurveTo(-52, -230, -57, -210); }
  else { c.moveTo(-58, -212); c.quadraticCurveTo(-66, -292, 0, -292); c.quadraticCurveTo(66, -292, 58, -212); c.quadraticCurveTo(52, -250, 0, -256); c.quadraticCurveTo(-52, -250, -58, -212); }
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.ellipse(-14, -274, 20, 6, -0.2, 0, TAU); c.fill();
}

// open: 0 closed smile, 0..1 jaw opening, chew adds a small motion
function face(c, p, t, eat) {
  const bite = eat > 0.38 && eat < 0.56;
  const after = eat >= 0.56 ? sm(0.56, 0.7, eat) * (1 - sm(0.92, 1, eat)) : 0;
  const chew = after * Math.max(0, Math.sin((eat - 0.56) * 60)) * 0.5;
  const open = bite ? 0.9 : chew;
  const smile = Math.max(after, 0.35);
  const ph = ((t + p.seed * 1.37) % 3.6) / 3.6, blink = ph < 0.05 || (p.seed % 2 === 0 && ph > 0.5 && ph < 0.54);
  const eyeY = -222, ex = 24;
  // head
  c.fillStyle = p.skin; c.beginPath(); c.ellipse(0, -214, 54, 64, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(214,110,100,0.25)'; c.beginPath(); c.ellipse(-34, -196, 11, 7, 0, 0, TAU); c.ellipse(34, -196, 11, 7, 0, 0, TAU); c.fill();
  // nose
  c.strokeStyle = shade(p.skin, 0.7); c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-3, -214); c.quadraticCurveTo(-9, -198, -2, -196); c.quadraticCurveTo(4, -194, 7, -197); c.stroke();
  // beard (under mouth)
  if (p.beard === 2) {
    c.fillStyle = p.hair; c.beginPath(); c.moveTo(-54, -214); c.quadraticCurveTo(-58, -140, 0, -138); c.quadraticCurveTo(58, -140, 54, -214);
    c.quadraticCurveTo(46, -188, 28, -184); c.quadraticCurveTo(0, -192, -28, -184); c.quadraticCurveTo(-46, -188, -54, -214); c.fill();
  } else if (p.beard === 1) {
    c.fillStyle = '#F4F4F6'; c.strokeStyle = 'rgba(120,110,120,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-52, -206); c.quadraticCurveTo(-54, -150, 0, -150); c.quadraticCurveTo(54, -150, 52, -206);
    c.quadraticCurveTo(44, -186, 26, -184); c.quadraticCurveTo(0, -190, -26, -184); c.quadraticCurveTo(-44, -186, -52, -206); c.fill(); c.stroke();   // white beard (v3.3.10)
  }
  // mouth
  const my = -176, mw = 15 + 5 * smile;
  if (open > 0.05) {
    const h = 5 + 14 * open;
    c.fillStyle = '#5A1E26'; c.beginPath(); c.ellipse(0, my + h * 0.4, mw * 0.8, h * 0.7, 0, 0, TAU); c.fill();
    if (open > 0.5) { c.fillStyle = '#fff'; c.fillRect(-mw * 0.55, my - 2, mw * 1.1, 4); }
  } else {
    c.strokeStyle = p.beard === 2 ? '#3a1a1a' : '#8A3A3A'; c.lineWidth = 3; c.beginPath(); c.moveTo(-mw, my - 2 * smile); c.quadraticCurveTo(0, my + 9 * smile + 1, mw, my - 2 * smile); c.stroke();
  }
  // handlebar moustache
  if (p.mus) {
    // thick bushy strokes with round ends, tips curled upward
    c.fillStyle = p.hair; c.strokeStyle = p.hair; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const sx of [-1, 1]) {
      c.lineWidth = 16; c.beginPath(); c.moveTo(0, -187); c.bezierCurveTo(sx * 16, -192, sx * 32, -188, sx * 44, -190); c.stroke();
      c.lineWidth = 11; c.beginPath(); c.moveTo(sx * 40, -190); c.bezierCurveTo(sx * 56, -192, sx * 64, -200, sx * 62, -212);
      c.bezierCurveTo(sx * 60, -220, sx * 52, -220, sx * 52, -213); c.stroke();
      c.lineWidth = 9; c.beginPath(); c.moveTo(sx * 4, -180); c.bezierCurveTo(sx * 18, -183, sx * 30, -180, sx * 42, -184); c.stroke();
      c.beginPath(); c.arc(sx * 52, -213, 5.5, 0, TAU); c.fill();
    }
    c.beginPath(); c.ellipse(0, -186, 14, 9, 0, 0, TAU); c.fill();
  }
  // eyes
  for (const sx of [-1, 1]) {
    const cx = sx * ex;
    if (blink) { c.strokeStyle = '#2A1838'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 9, eyeY + 1); c.quadraticCurveTo(cx, eyeY + 5, cx + 9, eyeY + 1); c.stroke(); }
    else {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx, eyeY, 10, 8, 0, 0, TAU); c.fill();
      c.fillStyle = '#3A2418'; c.beginPath(); c.arc(cx + 1.5, eyeY + 0.5, 5.2, 0, TAU); c.fill();
      c.fillStyle = '#000'; c.beginPath(); c.arc(cx + 1.5, eyeY + 0.5, 2.6, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + 3.5, eyeY - 1.8, 1.6, 0, TAU); c.fill();
    }
    // brows
    c.strokeStyle = p.hs === 0 && !p.beard ? '#1b1519' : p.hair; c.lineWidth = 3.5 * p.brow + (p.fem ? -1 : 0); c.lineCap = 'round';
    const lift = bite ? 3 : 0;
    c.beginPath(); c.moveTo(cx - 12, eyeY - 14 - lift + sx * 1); c.quadraticCurveTo(cx, eyeY - 20 - lift, cx + 12, eyeY - 14 - lift - sx * 1); c.stroke();
  }
  if (p.gl) {
    c.strokeStyle = '#1D1B26'; c.lineWidth = 3.5; c.fillStyle = 'rgba(190,225,255,0.18)';
    for (const sx of [-1, 1]) { c.beginPath(); c.roundRect(sx * ex - 17, eyeY - 14, 34, 28, 9); c.fill(); c.stroke(); }
    c.beginPath(); c.moveTo(-7, eyeY - 2); c.quadraticCurveTo(0, eyeY - 7, 7, eyeY - 2); c.stroke();
    c.beginPath(); c.moveTo(-41, eyeY - 4); c.lineTo(-53, eyeY - 6); c.moveTo(41, eyeY - 4); c.lineTo(53, eyeY - 6); c.stroke();
  }
}

function arm(c, p, H, hold) {
  const S = [-82, -128], L1 = 98, L2 = 98;
  let dx = H[0] - S[0], dy = H[1] - S[1], d = Math.hypot(dx, dy);
  d = Math.min(d, L1 + L2 - 1); const k = Math.atan2(dy, dx);
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const ang = k + a; // bend outwards/downwards (left side of the screen)
  const E = [S[0] + Math.cos(ang) * L1, S[1] + Math.sin(ang) * L1];
  const E2 = [S[0] + Math.cos(k - a) * L1, S[1] + Math.sin(k - a) * L1];
  const el = E[1] - E[0] > E2[1] - E2[0] ? E : E2;
  const w = 36 * (p.wide || 1) ** 0.5, sleeve = p.outfit === 'bw' || p.outfit === 'jacket' || p.outfit === 'suit' ? shade(p.c1, 0.95) : p.c1;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = w + 4; c.beginPath(); c.moveTo(S[0], S[1]); c.lineTo(el[0], el[1]); c.lineTo(H[0], H[1]); c.stroke();
  c.strokeStyle = sleeve; c.lineWidth = w; c.beginPath(); c.moveTo(S[0], S[1]); c.lineTo(el[0], el[1]); c.lineTo(H[0], H[1]); c.stroke();
  // cuff + hand
  const fx = H[0] - el[0], fy = H[1] - el[1], fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
  c.strokeStyle = p.outfit === 'bw' || p.outfit === 'suit' || p.outfit === 'jacket' ? p.c2 : shade(p.c1, 1.2); c.lineWidth = w * 0.9;
  c.beginPath(); c.moveTo(H[0] - ux * 22, H[1] - uy * 22); c.lineTo(H[0] - ux * 14, H[1] - uy * 14); c.stroke();
  c.fillStyle = p.skin; c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.5;
  c.beginPath(); c.ellipse(H[0] + ux * 4, H[1] + uy * 4, 15, 14, 0, 0, TAU); c.fill(); c.stroke();
  if (hold) { // fork held upright from the fist
    const fa = -Math.PI / 2 + 0.25 * (H[0] < -40 ? 1 : 0) * (1 - hold.u) - 0.15 * hold.u;
    c.save(); c.translate(H[0], H[1] - 2); c.rotate(fa + Math.PI / 2);
    c.strokeStyle = '#D9DEE6'; c.fillStyle = '#D9DEE6'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(0, 8); c.lineTo(0, -34); c.stroke();
    c.lineWidth = 2.6; for (const fx2 of [-6, -2, 2, 6]) { c.beginPath(); c.moveTo(fx2, -30); c.lineTo(fx2, -50); c.stroke(); }
    c.lineWidth = 3; c.beginPath(); c.moveTo(-7, -32); c.lineTo(7, -32); c.stroke();
    c.restore();
    c.fillStyle = p.skin; c.beginPath(); c.ellipse(H[0] - 3, H[1] + 2, 10, 12, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(H[0] - 4, H[1] - 4); c.lineTo(H[0] + 5, H[1] - 4); c.moveTo(H[0] - 4, H[1] + 1); c.lineTo(H[0] + 5, H[1] + 1); c.stroke();
  }
}

export function drawPerson(ctx, spec, x, y, s, t, eat) {
  const p = spec, c = ctx;
  eat = ((eat % 1) + 1) % 1;
  const breathe = Math.sin(t * 1.9 + p.seed) * 1.5;
  const nod = Math.sin(eat * Math.PI) * 0.06 - (eat > 0.56 && eat < 0.9 ? Math.sin((eat - 0.56) * 60) * 0.012 : 0);
  c.save(); c.translate(x, y); c.scale(s, s);
  c.save(); c.translate(0, breathe * 0.4);
  // left arm (person's left, viewer's right): resting, only a sleeve and hand at the table edge
  c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 40; c.beginPath(); c.moveTo(82, -128); c.lineTo(104, -60); c.lineTo(76, -22); c.stroke();
  torso(c, p);
  c.strokeStyle = p.outfit === 'bw' || p.outfit === 'suit' || p.outfit === 'jacket' ? p.c1 : p.c1; c.lineWidth = 36; c.beginPath(); c.moveTo(82, -128); c.lineTo(104, -60); c.lineTo(76, -22); c.stroke();
  c.fillStyle = p.skin; c.beginPath(); c.ellipse(70, -14, 14, 12, 0, 0, TAU); c.fill();
  // head
  c.save(); c.translate(0, -140); c.rotate(nod); c.translate(0, 140);
  hairBack(c, p); ear(c, p, -1); ear(c, p, 1); face(c, p, t, eat); hairFront(c, p);
  c.restore();
  // fork arm: hand path plate -> mouth -> plate
  const u = Math.sin(Math.min(eat, 1) * Math.PI); // 0 at plate, 1 at mouth
  const ue = sm(0, 1, u);
  const H = [-100 + (-34 + 100) * ue, -34 + (-132 + 34) * ue - Math.sin(eat * Math.PI) * 6];
  arm(c, p, H, { u: ue });
  c.restore(); c.restore();
}

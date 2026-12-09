// Shared helpers for the extra_a..extra_d vignettes (not a vignette itself: no default export, never listed in the manifest).
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));            // 0..1 ramp between two times
export const ease = {
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },   // overshoot
  sm: (t) => t * t * (3 - 2 * t),
};
// 0 -> 1 -> 0 bump: rises over [a,b], holds to c, falls over [c,d]
export const bump = (t, a, b, c, d) => ease.sm(seg(t, a, b)) * (1 - ease.sm(seg(t, c, d)));
export function rnd(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// Palette: brand colours plus a few shades of the brand Purple for night depth (flat, no gradients).
export const C = {
  night: '#3B1658', deep: '#4A1C6B', primary: '#5C2483', mid: '#7C6EB0', soft: '#A99BCF', haze: '#C9C0E3',
  blue: '#00B0DB', blueDk: '#0A86A8', blueLt: '#8FDDF0', ice: '#D7F3FA', silver: '#EDEDED', white: '#FFFFFF',
  yellow: '#EBBD00', orange: '#EA5B0C', skin: '#F8D9C4', cheek: '#F2A58E', ink: '#2A0E40',
};

// Layout. Design space: width BW=480, "band" y 150..530 (BAND_H 380) always visible, centred on y=340.
// One uniform scale; backgrounds must extend to v.x0..v.x1 / v.y0..v.y1 (they grow on wide and tall stages).
export const BW = 480, BAND_H = 380, BAND_CY = 340;
export function mkView(rect) {
  const s = Math.min(rect.w / BW, rect.h / BAND_H);
  const extra = Math.max(0, rect.h - BAND_H * s);                      // spare height on tall stages: more sky than floor
  const ox = Math.round(rect.w / 2 - 240 * s), oy = Math.round(rect.h / 2 - BAND_CY * s + extra * 0.18);
  return { s, ox, oy, x0: -ox / s, x1: (rect.w - ox) / s, y0: -oy / s, y1: (rect.h - oy) / s, w: rect.w, h: rect.h };
}
export function enter(g, v) { g.translate(v.ox, v.oy); g.scale(v.s, v.s); }

// Static layer cache: the background is drawn once into an offscreen canvas and blitted 1:1 each frame.
export function makeLayer() {
  let cv = null, key = '';
  return (g, rect, dpr, paint) => {
    const k = rect.w + 'x' + rect.h + '@' + dpr;
    if (!cv || key !== k) {
      key = k; const W = Math.round(rect.w * dpr), H = Math.round(rect.h * dpr);
      cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      const q = cv.getContext('2d'); q.setTransform(dpr, 0, 0, dpr, 0, 0);
      const v = mkView(rect); q.save(); enter(q, v); paint(q, v); q.restore();
    }
    g.drawImage(cv, 0, 0, rect.w, rect.h);
  };
}

// Parallax snow: 3 depth layers, stateless (function of t), wraps over the visible area.
const FLAKES = (() => { const r = rnd(7), a = []; for (let i = 0; i < 70; i++) a.push({ x: r(), y: r(), d: i % 3, p: r() * TAU }); return a; })();
export function snow(g, v, t, calm) {
  const W = v.x1 - v.x0, H = v.y1 - v.y0;
  g.fillStyle = C.white;
  for (const f of FLAKES) {
    const sp = [14, 24, 38][f.d], r = [1.1, 1.7, 2.5][f.d], dr = [3, 6, 10][f.d], tt = calm ? 3 : t;
    const x = v.x0 + (((f.x * W + Math.sin(tt * 0.5 + f.p) * dr + tt * dr * 0.4) % W) + W) % W;
    const y = v.y0 + (((f.y * H + tt * sp) % H) + H) % H;
    g.globalAlpha = [0.45, 0.65, 0.9][f.d];
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}

// Snow drifts below the band so tall stages do not end in an empty floor. Static: call inside the cached layer.
export function drifts(q, v, top, base, shade) {
  if (v.y1 < top) return;
  const r = rnd(5);
  for (let i = 0; i < 14; i++) {
    const x = v.x0 + r() * (v.x1 - v.x0), y = top + 10 + r() * Math.max(1, v.y1 - top), w = 40 + r() * 70, h = 5 + r() * 9;
    q.fillStyle = shade; q.beginPath(); q.ellipse(x, y + 3, w, h, 0, 0, TAU); q.fill();
    q.fillStyle = C.white; q.beginPath(); q.ellipse(x, y, w, h, 0, 0, TAU); q.fill();
  }
  q.fillStyle = base;
}

export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
export function disc(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
export function poly(g, pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
export function star(g, x, y, R, r, n, rot, col) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}
export function limb(g, x0, y0, x1, y1, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

// Elf, feet at (x, y), ~82 units tall. o: {s, dir, walk (rad), aL, aR (arm angle, 0 = hanging, PI = up, + = forward), sq (squash), look,
//   tunic, trim, hat, pom, belt, tilt, mouth ('smile'|'o'|'big')}
export function elf(g, x, y, o) {
  const s = o.s || 1, dir = o.dir || 1, sq = o.sq || 1, wk = o.walk || 0, tunic = o.tunic || C.blue, trim = o.trim || C.white, hat = o.hat || C.primary;
  g.save(); g.translate(x, y); g.scale(dir * s, s); g.scale(1 / Math.sqrt(sq), sq); if (o.tilt) g.rotate(o.tilt);
  const sw = Math.sin(wk) * 7, bob = Math.abs(Math.sin(wk)) * 1.6 * (o.walk ? 1 : 0);
  g.translate(0, -bob);
  limb(g, -5, -16, -5 + sw * 0.8, -1, 6.5, C.ink); limb(g, 5, -16, 5 - sw * 0.8, -1, 6.5, C.ink);               // legs
  rr(g, -16 + sw * 0.8 - 6, -4, 12, 5, 2.5); g.fillStyle = C.yellow; g.fill();                                  // boots
  rr(g, 4 - sw * 0.8 - 6, -4, 12, 5, 2.5); g.fill();
  const aBack = (o.aL === undefined ? 0.15 + Math.sin(wk + Math.PI) * 0.5 : o.aL), aFront = (o.aR === undefined ? 0.15 + Math.sin(wk) * 0.5 : o.aR);
  const arm = (a, side, col) => { limb(g, side * 10, -37, side * 10 + Math.sin(a) * 16, -37 + Math.cos(a) * 16, 6.5, col); disc(g, side * 10 + Math.sin(a) * 19, -37 + Math.cos(a) * 19, 4, C.skin); };
  arm(aBack, -1, tunic);                                                                                         // back arm first
  rr(g, -12, -43, 24, 28, 9); g.fillStyle = tunic; g.fill();                                                    // tunic
  rr(g, -12, -23, 24, 4, 1); g.fillStyle = o.belt || C.yellow; g.fill();
  rr(g, -12, -17, 24, 3, 1.5); g.fillStyle = trim; g.fill();
  arm(aFront, 1, tunic);
  const hx = (o.look || 0) * 2;
  poly(g, [-9, -52, -16, -57, -9, -47], C.skin); poly(g, [9, -52, 16, -57, 9, -47], C.skin);                    // ears
  disc(g, hx * 0.5, -52, 10.5, C.skin);                                                                          // head
  disc(g, hx + 4.5, -50, 2, C.cheek); disc(g, hx - 5.5, -50, 2, C.cheek);
  disc(g, hx + 3.2, -53.5, 1.4, C.ink); disc(g, hx - 3.2, -53.5, 1.4, C.ink);
  g.strokeStyle = C.ink; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath();
  if (o.mouth === 'o') g.arc(hx, -47.5, 1.7, 0, TAU); else g.arc(hx, -48.5, o.mouth === 'big' ? 3.2 : 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  poly(g, [-11, -57, 11, -57, 4 + Math.sin(wk * 0.5 + 1) * 1.5, -86], hat);                                      // hat
  g.fillStyle = trim; g.fillRect(-11.5, -60, 23, 4.5);
  disc(g, 4 + Math.sin(wk * 0.5 + 1) * 1.5 + 1, -87, 3.8, o.pom || C.white);
  g.restore();
}

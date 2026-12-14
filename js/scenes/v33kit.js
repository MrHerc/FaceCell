// v3.3 S3 kit: shared pieces of the hidden scenes infosec, dominoElves, dominoSnow, penguinChase.
// Contents: layout (world 1440 x 1080 visible, centred on x = 960, scaled by S), the scene shell (loop clock, ?rt= start offset,
// seek hook, calm, title raster), glow sprites, two-bone arms, and the vector figures (staff, Santa, Snow Maiden, elf, guard).
// Palette: brand tokens only (THEME). Highlights (yellow, orange, green) are small accents. No names or text on characters.
import { THEME } from '../theme.js';
import { clampDt, isCalm, smooth } from '../motion.js';
import { mk, g2, freeCanvas, safeBox } from './util.js';
import { shade, mix } from './brand.js';

export const CO = THEME.color;
export const FONT = THEME.font.family;
export const TAU = Math.PI * 2;
export const YEL = CO.hlYellow, ORG = CO.hlOrange, GRN = CO.hlGreen;
export const DARK = shade(CO.primary, 0.42);        // deep purple for outlines and night areas
export { mk, g2, freeCanvas, isCalm, shade, mix };
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => smooth(a, b, x);
/** 1 -> 0 -> 1 envelope: up/down ramp helper, a..b rise, c..d fall */
export const bump = (T, a, b, c, d) => sstep(a, b, T) * (1 - sstep(c, d, T));

/* ------------------------------------------------------------------ layout */
/** World is 1920 x 1080; the part that is always visible is 1440 wide, centred on wc. Wider canvases show more world sideways,
 *  taller ones more above and below (scenes paint their back layer far past the world rectangle). */
export function layoutOf(W, H, wc = 960, span = 1440, box = null) {
  const bw = box ? box.w : W, bh = box ? box.h : H;       // v3.3.1: optional box (safeBox) that keeps the world clear of the brand card
  const S = Math.min(bh / 1080, bw / span);
  const ox = Math.round(bw / 2 - wc * S), oy = Math.round((bh - 1080 * S) * 0.55 + (bh < H ? H * 0.07 : 0));   // box above the card: drop the world a little so the title stays clear
  const L = {
    W, H, S, ox, oy, wc, xl: -ox / S, xr: (W - ox) / S, yt: -oy / S, yb: (H - oy) / S,
    snap: (v) => Math.round(v * S) / S,
    world: (ctx) => ctx.setTransform(S, 0, 0, S, ox, oy),
    ident: (ctx) => ctx.setTransform(1, 0, 0, 1, 0, 0),
  };
  return L;
}
/** Full-frame raster painted in world coordinates (blit it with an identity transform, 1:1). */
export function backRaster(L, paint) {
  const cv = mk(L.W, L.H), c = g2(cv);
  c.setTransform(L.S, 0, 0, L.S, L.ox, L.oy); paint(c, L); return cv;
}

/* ------------------------------------------------------------------ title raster */
export function bakeTitle(text, W, H) {
  let fs = Math.round(Math.min(H * 0.055, W * 0.058));
  const m = mk(8, 8).getContext('2d');
  const font = (px) => `${THEME.font.bold} ${px}px ${FONT}`;
  m.font = font(fs); const mw = m.measureText(text).width; if (mw > W * 0.9) fs = Math.max(8, Math.floor(fs * W * 0.9 / mw));
  m.font = font(fs); const tw = Math.ceil(m.measureText(text).width), pad = Math.ceil(fs * 0.5);
  const cv = mk(tw + pad * 2, Math.ceil(fs * 1.5) + pad * 2), c = g2(cv);
  c.font = font(fs); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.shadowColor = 'rgba(30,10,60,0.65)'; c.shadowBlur = fs * 0.3; c.shadowOffsetY = fs * 0.05; c.fillStyle = CO.white;
  c.fillText(text, cv.width / 2, pad + fs * 1.05);
  return { cv, fs, tw, x: Math.round(W / 2 - cv.width / 2), y: Math.round(H * 0.035 - pad), text };
}

/* ------------------------------------------------------------------ scene shell */
/** defineScene({ name, loop, calmT, title, build(L, dbg), free(), compute(T, L, dbg), draw(ctx, L, dbg), debug })
 *  Every periodic term of the scene must divide `loop`, so T = 0 and T = loop give the same picture.
 *  Returns the factory the scene manager expects: (shared) => { init, resize, update, draw, dispose, seek, debug }. */
export function defineScene(def) {
  return function create(shared) {
    const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    const loop = def.loop;
    let L = null, built = false, st = 0, tt = null, gen = 0, wantW = 0, wantH = 0;
    const dbg = Object.assign({ name: def.name, T: 0, loop, title: null, rasters: 0 }, def.debug || {});
    const key = '__' + def.name;
    const T_of = () => (isCalm() ? def.calmT : st % loop);
    function rebuild(w, h) {
      free(); wantW = w; wantH = h; L = layoutOf(w, h, 960, 1440, def.safe ? safeBox(w, h, 1440, 1080) : null);
      def.build(L, dbg);
      if (def.title) { tt = bakeTitle(def.title, w, h); dbg.title = { text: tt.text, fs: tt.fs, w: tt.tw, x: tt.x, y: tt.y }; }
      built = true;
      if (def.title && typeof document !== 'undefined' && document.fonts && document.fonts.load) {
        const my = ++gen;      // re-bake once the brand font is ready, so the title is measured with the final font
        document.fonts.load(`${THEME.font.bold} 40px ${FONT}`, def.title).then(() => { if (my === gen && built) { freeCanvas(tt && tt.cv); tt = bakeTitle(def.title, wantW, wantH); dbg.title = { text: tt.text, fs: tt.fs, w: tt.tw, x: tt.x, y: tt.y }; } }, () => {});
      }
    }
    function free() { gen++; if (built && def.free) def.free(); if (tt) freeCanvas(tt.cv); tt = null; built = false; }
    return {
      name: def.name, warm: 0, debug: dbg, duration: undefined,
      init(ctx, w, h) {
        st = parseFloat(qs.get('rt') || '0') || 0;       // test hook: start offset in seconds
        rebuild(w, h); dbg.T = T_of(); def.compute(dbg.T, L, dbg);
        globalThis[key] = dbg;
      },
      resize(w, h) { rebuild(w, h); def.compute(T_of(), L, dbg); },
      update(dtRaw) {
        const dt = clampDt(dtRaw * 1000); st += dt; if (st >= loop) st %= loop;
        dbg.T = T_of(); def.compute(dbg.T, L, dbg);
      },
      /** test hook: jump the scene clock to `sec` of the loop */
      seek(sec) { st = ((sec % loop) + loop) % loop; dbg.T = T_of(); def.compute(dbg.T, L, dbg); },
      draw(ctx) {
        if (!built) return;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        faceHook.q.length = 0;
        def.draw(ctx, L, dbg);
        faceFlush(ctx);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        if (tt) ctx.drawImage(tt.cv, tt.x, tt.y);
        ctx.restore();
      },
      dispose() { free(); if (globalThis[key] === dbg) globalThis[key] = null; },
    };
  };
}

/* ------------------------------------------------------------------ glow sprites */
const glows = new Map();
export function glow(c) {
  let g = glows.get(c); if (g) return g;
  const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  g = mk(96, 96); const x = g2(g), gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(0.3, `rgba(${r},${gg},${b},0.42)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 96, 96); glows.set(c, g); return g;
}
export function putGlow(ctx, c, x, y, r, a) { if (a <= 0.003) return; ctx.globalAlpha = a; ctx.drawImage(glow(c), x - r, y - r, 2 * r, 2 * r); }

/* ------------------------------------------------------------------ arms: two-bone reach */
const ARM = 30;                       // upper arm and forearm length (before P.arm)
/** Elbow and hand for a target (tx, ty) from shoulder (sx, sy); the elbow bends outward (side +1 right, -1 left). */
export function reach(sx, sy, tx, ty, l, side, out) {
  let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy);
  const mx = 2 * l - 0.6; if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; } else if (d < 6) { d = 6; if (dx * dx + dy * dy < 1) dy = 6; }
  const a = Math.acos(Math.max(-1, Math.min(1, d / (2 * l)))), b0 = Math.atan2(dx, dy);
  let f1 = b0 + side * a;
  if (Math.sin(b0 - side * a) * side > Math.sin(f1) * side) f1 = b0 - side * a;      // of the two elbow solutions take the one further away from the body
  out.ex = sx + l * Math.sin(f1); out.ey = sy + l * Math.cos(f1); out.hx = sx + dx; out.hy = sy + dy;
  return out;
}
/** local point (feet origin, unscaled) -> world, for a figure pose `o` */
export function toWorld(o, lx, ly, out) {
  const s = o.s || 1, f = o.flip || 1, X = f * s * lx, Y = s * (ly + (o.bob || 0)), c = Math.cos(o.lean || 0), sn = Math.sin(o.lean || 0);
  out[0] = o.x + X * c - Y * sn; out[1] = o.y + X * sn + Y * c; return out;
}
/** world point -> local point of figure `o` (lean ignored: table players keep lean 0 and shift x instead) */
export function toLocal(o, X, Y, out) {
  const s = o.s || 1, f = o.flip || 1;
  out[0] = (X - o.x) / (f * s); out[1] = (Y - o.y) / s - (o.bob || 0); return out;
}

/** world position of a shoulder (side -1 left, +1 right) and the arm length in world px (both for pose `o`) */
export function shoulderWorld(P, o, side, out) { const D = dimsOf(P); return toWorld(o, side * D.bw * 0.5, -D.h + 40 + (o.drop || 0), out); }
export const armLen = (P, o) => (2 * ARM * (P.arm || 1) - 0.6) * (o.s || 1);
/** drop (local units) that puts the shoulder line `sh` world px above the feet for a figure drawn at scale s */
export const dropFor = (P, s, sh = 100) => -sh / s + dimsOf(P).h - 40;

/* ------------------------------------------------------------------ face swap hook */
/** js/features/faceswap.js sets `fn(ctx, slot, cx, cy, r, flip)`: it paints the live face of the person assigned to `slot` centred on (cx, cy)
 *  in the current (local, possibly mirrored) transform and returns true, or returns false (no face for this slot: the character keeps its own).
 *  A pose with `slot` undefined is never swapped. null = feature off: figure() behaves exactly as before. */
export const faceHook = { fn: null, has: null, q: [] };
/** v3.3.4: the swapped face must be the LAST thing painted on a head (the old code painted it inside figure(), so arms, hats, phones, flippers and
 *  props drawn afterwards covered it). faceDefer() records the current transform and returns true when the slot has a live face (the caller then skips
 *  the character's own face); faceFlush() paints the recorded faces at the end of the scene's draw, in their own transforms. */
export function faceDefer(ctx, slot, cx, cy, r, flip) {
  if (!faceHook.fn || !faceHook.has || !faceHook.has(slot)) return false;
  faceHook.q.push({ m: ctx.getTransform(), a: ctx.globalAlpha, slot, cx, cy, r, flip });
  return true;
}
export function faceFlush(ctx) {
  const q = faceHook.q; if (!q.length) return;
  for (let i = 0; i < q.length; i++) { const f = q[i]; ctx.save(); ctx.setTransform(f.m); ctx.globalAlpha = f.a; ctx.globalCompositeOperation = 'source-over'; if (faceHook.fn) faceHook.fn(ctx, f.slot, f.cx, f.cy, f.r, f.flip); ctx.restore(); }
  q.length = 0;
}

/* ------------------------------------------------------------------ figures */
const TYPES = [{ bw: 30, h: 132 }, { bw: 40, h: 126 }, { bw: 50, h: 118 }];
const KINDS = { santa: { bw: 46, h: 128 }, maiden: { bw: 32, h: 130 }, elf: { bw: 30, h: 118 }, guard: { bw: 40, h: 132 } };
export const dimsOf = (P) => (P.kind && P.kind !== 'staff' ? KINDS[P.kind] : TYPES[P.t || 0]);
const GUARD = shade(CO.primary, 0.5), GUARD_L = shade(CO.primary, 0.34), SHOE = shade(CO.primary, 0.3);
const _e = { ex: 0, ey: 0, hx: 0, hy: 0 };

/** A pose object (reused every frame by the scene): { x, y (feet, world), s, flip, bob, lean, drop, alpha, wk (walk amount 0..1), ph (walk phase),
 *  lx, ly, rx, ry (hand targets, local units; undefined = hang), mouth 0 smile 1 O 2 frown 3 laugh, brow -1 angry 0 1 raised, eyes 0 open 1 closed 2 wide,
 *  lookx -1..1, blush 0..1 }. Outputs: o.lwx, o.lwy, o.rwx, o.rwy = world hand positions.
 *  part: 0 whole figure, 1 body only (legs, torso, head), 2 arms only (draw the table between 1 and 2). */
export function figure(ctx, P, o, part) {
  const D = dimsOf(P), bw = D.bw, h = D.h, sy = -h + 40, hy = -h + 18, kind = P.kind || 'staff';
  const al = o.alpha == null ? 1 : o.alpha, drop = o.drop || 0, k = P.arm || 1, l = ARM * k;
  const lx = o.lx != null ? o.lx : -(bw * 0.5 + 3), ly = o.ly != null ? o.ly : sy + drop + 2 * l - 4;
  const rx = o.rx != null ? o.rx : bw * 0.5 + 3, ry = o.ry != null ? o.ry : sy + drop + 2 * l - 4;
  const _w = [0, 0];
  const pr = part | 0;
  if (pr !== 1) { reach(-bw * 0.5, sy + drop, lx, ly, l, -1, _e); toWorld(o, _e.hx, _e.hy, _w); o.lwx = _w[0]; o.lwy = _w[1]; reach(bw * 0.5, sy + drop, rx, ry, l, 1, _e); toWorld(o, _e.hx, _e.hy, _w); o.rwx = _w[0]; o.rwy = _w[1]; }
  if (al <= 0.003) return;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.lean || 0); ctx.translate(0, o.bob || 0); ctx.scale((o.flip || 1) * (o.s || 1), o.s || 1); ctx.globalAlpha = al;
  const coat = kind === 'santa' ? CO.primary : kind === 'maiden' ? CO.blue : kind === 'elf' ? P.coat || CO.mid : kind === 'guard' ? GUARD : P.coat;
  const skin = CO.silver, line = CO.mid;
  if (pr !== 2) {
    // legs
    const wk = o.wk || 0, ph = o.ph || 0;
    const legCol = kind === 'santa' ? shade(CO.primary, 0.78) : kind === 'maiden' ? CO.white : kind === 'guard' ? GUARD_L : kind === 'elf' ? CO.primary : (coat === CO.primary ? CO.mid : CO.primary);
    for (let sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.translate(sd * bw * 0.17, -36); ctx.rotate(Math.sin(ph + (sd > 0 ? Math.PI : 0)) * 0.4 * wk);
      ctx.fillStyle = legCol; ctx.fillRect(-bw * 0.12, 0, bw * 0.24, 33);
      ctx.fillStyle = kind === 'santa' || kind === 'guard' ? SHOE : CO.white; ctx.fillRect(-bw * 0.17, 31, bw * 0.3, 5);
      if (kind === 'elf') { ctx.fillStyle = YEL; ctx.beginPath(); ctx.moveTo(-bw * 0.17, 31); ctx.quadraticCurveTo(sd * 12 + bw * 0.1, 28, sd * 14 + bw * 0.1, 24); ctx.lineTo(sd * 8, 36); ctx.lineTo(-bw * 0.17, 36); ctx.fill(); }
      ctx.restore();
    }
    ctx.save(); ctx.translate(0, drop);
    // torso
    ctx.fillStyle = coat; ctx.beginPath();
    if (kind === 'maiden') { ctx.moveTo(-bw * 0.5, sy - 2); ctx.quadraticCurveTo(0, sy - 12, bw * 0.5, sy - 2); ctx.lineTo(bw * 0.95, -14); ctx.lineTo(-bw * 0.95, -14); }
    else { ctx.moveTo(-bw * 0.5, sy - 2); ctx.quadraticCurveTo(0, sy - 12, bw * 0.5, sy - 2); ctx.lineTo(bw * 0.62, -32); ctx.lineTo(-bw * 0.62, -32); }
    ctx.closePath(); ctx.fill();
    if (kind === 'santa') {
      ctx.fillStyle = CO.white; ctx.fillRect(-bw * 0.64, -40, bw * 1.28, 9); ctx.fillRect(-3, sy + 2, 6, -32 - sy - 4);
      ctx.fillStyle = CO.mid; ctx.fillRect(-bw * 0.6, -62, bw * 1.2, 7); ctx.fillStyle = CO.silver; ctx.fillRect(-6, -63, 12, 9); ctx.fillStyle = CO.primary; ctx.fillRect(-3.5, -60.5, 7, 4);
    } else if (kind === 'maiden') {
      ctx.fillStyle = CO.white; ctx.fillRect(-bw * 0.95, -20, bw * 1.9, 6); ctx.fillRect(-3, sy + 2, 6, -14 - sy - 6);
      ctx.fillStyle = CO.silver; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-bw * 0.7 + i * bw * 0.28, -34 + (i % 2) * 6, 2.2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = CO.mid; ctx.fillRect(-bw * 0.52, sy + 22, bw * 1.04, 5);
    } else if (kind === 'guard') {
      ctx.fillStyle = CO.white; ctx.beginPath(); ctx.moveTo(-6, sy - 4); ctx.lineTo(0, sy + 8); ctx.lineTo(6, sy - 4); ctx.fill();
      ctx.fillStyle = CO.blue; ctx.fillRect(-2, sy + 4, 4, 22);
      ctx.fillStyle = CO.silver; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, sy + 30 + i * 9, 1.6, 0, TAU); ctx.fill(); }
      ctx.fillStyle = CO.white; ctx.globalAlpha = al * 0.8; ctx.fillRect(-bw * 0.62, -52, bw * 1.24, 4); ctx.globalAlpha = al;
      ctx.fillStyle = CO.mid; ctx.fillRect(-bw * 0.62, -40, bw * 1.24, 6); ctx.fillStyle = CO.silver; ctx.fillRect(-4, -41, 8, 8);
      ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.roundRect(bw * 0.2, sy + 8, 11, 14, 2); ctx.fill(); ctx.fillStyle = CO.blue; ctx.fillRect(bw * 0.2 + 3, sy + 11, 5, 3);
    } else if (kind === 'elf') {
      ctx.fillStyle = CO.blue; ctx.fillRect(-bw * 0.62, -40, bw * 1.24, 6); ctx.fillStyle = YEL; ctx.fillRect(-3, -41, 6, 8);
      ctx.fillStyle = CO.white; ctx.beginPath(); ctx.moveTo(-bw * 0.5, sy - 2); for (let i = 0; i <= 4; i++) ctx.lineTo(-bw * 0.5 + i * bw * 0.25, sy + (i % 2 ? 9 : 1)); ctx.lineTo(bw * 0.5, sy - 2); ctx.fill();
    } else {
      ctx.strokeStyle = coat === CO.silver ? CO.mid : CO.white; ctx.globalAlpha = al * (coat === CO.silver ? 0.6 : 0.8); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-bw * 0.62, -33); ctx.lineTo(bw * 0.62, -33); ctx.moveTo(0, sy + 2); ctx.lineTo(0, -33); ctx.stroke(); ctx.globalAlpha = al;
    }
    // head
    const hr = kind === 'elf' ? 14.5 : kind === 'santa' ? 14 : 13;
    if (kind === 'elf') { ctx.fillStyle = skin; ctx.strokeStyle = line; ctx.lineWidth = 1; for (let sd = -1; sd <= 1; sd += 2) { ctx.beginPath(); ctx.moveTo(sd * (hr - 1), hy + 3); ctx.lineTo(sd * (hr + 11), hy - 7); ctx.lineTo(sd * (hr - 2), hy - 3); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
    if (kind === 'maiden') { ctx.fillStyle = CO.mid; ctx.beginPath(); ctx.roundRect(hr - 6, hy + 2, 8, 30, 4); ctx.fill(); ctx.fillStyle = CO.white; ctx.fillRect(hr - 6, hy + 14, 8, 3); ctx.fillStyle = CO.blue; ctx.beginPath(); ctx.arc(hr - 2, hy + 34, 4, 0, TAU); ctx.fill(); }
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, hy, hr, 0, TAU); ctx.fill();
    ctx.strokeStyle = line; ctx.globalAlpha = al * 0.55; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = al;
    if (kind === 'staff' || kind === 'guard' || kind === 'maiden') {
      ctx.fillStyle = kind === 'guard' ? shade(CO.primary, 0.5) : kind === 'maiden' ? CO.mid : P.hair;
      ctx.beginPath(); ctx.arc(0, hy, hr + 0.4, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(7, hy - 9, 0, hy - 10); ctx.quadraticCurveTo(-8, hy - 9, -hr - 0.4, hy); ctx.fill();
      if (kind === 'staff' && P.t === 2) { ctx.beginPath(); ctx.arc(0, hy - 14, 5, 0, TAU); ctx.fill(); }
    } else if (kind === 'elf') { ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(0, hy - 1, hr + 0.4, Math.PI * 1.1, Math.PI * 1.9); ctx.quadraticCurveTo(0, hy - 8, -hr, hy - 4); ctx.fill(); }
    // face. v3.3 F: with the face swap on, the live face crop replaces eyes, brows, mouth and beard (hat and hair stay on top / behind).
    const swapped = o.slot != null && faceDefer(ctx, o.slot, 0, hy, hr, o.flip || 1);
    if (!swapped) {
    const lk = (o.lookx || 0) * 1.6, eyes = o.eyes || 0, mouth = o.mouth || 0, brow = o.brow || 0;
    if (o.blush > 0.02) { ctx.globalAlpha = al * 0.45 * o.blush; ctx.fillStyle = ORG; ctx.beginPath(); ctx.arc(-8, hy + 5, 3.2, 0, TAU); ctx.arc(8, hy + 5, 3.2, 0, TAU); ctx.fill(); ctx.globalAlpha = al; }
    ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.primary; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    if (eyes === 1) { ctx.beginPath(); ctx.arc(-4.5, hy + 1.5, 2.4, 0.15, Math.PI - 0.15); ctx.moveTo(7, hy + 1.5); ctx.arc(4.5, hy + 1.5, 2.4, 0.15, Math.PI - 0.15); ctx.stroke(); }
    else if (eyes === 2) { ctx.fillStyle = CO.white; ctx.beginPath(); ctx.arc(-4.8, hy + 1, 3.6, 0, TAU); ctx.arc(4.8, hy + 1, 3.6, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = CO.primary; ctx.beginPath(); ctx.arc(-4.8 + lk, hy + 1, 1.5, 0, TAU); ctx.arc(4.8 + lk, hy + 1, 1.5, 0, TAU); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(-4.5 + lk, hy + 1.5, 1.8, 0, TAU); ctx.arc(4.5 + lk, hy + 1.5, 1.8, 0, TAU); ctx.fill(); }
    if (brow !== 0) {
      ctx.lineWidth = 2; ctx.beginPath();
      if (brow < 0) { ctx.moveTo(-9, hy - 6.5); ctx.lineTo(-2, hy - 2.5); ctx.moveTo(9, hy - 6.5); ctx.lineTo(2, hy - 2.5); }
      else { ctx.moveTo(-8.5, hy - 5); ctx.quadraticCurveTo(-4.5, hy - 9, -1.5, hy - 5); ctx.moveTo(8.5, hy - 5); ctx.quadraticCurveTo(4.5, hy - 9, 1.5, hy - 5); }
      ctx.stroke();
    }
    ctx.lineWidth = 1.6;
    const my = kind === 'santa' ? hy + 13 : hy + 5.5;
    if (kind === 'santa') {                                  // beard over the lower face, mouth drawn on it
      ctx.fillStyle = CO.white; ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(-14, hy - 1); ctx.quadraticCurveTo(-18, hy + 26, 0, hy + 30); ctx.quadraticCurveTo(18, hy + 26, 14, hy - 1);
      ctx.quadraticCurveTo(9, hy + 7, 0, hy + 5); ctx.quadraticCurveTo(-9, hy + 7, -14, hy - 1); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.primary; ctx.lineWidth = 1.6;
    }
    ctx.beginPath();
    if (mouth === 1) ctx.arc(0, my + 1, 2.6, 0, TAU);
    else if (mouth === 3) { ctx.moveTo(-4.5, my - 1); ctx.quadraticCurveTo(0, my + 9, 4.5, my - 1); ctx.closePath(); }
    else if (mouth === 2) ctx.arc(0, my + 5, 4, Math.PI + 0.35, TAU - 0.35);
    else ctx.arc(0, my - 1.5, 4, 0.25, Math.PI - 0.25);
    if (mouth === 1 || mouth === 3) ctx.fill(); else ctx.stroke();
    }
    // headwear
    if (kind === 'santa' || (kind === 'staff' && P.hat === 1)) {
      const q = kind === 'santa' ? 1.15 : 1;
      ctx.fillStyle = CO.primary; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(-13 * q, hy - 6); ctx.quadraticCurveTo(-8 * q, hy - 24 * q, 9 * q, hy - 26 * q); ctx.quadraticCurveTo(12 * q, hy - 14, 13 * q, hy - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CO.white; ctx.fillRect(-14 * q, hy - 8, 28 * q, 5 * q); ctx.beginPath(); ctx.arc(10 * q, hy - 26 * q, 3.4 * q, 0, TAU); ctx.fill();
    } else if (kind === 'maiden') {
      ctx.fillStyle = CO.white; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(-13, hy - 5); ctx.lineTo(-11, hy - 19); ctx.lineTo(-6, hy - 13); ctx.lineTo(0, hy - 23); ctx.lineTo(6, hy - 13); ctx.lineTo(11, hy - 19); ctx.lineTo(13, hy - 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CO.blue; ctx.beginPath(); ctx.arc(-6, hy - 9, 1.8, 0, TAU); ctx.arc(0, hy - 12, 2, 0, TAU); ctx.arc(6, hy - 9, 1.8, 0, TAU); ctx.fill();
    } else if (kind === 'elf') {
      ctx.fillStyle = CO.blue; ctx.strokeStyle = CO.silver; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(-14, hy - 6); ctx.quadraticCurveTo(-8, hy - 26, 6, hy - 34); ctx.quadraticCurveTo(16, hy - 36, 20, hy - 28); ctx.quadraticCurveTo(10, hy - 26, 14, hy - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = CO.white; ctx.fillRect(-15, hy - 8, 30, 5); ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(20, hy - 27, 3.4, 0, TAU); ctx.fill();
    } else if (kind === 'guard') {
      ctx.fillStyle = GUARD; ctx.beginPath(); ctx.arc(0, hy - 5, hr + 1.2, Math.PI, TAU); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(CO.primary, 0.34); ctx.fillRect(-hr - 2, hy - 6, 2 * hr + 4, 4); ctx.beginPath(); ctx.moveTo(-hr, hy - 3); ctx.lineTo(hr + 8, hy - 3); ctx.lineTo(hr, hy + 1); ctx.lineTo(-hr, hy + 1); ctx.fill();
      ctx.fillStyle = CO.silver; ctx.beginPath(); ctx.arc(0, hy - 12, 3, 0, TAU); ctx.fill(); ctx.fillStyle = CO.blue; ctx.beginPath(); ctx.arc(0, hy - 12, 1.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if (pr !== 1) {
    // arms: sleeve colour with a darker edge, cuff, silver hand
    const cuff = kind === 'santa' ? CO.white : kind === 'maiden' ? CO.white : kind === 'guard' ? CO.silver : CO.white;
    for (let sd = -1; sd <= 1; sd += 2) {
      const tx = sd < 0 ? lx : rx, ty = sd < 0 ? ly : ry;
      reach(sd * bw * 0.5, sy + drop, tx, ty, l, sd, _e);
      const sx = sd * bw * 0.5, sh = sy + drop;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = shade(coat, 0.6); ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(sx, sh); ctx.lineTo(_e.ex, _e.ey); ctx.lineTo(_e.hx, _e.hy); ctx.stroke();
      ctx.strokeStyle = coat; ctx.lineWidth = 8.6; ctx.stroke();
      const ux = _e.hx - _e.ex, uy = _e.hy - _e.ey, ul = Math.hypot(ux, uy) || 1, cx = _e.hx - ux / ul * 5, cy = _e.hy - uy / ul * 5;
      ctx.strokeStyle = cuff; ctx.lineWidth = 9.4; ctx.beginPath(); ctx.moveTo(cx - ux / ul * 2, cy - uy / ul * 2); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.fillStyle = kind === 'santa' || kind === 'maiden' ? CO.white : CO.silver; ctx.strokeStyle = CO.mid; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(_e.hx, _e.hy, 5, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}
